import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/server/admin";
import { markReviewed, reportedPeople } from "@/lib/server/reports";

/** Anyone off the team is told there is nothing here. */
const nothing = () => NextResponse.json({ error: "Not found" }, { status: 404 });

/** GET lists reported people; POST { reviewed: [reportId] } marks reports as looked at. */
export async function GET(req: Request) {
  if (!(await isAdmin(req))) return nothing();
  const people = await reportedPeople();
  return NextResponse.json({ available: people !== null, people: people ?? [] });
}

export async function POST(req: Request) {
  if (!(await isAdmin(req))) return nothing();
  const body = await req.json().catch(() => null);
  const ids = Array.isArray(body?.reviewed) ? body.reviewed.filter((i: unknown) => typeof i === "string").slice(0, 500) : [];
  await markReviewed(ids);
  return NextResponse.json({ ok: true });
}
