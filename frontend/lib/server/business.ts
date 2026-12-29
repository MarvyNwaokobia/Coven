import { getSupabaseAdmin } from "@/lib/supabase";
import { isCategory, type CategoryId } from "@/lib/categories";
import { missingTable, NOT_SET_UP, TrackingError } from "@/lib/server/categories";

export interface Business {
  name: string;
  /** What they sell; null leaves it to what customers choose. */
  category: CategoryId | null;
}

export interface Sale {
  id: string;
  at: string;
  amount: number;
  from: string;
  note: string | null;
}

export async function businessOf(userId: string): Promise<{ available: boolean; business: Business | null }> {
  const { data, error } = await getSupabaseAdmin().from("business_profiles").select("business_name, category").eq("user_id", userId);
  if (missingTable(error)) return { available: false, business: null };
  if (error) throw new Error(error.message);
  const row = data?.[0];
  return { available: true, business: row ? { name: row.business_name, category: row.category ?? null } : null };
}

/** Turns the business profile on or changes it; a null name turns it off. */
export async function saveBusiness(userId: string, name: unknown, category: unknown) {
  const admin = getSupabaseAdmin();
  const clean = name === null ? null : String(name ?? "").trim().slice(0, 50);
  if (clean === "") throw new TrackingError("What is your business called?");
  if (category !== null && category !== undefined && !isCategory(category)) throw new TrackingError("Pick a category from the list");

  const removed = await admin.from("business_profiles").delete().eq("user_id", userId);
  if (missingTable(removed.error)) throw new TrackingError(NOT_SET_UP);
  if (removed.error) throw new Error(removed.error.message);
  if (clean === null) return;
  const { error } = await admin
    .from("business_profiles")
    .insert({ user_id: userId, business_name: clean, category: category ?? null, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
}

/** Payments from other Coven users since `from`, the latest first. */
export async function salesSince(userId: string, from: string): Promise<Sale[]> {
  if (Number.isNaN(Date.parse(from))) throw new TrackingError("That is not a date");
  const { data, error } = await getSupabaseAdmin()
    .from("payments")
    .select("id, from_user_id, amount_usdc, note, created_at, from_user:users!payments_from_user_id_fkey(username)")
    .eq("to_user_id", userId)
    .eq("status", "completed")
    .gte("created_at", new Date(from).toISOString())
    .order("created_at", { ascending: false })
    .limit(1000);
  if (error) throw new Error(error.message);
  return (data ?? [])
    .filter((p) => p.from_user_id && p.from_user_id !== userId && Date.parse(p.created_at) >= Date.parse(from))
    .map((p) => ({
      id: p.id,
      at: p.created_at,
      amount: Number(p.amount_usdc),
      from: (p.from_user as unknown as { username: string } | null)?.username ?? "someone",
      note: p.note,
    }))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}
