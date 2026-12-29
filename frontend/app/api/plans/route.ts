import { accountRoute } from "@/lib/server/account-route";
import { AccountError, applySchedules, changeSchedule } from "@/lib/server/accounts";
import { changeAutoSave, runAutoSaves } from "@/lib/server/auto-save";
import { plansOf, warnShort } from "@/lib/server/plans";

/** GET /api/plans - every automatic plan, after making what is due. */
export async function GET(req: Request) {
  return accountRoute(req, async (user) => {
    await applySchedules(user).catch((e) => console.error("[auto-add-failed]", user.id, e));
    // Nothing runs the daily job on a developer's computer, so looking at the screen does it.
    if (process.env.NODE_ENV === "development") {
      await runAutoSaves({ userId: user.id }).catch((e) => console.error("Could not run auto-save:", e));
      await warnShort(user).catch((e) => console.error("Could not warn:", e));
    }
    return plansOf(user);
  });
}

/** POST /api/plans - body: { kind: "add"|"save", id, action: "skip"|"pause"|"resume"|"amount"|"stop", amount? } */
export async function POST(req: Request) {
  return accountRoute(req, async (user, body) => {
    const action = String(body.action);
    if (body.kind === "add") await changeSchedule(user.id, String(body.id), action, body.amount);
    else if (body.kind === "save") await changeAutoSave(user, Number(body.id), action);
    else throw new AccountError("Unknown change");
    return { ok: true };
  });
}
