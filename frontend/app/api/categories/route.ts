import { setCategory } from "@/lib/server/categories";
import { trackingRoute } from "@/lib/server/tracking-route";

/** PUT /api/categories - body: { ref, category, detail? } (category null clears it; detail says what "other" was). */
export const PUT = (req: Request) =>
  trackingRoute(req, async (user, body) => {
    await setCategory(user.id, body.ref, body.category, body.detail);
    return { ok: true };
  });
