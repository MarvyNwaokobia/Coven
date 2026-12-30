import { cancelInvoice, declineInvoice, getInvoice, quoteInvoice } from "@/lib/server/invoices";
import { trackingRoute } from "@/lib/server/tracking-route";
import { TrackingError } from "@/lib/server/categories";

type Context = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Context) {
  const { id } = await params;
  return trackingRoute(req, async (user) => ({ invoice: await getInvoice(user.id, id) }));
}

/** POST /api/invoices/[id] - body: { action: "cancel" }, { action: "decline", reason? } or { action: "quote" } */
export async function POST(req: Request, { params }: Context) {
  const { id } = await params;
  return trackingRoute(req, async (user, body) => {
    if (body.action === "quote") return quoteInvoice(user.id, id);
    if (body.action === "cancel") await cancelInvoice(user.id, id);
    else if (body.action === "decline") await declineInvoice(user.id, id, body.reason);
    else throw new TrackingError("Unknown change");
    return { ok: true };
  });
}
