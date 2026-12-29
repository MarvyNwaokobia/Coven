import { inviteMore } from "@/lib/server/invites";
import { trackingRoute } from "@/lib/server/tracking-route";

/** POST { usernames } asks more people to join the circle. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return trackingRoute(req, async (user, body) => ({ invited: await inviteMore(user.id, id, body.usernames) }));
}
