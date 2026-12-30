/** Invoices. Only the two people on one can see it, and only a verified transfer marks it paid. */
import { getSupabaseAdmin } from "@/lib/supabase";
import { recordActivity } from "@/lib/server/activity";
import { missingTable, TrackingError } from "@/lib/server/categories";
import { hasBlocked, knownPeople, safetyFor } from "@/lib/server/safety";
import { getMarketRate } from "@/lib/server/fx";
import { getCurrency } from "@/lib/currency";
import { cleanItems, MAX_INVOICE_NOTE, QUOTE_REUSE_MS, toUsdc, totalOf, type Invoice, type InvoiceItem, type InvoiceStatus } from "@/lib/invoices";

/** Someone who does not know you can be sent this many of your invoices before answering. */
const MOST_UNANSWERED = 1;
const MOST_A_DAY = 50;
const DAY = 86_400_000;

export interface InvoiceRow {
  id: string;
  from_user_id: string;
  to_user_id: string;
  items: InvoiceItem[];
  total_usdc: number | string;
  note: string | null;
  due_date: string | null;
  status: InvoiceStatus;
  payment_id: string | null;
  decline_reason: string | null;
  created_at: string;
  /** These four are absent until migration 033 is run. */
  currency?: string | null;
  local_total?: number | string | null;
  quoted_usdc?: number | string | null;
  quoted_at?: string | null;
}

const notReady = () => new TrackingError("Invoices are not switched on yet");

/** Money is moved at this rate, so an old or fixed one will not do. */
async function liveRate(currency: string): Promise<number> {
  const market = await getMarketRate(currency).catch(() => null);
  if (!market || market.stale || market.source === "fallback") throw new TrackingError("We can't get today's exchange rate. Try again shortly.");
  return market.rate;
}

async function rowOf(id: string, userId: string): Promise<InvoiceRow> {
  const { data, error } = await getSupabaseAdmin().from("invoices").select("*").eq("id", id).maybeSingle();
  if (missingTable(error)) throw notReady();
  const row = data as InvoiceRow | null;
  // Someone else's invoice looks the same as one that does not exist.
  if (!row || (row.from_user_id !== userId && row.to_user_id !== userId)) throw new TrackingError("Invoice not found");
  return row;
}

async function present(userId: string, rows: InvoiceRow[]): Promise<Invoice[]> {
  if (rows.length === 0) return [];
  const admin = getSupabaseAdmin();
  const ids = [...new Set(rows.flatMap((r) => [r.from_user_id, r.to_user_id]))];
  const sellers = [...new Set(rows.map((r) => r.from_user_id))];
  const [people, businesses, safety] = await Promise.all([
    admin.from("users").select("id, username").in("id", ids),
    admin.from("business_profiles").select("user_id, name").in("user_id", sellers),
    safetyFor(userId, rows.filter((r) => r.to_user_id === userId && r.status === "open").map((r) => r.from_user_id)),
  ]);
  const name = new Map((people.data ?? []).map((u) => [u.id as string, u.username as string]));
  const business = new Map((businesses.data ?? []).map((b) => [b.user_id as string, b.name as string]));
  return rows.map((r) => {
    const mine = r.from_user_id === userId;
    return {
      id: r.id,
      mine,
      with: name.get(mine ? r.to_user_id : r.from_user_id) ?? "someone",
      business: business.get(r.from_user_id) ?? null,
      items: r.items,
      total: Number(r.total_usdc),
      currency: r.currency ?? null,
      localTotal: r.local_total == null ? null : Number(r.local_total),
      note: r.note,
      dueDate: r.due_date,
      status: r.status,
      declineReason: r.decline_reason,
      createdAt: r.created_at,
      ...(mine ? {} : safety.get(r.from_user_id)),
    };
  });
}

/** Everything you sent or were sent, newest first. */
export async function listInvoices(userId: string): Promise<{ available: boolean; invoices: Invoice[] }> {
  const admin = getSupabaseAdmin();
  const read = (column: "from_user_id" | "to_user_id") => admin.from("invoices").select("*").eq(column, userId).order("created_at", { ascending: false }).limit(100);
  const [sent, got] = await Promise.all([read("from_user_id"), read("to_user_id")]);
  if (missingTable(sent.error) || missingTable(got.error)) return { available: false, invoices: [] };
  if (sent.error || got.error) throw new Error((sent.error ?? got.error)!.message);
  const rows = [...((sent.data ?? []) as InvoiceRow[]), ...((got.data ?? []) as InvoiceRow[])].sort((a, b) => b.created_at.localeCompare(a.created_at));
  return { available: true, invoices: await present(userId, rows) };
}

export async function getInvoice(userId: string, id: string): Promise<Invoice> {
  return (await present(userId, [await rowOf(id, userId)]))[0];
}

