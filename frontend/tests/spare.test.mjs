// Saving as you pay: what gets set aside, from which money, and only once.
import assert from "node:assert/strict";
import { test } from "node:test";
import { callRoute, installFakes, load, makeChecker } from "./helpers/fakes.mjs";

const { db, world, reset } = installFakes();
const { spareOf } = await load("lib/accounts.ts");
const list = await load("app/api/accounts/route.ts");
const one = await load("app/api/accounts/[accountId]/route.ts");

test("rounding and percents", () => {
  assert.equal(spareOf(4.3, { rule: "round", value: 1 }), 0.7);
  assert.equal(spareOf(4.3, { rule: "round", value: 5 }), 0.7);
  assert.equal(spareOf(12, { rule: "round", value: 1 }), 0);
  assert.equal(spareOf(12, { rule: "round", value: 10 }), 8);
  assert.equal(spareOf(0.1 + 0.2, { rule: "round", value: 1 }), 0.7);
  assert.equal(spareOf(19.99, { rule: "percent", value: 10 }), 1.99);
});

test("saving as you pay", async (t) => {
  const { check, report } = makeChecker();
  reset();
  db.users = ["alice", "bob"].map((n) => ({ id: n, username: n, circle_wallet_id: "w-" + n, wallet_address: "0x" + n }));
  world.walletUsdc = 100;
  const call = async (handler, method, body, params) => {
    const res = await handler(
      new Request("http://test.local", { method, headers: { authorization: "Bearer tok-alice", "content-type": "application/json" }, body: method === "GET" ? undefined : JSON.stringify(body ?? {}) }),
      { params: Promise.resolve(params ?? {}) }
    );
    return { status: res.status, body: await res.json() };
  };
  const summary = async () => (await call(list.GET, "GET")).body;
  const held = async (name) => (await summary()).accounts.find((a) => a.name === name).balance;
  const later = () => new Date(Date.now() + 1000).toISOString();
  const pay = (id, amount, extra = {}) =>
    db.payments.push({ id, from_user_id: "alice", to_user_id: "bob", amount_usdc: amount, status: "completed", created_at: later(), ...extra });

  try {
    db.payments = [];
    await summary();
    const id = (name) => db.accounts.find((a) => a.name === name).id;
    pay("before", 3.5, { created_at: "2020-01-01T00:00:00Z" });
    const set = (name, spendSave) => call(one.PATCH, "PATCH", { spendSave }, { accountId: id(name) });

    for (const bad of [{ rule: "round", value: 3 }, { rule: "percent", value: 80 }, { rule: "daily", value: 1 }]) {
      check(`refuses ${JSON.stringify(bad)}`, (await set("Savings", bad)).status === 400);
    }
    let r = await set("Savings", { rule: "round", value: 1 });
    check("Savings can collect spare change", r.status === 200, r);
    check("a payment made before does not count", (await held("Savings")) === 0);
    pay("p1", 4.3);
    check("the next payment is rounded up", (await held("Savings")) === 0.7);
    check("once only", (await held("Savings")) === 0.7 && db.account_entries.filter((e) => e.type === "spare").length === 1);
    pay("p2", 5);
    check("a round figure sets nothing aside", (await held("Savings")) === 0.7);

    const spend = await load("app/api/accounts/spend/route.ts");
    const skip = (paymentId) => call(spend.POST, "POST", { paymentId, skipSpare: true });
    pay("s1", 4.3);
    check("one payment can be left out", (await skip("s1")).status === 200 && (await held("Savings")) === 0.7);
    pay("s2", 4.3);
    check("the next still saves", (await held("Savings")) === 1.4);
    check("leaving it out afterwards undoes it", (await skip("s2")).status === 200 && (await held("Savings")) === 0.7);
    check("and it is not shown as saved", (await summary()).accounts.find((a) => a.name === "Savings").recent.every((e) => e.amount !== 0));
    db.payments.push({ id: "theirs", from_user_id: "bob", to_user_id: "alice", amount_usdc: 4.3, status: "completed", created_at: later() });
    check("only your own payment", (await skip("theirs")).status === 400);

    // These were stamped a moment ahead; put them behind the switch that follows.
    for (const p of db.payments) p.created_at = new Date(Date.now() - 1000).toISOString();
    r = await set("Flex", { rule: "percent", value: 10 });
    check("another account can take over", r.status === 200 && db.accounts.filter((a) => a.spend_rule && a.spend_rule !== "none").length === 1, db.accounts);
    pay("p3", 20, { created_at: new Date(Date.now() + 2000).toISOString() });
    check("and collects from then on", (await held("Flex")) === 2 && (await held("Savings")) === 0.7);

    world.walletUsdc = 2.7;
    pay("p4", 30, { created_at: new Date(Date.now() + 3000).toISOString() });
    check("nothing is taken from money already in accounts", (await held("Flex")) === 2);
    world.walletUsdc = 100;
    check("it goes in once Main has it", (await held("Flex")) === 5);

    await set("Flex", { rule: "none" });
    pay("p5", 40, { created_at: new Date(Date.now() + 4000).toISOString() });
    check("off means off", (await held("Flex")) === 5);
  } finally {
    await report(t);
  }
});
