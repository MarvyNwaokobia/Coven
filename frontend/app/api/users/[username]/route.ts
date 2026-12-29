import { NextResponse } from "next/server";
import { getSupabaseAdmin, getAuthedUser } from "@/lib/supabase";

/**
 * GET /api/users/[username] - someone's profile, for signed-in people. What a person has sent and
 * received is returned only to that person, and the wallet address to nobody.
 */
export async function GET(req: Request, { params }: { params: Promise<{ username: string }> }) {
  const viewer = await getAuthedUser(req);
  if (!viewer) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { username } = await params;
  const clean = username.replace(/^@/, "").toLowerCase();

  const { data: found, error } = await getSupabaseAdmin()
    .from("users")
    .select("id, username, display_name, avatar_url, bio, total_sent, total_received, created_at")
    .eq("username", clean)
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  if (!found) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const { id, display_name, avatar_url, bio, created_at, total_sent, total_received } = found;
  const user = { id, username: found.username, display_name, avatar_url, bio, created_at };
  return NextResponse.json({ user: id === viewer.id ? { ...user, total_sent, total_received } : user });
}
