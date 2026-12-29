import { NextResponse } from "next/server";
import { applyAllSchedules } from "@/lib/server/accounts";
import { runAutoSaves } from "@/lib/server/auto-save";
import { dailyAlerts } from "@/lib/server/alerts";

export const maxDuration = 60;

/**
 * Run once a day by Vercel (see vercel.json), which sends CRON_SECRET. Nobody else may run it.
 * Makes the auto-saves and account moves that are due, then sends the alerts.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  try {
    // A failure here must not stop the alerts.
    const autoSaves = await runAutoSaves().catch((e) => {
      console.error("[auto-save-failed]", e);
      return null;
    });
    const autoAdds = await applyAllSchedules().catch((e) => {
      console.error("[auto-add-failed]", e);
      return null;
    });
    return NextResponse.json({ autoAdds, ...(await dailyAlerts(new Date().toISOString().slice(0, 10))), autoSaves });
  } catch (e) {
    console.error("[alerts-failed]", e);
    return NextResponse.json({ error: "Could not send alerts" }, { status: 500 });
  }
}
