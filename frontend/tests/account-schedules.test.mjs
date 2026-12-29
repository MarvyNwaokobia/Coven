// Auto-add: a set amount moved into an account on a schedule, from Main or another account.
import { test } from "node:test";
import { callRoute, installFakes, load, makeChecker } from "./helpers/fakes.mjs";

const { db, world, reset } = installFakes();
const list = await load("app/api/accounts/route.ts");
const one = await load("app/api/accounts/[accountId]/route.ts");
const { applySchedules, applyAllSchedules, summarizeAccounts } = await load("lib/server/accounts.ts");

const patch = async (who, accountId, body) => {
  const res = await one.PATCH(
    new Request("http://test.local", { method: "PATCH", headers: { authorization: `Bearer tok-${who}`, "content-type": "application/json" }, body: JSON.stringify(body) }),
    { params: Promise.resolve({ accountId }) }
  );
  return { status: res.status, body: await res.json() };
};

test("auto-add into accounts", async (t) => {
  const { check, report } = makeChecker();
  reset();
  const ada = { id: "ada", username: "ada", circle_wallet_id: "w-ada", wallet_address: "0xada" };
  db.users = [ada];
  world.walletUsdc = 100;
  const make = (name, schedule) => callRoute(list, "ada", { name, schedule });
  const id = (name) => db.accounts.find((a) => a.name === name)?.id;
  const balances = async () => Object.fromEntries((await summarizeAccounts(ada)).accounts.map((a) => [a.name, a.balance]));
  const due = () => db.account_schedules.forEach((s) => (s.next_at = new Date(Date.now() - 1000).toISOString()));

  try {
    let r = await make("Flex", { amount: 30, every: "week", times: 2 });
    check("an account is made with a schedule", r.status === 200 && db.account_schedules.length === 1, r);
    check("the first one moves at once, from Main", (await balances()).Flex === 30);
    check("and not again the same week", (await balances()).Flex === 30);

    due();
    await applySchedules(ada);
    check("the last turn ends it", (await balances()).Flex === 60 && db.account_schedules.length === 0, db.account_schedules);

    await make("Emergency", { amount: 10, every: "day", fromId: id("Flex") });
    let held = await balances();
    check("it can come from another account", held.Emergency === 10 && held.Flex === 50, held);

    due();
    due();
    await applySchedules(ada);
    held = await balances();
    check("however late, one turn is made", held.Emergency === 20 && held.Flex === 40, held);

    r = await patch("ada", id("Emergency"), { autoType: "none", schedule: { amount: 500, every: "month" } });
    held = await balances();
    check("a turn with too little is skipped", r.status === 200 && held.Emergency === 20, held);
    check("and says so", db.activity.some((a) => a.type === "auto_save_skipped" && a.note === "Emergency"), db.activity);
    check("and stays for next time", db.account_schedules.length === 1);

    r = await patch("ada", id("Emergency"), { name: "Rainy day" });
    check("renaming keeps the schedule", r.status === 200 && db.account_schedules.length === 1, r);
    r = await patch("ada", id("Rainy day"), { autoType: "none", schedule: null });
    check("choosing manual stops it", db.account_schedules.length === 0, r);

    for (const [what, schedule] of [
      ["no amount", { amount: 0, every: "week" }],
      ["an unknown period", { amount: 1, every: "year" }],
      ["a fraction of a time", { amount: 1, every: "week", times: 1.5 }],
      ["someone else's account as the source", { amount: 1, every: "week", fromId: "not-mine" }],
    ]) {
      const before = db.accounts.length;
      r = await make("Bills", schedule);
      check(`refuses ${what}, and makes no account`, r.status === 400 && db.accounts.length === before, r);
    }
    r = await patch("ada", id("Flex"), { autoType: "none", schedule: { amount: 1, every: "week", fromId: id("Flex") } });
    check("an account cannot fill itself", r.status === 400, r);

    await patch("ada", id("Flex"), { autoType: "none", schedule: { amount: 5, every: "week" } });
    db.account_schedules.length = 0;
    db.account_schedules.push({ account_id: id("Flex"), user_id: "ada", from_account_id: null, amount_usdc: 5, every: "week", next_at: new Date(Date.now() - 1000).toISOString(), times_left: null });
    const before = (await db.account_entries).length;
    const ran = await applyAllSchedules();
    check("the daily run makes due moves", ran.moved === 1 && ran.failed === 0 && db.account_entries.length === before + 1, ran);

    world.missingTables = ["account_schedules"];
    check("accounts still show before the database is ready", (await summarizeAccounts(ada)).available);
    r = await make("Food", { amount: 1, every: "week" });
    check("and a schedule is refused plainly", r.status === 400 && /not switched on/.test(r.body.error), r);
    world.missingTables = [];
  } finally {
    await report(t);
  }
});
