import { blockedList, blockSender, unblock } from "@/lib/server/safety";
import { trackingRoute } from "@/lib/server/tracking-route";

/** GET lists who you blocked; POST { requestId }, { circleId } or { invoiceId } blocks and reports a requester or inviter (block: false only reports, report: false only blocks), POST { unblock: id } undoes it. */
export const GET = (req: Request) => trackingRoute(req, async (user) => ({ blocked: await blockedList(user.id) }));
export const POST = (req: Request) =>
  trackingRoute(req, async (user, body) => {
    if (body.unblock) await unblock(user.id, body.unblock);
    else await blockSender(user.id, body);
    return { ok: true };
  });
