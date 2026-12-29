import { addExtra, setLimit } from "@/lib/server/budgets";
import { trackingRoute } from "@/lib/server/tracking-route";

/** PUT /api/budgets - body: { category, limit } (limit null removes it). */
export const PUT = (req: Request) =>
  trackingRoute(req, async (user, body) => {
    await setLimit(user.id, body.category, body.limit);
    return { ok: true };
  });

/** POST /api/budgets - body: { category, month, amount } adds room for that month only. */
export const POST = (req: Request) =>
  trackingRoute(req, async (user, body) => {
    await addExtra(user.id, body.category, body.month, body.amount);
    return { ok: true };
  });
