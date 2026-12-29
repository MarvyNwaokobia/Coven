import { getSupabaseAdmin } from "@/lib/supabase";
import { isCategory, OVERALL } from "@/lib/categories";
import { missingTable, NOT_SET_UP, TrackingError } from "@/lib/server/categories";
import type { Budget } from "@/lib/budgets";

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const MOST = 1_000_000_000;

function amountOf(value: unknown): number {
  const n = Math.round(Number(value) * 1e6) / 1e6;
  if (!(n > 0 && n <= MOST)) throw new TrackingError("Enter an amount above zero");
  return n;
}

function categoryOf(value: unknown): string {
  if (value !== OVERALL && !isCategory(value)) throw new TrackingError("Pick a category from the list");
  return value as string;
}

function fail(error: { code?: string; message: string } | null) {
  if (missingTable(error)) throw new TrackingError(NOT_SET_UP);
  if (error) throw new Error(error.message);
}

/** Each limit, with what was added to it and spent against it in `month`; the overall one comes first. */
export async function budgetsFor(userId: string, month: string, spent: Map<string, number>): Promise<Budget[]> {
  if (!MONTH.test(month)) throw new TrackingError("That is not a month");
  const admin = getSupabaseAdmin();
  const [limits, extras] = await Promise.all([
    admin.from("budgets").select("category, limit_usdc").eq("user_id", userId),
    admin.from("budget_extras").select("category, amount_usdc").eq("user_id", userId).eq("month", month),
  ]);
  if (missingTable(limits.error) || missingTable(extras.error)) return [];
  fail(limits.error);
  fail(extras.error);
  const added = new Map((extras.data ?? []).map((e: { category: string; amount_usdc: number | string }) => [e.category, Number(e.amount_usdc)]));
  const everything = [...spent.values()].reduce((sum, n) => sum + Math.round(n * 1e6), 0) / 1e6;
  const rows = [...(limits.data ?? [])].sort((a: { category: string }, b: { category: string }) => Number(b.category === OVERALL) - Number(a.category === OVERALL));
  return rows.map((l: { category: string; limit_usdc: number | string }) => ({
    category: l.category,
    limit: Number(l.limit_usdc),
    extra: added.get(l.category) ?? 0,
    spent: l.category === OVERALL ? everything : (spent.get(l.category) ?? 0),
  }));
}

/** Sets a category's monthly limit; null removes it. */
export async function setLimit(userId: string, category: unknown, limit: unknown) {
  const id = categoryOf(category);
  const amount = limit === null ? null : amountOf(limit);
  const admin = getSupabaseAdmin();
  fail((await admin.from("budgets").delete().eq("user_id", userId).eq("category", id)).error);
  if (amount === null) return;
  fail((await admin.from("budgets").insert({ user_id: userId, category: id, limit_usdc: amount, updated_at: new Date().toISOString() })).error);
}

/** Adds room to one category for one month, on top of anything already added. */
export async function addExtra(userId: string, category: unknown, month: unknown, amount: unknown) {
  const id = categoryOf(category);
  const key = String(month ?? "");
  if (!MONTH.test(key)) throw new TrackingError("That is not a month");
  const more = amountOf(amount);
  const admin = getSupabaseAdmin();
  const { data, error } = await admin.from("budget_extras").select("amount_usdc").eq("user_id", userId).eq("category", id).eq("month", key);
  fail(error);
  const total = amountOf(Number(data?.[0]?.amount_usdc ?? 0) + more);
  fail((await admin.from("budget_extras").delete().eq("user_id", userId).eq("category", id).eq("month", key)).error);
  fail((await admin.from("budget_extras").insert({ user_id: userId, category: id, month: key, amount_usdc: total, updated_at: new Date().toISOString() })).error);
}
