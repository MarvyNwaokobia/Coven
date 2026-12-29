/** Every automatic plan in one place, with how far the balance goes, and the warning a day ahead. */
import { applySchedules, schedulePlans } from "@/lib/server/accounts";
import { autoSavePlans } from "@/lib/server/auto-save";
import { sendOnce } from "@/lib/server/alerts";
import { getSupabaseAdmin } from "@/lib/supabase";
import { missingTable } from "@/lib/server/categories";
import { forecast, type PlanView, type PlansAnswer } from "@/lib/plans";

type User = { id: string; circle_wallet_id?: string | null; wallet_address?: string | null };

export async function plansOf(user: User): Promise<PlansAnswer> {
  const [{ pools, plans }, saves] = await Promise.all([
    schedulePlans(user),
    autoSavePlans(user).catch((e): Omit<PlanView, "covered">[] => {
      console.error("Could not read auto-save:", e);
      return [];
    }),
  ]);
  const all = [...plans, ...saves];
  const covered = forecast(pools, all);
  return { pools, plans: all.map((p) => ({ ...p, covered: covered.get(p.key) ?? 0 })) };
}

const DAY = 86_400_000;

/**
 * Says, up to a day before, that a turn will not be covered. Turns due sooner on the same money are
 * counted first. Returns how many warnings went out.
 */
export async function warnShort(user: User): Promise<number> {
  const { pools, plans } = await plansOf(user);
  const left = { ...pools };
  const coming = plans.filter((p) => !p.paused).sort((a, b) => a.next - b.next);
  let sent = 0;
  for (const p of coming) {
    if (p.next - Date.now() > Math.min(DAY, p.step)) continue;
    const short = p.amount - (left[p.from] ?? 0);
    if (short <= 0.000001) {
      left[p.from] -= p.amount;
      if (p.to) left[p.to] = (left[p.to] ?? 0) + p.amount;
      continue;
    }
    // A turn already being waited on has had its own message.
    if (p.waiting || p.next <= Date.now()) continue;
    // Rounded to the minute: the time of an auto-save turn is worked out each time.
    const key = `soon:${user.id}:${p.key}:${Math.round(p.next / 60_000)}`;
    sent += await sendOnce([{ key, userId: user.id, type: "auto_short_soon", name: p.name, amount: Math.ceil(short * 100) / 100 }]);
  }
  return sent;
}

/** The daily run's warnings, for everyone with a plan. One failure does not stop the rest. */
export async function warnEveryone(): Promise<{ warned: number; failed: number }> {
  const admin = getSupabaseAdmin();
  const ids = new Set<string>();
  for (const table of ["account_schedules", "auto_saves"]) {
    const { data, error } = await admin.from(table).select("user_id");
    if (error && !missingTable(error)) throw new Error(error.message);
    for (const row of data ?? []) ids.add(row.user_id as string);
  }
  const { data: users } = ids.size ? await admin.from("users").select("id, circle_wallet_id, wallet_address").in("id", [...ids]) : { data: [] };
  let warned = 0;
  let failed = 0;
  for (const user of users ?? []) {
    try {
      warned += await warnShort(user);
    } catch (e) {
      failed++;
      console.error("[warn-failed]", user.id, e);
    }
  }
  return { warned, failed };
}
