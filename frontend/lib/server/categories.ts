import { getSupabaseAdmin } from "@/lib/supabase";
import { isCategory, type CategoryId } from "@/lib/categories";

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

/** Says what one of the user's own payments or cash outs was for. A null category takes it back. */
export async function setCategory(userId: string, ref: unknown, category: unknown): Promise<void> {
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
  const { error } = await admin.from("payment_categories").insert({
    user_id: userId,
    ref: id,
    category,
    to_user_id: paid ? payment.data!.to_user_id : null,
    updated_at: new Date().toISOString(),
  });
  if (error) throw new Error(error.message);
}

export interface Suggestion {
  category: CategoryId;
  /** Why it was suggested, to show beside it. */
  because: string;
}

/** What a payment to `username` is likely for. */
export async function suggestFor(userId: string, username: string): Promise<{ available: boolean; suggestion: Suggestion | null }> {
  const admin = getSupabaseAdmin();
  const { data: recipient } = await admin.from("users").select("id").eq("username", username.replace(/^@/, "").toLowerCase()).maybeSingle();
  const none = { available: true, suggestion: null };
  if (!recipient) return none;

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
  if (last) return { available: true, suggestion: { category: last.category, because: "what you chose last time" } };
  return none;
}
