import { createInvoice, listInvoices } from "@/lib/server/invoices";
import { trackingRoute } from "@/lib/server/tracking-route";
import { refuseSuspended } from "@/lib/server/suspension";
import { getAuthedUser } from "@/lib/supabase";

/** GET /api/invoices - what you sent and were sent. */
export const GET = (req: Request) => trackingRoute(req, (user) => listInvoices(user.id));

/** POST /api/invoices - body: { toUsername, items: [{name, qty, price}], note?, dueDate?, currency? } */
export async function POST(req: Request) {
  const user = await getAuthedUser(req);
  const limited = user && refuseSuspended(user);
  if (limited) return limited;
  return trackingRoute(req, async (sender, body) => ({ id: await createInvoice(sender.id, body) }));
}
