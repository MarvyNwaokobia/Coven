import { businessOf, salesSince, saveBusiness } from "@/lib/server/business";
import { trackingRoute } from "@/lib/server/tracking-route";

/** GET /api/business?from= - your business profile, and what you were paid since `from`. */
export const GET = (req: Request) =>
  trackingRoute(req, async (user) => {
    const mine = await businessOf(user.id);
    const from = new URL(req.url).searchParams.get("from");
    return { ...mine, sales: mine.business && from ? await salesSince(user.id, from) : [] };
  });

/** PUT /api/business - body: { name, category } (name null turns it off). */
export const PUT = (req: Request) =>
  trackingRoute(req, async (user, body) => {
    await saveBusiness(user.id, body.name, body.category);
    return { ok: true };
  });
