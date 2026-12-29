import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/server/admin";
import { reportedPeople } from "@/lib/server/reports";

/** GET: whether to show the team's pages to this person, and how many reports wait. */
export async function GET(req: Request) {
  if (!(await isAdmin(req))) return NextResponse.json({ admin: false });
  const people = await reportedPeople().catch(() => null);
  return NextResponse.json({ admin: true, open: (people ?? []).reduce((n, p) => n + p.open, 0) });
}
