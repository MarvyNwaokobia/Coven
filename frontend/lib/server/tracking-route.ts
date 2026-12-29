import { NextResponse } from "next/server";
import { getAuthedUser } from "@/lib/supabase";
import { TrackingError } from "@/lib/server/categories";

type User = NonNullable<Awaited<ReturnType<typeof getAuthedUser>>>;

/** Signs the caller in and turns a refused tracking action into a 400 with its reason. */
export async function trackingRoute(req: Request, run: (user: User, body: Record<string, unknown>) => Promise<object>) {
  const user = await getAuthedUser(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = req.method === "GET" || req.method === "DELETE" ? {} : await req.json().catch(() => ({}));
    return NextResponse.json(await run(user, body ?? {}));
  } catch (e) {
    if (e instanceof TrackingError) return NextResponse.json({ error: e.message }, { status: 400 });
    console.error("Tracking request failed:", e);
    return NextResponse.json({ error: "Something went wrong with your tracking" }, { status: 500 });
  }
}
