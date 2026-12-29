import { leave } from "@/lib/server/invites";
import { trackingRoute } from "@/lib/server/tracking-route";

/** POST leaves the circle, unless something in it still depends on you. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return trackingRoute(req, async (user) => (await leave(user.id, id), { ok: true }));
}
