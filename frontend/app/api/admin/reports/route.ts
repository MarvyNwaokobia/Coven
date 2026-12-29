import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/server/admin";
import { markReviewed, reportedPeople } from "@/lib/server/reports";
import { setSuspended } from "@/lib/server/suspension";
import { TrackingError } from "@/lib/server/categories";

/** Anyone off the team is told there is nothing here. */
const nothing = () => NextResponse.json({ error: "Not found" }, { status: 404 });

/** GET lists reported people; POST { reviewed: [reportId] }, { suspend: userId } or { restore: userId }. */
export async function GET(req: Request) {
  if (!(await isAdmin(req))) return nothing();
  const people = await reportedPeople();
  return NextResponse.json({ available: people !== null, people: people ?? [] });
}

export async function POST(req: Request) {
  if (!(await isAdmin(req))) return nothing();
  const body = await req.json().catch(() => null);
  const person = body?.suspend ?? body?.restore;
  if (typeof person === "string") {
    try {
      await setSuspended(person, typeof body.suspend === "string");
    } catch (e) {
      if (e instanceof TrackingError) return NextResponse.json({ error: e.message }, { status: 400 });
      throw e;
    }
    return NextResponse.json({ ok: true });
  }
  const ids = Array.isArray(body?.reviewed) ? body.reviewed.filter((i: unknown) => typeof i === "string").slice(0, 500) : [];
  await markReviewed(ids);
  return NextResponse.json({ ok: true });
}
