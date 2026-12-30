import { accountRoute } from "@/lib/server/account-route";
import { skipSpendSaving, spendFrom } from "@/lib/server/accounts";

/** POST /api/accounts/spend - body: { accountId, paymentId } or { paymentId, skipSpare: true }. Call after the payment went through. */
export async function POST(req: Request) {
  return accountRoute(req, async (user, body) => {
    if (body.skipSpare) await skipSpendSaving(user.id, body.paymentId);
    else await spendFrom(user.id, body.accountId, body.paymentId);
    return { ok: true };
  });
}
