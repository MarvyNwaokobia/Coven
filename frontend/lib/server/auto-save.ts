/**
 * Auto-save. The vault enforces the limit: at most the set amount in each period, into the owner's own
 * plan, and only while their USDC permission lasts. Coven's keeper wallet asks for each turn.
 */
import { ethers } from "ethers";
import { getArcProvider, getUsdcContract, fromUsdcUnits, toUsdcUnits } from "@/lib/contracts";
import { getSupabaseAdmin } from "@/lib/supabase";
import { AccountError, assertCanFund } from "@/lib/server/accounts";
import { recordActivity } from "@/lib/server/activity";
import { savingsAlerts, sendOnce } from "@/lib/server/alerts";
import { MISSES_BEFORE_PAUSE, type PlanView } from "@/lib/plans";
import { missingTable } from "@/lib/server/categories";
import { chainNow, movementFromTx, readPosition, savingsVaultAddress, vaultContract } from "@/lib/server/savings";
import { AUTO_SAVE_EVERY, autoSaveChoices, autoSaveRuleOf, timesAllowed } from "@/lib/savings";
import type { ActivityType } from "@/lib/types";

const ZERO = BigInt(0);
const LOCK = 2;

interface Row {
  user_id: string;
  position_id: number;
  amount_usdc: number | string;
  period_seconds: number;
  turns_left: number;
  updated_at: string;
  misses?: number;
  paused?: boolean;
  short_turn?: number | string | null;
  skip_turn?: number | string | null;
}

function keeper(): ethers.Wallet | null {
  const key = process.env.SAVINGS_KEEPER_PRIVATE_KEY;
  return key ? new ethers.Wallet(key, getArcProvider()) : null;
}

/** True when the vault accepts this server's keeper. Without that, nothing can be moved. */
export async function autoSaveReady(): Promise<boolean> {
  const wallet = keeper();
  if (!wallet || !savingsVaultAddress()) return false;
  try {
    return (await vaultContract().keeper()) === wallet.address;
  } catch (e) {
    console.error("Could not read the savings keeper:", e);
    return false;
  }
}

async function rowsOf(vault: string, only?: { userId?: string; positionId?: number }): Promise<Row[]> {
  let query = getSupabaseAdmin()
    .from("auto_saves")
    .select("*")
    .eq("vault", vault);
  if (only?.userId) query = query.eq("user_id", only.userId);
  if (only?.positionId !== undefined) query = query.eq("position_id", only.positionId);
  const { data, error } = await query;
  if (missingTable(error)) return [];
  if (error) throw new Error(error.message);
  return (data ?? []) as Row[];
}

const choiceOf = (seconds: number) => AUTO_SAVE_EVERY.find((e) => e.seconds === seconds);
const describe = (seconds: number) => choiceOf(seconds)?.each ?? "regularly";
/** Seconds between turns for the testing choice; null for a real one, which the contract times. */
const quickGap = (seconds: number) => {
  const choice = choiceOf(seconds);
  return choice && "quick" in choice ? choice.quick.gap : null;
};

/** One person's running auto-saves, by plan. */
export async function rulesOf(userId: string, vault: string) {
  const rows = await rowsOf(vault, { userId });
  return new Map(
    rows
      .filter((r) => r.turns_left > 0)
      .map((r) => [
        Number(r.position_id),
        { amount: Number(r.amount_usdc), every: describe(r.period_seconds), turnsLeft: r.turns_left, ...(r.paused ? { paused: true } : {}) },
      ])
  );
}

/** USDC that auto-save may still take from this person, leaving out one plan if asked. */
export async function reservedUnits(userId: string, vault: string, except?: number): Promise<bigint> {
  const rows = await rowsOf(vault, { userId });
  return rows
    .filter((r) => Number(r.position_id) !== except)
    .reduce((sum, r) => sum + toUsdcUnits(String(r.amount_usdc)) * BigInt(r.turns_left), ZERO);
}

