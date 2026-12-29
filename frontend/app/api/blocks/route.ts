import { blockedList, blockRequester, unblock } from "@/lib/server/safety";
import { trackingRoute } from "@/lib/server/tracking-route";

/** GET lists who you blocked; POST { requestId } blocks a requester, POST { unblock: id } undoes it. */
export const GET = (req: Request) => trackingRoute(req, async (user) => ({ blocked: await blockedList(user.id) }));
export const POST = (req: Request) =>
  trackingRoute(req, async (user, body) => {
    if (body.unblock) await unblock(user.id, body.unblock);
    else await blockRequester(user.id, body.requestId);
    return { ok: true };
  });
