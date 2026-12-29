import { NextResponse } from "next/server";
import { getSupabaseAdmin, getAuthedUser } from "@/lib/supabase";
import { usualNow } from "@/lib/usual";

/**
 * GET /api/users/recent?offset= - the people you have sent money to, the latest first, and `usual`:
 * the ids of those you tend to pay at this time of day.
 */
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
  const offset = Math.max(-840, Math.min(840, Number(new URL(req.url).searchParams.get("offset")) || 0));
  const usual = usualNow(latest.map((p) => ({ to: p.to_user_id as string, at: String(p.created_at) })), Date.now(), offset).filter((id) => id !== user.id);
  const recent = [...new Set(latest.map((p) => p.to_user_id as string))].filter((id) => id !== user.id).slice(0, 10);
  const ids = [...new Set([...usual, ...recent])];
  if (ids.length === 0) return NextResponse.json({ users: [], usual: [] });

  const { data: people, error: peopleError } = await admin.from("users").select("id, username, display_name, avatar_url").in("id", ids);
  if (peopleError) return NextResponse.json({ error: peopleError.message }, { status: 400 });

  const byId = new Map((people ?? []).filter((p) => !String(p.username).startsWith("deleted_")).map((p) => [p.id, p]));
  return NextResponse.json({ users: recent.map((id) => byId.get(id)).filter(Boolean), usual: usual.map((id) => byId.get(id)).filter(Boolean) });
}
