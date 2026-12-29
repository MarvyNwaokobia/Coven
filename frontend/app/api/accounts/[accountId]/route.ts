import { accountRoute } from "@/lib/server/account-route";
import { deleteAccount, updateAccount } from "@/lib/server/accounts";

type Context = { params: Promise<{ accountId: string }> };

/** PATCH /api/accounts/[accountId] - body: { name?, autoType?, autoValue? } */
export async function PATCH(req: Request, { params }: Context) {
  const { accountId } = await params;
  return accountRoute(req, async (user, body) => {
    await updateAccount(user.id, accountId, body);
    return { ok: true };
  });
}

/** DELETE /api/accounts/[accountId] - the money stays in the wallet. */
export async function DELETE(req: Request, { params }: Context) {
  const { accountId } = await params;
  return accountRoute(req, async (user) => {
    await deleteAccount(user.id, accountId);
    return { ok: true };
  });
}
