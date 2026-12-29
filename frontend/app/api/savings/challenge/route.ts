import { NextResponse } from "next/server";
import { getAuthedUser } from "@/lib/supabase";
import { createContractExecutionChallenge, getCircleUserToken, getUsdcAllowance } from "@/lib/circle/wallets";
import { AccountError, assertCanFund } from "@/lib/server/accounts";
import { prepareCall, SavingsError, savingsVaultAddress } from "@/lib/server/savings";

/**
 * POST /api/savings/challenge - body: a SavingsAction
 * Starts the PIN approval for one savings action. When the vault needs to pull USDC and the allowance
 * is short, the first challenge is an approve() for exactly this amount (step "approve"); the client
 * confirms it and calls again for the action itself (step "action").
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
    // The screens always say where the money comes from: an account, or null for Main.
    if (call.pulls > BigInt(0) && body.accountId !== undefined) await assertCanFund(user, body.accountId, call.pulls);
    const { userToken, encryptionKey } = await getCircleUserToken(user.id);
    const approve =
      call.pulls > BigInt(0) && (await getUsdcAllowance(user.wallet_address, vault)) < call.pulls;
    const { challengeId } = await createContractExecutionChallenge({
      userToken,
      walletId: user.circle_wallet_id,
      contractAddress: approve ? process.env.ARC_USDC_ADDRESS! : vault,
      abiFunctionSignature: approve ? "approve(address,uint256)" : call.abiFunctionSignature,
      abiParameters: approve ? [vault, call.pulls.toString()] : call.abiParameters,
    });
    return NextResponse.json({ step: approve ? "approve" : "action", userToken, encryptionKey, challengeId });
  } catch (e) {
    if (e instanceof SavingsError || e instanceof AccountError) return NextResponse.json({ error: e.message }, { status: 400 });
    console.error("Savings challenge failed:", e);
    return NextResponse.json({ error: "Could not start that" }, { status: 502 });
  }
}
