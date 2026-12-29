// Alerts for locks, goals and scheduled money: said once, and only by the daily run or a deposit.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { installFakes, load } from "./helpers/fakes.mjs";

const { db, world, reset } = installFakes();
const { dailyAlerts, savingsNews } = await load("lib/server/alerts.ts");
const cron = await load("app/api/cron/daily/route.ts");

beforeEach(() => {
  reset();
  world.missingTables = [];
  db.users = [{ id: "ada", username: "ada" }];
  db.scheduled_payments = [
    { id: "r", user_id: "ada", name: "Rent", amount_usdc: 70, next_date: "2027-01-01" },
    { id: "d", user_id: "ada", name: "Data", amount_usdc: null, next_date: "2027-02-01" },
  ];
  db.alerts_sent = [];
});

test("says scheduled money is due once, and again for the next turn", async () => {
  assert.equal((await dailyAlerts("2027-01-01")).due, 1);
  assert.equal((await dailyAlerts("2027-01-02")).due, 0);
  assert.deepEqual(db.activity.map((a) => [a.type, a.note]), [["money_due", "Rent"]]);
  db.scheduled_payments[0].next_date = "2027-01-08";
  assert.equal((await dailyAlerts("2027-01-08")).due, 1);
});

test("stays quiet before the database is ready", async () => {
  world.missingTables = ["alerts_sent"];
  assert.equal((await dailyAlerts("2027-01-01")).due, 0);
  assert.equal(db.activity.length, 0);
});

test("only an open lock or a reached goal is news", () => {
  const plan = (id, kind, balance, goal, locked) => ({ id, kind, name: kind, balance, goal, locked, date: 1 });
  const news = savingsNews("ada", "v", [
    plan(1, "lock", 5, null, true),
    plan(2, "lock", 5, null, false),
    plan(3, "target", 40, 50, false),
    plan(4, "target", 50, 50, false),
    plan(5, "lock", 0, null, false),
  ]);
  assert.deepEqual(news.map((n) => [n.type, n.key]), [["savings_unlocked", "unlocked:v:ada:2"], ["savings_goal_reached", "goal:v:ada:4"]]);
});

test("the daily run is closed to everyone without the secret", async () => {
  const get = (auth) => cron.GET(new Request("http://x/api/cron/daily", { headers: auth ? { authorization: auth } : {} }));
  delete process.env.CRON_SECRET;
  assert.equal((await get("Bearer undefined")).status, 404);
  process.env.CRON_SECRET = "s";
  assert.equal((await get()).status, 404);
  assert.equal((await get("Bearer wrong")).status, 404);
  assert.equal((await get("Bearer s")).status, 200);
});
