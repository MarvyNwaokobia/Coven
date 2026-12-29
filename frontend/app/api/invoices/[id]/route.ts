import { cancelInvoice, declineInvoice, getInvoice } from "@/lib/server/invoices";
import { trackingRoute } from "@/lib/server/tracking-route";
import { TrackingError } from "@/lib/server/categories";

type Context = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Context) {
  const { id } = await params;
  return trackingRoute(req, async (user) => ({ invoice: await getInvoice(user.id, id) }));
}

/** POST /api/invoices/[id] - body: { action: "cancel" } or { action: "decline", reason? } */
export async function POST(req: Request, { params }: Context) {
  const { id } = await params;
  return trackingRoute(req, async (user, body) => {
    if (body.action === "cancel") await cancelInvoice(user.id, id);
    else if (body.action === "decline") await declineInvoice(user.id, id, body.reason);
    else throw new TrackingError("Unknown change");
    return { ok: true };
  });
}
