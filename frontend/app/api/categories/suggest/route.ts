import { suggestFor } from "@/lib/server/categories";
import { trackingRoute } from "@/lib/server/tracking-route";

/** GET /api/categories/suggest?to=username - what a payment to them is likely for. */
export const GET = (req: Request) =>
  trackingRoute(req, (user) => suggestFor(user.id, new URL(req.url).searchParams.get("to") ?? ""));
