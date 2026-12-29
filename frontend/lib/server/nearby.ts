/**
 * Who else has Nearby open close by. A place is kept only while that screen is open: it is replaced
 * on each check, removed on leaving, and anything older than a minute is deleted by the next check.
 * Only names and pictures go back, never a place or a distance.
 */
import { getSupabaseAdmin } from "@/lib/supabase";
import { missingTable, TrackingError } from "@/lib/server/categories";

const NOT_SET_UP = "Nearby is not set up yet.";
const FRESH_MS = 60_000;
const WITHIN_M = 150;
const WORST_ACCURACY_M = 500;
const MOST = 8;

export interface Person {
  username: string;
  avatar_url: string | null;
}

/** Metres between two points; flat-earth is plenty at this range. */
export function metresBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const perDegree = 111_320;
  const x = (((b.lng - a.lng + 540) % 360) - 180) * perDegree * Math.cos(((a.lat + b.lat) / 2) * (Math.PI / 180));
  return Math.hypot(x, (b.lat - a.lat) * perDegree);
}

export async function checkNearby(userId: string, body: Record<string, unknown>): Promise<Person[]> {
  const { lat, lng, accuracy } = body as { lat: unknown; lng: unknown; accuracy: unknown };
  if (typeof lat !== "number" || typeof lng !== "number" || !(Math.abs(lat) <= 90) || !(Math.abs(lng) <= 180)) {
    throw new TrackingError("Your location could not be read");
  }
  if (typeof accuracy !== "number" || !(accuracy >= 0) || accuracy > WORST_ACCURACY_M) {
    throw new TrackingError("Your location is too rough here. Scan their QR code instead.");
  }
  const admin = getSupabaseAdmin();
  const stale = new Date(Date.now() - FRESH_MS).toISOString();
  const cleared = await admin.from("nearby_presence").delete().lt("seen_at", stale);
  if (missingTable(cleared.error)) throw new TrackingError(NOT_SET_UP);
  // Five decimals is about a metre, more than enough.
  const here = { lat: Math.round(lat * 1e5) / 1e5, lng: Math.round(lng * 1e5) / 1e5 };
  const saved = await admin.from("nearby_presence").upsert({ user_id: userId, ...here, seen_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (saved.error) throw new Error(saved.error.message);

  const others = await admin.from("nearby_presence").select("user_id, lat, lng").neq("user_id", userId).gte("seen_at", stale);
  if (others.error) throw new Error(others.error.message);
  const close = ((others.data ?? []) as { user_id: string; lat: number; lng: number }[])
    .map((o) => ({ id: o.user_id, away: metresBetween(here, o) }))
    .filter((o) => o.away <= WITHIN_M)
    .sort((a, b) => a.away - b.away)
    .slice(0, MOST);
  if (!close.length) return [];
  const users = await admin.from("users").select("id, username, avatar_url").in("id", close.map((c) => c.id));
  const byId = new Map(((users.data ?? []) as (Person & { id: string })[]).map((u) => [u.id, u]));
  return close.flatMap((c) => {
    const u = byId.get(c.id);
    return u?.username ? [{ username: u.username, avatar_url: u.avatar_url ?? null }] : [];
  });
}

export async function leaveNearby(userId: string): Promise<void> {
  const { error } = await getSupabaseAdmin().from("nearby_presence").delete().eq("user_id", userId);
  if (error && !missingTable(error)) throw new Error(error.message);
}
