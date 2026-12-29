import { getSupabaseAdmin } from "@/lib/supabase";
import { isCategory, MAX_DETAIL, type CategoryId } from "@/lib/categories";

/** A request that was refused, with a reason the user can read. */
export class TrackingError extends Error {}

export const NOT_SET_UP = "Tracking is not set up yet.";

/** The table is from migration 017, which may not have been run. */
export const missingTable = (error: { code?: string } | null) => Boolean(error && ["42P01", "PGRST205"].includes(error.code ?? ""));

/** Every category this user has chosen, by payment id. Null before the migration has run. */
export async function categoriesOf(userId: string): Promise<Map<string, CategoryId> | null> {
  const { data, error } = await getSupabaseAdmin().from("payment_categories").select("ref, category").eq("user_id", userId);
  if (missingTable(error)) return null;
  if (error) throw new Error(error.message);
  return new Map((data ?? []).map((r: { ref: string; category: CategoryId }) => [r.ref, r.category]));
}

/** What the user typed for payments marked "Other". Empty before migration 032. */
export async function detailsOf(userId: string): Promise<Map<string, string>> {
  const { data, error } = await getSupabaseAdmin().from("payment_categories").select("ref, detail").eq("user_id", userId).eq("category", "other");
  if (error) return new Map();
  return new Map((data ?? []).flatMap((r: { ref: string; detail: string | null }) => (r.detail ? [[r.ref, r.detail] as [string, string]] : [])));
}

/** Says what one of the user's own payments or cash outs was for. A null category takes it back. */
export async function setCategory(userId: string, ref: unknown, category: unknown, detail?: unknown): Promise<void> {
  if (category !== null && !isCategory(category)) throw new TrackingError("Pick a category from the list");
  const admin = getSupabaseAdmin();
  const id = String(ref ?? "");
  const [payment, payout] = await Promise.all([
    admin.from("payments").select("from_user_id, to_user_id").eq("id", id).maybeSingle(),
    admin.from("offramp_payouts").select("user_id").eq("id", id).maybeSingle(),
  ]);
  const paid = payment.data?.from_user_id === userId;
  if (!paid && payout.data?.user_id !== userId) throw new TrackingError("Payment not found");

  const removed = await admin.from("payment_categories").delete().eq("user_id", userId).eq("ref", id);
  if (missingTable(removed.error)) throw new TrackingError(NOT_SET_UP);
  if (removed.error) throw new Error(removed.error.message);
  if (category === null) return;
  const row = { user_id: userId, ref: id, category, to_user_id: paid ? payment.data!.to_user_id : null, updated_at: new Date().toISOString() };
  const said = category === "other" && typeof detail === "string" ? detail.trim().replace(/\s+/g, " ").slice(0, MAX_DETAIL) : "";
  let { error } = await admin.from("payment_categories").insert({ ...row, ...(said ? { detail: said } : {}) });
  // Before migration 032 there is nowhere to keep the words; the category still saves.
  if (said && (error?.code === "PGRST204" || error?.code === "42703")) ({ error } = await admin.from("payment_categories").insert(row));
  if (error) throw new Error(error.message);
}

export interface Suggestion {
  category: CategoryId;
  /** Why it was suggested, to show beside it. */
  because: string;
}

export interface Suggestions {
  available: boolean;
  /** From your own last choice, or what the seller says they sell. Stronger than a guess from the note. */
  suggestion: Suggestion | null;
  /** From what other payers chose, for sellers who did not say. Weaker than the note. */
  others?: Suggestion | null;
  /** Set when the person has told Coven they sell something. */
  business?: { name: string; category: CategoryId | null } | null;
}

/** How many different payers must have chosen, and the share that must agree, before it is suggested. */
const ENOUGH_PAYERS = 5;
const AGREEMENT = 0.6;

/** The category most payers gave this seller, counting each payer once. */
async function crowdChoice(recipientId: string, userId: string): Promise<CategoryId | null> {
  const { data, error } = await getSupabaseAdmin()
    .from("payment_categories")
    .select("user_id, category, updated_at")
    .eq("to_user_id", recipientId)
    .order("updated_at", { ascending: false })
    .limit(1000);
  if (error) throw new Error(error.message);
  const latest = new Map<string, CategoryId>();
  for (const r of [...(data ?? [])].sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))) {
    if (r.user_id !== userId && !latest.has(r.user_id)) latest.set(r.user_id, r.category);
  }
  if (latest.size < ENOUGH_PAYERS) return null;
  const votes = new Map<CategoryId, number>();
  for (const category of latest.values()) votes.set(category, (votes.get(category) ?? 0) + 1);
  const [top, count] = [...votes].sort((a, b) => b[1] - a[1])[0];
  return count / latest.size >= AGREEMENT ? top : null;
}

/** What a payment to `username` is likely for. */
export async function suggestFor(userId: string, username: string): Promise<Suggestions> {
  const admin = getSupabaseAdmin();
  const { data: recipient } = await admin.from("users").select("id").eq("username", username.replace(/^@/, "").toLowerCase()).maybeSingle();
  if (!recipient) return { available: true, suggestion: null };

  const { data, error } = await admin
    .from("payment_categories")
    .select("category, updated_at")
    .eq("user_id", userId)
    .eq("to_user_id", recipient.id)
    .order("updated_at", { ascending: false })
    .limit(20);
  if (missingTable(error)) return { available: false, suggestion: null };
  if (error) throw new Error(error.message);
  const last = [...(data ?? [])].sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))[0];

  const seller = await admin.from("business_profiles").select("business_name, category").eq("user_id", recipient.id);
  if (seller.error && !missingTable(seller.error)) throw new Error(seller.error.message);
  const row = seller.data?.[0];
  const business = row ? { name: row.business_name as string, category: (row.category as CategoryId | null) ?? null } : null;

  if (last) return { available: true, business, suggestion: { category: last.category, because: "what you chose last time" } };
  if (business?.category) return { available: true, business, suggestion: { category: business.category, because: "what they sell" } };
  // Only sellers: a private person must not end up labelled by what others paid them for.
  const crowd = business ? await crowdChoice(recipient.id, userId) : null;
  return { available: true, business, suggestion: null, others: crowd && { category: crowd, because: "what other people chose for them" } };
}
