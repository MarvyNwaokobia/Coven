/** An invoice: a priced bill one person sends another, who pays or declines it in Coven. */

import type { Warning } from "@/lib/safety";

export const MAX_ITEMS = 20;
export const MAX_ITEM_NAME = 60;
export const MAX_INVOICE_NOTE = 140;
/** A held USDC amount is shown again, unchanged, for this long, and can be paid for a little longer. */
export const QUOTE_REUSE_MS = 8 * 60_000;
export const QUOTE_VALID_MS = 10 * 60_000;

export interface InvoiceItem {
  name: string;
  qty: number;
  price: number;
}

export type InvoiceStatus = "open" | "paid" | "declined" | "cancelled";

export interface Invoice {
  id: string;
  /** True when you sent it. */
  mine: boolean;
  /** The other person's username. */
  with: string;
  /** The seller's business name, if they have one. */
  business: string | null;
  items: InvoiceItem[];
  total: number;
  /** Set when the invoice is priced in a local currency. Item prices are then in it, and total is the USDC equivalent. */
  currency: string | null;
  localTotal: number | null;
  note: string | null;
  /** YYYY-MM-DD */
  dueDate: string | null;
  status: InvoiceStatus;
  declineReason: string | null;
  createdAt: string;
  /** For the person asked to pay: whether they know the seller, and reasons to stop and think. */
  known?: boolean;
  warnings?: Warning[];
}

/** In whole millionths, so sums stay exact. */
export const totalOf = (items: InvoiceItem[]) => items.reduce((sum, i) => sum + Math.round(i.price * 1e6) * i.qty, 0) / 1e6;

/** The USDC to send for a local price, rounded up to the cent so the seller is not left short. */
export const toUsdc = (local: number, rate: number) => Math.ceil((local / rate) * 100 - 1e-6) / 100;

/** The lines as they will be kept, or why they cannot be. A local currency price is in whole cents and can be far larger. */
export function cleanItems(input: unknown, local = false): { items: InvoiceItem[] } | { error: string } {
  const places = local ? 100 : 1e6;
  const most = local ? 1_000_000_000 : 1_000_000;
  if (!Array.isArray(input) || input.length === 0) return { error: "Add at least one item" };
  if (input.length > MAX_ITEMS) return { error: `An invoice can have up to ${MAX_ITEMS} items` };
  const items: InvoiceItem[] = [];
  for (const line of input) {
    const name = String(line?.name ?? "").replace(/\s+/g, " ").trim();
    const qty = Number(line?.qty ?? 1);
    const price = Math.round(Number(line?.price) * places) / places;
    if (!name || name.length > MAX_ITEM_NAME) return { error: `Name each item, in up to ${MAX_ITEM_NAME} characters` };
    if (!Number.isInteger(qty) || qty < 1 || qty > 10_000) return { error: `How many of “${name}”? Use a whole number` };
    if (!Number.isFinite(price) || price <= 0 || price > most) return { error: `Give “${name}” a price above zero` };
    items.push({ name, qty, price });
  }
  return { items };
}

export const isOverdue = (i: Pick<Invoice, "status" | "dueDate">, today: string) => i.status === "open" && Boolean(i.dueDate) && i.dueDate! < today;
