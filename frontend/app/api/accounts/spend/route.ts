import { accountRoute } from "@/lib/server/account-route";
import { spendFrom } from "@/lib/server/accounts";

/** POST /api/accounts/spend - body: { accountId, paymentId }. Call after the payment went through. */
export async function POST(req: Request) {
  return accountRoute(req, async (user, body) => {
    await spendFrom(user.id, body.accountId, body.paymentId);
    return { ok: true };
  });
}
