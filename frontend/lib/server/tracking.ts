import { getSupabaseAdmin } from "@/lib/supabase";
import { categoryLabel } from "@/lib/categories";
import { counts, loadStatement, summarize, type Range } from "@/lib/server/statement";
import { categoriesOf, detailsOf } from "@/lib/server/categories";
import { budgetsFor } from "@/lib/server/budgets";
import { cashSpending } from "@/lib/server/cash";
import type { StatementRow } from "@/lib/statement-types";
import type { Group, Month, SpendingItem } from "@/lib/tracking-types";
import { dailyTotals, localDate, monthsEnding } from "@/lib/insights";

const micro = (n: number) => Math.round(n * 1e6);
const usdc = (n: number) => n / 1e6;

/** What an account paid towards a payment, and its name. */
export type PaidFrom = Map<string, { account: string; amount: number }>;

/**
 * The money that left you in `rows`, as History counts it: moving your own money to or from savings
 * is not spending, though a penalty for opening a lock early is.
 */
export function spendingOf(rows: StatementRow[], categories: Map<string, string>, paidFrom: PaidFrom, details = new Map<string, string>()): SpendingItem[] {
  return rows.filter(counts).flatMap((r) => {
    const savings = r.kind === "savings_in" || r.kind === "savings_out";
    const amount = savings ? r.fee : r.direction === "out" ? r.amount : 0;
    if (!amount) return [];
    return [
      {
        ref: r.id,
        at: r.at,
        title: savings ? "Early opening fee" : r.counterparty ? (r.kind === "goal_contribution" ? r.counterparty : `@${r.counterparty}`) : (r.note ?? "Cash out"),
        amount,
        category: savings ? "other" : (categories.get(r.id) ?? "none"),
        account: paidFrom.get(r.id)?.account ?? "Main",
        detail: categories.get(r.id) === "other" ? details.get(r.id) : undefined,
        canSort: ["sent", "split_pay", "circle_send", "cash_out"].includes(r.kind),
      },
    ];
  });
}

const biggestFirst = (totals: Map<string, number>, label: (id: string) => string): Group[] =>
  [...totals]
    .filter(([, amount]) => amount > 0)
    .map(([id, amount]) => ({ id, label: label(id), amount: usdc(amount) }))
    .sort((a, b) => b.amount - a.amount || a.label.localeCompare(b.label));

export function groupSpending(spending: SpendingItem[], paidFrom: PaidFrom) {
  const categories = new Map<string, number>();
  const accounts = new Map<string, number>();
  const add = (to: Map<string, number>, key: string, amount: number) => to.set(key, (to.get(key) ?? 0) + amount);
  for (const s of spending) {
    add(categories, s.category, micro(s.amount));
    // An account may hold less than the payment; the rest came out of Main.
    // Cash never touched the wallet, so no account paid it.
    const taken = s.cash ? micro(s.amount) : Math.min(micro(paidFrom.get(s.ref)?.amount ?? 0), micro(s.amount));
    add(accounts, s.account, taken);
    add(accounts, "Main", micro(s.amount) - taken);
  }
  return { byCategory: biggestFirst(categories, categoryLabel), byAccount: biggestFirst(accounts, (name) => name) };
}

/** Which account each payment came out of. Empty on a database without accounts. */
async function accountSpends(userId: string): Promise<{ paidFrom: PaidFrom; accounts: string[] }> {
  const admin = getSupabaseAdmin();
  const [accounts, entries] = await Promise.all([
    admin.from("accounts").select("id, name").eq("user_id", userId).order("created_at", { ascending: true }),
    admin.from("account_entries").select("account_id, payment_id, amount_usdc").eq("user_id", userId).eq("type", "spend"),
  ]);
  const names = new Map((accounts.data ?? []).map((a: { id: string; name: string }) => [a.id, a.name]));
  const paidFrom: PaidFrom = new Map(
    (entries.data ?? [])
      .filter((e: { payment_id: string | null; account_id: string }) => e.payment_id && names.has(e.account_id))
      .map((e: { payment_id: string; account_id: string; amount_usdc: number | string }) => [
        e.payment_id,
        { account: names.get(e.account_id)!, amount: Math.abs(Number(e.amount_usdc)) },
      ])
  );
  return { paidFrom, accounts: ["Main", ...names.values()] };
}

/**
 * One month: what came in, what went out and where. With a `month`, also its limits and the six
 * months leading to it; `offset` puts each payment on the user's own calendar.
 */
export async function monthOf(userId: string, range: Range, month?: string | null, offset = 0): Promise<Month> {
  const asked = month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : null;
  const months = asked ? monthsEnding(asked, 6) : [];
  const since = asked ? new Date(Date.parse(`${months[0]}-01T00:00:00Z`) + offset * 60_000).toISOString() : range.from;
  const [{ rows: all }, categories, { paidFrom, accounts }, cash, details] = await Promise.all([
    loadStatement(userId, { from: since, to: range.to }),
    categoriesOf(userId),
    accountSpends(userId),
    cashSpending(userId, { from: since, to: range.to }),
    detailsOf(userId),
  ]);
  const inMonth = (at: string) => !range.from || Date.parse(at) >= Date.parse(range.from);
  const rows = all.filter((r) => inMonth(r.at));
  const cashNow = (cash ?? []).filter((c) => inMonth(c.at));
  const spending = [...spendingOf(rows, categories ?? new Map(), paidFrom, details), ...cashNow].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const total = (items: { amount: number }[]) => usdc(items.reduce((sum, s) => sum + micro(s.amount), 0));
  const { moneyIn, moneyOut: walletOut } = summarize(rows);
  const moneyOut = usdc(micro(walletOut) + micro(total(cashNow)));
  const groups = groupSpending(spending, paidFrom);
  const budgets = asked ? await budgetsFor(userId, asked, new Map(groups.byCategory.map((g) => [g.id, g.amount]))) : [];
  const trend = months.map((m) => {
    const totals = summarize(all.filter((r) => localDate(r.at, offset).startsWith(m)));
    const inCash = total((cash ?? []).filter((c) => localDate(c.at, offset).startsWith(m)));
    return { month: m, in: totals.moneyIn, out: usdc(micro(totals.moneyOut) + micro(inCash)) };
  });
  const everything = asked ? [...spendingOf(all, new Map(), paidFrom), ...(cash ?? [])] : [];
  return {
    available: categories !== null,
    moneyIn,
    moneyOut,
    saved: usdc(rows.filter(counts).reduce((sum, r) => sum + (r.kind === "savings_in" ? micro(r.amount) : r.kind === "savings_out" ? -micro(r.amount) : 0), 0)),
    cash: total(cashNow),
    cashAvailable: cash !== null,
    spending,
    budgets,
    accounts,
    trend,
    daily: asked ? dailyTotals(everything, asked, offset) : [],
    dailyBefore: asked ? dailyTotals(everything, months[4], offset) : [],
    before: asked
      ? [...spendingOf(all, categories ?? new Map(), paidFrom), ...(cash ?? [])]
          .map((s) => ({ date: localDate(s.at, offset), category: s.category, amount: s.amount }))
          .filter((s) => s.date.startsWith(months[4]))
          .map((s) => ({ day: Number(s.date.slice(8)), category: s.category, amount: s.amount }))
      : [],
    ...groups,
  };
}
