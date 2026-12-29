import { getSupabaseAdmin } from "@/lib/supabase";
import { categoryLabel } from "@/lib/categories";
import { counts, loadStatement, summarize, type Range } from "@/lib/server/statement";
import { categoriesOf } from "@/lib/server/categories";
import { budgetsFor } from "@/lib/server/budgets";
import type { StatementRow } from "@/lib/statement-types";
import type { Group, Month, SpendingItem } from "@/lib/tracking-types";

const micro = (n: number) => Math.round(n * 1e6);
const usdc = (n: number) => n / 1e6;

/** What an account paid towards a payment, and its name. */
export type PaidFrom = Map<string, { account: string; amount: number }>;

/**
 * The money that left you in `rows`, as History counts it: moving your own money to or from savings
 * is not spending, though a penalty for opening a lock early is.
 */
export function spendingOf(rows: StatementRow[], categories: Map<string, string>, paidFrom: PaidFrom): SpendingItem[] {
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
    const taken = Math.min(micro(paidFrom.get(s.ref)?.amount ?? 0), micro(s.amount));
    add(accounts, s.account, taken);
    add(accounts, "Main", micro(s.amount) - taken);
  }
  return { byCategory: biggestFirst(categories, categoryLabel), byAccount: biggestFirst(accounts, (name) => name) };
}

/** Which account each payment came out of. Empty on a database without accounts. */
async function accountSpends(userId: string): Promise<PaidFrom> {
  const admin = getSupabaseAdmin();
  const [accounts, entries] = await Promise.all([
    admin.from("accounts").select("id, name").eq("user_id", userId),
    admin.from("account_entries").select("account_id, payment_id, amount_usdc").eq("user_id", userId).eq("type", "spend"),
  ]);
  const names = new Map((accounts.data ?? []).map((a: { id: string; name: string }) => [a.id, a.name]));
  return new Map(
    (entries.data ?? [])
      .filter((e: { payment_id: string | null; account_id: string }) => e.payment_id && names.has(e.account_id))
      .map((e: { payment_id: string; account_id: string; amount_usdc: number | string }) => [
        e.payment_id,
        { account: names.get(e.account_id)!, amount: Math.abs(Number(e.amount_usdc)) },
      ])
  );
}

export async function monthOf(userId: string, range: Range, month?: string | null): Promise<Month> {
  const [{ rows }, categories, paidFrom] = await Promise.all([loadStatement(userId, range), categoriesOf(userId), accountSpends(userId)]);
  const spending = spendingOf(rows, categories ?? new Map(), paidFrom);
  const { moneyIn, moneyOut } = summarize(rows);
  const groups = groupSpending(spending, paidFrom);
  const budgets = month ? await budgetsFor(userId, month, new Map(groups.byCategory.map((g) => [g.id, g.amount]))) : [];
  return { available: categories !== null, moneyIn, moneyOut, spending, budgets, ...groups };
}
