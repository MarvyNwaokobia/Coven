import { NextResponse } from "next/server";
import { ethers } from "ethers";
import { getAuthedUser } from "@/lib/supabase";
import { createContractExecutionChallenge, getCircleUserToken, getUsdcAllowance } from "@/lib/circle/wallets";
import { AccountError, assertCanFund } from "@/lib/server/accounts";
import { autoSaveReady, reservedUnits } from "@/lib/server/auto-save";
import { prepareCall, SavingsError, savingsVaultAddress } from "@/lib/server/savings";

/**
 * POST /api/savings/challenge - body: a SavingsAction
 * Starts the PIN approval for one savings action. When the vault needs to pull USDC and the allowance
 * is short, a smart-contract wallet does approve() and the action together through its own
 * executeBatch: one PIN, both or neither (step "action", batched). The only allowance left over is
 * what auto-save was told it may take later.
 * An EOA wallet cannot batch, so it approves first (step "approve") and calls again for the action.
 */
export async function POST(req: Request) {
  const user = await getAuthedUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const vault = savingsVaultAddress();
  if (!vault) return NextResponse.json({ error: "Savings is not available right now" }, { status: 503 });
  if (!user.circle_wallet_id || !user.wallet_address) {
    return NextResponse.json({ error: "Wallet not set up yet" }, { status: 400 });
  }

  try {
    const body = await req.json();
    const call = await prepareCall(user.wallet_address, body);
    const pulls = call.pulls > BigInt(0);
    if (call.auto && call.auto.total > BigInt(0) && !(await autoSaveReady())) {
      return NextResponse.json({ error: "Auto-save is not switched on yet" }, { status: 503 });
    }
    // What other auto-saves may still take. A top-up must not use that permission up.
    const kept = pulls || call.auto ? await reservedUnits(user.id, vault, call.auto?.positionId) : BigInt(0);
    const needed = call.pulls + kept + (call.auto?.total ?? BigInt(0));
    // These do not depend on each other, so they are not waited for one at a time.
    const [{ userToken, encryptionKey }, allowance] = await Promise.all([
      getCircleUserToken(user.id),
      pulls || call.auto ? getUsdcAllowance(user.wallet_address, vault) : Promise.resolve(BigInt(0)),
      // The screens always say where the money comes from: an account, or null for Main.
      pulls && body.accountId !== undefined ? assertCanFund(user, body.accountId, call.pulls) : Promise.resolve(),
    ]);

    const challenge = (contractAddress: string, abiFunctionSignature: string, abiParameters: unknown[]) =>
      createContractExecutionChallenge({
        userToken,
        walletId: user.circle_wallet_id!,
        contractAddress,
        abiFunctionSignature,
        abiParameters,
      });
    const reply = (challengeId: string, step: "approve" | "action", batched = false) =>
      NextResponse.json({ step, batched, userToken, encryptionKey, challengeId });

    // Auto-save sets the permission exactly, up or down. A move only ever needs enough of it.
    const stopping = call.auto?.total === BigInt(0);
    const approve = call.auto ? (stopping ? allowance > needed : allowance !== needed) : pulls && allowance < needed;
    if (!approve) {
      return reply((await challenge(vault, call.abiFunctionSignature, call.abiParameters)).challengeId, "action");
    }

    const approval = [vault, needed.toString()];
    if (process.env.CIRCLE_ACCOUNT_TYPE !== "EOA") {
      const data = (signature: string, params: string[]) =>
        new ethers.Interface([`function ${signature}`]).encodeFunctionData(signature, params);
      const calls = [
        [process.env.ARC_USDC_ADDRESS!, "0", data("approve(address,uint256)", approval)],
        [vault, "0", data(call.abiFunctionSignature, call.abiParameters)],
      ];
      try {
        const { challengeId } = await challenge(user.wallet_address, "executeBatch((address,uint256,bytes)[])", [calls]);
        return reply(challengeId, "action", true);
      } catch (e) {
        // Two PINs still work if this wallet or Circle will not take the two calls together.
        console.error("Could not batch the approval, asking for it separately:", e);
      }
    }
    return reply((await challenge(process.env.ARC_USDC_ADDRESS!, "approve(address,uint256)", approval)).challengeId, "approve");
  } catch (e) {
    if (e instanceof SavingsError || e instanceof AccountError) return NextResponse.json({ error: e.message }, { status: 400 });
    console.error("Savings challenge failed:", e);
    return NextResponse.json({ error: "Could not start that" }, { status: 502 });
  }
}