/**
 * Records what was just approved, as the vault now has it. False when the vault does not show it yet.
 */
export async function saveRule(userId: string, wallet: string, vault: string, rule: Record<string, unknown>): Promise<boolean> {
  const id = Number(rule.positionId);
  if (!Number.isInteger(id) || id < 1) return false;
  const stopping = rule.action === "stop-auto-save";
  const every = autoSaveChoices().find((e) => e.id === rule.every);
  const times = every && timesAllowed(every, rule.times) ? rule.times : null;
  if (!stopping && (!every || !times)) return false;
  const amount = stopping ? ZERO : toUsdcUnits(String(rule.amountUsdc));
  const wanted = stopping ? { max: ZERO, period: 0 } : autoSaveRuleOf(every!, amount, times!);

  let shown = false;
  for (let i = 0; i < 8 && !shown; i++) {
    const onChain = await vaultContract().getAutoSave(wallet, id);
    shown = onChain.maxPerPeriod === wanted.max && (stopping || Number(onChain.period) === wanted.period);
    if (!shown && i < 7) await new Promise((r) => setTimeout(r, 700));
  }
  if (!shown) return false;

  const admin = getSupabaseAdmin();
  const { error: cleared } = await admin.from("auto_saves").delete().eq("user_id", userId).eq("vault", vault).eq("position_id", id);
  if (cleared) throw new Error(cleared.message);
  if (stopping) return true;
  const { error } = await admin.from("auto_saves").insert({
    user_id: userId,
    vault,
    position_id: id,
    amount_usdc: fromUsdcUnits(amount),
    period_seconds: every!.seconds,
    turns_left: times!,
    // Never run yet, so the first turn is due at once.
    updated_at: new Date(0).toISOString(),
  });
  if (error) throw new Error(error.message);
  return true;
}

async function nameOf(userId: string, vault: string, id: number): Promise<string> {
  const { data } = await getSupabaseAdmin()
    .from("savings_positions")
    .select("name")
    .eq("user_id", userId)
    .eq("vault", vault)
    .eq("position_id", id)
    .maybeSingle();
  return (data?.name as string) ?? "your plan";
}

async function tell(userId: string, type: ActivityType, name: string, amount: number | null) {
  await recordActivity([{ user_id: userId, type, amount_usdc: amount, note: name }]);
}

async function remove(row: Row, vault: string) {
  await getSupabaseAdmin().from("auto_saves").delete().eq("user_id", row.user_id).eq("vault", vault).eq("position_id", row.position_id);
}

const change = (row: Row, vault: string, values: Partial<Row>) =>
  getSupabaseAdmin().from("auto_saves").update(values).eq("user_id", row.user_id).eq("vault", vault).eq("position_id", row.position_id);

/**
 * Which turn it is now, and when the coming one falls due. A real turn is a period counted by the
 * vault; a testing one is a stretch of the clock.
 */
function turnOf(row: Row, rule: { periodStart: bigint; period: bigint; saved: bigint }, chainSeconds: number) {
  const gap = quickGap(row.period_seconds);
  if (gap !== null) {
    const last = Date.parse(row.updated_at);
    return { turn: Math.floor(Date.now() / 1000 / gap), next: Math.max(last + gap * 1000, Date.now()), step: gap * 1000 };
  }
  const period = Number(rule.period);
  const start = Number(rule.periodStart);
  const turn = Math.floor((chainSeconds - start) / period);
  const done = chainSeconds - start < period && rule.saved !== ZERO;
  // Counted from now, so a chain clock that differs from this one does not shift the date.
  return { turn, next: Date.now() + (done ? (start + period - chainSeconds) * 1000 : 0), step: period * 1000 };
}

type Outcome = "saved" | "skipped" | "ended" | "waiting";

