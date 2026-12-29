import { NextResponse } from "next/server";
import { getSupabaseAdmin, getAuthedUser } from "@/lib/supabase";

/** GET /api/users/recent - the people you have sent money to, the latest first. */
export async function GET(req: Request) {
  const user = await getAuthedUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const admin = getSupabaseAdmin();
  const { data: sent, error } = await admin
    .from("payments")
    .select("to_user_id, created_at")
    .eq("from_user_id", user.id)
    .eq("status", "completed")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  const latest = [...(sent ?? [])].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  const ids = [...new Set(latest.map((p) => p.to_user_id as string))].filter((id) => id !== user.id).slice(0, 10);
  if (ids.length === 0) return NextResponse.json({ users: [] });

  const { data: people, error: peopleError } = await admin.from("users").select("id, username, display_name, avatar_url").in("id", ids);
  if (peopleError) return NextResponse.json({ error: peopleError.message }, { status: 400 });

  const byId = new Map((people ?? []).map((p) => [p.id, p]));
  return NextResponse.json({ users: ids.map((id) => byId.get(id)).filter(Boolean) });
}
