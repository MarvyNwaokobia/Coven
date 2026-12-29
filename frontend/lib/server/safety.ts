/** Protection from unwanted money requests: who is new to you, and who you have blocked. */
import { getSupabaseAdmin } from "@/lib/supabase";
import { missingTable, TrackingError } from "@/lib/server/categories";
import { imitates, type Safety } from "@/lib/safety";
import { fileReport } from "@/lib/server/reports";
import { declineAllFrom } from "@/lib/server/invoices";
import { formatUSDC } from "@/lib/format";

/** An account younger than this is called new. */
const NEW_DAYS = 7;
/** Asking this many people who do not know you, within a day, looks like fishing. */
const MANY_STRANGERS = 5;
const DAY = 24 * 60 * 60 * 1000;

/** Of `ids`, those you have paid, been paid by, or share a circle with; and everyone you have paid. */
async function familiarTo(userId: string, ids: string[]) {
  const admin = getSupabaseAdmin();
  const [sent, got, mine] = await Promise.all([
    admin.from("payments").select("to_user_id").eq("from_user_id", userId).eq("status", "completed"),
    admin.from("payments").select("from_user_id").eq("to_user_id", userId).eq("status", "completed").in("from_user_id", ids),
    admin.from("circle_members").select("circle_id").eq("user_id", userId),
  ]);
  const paid = [...new Set((sent.data ?? []).map((p) => p.to_user_id as string).filter(Boolean))];
  const circles = (mine.data ?? []).map((c) => c.circle_id as string);
  const together = circles.length ? await admin.from("circle_members").select("user_id").in("circle_id", circles).in("user_id", ids) : { data: [] };
  const known = new Set<string>([
    ...paid,
    ...(got.data ?? []).map((p) => p.from_user_id as string),
    ...(together.data ?? []).map((m) => m.user_id as string),
  ]);
  return { known, paid };
}

export async function knownPeople(userId: string, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const { known } = await familiarTo(userId, ids);
  return new Set(ids.filter((id) => known.has(id)));
}

/** For each of `ids`: whether you know them, and anything that should make you stop and think. */
export async function safetyFor(userId: string, ids: string[]): Promise<Map<string, Safety>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const admin = getSupabaseAdmin();
  const { known, paid } = await familiarTo(userId, unique);
  const strangers = unique.filter((id) => !known.has(id));
  const result = new Map<string, Safety>(unique.map((id) => [id, { known: known.has(id), warnings: [] }]));
  if (strangers.length === 0) return result;

  const since = new Date(Date.now() - DAY).toISOString();
  const [people, blocks, asks, familiar] = await Promise.all([
    admin.from("users").select("id, username, created_at").in("id", strangers),
    admin.from("blocks").select("blocked_id").in("blocked_id", strangers),
    admin.from("payment_requests").select("from_user_id, to_user_id").in("from_user_id", strangers).gt("created_at", since),
    paid.length ? admin.from("users").select("username").in("id", paid.slice(0, 200)) : Promise.resolve({ data: [] }),
  ]);
  const names = (familiar.data ?? []).map((u) => u.username as string);

  for (const person of people.data ?? []) {
    const warnings = result.get(person.id)!.warnings;
    const reported = (blocks.data ?? []).filter((b) => b.blocked_id === person.id).length;
    if (reported > 0) warnings.push({ strong: true, text: `${reported === 1 ? "Someone has" : `${reported} people have`} blocked @${person.username}.` });
    const asked = new Set((asks.data ?? []).filter((a) => a.from_user_id === person.id).map((a) => a.to_user_id)).size;
    if (asked >= MANY_STRANGERS) warnings.push({ strong: true, text: `@${person.username} has asked ${asked} people for money today.` });
    const twin = imitates(person.username, names);
    if (twin) warnings.push({ strong: false, text: `@${person.username} looks like @${twin}, who you have paid. They are not the same account.` });
    if (person.created_at && Date.now() - new Date(person.created_at).getTime() < NEW_DAYS * DAY) {
      warnings.push({ strong: false, text: `@${person.username}'s account is less than a week old.` });
    }
  }
  return result;
}

/**
 * Stops strangers piling requests on people: one waiting at a time, and only so many strangers a day.
 * Returns why a request is refused, or null.
 */
