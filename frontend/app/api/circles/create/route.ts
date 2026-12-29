import { NextResponse } from "next/server";
import { getSupabaseAdmin, getAuthedUser } from "@/lib/supabase";
import { refuseSuspended } from "@/lib/server/suspension";
import { invite, invitesReady } from "@/lib/server/invites";

/** POST /api/circles/create - body: { name, emoji?, memberUsernames?: string[] } */
export async function POST(req: Request) {
  const creator = await getAuthedUser(req);
  if (!creator) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { name, emoji, memberUsernames } = await req.json();
  if (!name?.trim()) return NextResponse.json({ error: "name required" }, { status: 400 });

  const admin = getSupabaseAdmin();
  const wanted = Array.isArray(memberUsernames) ? memberUsernames.map((u: string) => u.replace(/^@/, "").toLowerCase()) : [];
  const limited = wanted.length > 0 ? refuseSuspended(creator) : null;
  if (limited) return limited;
  // Rather than add people without asking, refuse until invitations can be kept.
  if (wanted.length > 0 && !(await invitesReady())) {
    return NextResponse.json({ error: "Circle invitations are not switched on yet" }, { status: 503 });
  }

  const { data: circle, error } = await admin
    .from("circles")
    .insert({ name: name.trim(), emoji: emoji ?? "👥", creator_id: creator.id })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await admin.from("circle_members").insert({ circle_id: circle.id, user_id: creator.id });

  if (wanted.length > 0) {
    const { data: people } = await admin.from("users").select("id").in("username", wanted);
    const ids = [...new Set((people ?? []).map((m) => m.id as string))].filter((id) => id !== creator.id);
    if (ids.length > 0) await invite(circle, creator.id, ids);
  }

  return NextResponse.json({ circle });
}

/** GET /api/circles/create is not a thing - list lives at /api/circles */
