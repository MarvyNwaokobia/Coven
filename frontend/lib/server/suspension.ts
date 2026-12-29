/** Suspending an account: it stops asking others for money, and keeps its own. */
import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { missingTable, TrackingError } from "@/lib/server/categories";
import { SUSPENDED_MESSAGE } from "@/lib/suspension";
import { teamIds } from "@/lib/server/admin";

/** The refusal to send back when a suspended person tries to ask others for something, or null. */
export const refuseSuspended = (user: { suspended_at?: string | null }) =>
  user.suspended_at ? NextResponse.json({ error: SUSPENDED_MESSAGE }, { status: 403 }) : null;

export async function isSuspended(userId: string): Promise<boolean> {
  const { data } = await getSupabaseAdmin().from("users").select("*").eq("id", userId).maybeSingle();
  return Boolean(data?.suspended_at);
}

/** Suspends or restores an account. Suspending also withdraws what they are still asking for. */
export async function setSuspended(userId: string, suspended: boolean): Promise<void> {
  const admin = getSupabaseAdmin();
  if (suspended && (await teamIds()).includes(userId)) throw new TrackingError("A team account cannot be suspended");

  const { error } = await admin.from("users").update({ suspended_at: suspended ? new Date().toISOString() : null }).eq("id", userId);
  // 42703 and PGRST204: the column is not there yet.
  if (error?.code === "42703" || error?.code === "PGRST204") throw new TrackingError("Run 025_suspension.sql in Supabase first");
  if (error) throw new Error(error.message);
  if (!suspended) return;

  const { error: asks } = await admin.from("payment_requests").update({ status: "cancelled" }).eq("from_user_id", userId).eq("status", "pending");
  if (asks) throw new Error(asks.message);
  const { error: bills } = await admin.from("invoices").update({ status: "cancelled" }).eq("from_user_id", userId).eq("status", "open");
  if (bills && !missingTable(bills)) throw new Error(bills.message);
  const { error: invites } = await admin.from("circle_invites").delete().eq("invited_by", userId);
  if (invites && !missingTable(invites)) throw new Error(invites.message);
}