async function runOne(row: Row, vault: string, signer: ethers.Wallet, now: number): Promise<Outcome> {
  const admin = getSupabaseAdmin();
  const { data: user } = await admin.from("users").select("id, wallet_address, circle_wallet_id").eq("id", row.user_id).maybeSingle();
  if (!user?.wallet_address || row.turns_left <= 0 || row.paused) return "waiting";
  const id = Number(row.position_id);
  const contract = vaultContract();
  const [rule, position] = await Promise.all([contract.getAutoSave(user.wallet_address, id), readPosition(user.wallet_address, id)]);

  // Stopped on the chain, or there is nothing left to save into.
  if (rule.maxPerPeriod === ZERO) {
    await remove(row, vault);
    return "waiting";
  }
  if (position.closed || (position.kind === LOCK && now >= position.unlockAt)) {
    await remove(row, vault);
    await tell(row.user_id, "auto_save_ended", await nameOf(row.user_id, vault, id), null);
    return "ended";
  }

  const { turn } = turnOf(row, rule, now);
  // The turn waited on has run out: it is missed. Three in a row and it pauses.
  if (row.short_turn != null && turn > Number(row.short_turn)) {
    const misses = (row.misses ?? 0) + 1;
    const paused = misses >= MISSES_BEFORE_PAUSE;
    await change(row, vault, { misses, paused, short_turn: null });
    row = { ...row, misses, short_turn: null };
    if (paused) {
      await tell(row.user_id, "auto_paused", await nameOf(row.user_id, vault, id), null);
      return "skipped";
    }
  }
  if (row.skip_turn != null && turn <= Number(row.skip_turn)) return "waiting";

  // The vault counts periods from when the rule was set, one turn in each.
  const elapsed = now - Number(rule.periodStart);
  const period = Number(rule.period);
  const gap = quickGap(row.period_seconds);
  if (gap === null) {
    if (elapsed < period && rule.saved !== ZERO) return "waiting";
  } else {
    if (Date.now() - Date.parse(row.updated_at) < gap * 1000) return "waiting";
  }

  const set = toUsdcUnits(String(row.amount_usdc));
  const units = set < rule.maxPerPeriod ? set : (rule.maxPerPeriod as bigint);
  const usdc = getUsdcContract();
  const [balance, allowance] = (await Promise.all([usdc.balanceOf(user.wallet_address), usdc.allowance(user.wallet_address, vault)])) as [bigint, bigint];
  let short = balance < units || allowance < units;
  if (!short) {
    // It comes out of Main: money set aside in other accounts stays there.
    try {
      await assertCanFund(user, null, units);
    } catch (e) {
      if (!(e instanceof AccountError)) throw e;
      short = true;
    }
  }
  const name = await nameOf(row.user_id, vault, id);
  if (short) {
    // Said once per turn, however many times it is tried.
    await sendOnce([
      { key: `skip:${vault}:${row.user_id}:${id}:${rule.periodStart}:${turn}`, userId: row.user_id, type: "auto_save_skipped", name, amount: Number(fromUsdcUnits(units)) },
    ]);
    await change(row, vault, { short_turn: turn });
    return "skipped";
  }
  // Claimed before sending: for a testing turn the contract would allow a second one straight away.
  if (gap !== null) await change(row, vault, { updated_at: new Date().toISOString() });

  const tx = await (contract.connect(signer) as ethers.Contract).autoSave(user.wallet_address, id, units);
  await tx.wait();
  // Count the turn first: the money has moved, whatever happens to the records.
  const { error: counted } = await admin
    .from("auto_saves")
    .update({ turns_left: row.turns_left - 1, updated_at: new Date().toISOString(), ...(row.short_turn != null || row.misses ? { short_turn: null, misses: 0 } : {}) })
    .eq("user_id", row.user_id)
    .eq("vault", vault)
    .eq("position_id", id);
  if (counted) console.error("[auto-save-failed] turn not counted", row.user_id, id, counted.message);
  const finished = row.turns_left <= 1;
  if (finished) await remove(row, vault);

  const movement = await movementFromTx(tx.hash, user.wallet_address);
  if (movement) {
    const { error } = await admin.from("savings_movements").insert({
      user_id: row.user_id,
      vault,
      position_id: id,
      type: movement.type,
      amount_usdc: movement.amount,
      fee_usdc: movement.fee,
      tx_hash: tx.hash,
    });
    if (error) console.error("[auto-save-failed] not recorded", tx.hash, error.message);
  }
  await tell(row.user_id, "auto_saved", name, fromUsdcUnits(units));
  if (finished) await tell(row.user_id, "auto_save_ended", name, null);
  await savingsAlerts(row.user_id, user.wallet_address).catch((e) => console.error("Could not check savings alerts:", e));
  return "saved";
}

