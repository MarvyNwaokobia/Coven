import { syncInboundTransfers } from "@/lib/server/inbound-sync";
import { accountRoute } from "@/lib/server/account-route";
import { createAccount, ensureStarterAccounts, summarizeAccounts } from "@/lib/server/accounts";

/** GET /api/accounts - every account with its balance, after splitting any money that arrived. */
export async function GET(req: Request) {
  return accountRoute(req, async (user) => {
    if (user.circle_wallet_id) {
      await syncInboundTransfers(user.id, user.circle_wallet_id).catch((e) =>
        console.error("Inbound transfer sync failed:", e)
      );
    }
    await ensureStarterAccounts(user.id);
    return summarizeAccounts(user);
  });
}

/** POST /api/accounts - body: { name, autoType?, autoValue? } */
export async function POST(req: Request) {
  return accountRoute(req, async (user, body) => {
    await createAccount(user.id, body);
    return { ok: true };
  });
}
