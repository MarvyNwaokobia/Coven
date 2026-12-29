import { NextResponse } from "next/server";
import { getSupabaseAdmin, getAuthedUser } from "@/lib/supabase";
import { safetyFor } from "@/lib/server/safety";

/** GET /api/users/check?username= - what to know before paying someone. */
export async function GET(req: Request) {
  const user = await getAuthedUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const username = (new URL(req.url).searchParams.get("username") ?? "").replace(/^@/, "").toLowerCase();
  const { data: person } = await getSupabaseAdmin().from("users").select("id").eq("username", username).maybeSingle();
  if (!person || person.id === user.id) return NextResponse.json({ error: "User not found" }, { status: 404 });
  return NextResponse.json((await safetyFor(user.id, [person.id])).get(person.id));
}