/** Makes the turns that are due, for everyone or for one plan. One failure does not stop the rest. */
export async function runAutoSaves(only?: { userId: string; positionId?: number }) {
  const result = { saved: 0, skipped: 0, ended: 0, failed: 0 };
  const vault = savingsVaultAddress();
  const signer = keeper();
  if (!vault || !signer || !(await autoSaveReady())) return result;
  const rows = await rowsOf(vault, only);
  const now = rows.length ? await chainNow() : 0;
  // One at a time: they share the keeper's transaction count.
  for (const row of rows) {
    try {
      const outcome = await runOne(row, vault, signer, now);
      if (outcome !== "waiting") result[outcome]++;
    } catch (e) {
      result.failed++;
      console.error("[auto-save-failed]", row.user_id, row.position_id, e);
    }
  }
  return result;
}

/** Every running auto-save as the forecast reads it. They all come out of Main. */
export async function autoSavePlans(user: { id: string; wallet_address?: string | null }): Promise<Omit<PlanView, "covered">[]> {
  const vault = savingsVaultAddress();
  if (!vault || !user.wallet_address) return [];
  const rows = (await rowsOf(vault, { userId: user.id })).filter((r) => r.turns_left > 0);
  if (rows.length === 0) return [];
  const chainSeconds = await chainNow();
  return Promise.all(
    rows.map(async (row) => {
      const id = Number(row.position_id);
      const rule = await vaultContract().getAutoSave(user.wallet_address, id);
      const { turn, next, step } = turnOf(row, rule, chainSeconds);
      const skipping = row.skip_turn != null && turn <= Number(row.skip_turn);
      return {
        key: `save:${id}`,
        kind: "save" as const,
        id: String(id),
        name: await nameOf(user.id, vault, id),
        from: "main",
        fromName: "Main",
        to: null,
        amount: Number(row.amount_usdc),
        next: skipping ? Math.max(next, Date.now() + step) : next,
        step,
        times: row.turns_left,
        paused: row.paused === true,
        waiting: row.short_turn != null,
      };
    })
  );
}

/** Skip this turn, pause or resume. Changing the amount or stopping needs a PIN, so is done elsewhere. */
export async function changeAutoSave(user: { id: string; wallet_address?: string | null }, positionId: number, action: string): Promise<void> {
  const vault = savingsVaultAddress();
  const row = vault ? (await rowsOf(vault, { userId: user.id, positionId }))[0] : undefined;
  if (!vault || !row || !user.wallet_address) throw new AccountError("That auto-save is not there any more");
  const clear = { misses: 0, short_turn: null };
  let values: Partial<Row>;
  if (action === "pause") values = { paused: true, short_turn: null };
  else if (action === "resume") values = { ...clear, paused: false };
  else if (action === "skip") {
    const rule = await vaultContract().getAutoSave(user.wallet_address, positionId);
    const { turn, next } = turnOf(row, rule, await chainNow());
    // Already saved this period: the one passed over is the next.
    const done = quickGap(row.period_seconds) === null && next > Date.now();
    values = { ...clear, skip_turn: done ? turn + 1 : turn };
  } else throw new AccountError("Unknown change");
  const { error } = await change(row, vault, values);
  if (error) throw new AccountError(error.message);
}
