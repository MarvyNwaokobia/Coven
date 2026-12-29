import { parseRange } from "@/lib/server/statement";
import { TrackingError } from "@/lib/server/categories";
import { monthOf } from "@/lib/server/tracking";
import { trackingRoute } from "@/lib/server/tracking-route";

/** GET /api/tracking?from=&to=&month= - money in and out, where it went, and that month's limits. */
export const GET = (req: Request) =>
  trackingRoute(req, (user) => {
    const params = new URL(req.url).searchParams;
    const parsed = parseRange(params);
    if ("error" in parsed) throw new TrackingError(parsed.error);
    const offset = Number(params.get("tz"));
    return monthOf(user.id, parsed.range, params.get("month"), Math.abs(offset) <= 14 * 60 ? offset : 0);
  });
