import { NextResponse } from "next/server";
import { dailyAlerts } from "@/lib/server/alerts";

export const maxDuration = 60;

/** Run once a day by Vercel (see vercel.json), which sends CRON_SECRET. Nobody else may run it. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  try {
    return NextResponse.json(await dailyAlerts(new Date().toISOString().slice(0, 10)));
  } catch (e) {
    console.error("[alerts-failed]", e);
    return NextResponse.json({ error: "Could not send alerts" }, { status: 500 });
  }
}
