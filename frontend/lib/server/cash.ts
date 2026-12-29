/** Cash spending the user writes down. It moves no money and is only ever theirs. */
import { getSupabaseAdmin } from "@/lib/supabase";
import { getCurrency } from "@/lib/currency";
import { isCategory } from "@/lib/categories";
import { getMarketRate } from "@/lib/server/fx";
import { missingTable, TrackingError } from "@/lib/server/categories";
import type { SpendingItem } from "@/lib/tracking-types";

const NOT_SET_UP = "Cash logging is not set up yet.";

interface Row {
  id: string;
  amount: number | string;
  currency: string;
  amount_usdc: number | string;
  category: string | null;
  note: string | null;
  spent_at: string;
}

/** Cash written down between two moments, as spending. Null before migration 018. */
export async function cashSpending(userId: string, range: { from?: string; to?: string }): Promise<SpendingItem[] | null> {
  let query = getSupabaseAdmin().from("cash_expenses").select("id, amount, currency, amount_usdc, category, note, spent_at").eq("user_id", userId);
  if (range.from) query = query.gte("spent_at", range.from);
  if (range.to) query = query.lte("spent_at", range.to);
  const { data, error } = await query.order("spent_at", { ascending: false }).limit(5000);
  if (missingTable(error)) return null;
  if (error) throw new Error(error.message);
  return ((data ?? []) as Row[]).map((r) => ({
    ref: r.id,
    at: r.spent_at,
    title: r.note || "Cash",
    amount: Number(r.amount_usdc),
    category: r.category ?? "none",
    account: "Cash",
    canSort: false,
    cash: { amount: Number(r.amount), currency: r.currency, note: r.note ?? "" },
  }));
}

async function fields(body: Record<string, unknown>) {
  const amount = Math.round(Number(body.amount) * 100) / 100;
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1e12) throw new TrackingError("Enter how much you spent");
  const currency = getCurrency(String(body.currency ?? ""))?.code;
  if (!currency) throw new TrackingError("Pick a currency from the list");
  const category = body.category ?? null;
  if (category !== null && !isCategory(category)) throw new TrackingError("Pick a category from the list");
  const note = String(body.note ?? "").trim().slice(0, 60) || null;
  const at = body.at ? Date.parse(String(body.at)) : Date.now();
  // A day ahead allows for clocks and time zones.
  if (Number.isNaN(at) || at > Date.now() + 86_400_000 || at < Date.parse("2020-01-01")) throw new TrackingError("Pick the day you spent it");
  return { amount, currency, category, note, spent_at: new Date(at).toISOString() };
}

async function inDollars(amount: number, currency: string): Promise<number> {
  const market = await getMarketRate(currency).catch(() => null);
  if (!market) throw new TrackingError(`There is no exchange rate for ${currency} right now. Try US Dollar.`);
  const usdc = Math.round((amount / market.rate) * 1e6) / 1e6;
  if (usdc <= 0) throw new TrackingError("That is too small to count");
  return usdc;
}

const refuse = (error: { code?: string; message?: string } | null) => {
  if (missingTable(error)) throw new TrackingError(NOT_SET_UP);
  if (error) throw new Error(error.message);
};

export async function addCash(userId: string, body: Record<string, unknown>): Promise<void> {
  const row = await fields(body);
  const { error } = await getSupabaseAdmin()
    .from("cash_expenses")
    .insert({ user_id: userId, ...row, amount_usdc: await inDollars(row.amount, row.currency) });
  refuse(error);
}

export async function updateCash(userId: string, body: Record<string, unknown>): Promise<void> {
  const admin = getSupabaseAdmin();
  const id = String(body.id ?? "");
  const found = await admin.from("cash_expenses").select("amount, currency, amount_usdc").eq("user_id", userId).eq("id", id).maybeSingle();
  refuse(found.error);
  if (!found.data) throw new TrackingError("That entry was not found");
  const row = await fields(body);
  // Changing only the category or note must not re-price it at today's rate.
  const same = Number(found.data.amount) === row.amount && found.data.currency === row.currency;
  const amount_usdc = same ? Number(found.data.amount_usdc) : await inDollars(row.amount, row.currency);
  refuse((await admin.from("cash_expenses").update({ ...row, amount_usdc }).eq("user_id", userId).eq("id", id)).error);
}

export async function removeCash(userId: string, id: string): Promise<void> {
  refuse((await getSupabaseAdmin().from("cash_expenses").delete().eq("user_id", userId).eq("id", id)).error);
}
