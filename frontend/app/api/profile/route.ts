import { NextResponse } from "next/server";
import { getAuthedUser, getSupabaseAdmin } from "@/lib/supabase";
import { applyAutoFunding, restartAutoFunding } from "@/lib/server/accounts";
import { cleanDetails, fillThreshold, loadDetails, ProfileError, saveDetails } from "@/lib/server/profile";

/** GET /api/profile - the signed-in user's own details. */
export async function GET(req: Request) {
  const user = await getAuthedUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ details: await loadDetails(user.id) });
}

/** PUT /api/profile - body: the details, plus displayName and bio, which others can see. */
export async function PUT(req: Request) {
  const user = await getAuthedUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const details = cleanDetails(body);
    const displayName = String(body.displayName ?? "").trim().slice(0, 50) || null;
    const bio = String(body.bio ?? "").trim().slice(0, 160) || null;

    const before = fillThreshold(await loadDetails(user.id));
    // Money already here is split under the old setting first.
    if (fillThreshold(details) !== before) await applyAutoFunding(user.id);
    await saveDetails(user.id, details);
    if (fillThreshold(details) !== before) await restartAutoFunding(user.id);

    const { error } = await getSupabaseAdmin().from("users").update({ display_name: displayName, bio }).eq("id", user.id);
    if (error) throw new Error(error.message);
    return NextResponse.json({ details, displayName, bio });
  } catch (e) {
    const known = e instanceof ProfileError;
    if (!known) console.error("Could not save the profile:", e);
    return NextResponse.json({ error: known ? (e as Error).message : "Could not save your profile" }, { status: known ? 400 : 500 });
  }
}
