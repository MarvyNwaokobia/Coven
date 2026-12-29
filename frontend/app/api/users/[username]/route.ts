import { NextResponse } from "next/server";
import { getSupabaseAdmin, getAuthedUser } from "@/lib/supabase";

/**
 * GET /api/users/[username] - someone's picture, for signed-in people, where a screen only has their
 * username. Nothing else about them is returned.
 */
export async function GET(req: Request, { params }: { params: Promise<{ username: string }> }) {
  const viewer = await getAuthedUser(req);
  if (!viewer) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { username } = await params;
  const clean = username.replace(/^@/, "").toLowerCase();

  const { data: found, error } = await getSupabaseAdmin().from("users").select("username, avatar_url").eq("username", clean).maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  if (!found) return NextResponse.json({ error: "User not found" }, { status: 404 });

  return NextResponse.json({ user: { username: found.username, avatar_url: found.avatar_url } });
}
