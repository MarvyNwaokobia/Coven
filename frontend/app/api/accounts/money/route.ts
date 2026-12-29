import { accountRoute } from "@/lib/server/account-route";
import { moveMoney } from "@/lib/server/accounts";

/** POST /api/accounts/money - body: { fromId?, toId?, amountUsdc }. A missing side is the wallet. */
export async function POST(req: Request) {
  return accountRoute(req, async (user, body) => {
    await moveMoney(user, body);
    return { ok: true };
  });
}
