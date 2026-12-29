/**
 * Alerts nobody's action triggers: a lock opening, a savings goal being reached, scheduled money
 * falling due. Each is said once. Nothing here moves money.
 */
import { getSupabaseAdmin } from "@/lib/supabase";
import { recordActivity } from "@/lib/server/activity";
import { missingTable } from "@/lib/server/categories";
import { listPositions, savingsVaultAddress } from "@/lib/server/savings";
import type { SavingsPosition } from "@/lib/savings";
import type { ActivityType } from "@/lib/types";

export interface Alert {
  /** Names this one event, so it is not repeated. */
  key: string;
  userId: string;
  type: ActivityType;
  name: string;
  amount: number | null;
}

/** Sends the alerts not sent before. Returns how many. */
export async function sendOnce(alerts: Alert[]): Promise<number> {
  const admin = getSupabaseAdmin();
  let sent = 0;
  for (const a of alerts) {
    const { error } = await admin.from("alerts_sent").insert({ key: a.key, user_id: a.userId });
    // Already said, or the database is not ready for alerts yet.
    if (error?.code === "23505" || missingTable(error)) continue;
    if (error) throw new Error(error.message);
    if (await recordActivity([{ user_id: a.userId, type: a.type, amount_usdc: a.amount, note: a.name }])) sent++;
    // Not saved: forget it was tried, so the next run says it.
    else await admin.from("alerts_sent").delete().eq("key", a.key);
  }
  return sent;
}

/** What is worth saying about one person's locks and goals. */
export function savingsNews(userId: string, vault: string, positions: SavingsPosition[]): Alert[] {
  return positions.flatMap((p): Alert[] => {
    if (p.balance <= 0) return [];
    const about = `${vault}:${userId}:${p.id}`;
    const say = (type: ActivityType, word: string): Alert[] => [{ key: `${word}:${about}`, userId, type, name: p.name, amount: p.balance }];
    if (p.kind === "lock" && !p.locked) return say("savings_unlocked", "unlocked");
    if (p.kind === "target" && p.goal !== null && p.balance >= p.goal) return say("savings_goal_reached", "goal");
    return [];
  });
}

/** Checks one person's savings now. Used after a deposit, and by the daily run. */
export async function savingsAlerts(userId: string, wallet: string): Promise<number> {
  const vault = savingsVaultAddress();
  if (!vault) return 0;
  const { data } = await getSupabaseAdmin().from("savings_positions").select("position_id, name").eq("user_id", userId).eq("vault", vault);
  const names = new Map((data ?? []).map((p) => [Number(p.position_id), p.name as string]));
  return sendOnce(savingsNews(userId, vault, await listPositions(wallet, names)));
}

/** Scheduled money due on or before `today` (YYYY-MM-DD). */
async function dueAlerts(today: string): Promise<number> {
  const { data, error } = await getSupabaseAdmin().from("scheduled_payments").select("id, user_id, name, amount_usdc, next_date").lte("next_date", today);
  if (missingTable(error)) return 0;
  if (error) throw new Error(error.message);
  return sendOnce(
    (data ?? []).map((r) => ({
      key: `due:${r.id}:${r.next_date}`,
      userId: r.user_id,
      type: "money_due" as const,
      name: r.name,
      amount: r.amount_usdc === null ? null : Number(r.amount_usdc),
    }))
  );
}

/** The daily run. One person's failure does not stop the others. */
export async function dailyAlerts(today: string): Promise<{ due: number; savings: number; failed: number }> {
  const due = await dueAlerts(today);
  let savings = 0;
  let failed = 0;
  const vault = savingsVaultAddress();
  if (vault) {
    const admin = getSupabaseAdmin();
    const { data: plans } = await admin.from("savings_positions").select("user_id").eq("vault", vault);
    const ids = [...new Set((plans ?? []).map((p) => p.user_id as string))];
    const { data: users } = ids.length ? await admin.from("users").select("id, wallet_address").in("id", ids) : { data: [] };
    for (const u of users ?? []) {
      if (!u.wallet_address) continue;
      try {
        savings += await savingsAlerts(u.id, u.wallet_address);
      } catch (e) {
        failed++;
        console.error("[alerts-failed]", u.id, e);
      }
    }
  }
  return { due, savings, failed };
}
