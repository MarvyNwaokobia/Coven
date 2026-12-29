import { blockersFor, deleteAccount, deletionReady } from "@/lib/server/delete-account";
import { trackingRoute } from "@/lib/server/tracking-route";

/** GET says what stands in the way; POST { username } deletes the account for good. */
export const GET = (req: Request) =>
  trackingRoute(req, async (user) => ({ available: await deletionReady(), blockers: await blockersFor(user) }));
export const POST = (req: Request) => trackingRoute(req, async (user, body) => (await deleteAccount(user, body.username), { ok: true }));
