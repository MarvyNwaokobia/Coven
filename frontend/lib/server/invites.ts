/** Circle invitations: nobody joins a circle until they accept. */
import { getSupabaseAdmin } from "@/lib/supabase";
import { recordActivity } from "@/lib/server/activity";
import { missingTable, TrackingError } from "@/lib/server/categories";
import { safetyFor } from "@/lib/server/safety";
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