export async function createInvoice(userId: string, input: { toUsername?: unknown; items?: unknown; note?: unknown; dueDate?: unknown; currency?: unknown }): Promise<string> {
  const admin = getSupabaseAdmin();
  // Dollars are what USDC already is.
  const asked = String(input.currency ?? "").toUpperCase();
  const currency = asked && asked !== "USD" && asked !== "USDC" ? getCurrency(asked)?.code : null;
  if (currency === undefined) throw new TrackingError("Choose a currency from the list");
  const lines = cleanItems(input.items, currency !== null);
  if ("error" in lines) throw new TrackingError(lines.error);
  const username = String(input.toUsername ?? "").replace(/^@/, "").trim().toLowerCase();
  if (!username) throw new TrackingError("Choose who it is for");
  const { data: to } = await admin.from("users").select("id").eq("username", username).maybeSingle();
  if (!to) throw new TrackingError("User not found");
  if (to.id === userId) throw new TrackingError("You can't invoice yourself");
  if (await hasBlocked(to.id, userId)) throw new TrackingError("You can't send this person an invoice");

  const due = input.dueDate ? String(input.dueDate) : null;
  if (due && (!/^\d{4}-\d{2}-\d{2}$/.test(due) || Number.isNaN(Date.parse(due)))) throw new TrackingError("Choose a real due date");
  const note = String(input.note ?? "").trim().slice(0, MAX_INVOICE_NOTE) || null;

  const { data: recent, error: recentError } = await admin
    .from("invoices")
    .select("to_user_id, status")
    .eq("from_user_id", userId)
    .gt("created_at", new Date(Date.now() - DAY).toISOString());
  if (missingTable(recentError)) throw notReady();
  if ((recent ?? []).length >= MOST_A_DAY) throw new TrackingError("That is a lot of invoices for one day. Try again tomorrow.");
  if (!(await knownPeople(to.id, [userId])).size) {
    const waiting = (recent ?? []).filter((r) => r.to_user_id === to.id && r.status === "open").length;
    if (waiting >= MOST_UNANSWERED) throw new TrackingError("You already have an invoice waiting with them");
  }

  const priced = totalOf(lines.items);
  const total = currency ? toUsdc(priced, await liveRate(currency)) : priced;
  const local = currency ? { currency, local_total: priced } : {};
  const { data, error } = await admin
    .from("invoices")
    .insert({ from_user_id: userId, to_user_id: to.id, items: lines.items, total_usdc: total, ...local, note, due_date: due, status: "open", created_at: new Date().toISOString() })
    .select()
    .single();
  // The columns for a local price come with migration 033.
  if (error && currency && ["PGRST204", "42703"].includes(error.code)) throw new TrackingError("Local currency invoices are not switched on yet");
  if (error) throw missingTable(error) ? notReady() : new Error(error.message);
  await recordActivity([{ user_id: to.id, type: "invoice_received", reference_id: data.id, actor_id: userId, amount_usdc: total, note }]);
  return data.id as string;
}

/** Changes an invoice that is still open. False when something else got there first. */
async function close(id: string, values: Partial<InvoiceRow>): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin().from("invoices").update(values).eq("id", id).eq("status", "open").select("id");
  if (error) throw new Error(error.message);
  return Boolean(data?.length);
}

export async function cancelInvoice(userId: string, id: string): Promise<void> {
  const row = await rowOf(id, userId);
  if (row.from_user_id !== userId) throw new TrackingError("Only the sender can cancel it");
  if (!(await close(id, { status: "cancelled" }))) throw new TrackingError("It is no longer open");
}

export async function declineInvoice(userId: string, id: string, reason: unknown): Promise<void> {
  const row = await rowOf(id, userId);
  if (row.to_user_id !== userId) throw new TrackingError("Only the person it was sent to can decline it");
  const why = String(reason ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_INVOICE_NOTE) || null;
  if (!(await close(id, { status: "declined", decline_reason: why }))) throw new TrackingError("It is no longer open");
  await recordActivity([{ user_id: row.from_user_id, type: "invoice_declined", reference_id: id, actor_id: userId, amount_usdc: Number(row.total_usdc), note: why }]);
}

/** The invoice this person may pay now, with where the money goes. */
export async function payableInvoice(userId: string, id: string) {
  const row = await rowOf(id, userId);
  if (row.to_user_id !== userId) throw new TrackingError("This invoice is not addressed to you");
  if (row.status !== "open") throw new TrackingError(`This invoice is ${row.status}`);
  const { data: seller } = await getSupabaseAdmin().from("users").select("id, wallet_address").eq("id", row.from_user_id).maybeSingle();
  if (!seller?.wallet_address) throw new TrackingError("The sender has no wallet");
  // For a local price, only an amount that was worked out and shown to the payer can be sent.
  const amount = row.currency ? Number(row.quoted_usdc ?? 0) : Number(row.total_usdc);
  return { row, amount, seller: seller as { id: string; wallet_address: string } };
}

/** The USDC this invoice costs the payer now, held so that what they see is what they send. */
export async function quoteInvoice(userId: string, id: string): Promise<{ amount: number }> {
  const { row, amount } = await payableInvoice(userId, id);
  if (!row.currency) return { amount };
  if (amount > 0 && row.quoted_at && Date.now() - Date.parse(row.quoted_at) < QUOTE_REUSE_MS) return { amount };
  const fresh = toUsdc(Number(row.local_total), await liveRate(row.currency));
  if (!(await close(id, { quoted_usdc: fresh, quoted_at: new Date().toISOString(), total_usdc: fresh }))) throw new TrackingError("It is no longer open");
  return { amount: fresh };
}

/** Both sides stop seeing open invoices between these two once one blocks the other. */
export async function declineAllFrom(userId: string, otherId: string): Promise<void> {
  const { error } = await getSupabaseAdmin().from("invoices").update({ status: "declined" }).eq("to_user_id", userId).eq("from_user_id", otherId).eq("status", "open");
  if (error && !missingTable(error)) throw new Error(error.message);
}
