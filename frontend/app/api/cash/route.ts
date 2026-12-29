import { addCash, removeCash, updateCash } from "@/lib/server/cash";
import { trackingRoute } from "@/lib/server/tracking-route";

/** POST /api/cash writes down cash spent; PUT changes an entry; DELETE ?id= removes one. */
export const POST = (req: Request) => trackingRoute(req, async (user, body) => (await addCash(user.id, body), { ok: true }));
export const PUT = (req: Request) => trackingRoute(req, async (user, body) => (await updateCash(user.id, body), { ok: true }));
export const DELETE = (req: Request) =>
  trackingRoute(req, async (user) => (await removeCash(user.id, new URL(req.url).searchParams.get("id") ?? ""), { ok: true }));
