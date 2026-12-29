import { parseRange } from "@/lib/server/statement";
import { TrackingError } from "@/lib/server/categories";
import { monthOf } from "@/lib/server/tracking";
import { trackingRoute } from "@/lib/server/tracking-route";

/** GET /api/tracking?from=&to= - money in and out over the dates, and where it went. */
export const GET = (req: Request) =>
  trackingRoute(req, (user) => {
    const parsed = parseRange(new URL(req.url).searchParams);
    if ("error" in parsed) throw new TrackingError(parsed.error);
    return monthOf(user.id, parsed.range);
  });
