import { owedFor, remind } from "@/lib/server/owed";
import { trackingRoute } from "@/lib/server/tracking-route";

/** GET lists what is unpaid both ways; POST { id, personId } reminds someone who owes you. */
export const GET = (req: Request) => trackingRoute(req, (user) => owedFor(user.id));
export const POST = (req: Request) => trackingRoute(req, async (user, body) => (await remind(user.id, body), { ok: true }));
