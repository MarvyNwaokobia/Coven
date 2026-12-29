import { NextResponse } from "next/server";
import { getSupabaseAdmin, getAuthedUser } from "@/lib/supabase";

/**
 * GET /api/users/search?q=alice - search by @username or display name, or by a whole phone number.
 * Part of a number never matches, so people cannot be found by trying digits.
 */
export async function GET(req: Request) {
  const user = await getAuthedUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Commas and brackets would be read as more conditions in the filter below.
  const q = (new URL(req.url).searchParams.get("q") ?? "").replace(/[,()"\\]/g, "").trim().replace(/^@/, "");
  if (q.length < 2) return NextResponse.json({ users: [] });

  const number = q.replace(/[\s-]/g, "");
  const conditions = [`username.ilike.%${q}%`, `display_name.ilike.%${q}%`];
  if (/^\+?\d{7,15}$/.test(number)) conditions.push(`phone.eq.${number}`);

  const admin = getSupabaseAdmin();
  const { data, error } = await admin
    .from("users")
    .select("id, username, display_name, avatar_url, wallet_address")
    .or(conditions.join(","))
    .neq("id", user.id)
    .limit(10);

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  // Deleted accounts keep a placeholder row that nobody should be able to pay.
  return NextResponse.json({ users: (data ?? []).filter((u) => !u.username.startsWith("deleted_")) });
}
