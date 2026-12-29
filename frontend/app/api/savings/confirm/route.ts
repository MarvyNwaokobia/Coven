import { NextResponse } from "next/server";
import { getSupabaseAdmin, getAuthedUser } from "@/lib/supabase";
import { resolveAndVerifyRecentContractExecution } from "@/lib/circle/wallets";
import { cleanName, movementFromTx, savingsVaultAddress } from "@/lib/server/savings";
import { runAutoSaves, saveRule } from "@/lib/server/auto-save";
import { recordSavingsTransfer } from "@/lib/server/accounts";
import { savingsAlerts } from "@/lib/server/alerts";
import { isUniqueViolation } from "@/lib/server/payments";

async function movementRecorded(txHash: string): Promise<boolean> {
  const { data } = await getSupabaseAdmin().from("savings_movements").select("id").eq("tx_hash", txHash).maybeSingle();
  return Boolean(data);
}

/**
 * POST /api/savings/confirm - body: { step: "approve" | "action", batched?, name?, accountId? }
 * Call after the client approves the PIN challenge. What gets recorded (position, amount, penalty)
 * comes from the vault's events; only the name of a new lock or target, and which account the money
 * left or returns to, come from the request.
 */
export async function POST(req: Request) {
  const user = await getAuthedUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const vault = savingsVaultAddress();
  if (!vault) return NextResponse.json({ error: "Savings is not available right now" }, { status: 503 });
  if (!user.circle_wallet_id || !user.wallet_address) {
    return NextResponse.json({ error: "Wallet not set up yet" }, { status: 400 });
  }

  const { step, batched, name, accountId, rule } = await req.json();
  if (step !== "approve" && step !== "action") {
    return NextResponse.json({ error: "step must be approve or action" }, { status: 400 });
  }

  try {
    if (step === "approve") {
      await resolveAndVerifyRecentContractExecution({
        userId: user.id,
        walletId: user.circle_wallet_id,
        contractAddress: process.env.ARC_USDC_ADDRESS!,
      });
      return NextResponse.json({ approved: true });
    }

    const { txHash } = await resolveAndVerifyRecentContractExecution({
      userId: user.id,
      walletId: user.circle_wallet_id,
      // A batched action is the wallet calling itself. What it did is still read from the vault below.
      contractAddress: batched === true ? user.wallet_address : vault,
      requireHash: true,
      isRecorded: movementRecorded,
    });

    if (rule) {
      // Nothing moved: what was set is read back from the vault.
      const saved = await saveRule(user.id, user.wallet_address, vault, rule);
      if (!saved) return NextResponse.json({ error: "That has not reached the chain yet. Check again in a moment." }, { status: 409 });
      // The first turn happens straight away, so it can be seen working.
      let savedNow = false;
      if (rule.action === "auto-save") {
        const run = await runAutoSaves({ userId: user.id, positionId: rule.positionId }).catch((e) => {
          console.error("Could not make the first auto-save:", e);
          return null;
        });
        savedNow = Boolean(run?.saved);
      }
      return NextResponse.json({ savedNow });
    }

    const movement = await movementFromTx(txHash as string, user.wallet_address);
    if (!movement) return NextResponse.json({ error: "That was not found on-chain" }, { status: 409 });

    const admin = getSupabaseAdmin();
    const { error } = await admin.from("savings_movements").insert({
      user_id: user.id,
      vault,
      position_id: movement.positionId,
      type: movement.type,
      amount_usdc: movement.amount,
      fee_usdc: movement.fee,
      tx_hash: txHash,
    });
    if (error) {
      if (isUniqueViolation(error)) {
        return NextResponse.json({ error: "This has already been recorded" }, { status: 409 });
      }
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    if (movement.type === "open" && cleanName(name)) {
      const { error: nameError } = await admin
        .from("savings_positions")
        .insert({ user_id: user.id, vault, position_id: movement.positionId, name: cleanName(name) });
      // The money is saved and recorded either way; an unnamed plan just shows as "Lock" or "Target".
      if (nameError) console.error("Could not save the savings name:", nameError.message);
    }

    let accountUpdated = true;
    if (typeof accountId === "string" && accountId && movement.amount > 0) {
      const back = movement.type === "withdraw" || movement.type === "break";
      // The money has moved either way, so a failure here is reported without failing the request.
      await recordSavingsTransfer(user.id, accountId, back ? movement.amount : -movement.amount).catch((e) => {
        console.error("Could not update the account:", e);
        accountUpdated = false;
      });
    }

    // A goal can be reached by this very deposit: say so now rather than tomorrow. Never fails the save.
    if (movement.type === "deposit" || movement.type === "open") {
      await savingsAlerts(user.id, user.wallet_address).catch((e) => console.error("Could not check savings alerts:", e));
    }

    return NextResponse.json({ movement, accountUpdated });
  } catch (e) {
    console.error("Savings confirmation failed:", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "Could not confirm that" }, { status: 502 });
  }
}
