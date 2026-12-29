import { setCategory } from "@/lib/server/categories";
import { trackingRoute } from "@/lib/server/tracking-route";

/** PUT /api/categories - body: { ref, category } (category null clears it). */
export const PUT = (req: Request) =>
  trackingRoute(req, async (user, body) => {
    await setCategory(user.id, body.ref, body.category);
    return { ok: true };
  });
