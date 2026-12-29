import { checkNearby, leaveNearby } from "@/lib/server/nearby";
import { trackingRoute } from "@/lib/server/tracking-route";

/** POST says where you are and returns who else is close; DELETE forgets you. */
export const POST = (req: Request) => trackingRoute(req, async (user, body) => ({ people: await checkNearby(user.id, body) }));
export const DELETE = (req: Request) => trackingRoute(req, async (user) => (await leaveNearby(user.id), { ok: true }));
