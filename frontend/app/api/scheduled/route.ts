import { addScheduled, removeScheduled, scheduledFor, settleScheduled } from "@/lib/server/scheduled";
import { trackingRoute } from "@/lib/server/tracking-route";

/** GET lists scheduled money; POST adds one; PUT marks this turn paid; DELETE ?id= removes one. */
export const GET = (req: Request) =>
  trackingRoute(req, async (user) => {
    const items = await scheduledFor(user.id);
    return { available: items !== null, items: items ?? [] };
  });
export const POST = (req: Request) => trackingRoute(req, async (user, body) => (await addScheduled(user.id, body), { ok: true }));
export const PUT = (req: Request) => trackingRoute(req, async (user, body) => (await settleScheduled(user.id, body), { ok: true }));
export const DELETE = (req: Request) =>
  trackingRoute(req, async (user) => (await removeScheduled(user.id, new URL(req.url).searchParams.get("id") ?? ""), { ok: true }));
