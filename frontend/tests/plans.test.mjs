// How far the balance goes, and what happens when it does not: wait, miss, pause, skip, warn.
import assert from "node:assert/strict";
import { test } from "node:test";
import { installFakes, load, makeChecker } from "./helpers/fakes.mjs";

const { db, world, reset } = installFakes();
const { forecast, coverageText } = await load("lib/plans.ts");
const { applySchedules, changeSchedule, summarizeAccounts } = await load("lib/server/accounts.ts");
const { plansOf, warnShort } = await load("lib/server/plans.ts");

const DAY = 86_400_000;
const plan = (key, over = {}) => ({ key, from: "main", to: null, amount: 10, next: 0, step: DAY, times: 3, paused: false, ...over });

test("plans that share money are counted together", () => {
  assert.equal(forecast({ main: 100 }, [plan("a")]).get("a"), 3);
  const both = forecast({ main: 30 }, [plan("a"), plan("b", { next: 1 })]);
  assert.deepEqual([both.get("a"), both.get("b")], [2, 1]);
  assert.equal(forecast({ main: 30 }, [plan("a", { paused: true })]).get("a"), 0);
  // What one plan moves into an account, another can draw on.
  const chain = forecast({ main: 10, flex: 0 }, [plan("a", { to: "flex", times: 1 }), plan("b", { from: "flex", next: 1, times: 1 })]);
  assert.equal(chain.get("b"), 1);
  assert.equal(forecast({ main: 0.3 }, [plan("a", { amount: 0.1 })]).get("a"), 3);
  assert.equal(coverageText(2, 3), "Your balance covers 2 of 3 turns");
  assert.equal(coverageText(0, null), "Your balance does not cover the next turn");
});

test("a short turn waits, is missed, pauses, and can be changed", async (t) => {
  const { check, report } = makeChecker();
  reset();
  const ada = { id: "ada", username: "ada", circle_wallet_id: "w-ada", wallet_address: "0xada" };
  db.users = [ada];
  db.accounts = [{ id: "flex", user_id: "ada", name: "Flex", auto_type: "none", auto_value: 0, auto_since: null, created_at: "2026-01-01" }];
  world.walletUsdc = 5;
  const ago = (ms) => new Date(Date.now() - ms).toISOString();
  db.account_schedules = [{ account_id: "flex", user_id: "ada", from_account_id: null, amount_usdc: 20, every: "week", next_at: ago(1000), times_left: 4, misses: 0, paused: false, short: false }];
  const s = () => db.account_schedules[0];
  const flex = async () => (await summarizeAccounts(ada)).accounts.find((a) => a.id === "flex").balance;
  const said = (type) => db.activity.filter((a) => a.type === type).length;

  try {
    const due = s().next_at;
    await applySchedules(ada);
    check("nothing moves, not even part", (await flex()) === 0);
    check("the turn stays due", s().next_at === due && s().short === true && s().times_left === 4, s());
    check("and is said", said("auto_save_skipped") === 1, db.activity);

    world.walletUsdc = 50;
    await applySchedules(ada);
    check("it goes in once the money arrives", (await flex()) === 20 && s().short === false && s().times_left === 3, s());

    world.walletUsdc = 20;
    for (let miss = 1; miss <= 3; miss++) {
      Object.assign(s(), { next_at: ago(8 * DAY), short: true });
      await applySchedules(ada);
      check(`miss ${miss} is counted`, s().misses === miss, s());
    }
    check("three in a row pauses it, and keeps it", s().paused === true && db.account_schedules.length === 1 && said("auto_paused") === 1, s());
    world.walletUsdc = 500;
    await applySchedules(ada);
    check("a paused one moves nothing", (await flex()) === 20);

    await changeSchedule("ada", "flex", "resume");
    await applySchedules(ada);
    check("resuming starts it again", (await flex()) === 40 && s().paused === false && s().misses === 0, s());

    const next = Date.parse(s().next_at);
    await changeSchedule("ada", "flex", "skip");
    check("skipping passes over the coming turn", Date.parse(s().next_at) === next + 7 * DAY && s().times_left === 2, s());

    await changeSchedule("ada", "flex", "amount", 7);
    check("the amount changes without moving anything", s().amount_usdc === 7 && (await flex()) === 40, s());
    await assert.rejects(() => changeSchedule("ada", "flex", "amount", 0), /above zero/);
    await assert.rejects(() => changeSchedule("bob", "flex", "pause"), /not there/);

    // Warned a day ahead, once.
    world.walletUsdc = 40;
    db.activity.length = 0;
    Object.assign(s(), { next_at: new Date(Date.now() + DAY / 2).toISOString() });
    check("a day ahead it says what is missing", (await warnShort(ada)) === 1 && db.activity[0].type === "auto_short_soon" && db.activity[0].amount_usdc === 7, db.activity);
    check("and only once", (await warnShort(ada)) === 0 && db.activity.length === 1);
    world.walletUsdc = 100;
    db.activity.length = 0;
    check("no warning when there is enough", (await warnShort(ada)) === 0);

    const seen = await plansOf(ada);
    check("the plans page is told how far it goes", seen.plans.length === 1 && seen.plans[0].covered === 2 && seen.pools.main === 60, seen);
  } finally {
    await report(t);
  }
});