export async function requestRefusal(requesterId: string, payerId: string): Promise<string | null> {
  if ((await knownPeople(payerId, [requesterId])).size) return null;
  const admin = getSupabaseAdmin();
  const { data } = await admin
    .from("payment_requests")
    .select("to_user_id, status, created_at")
    .eq("from_user_id", requesterId)
    .gt("created_at", new Date(Date.now() - DAY).toISOString());
  const recent = data ?? [];
  if (recent.some((r) => r.to_user_id === payerId && r.status === "pending")) {
    return "You already have a request waiting with them";
  }
  const others = [...new Set(recent.map((r) => r.to_user_id as string).filter((id) => id !== payerId))];
  if (others.length >= MANY_STRANGERS * 2) {
    const known = await knownPeople(requesterId, others);
    if (others.length - known.size >= MANY_STRANGERS * 2) return "You have asked many new people today. Try again tomorrow.";
  }
  return null;
}

export async function hasBlocked(userId: string, otherId: string): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin().from("blocks").select("blocked_id").eq("user_id", userId).eq("blocked_id", otherId);
  if (error && !missingTable(error)) throw new Error(error.message);
  return Boolean(data?.length);
}

async function block(userId: string, otherId: string): Promise<void> {
  const admin = getSupabaseAdmin();
  const { error } = await admin.from("blocks").insert({ user_id: userId, blocked_id: otherId });
  if (missingTable(error)) throw new TrackingError("Blocking is not switched on yet. You can still decline.");
  if (error && error.code !== "23505") throw new Error(error.message);

  const { error: declined } = await admin
    .from("payment_requests")
    .update({ status: "rejected" })
    .eq("to_user_id", userId)
    .eq("from_user_id", otherId)
    .eq("status", "pending");
  if (declined) throw new Error(declined.message);
  await declineAllFrom(userId, otherId);
  const { error: invites } = await admin.from("circle_invites").delete().eq("user_id", userId).eq("invited_by", otherId);
  if (invites && !missingTable(invites)) throw new Error(invites.message);
}

/** Blocks and reports whoever sent `requestId`, or invited you to `circleId`. They are not told. */
export async function blockSender(userId: string, from: { requestId?: unknown; circleId?: unknown; invoiceId?: unknown; reason?: unknown; block?: unknown; report?: unknown }): Promise<void> {
  // Reporting alone leaves what they sent where it is, so it can still be answered.
  const blocking = from.block !== false;
  if (!blocking && from.report === false) throw new TrackingError("Choose to report or block");
  const report = async (who: string, context: string) => {
    // Blocking quietly: the team is not told.
    if (from.report === false) return;
    // With no block to fall back on, a report that was not saved must not look sent.
    if (!(await fileReport(userId, who, from.reason, context)) && !blocking) throw new TrackingError("Your report could not be sent. Please email us.");
  };
  const admin = getSupabaseAdmin();
  if (from.circleId) {
    const { data: invite } = await admin.from("circle_invites").select("*").eq("circle_id", String(from.circleId)).eq("user_id", userId).maybeSingle();
    if (!invite) throw new TrackingError("Invitation not found");
    const { data: circle } = await admin.from("circles").select("name").eq("id", invite.circle_id).maybeSingle();
    if (blocking) await block(userId, invite.invited_by);
    return report(invite.invited_by, `Invited them to the circle “${circle?.name ?? "unknown"}”`);
  }
  if (from.invoiceId) {
    const { data: invoice } = await admin.from("invoices").select("*").eq("id", String(from.invoiceId)).maybeSingle();
    if (!invoice || invoice.to_user_id !== userId) throw new TrackingError("Invoice not found");
    if (blocking) await block(userId, invoice.from_user_id);
    return report(invoice.from_user_id, `Sent them an invoice for ${formatUSDC(invoice.total_usdc)}`);
  }
  const { data: request } = await admin.from("payment_requests").select("*").eq("id", String(from.requestId)).maybeSingle();
  if (!request || request.to_user_id !== userId) throw new TrackingError("Request not found");
  if (blocking) await block(userId, request.from_user_id);
  const about = request.note ? ` for “${request.note}”` : "";
  await report(request.from_user_id, `Asked them for ${formatUSDC(request.amount_usdc)}${about}`);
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
