import { answer, invitesFor } from "@/lib/server/invites";
import { trackingRoute } from "@/lib/server/tracking-route";

/** GET lists invitations to you; POST { circleId, accept } answers one. */
export const GET = (req: Request) => trackingRoute(req, async (user) => ({ invites: await invitesFor(user.id) }));
export const POST = (req: Request) => trackingRoute(req, async (user, body) => (await answer(user.id, body.circleId, body.accept === true), { ok: true }));
