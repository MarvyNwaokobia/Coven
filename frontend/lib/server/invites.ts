/** Circle invitations: nobody joins a circle until they accept. */
import { getSupabaseAdmin } from "@/lib/supabase";
import { recordActivity } from "@/lib/server/activity";
import { missingTable, TrackingError } from "@/lib/server/categories";
import { safetyFor } from "@/lib/server/safety";
import { isSuspended } from "@/lib/server/suspension";
import { SUSPENDED_MESSAGE } from "@/lib/suspension";
import type { Safety } from "@/lib/safety";

export interface Invite extends Safety {
  circleId: string;
  name: string;
  emoji: string;
  from: string;
  members: number;
}

export const invitesReady = async () => !missingTable((await getSupabaseAdmin().from("circle_invites").select("circle_id").limit(1)).error);

/** Invites each of `userIds`, quietly skipping anyone who has blocked the inviter. */
export async function invite(circle: { id: string; name: string }, inviterId: string, userIds: string[]): Promise<void> {
  const admin = getSupabaseAdmin();
  const { data: blocks } = await admin.from("blocks").select("user_id").eq("blocked_id", inviterId).in("user_id", userIds);
  const blocked = new Set((blocks ?? []).map((b) => b.user_id));
  const asked = userIds.filter((id) => !blocked.has(id));
  if (asked.length === 0) return;
  const { error } = await admin.from("circle_invites").insert(asked.map((user_id) => ({ circle_id: circle.id, user_id, invited_by: inviterId })));
  if (error) throw new Error(error.message);
  await recordActivity(asked.map((user_id) => ({ user_id, type: "circle_invited" as const, reference_id: circle.id, actor_id: inviterId, note: circle.name })));
}

export async function invitesFor(userId: string): Promise<Invite[]> {
  const admin = getSupabaseAdmin();
  const { data, error } = await admin.from("circle_invites").select("*").eq("user_id", userId);
  if (missingTable(error)) return [];
  if (error) throw new Error(error.message);
  if (!data?.length) return [];
  const circleIds = data.map((i) => i.circle_id);
  const [circles, members, people, safety] = await Promise.all([
    admin.from("circles").select("id, name, emoji").in("id", circleIds),
    admin.from("circle_members").select("circle_id").in("circle_id", circleIds),
    admin.from("users").select("id, username").in("id", data.map((i) => i.invited_by)),
    safetyFor(userId, data.map((i) => i.invited_by)),
  ]);
  return data.flatMap((i) => {
    const circle = (circles.data ?? []).find((c) => c.id === i.circle_id);
    const from = (people.data ?? []).find((p) => p.id === i.invited_by);
    if (!circle || !from || from.username.startsWith("deleted_")) return [];
    const count = (members.data ?? []).filter((m) => m.circle_id === circle.id).length;
    return [{ circleId: circle.id, name: circle.name, emoji: circle.emoji, from: from.username, members: count, ...safety.get(i.invited_by)! }];
  });
}

export async function answer(userId: string, circleId: unknown, accept: boolean): Promise<void> {
  const admin = getSupabaseAdmin();
  const id = String(circleId);
  const { data: found } = await admin.from("circle_invites").select("*").eq("circle_id", id).eq("user_id", userId).maybeSingle();
  if (!found) throw new TrackingError("That invitation is no longer there");
  if (accept) {
    const { error } = await admin.from("circle_members").insert({ circle_id: id, user_id: userId });
    if (error && error.code !== "23505") throw new Error(error.message);
  }
  await admin.from("circle_invites").delete().eq("circle_id", id).eq("user_id", userId);
  if (accept) {
    const { data: circle } = await admin.from("circles").select("name").eq("id", id).maybeSingle();
    await recordActivity([{ user_id: found.invited_by, type: "circle_accepted", reference_id: id, actor_id: userId, note: circle?.name ?? null }]);
  }
}

async function membersOf(circleId: string): Promise<string[]> {
  const { data } = await getSupabaseAdmin().from("circle_members").select("user_id").eq("circle_id", circleId);
  return (data ?? []).map((m) => m.user_id as string);
}

/** Any member may ask more people in; each still has to accept. Returns how many names were new. */
export async function inviteMore(userId: string, circleId: string, usernames: unknown): Promise<number> {
  const admin = getSupabaseAdmin();
  const members = await membersOf(circleId);
  if (!members.includes(userId)) throw new TrackingError("You are not in this circle");
  if (await isSuspended(userId)) throw new TrackingError(SUSPENDED_MESSAGE);
  if (!(await invitesReady())) throw new TrackingError("Circle invitations are not switched on yet");
  const names = (Array.isArray(usernames) ? usernames : []).map((u) => String(u).replace(/^@/, "").toLowerCase()).slice(0, 20);
  if (names.length === 0) throw new TrackingError("Choose someone to invite");

  const [{ data: circle }, { data: people }, { data: asked }] = await Promise.all([
    admin.from("circles").select("id, name").eq("id", circleId).maybeSingle(),
    admin.from("users").select("id").in("username", names),
    admin.from("circle_invites").select("user_id").eq("circle_id", circleId),
  ]);
  if (!circle) throw new TrackingError("Circle not found");
  const already = new Set([...members, ...(asked ?? []).map((i) => i.user_id as string)]);
  const fresh = [...new Set((people ?? []).map((p) => p.id as string))].filter((id) => !already.has(id));
  if (fresh.length === 0) throw new TrackingError("They are already in the circle or invited");
  await invite(circle, userId, fresh);
  return fresh.length;
}

/** Leaving is refused while money of yours, or anyone waiting on you, is tied to the circle. */
export async function leave(userId: string, circleId: string): Promise<void> {
  const admin = getSupabaseAdmin();
  if (!(await membersOf(circleId)).includes(userId)) throw new TrackingError("You are not in this circle");

  const { data: splits } = await admin.from("splits").select("id, creator_id, status").eq("circle_id", circleId);
  const ids = (splits ?? []).map((s) => s.id);
  const { data: shares } = ids.length
    ? await admin.from("split_members").select("split_id, paid, refunded_at").eq("user_id", userId).in("split_id", ids)
    : { data: [] };
  for (const split of splits ?? []) {
    const mine = (shares ?? []).find((m) => m.split_id === split.id);
    if (split.status === "open" && (split.creator_id === userId || mine)) {
      throw new TrackingError("A bill split you are part of is still open. Pay your share or wait for it to close.");
    }
    if (split.status === "cancelled" && mine?.paid && !mine.refunded_at) {
      throw new TrackingError("Claim your refund from the cancelled split first");
    }
  }

  const { data: goals } = await admin.from("circle_goals").select("id").eq("circle_id", circleId).eq("status", "open");
  if (goals?.length) {
    const { data: mine } = await admin.from("goal_members").select("goal_id").eq("user_id", userId).in("goal_id", goals.map((g) => g.id));
    if (mine?.length) throw new TrackingError("A savings goal you are part of is still open. It needs your approval to pay out.");
  }

  const { error } = await admin.from("circle_members").delete().eq("circle_id", circleId).eq("user_id", userId);
  if (error) throw new Error(error.message);
}
