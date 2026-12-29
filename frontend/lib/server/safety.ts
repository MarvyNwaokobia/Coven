/** Protection from unwanted money requests: who is new to you, and who you have blocked. */
import { getSupabaseAdmin } from "@/lib/supabase";
import { missingTable, TrackingError } from "@/lib/server/categories";

/** Of `ids`, those you have sent money to or received it from. */
export async function knownPeople(userId: string, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const admin = getSupabaseAdmin();
  const [sent, got] = await Promise.all([
    admin.from("payments").select("to_user_id").eq("from_user_id", userId).eq("status", "completed").in("to_user_id", ids),
    admin.from("payments").select("from_user_id").eq("to_user_id", userId).eq("status", "completed").in("from_user_id", ids),
  ]);
  return new Set([...(sent.data ?? []).map((p) => p.to_user_id as string), ...(got.data ?? []).map((p) => p.from_user_id as string)]);
}

export async function hasBlocked(userId: string, otherId: string): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin().from("blocks").select("blocked_id").eq("user_id", userId).eq("blocked_id", otherId);
  if (error && !missingTable(error)) throw new Error(error.message);
  return Boolean(data?.length);
}

/** Blocks whoever sent `requestId`, and declines all they are still asking. They are not told. */
export async function blockRequester(userId: string, requestId: unknown): Promise<void> {
  const admin = getSupabaseAdmin();
  const { data: request } = await admin.from("payment_requests").select("*").eq("id", String(requestId)).maybeSingle();
  if (!request || request.to_user_id !== userId) throw new TrackingError("Request not found");

  const { error } = await admin.from("blocks").insert({ user_id: userId, blocked_id: request.from_user_id });
  if (missingTable(error)) throw new TrackingError("Blocking is not switched on yet. You can still decline.");
  if (error && error.code !== "23505") throw new Error(error.message);

  const { error: declined } = await admin
    .from("payment_requests")
    .update({ status: "rejected" })
    .eq("to_user_id", userId)
    .eq("from_user_id", request.from_user_id)
    .eq("status", "pending");
  if (declined) throw new Error(declined.message);
}

export async function blockedList(userId: string): Promise<{ id: string; username: string }[]> {
  const admin = getSupabaseAdmin();
  const { data, error } = await admin.from("blocks").select("blocked_id").eq("user_id", userId);
  if (missingTable(error)) return [];
  if (error) throw new Error(error.message);
  if (!data?.length) return [];
  const people = await admin.from("users").select("id, username").in("id", data.map((b) => b.blocked_id));
  return people.data ?? [];
}

export async function unblock(userId: string, otherId: unknown): Promise<void> {
  const { error } = await getSupabaseAdmin().from("blocks").delete().eq("user_id", userId).eq("blocked_id", String(otherId));
  if (error) throw new Error(error.message);
}
