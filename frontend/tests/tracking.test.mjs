// Categories belong to the payer, and the month adds up the way History does.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { installFakes, load } from "./helpers/fakes.mjs";

const { db, reset } = installFakes();
const categories = await load("app/api/categories/route.ts");
const suggest = await load("app/api/categories/suggest/route.ts");
const tracking = await load("app/api/tracking/route.ts");
const { categoryFromNote } = await load("lib/categories.ts");

const call = async (handler, user, url, method = "GET", body) => {
  const res = await handler(
    new Request(url, { method, headers: { authorization: `Bearer tok-${user}`, "content-type": "application/json" }, body: body && JSON.stringify(body) })
  );
  return { status: res.status, body: await res.json() };
};
const put = (user, ref, category) => call(categories.PUT, user, "http://t/api/categories", "PUT", { ref, category });
const month = async (user) => (await call(tracking.GET, user, "http://t/api/tracking?from=2026-01-01T00:00:00Z&to=2026-01-31T23:59:59Z")).body;
const pay = (id, from, to, amount, day, extra = {}) =>
  db.payments.push({ id, from_user_id: from, to_user_id: to, amount_usdc: amount, status: "completed", created_at: `2026-01-${day}T10:00:00Z`, ...extra });

beforeEach(() => {
  reset();
  db.users = ["ada", "bayo"].map((id) => ({ id, username: id }));
  pay("p1", "ada", "bayo", 30, "03", { to_user: { username: "bayo" } });
  pay("p2", "ada", "bayo", 10, "04", { to_user: { username: "bayo" } });
  pay("p3", "bayo", "ada", 100, "05", { from_user: { username: "bayo" } });
  pay("p4", "ada", "bayo", 99, "06", { status: "failed" });
  db.accounts = [{ id: "a1", user_id: "ada", name: "Family" }];
  db.account_entries = [{ user_id: "ada", account_id: "a1", payment_id: "p2", type: "spend", amount_usdc: -4 }];
});

test("guesses a category from the words of a note", () => {
  assert.equal(categoryFromNote("Lunch yesterday"), "food");
  assert.equal(categoryFromNote("keke fare"), "transport");
  assert.equal(categoryFromNote("thank you"), null);
});

test("groups the month by category and by the account that paid", async () => {
  assert.equal((await put("ada", "p1", "food")).status, 200);
  const m = await month("ada");
  assert.equal(m.moneyIn, 100);
  assert.equal(m.moneyOut, 40);
  assert.deepEqual(m.byCategory.map((g) => [g.id, g.amount]), [["food", 30], ["none", 10]]);
  assert.deepEqual(m.byAccount.map((g) => [g.id, g.amount]), [["Main", 36], ["Family", 4]]);
});

test("suggests what was chosen for that person last time, and only to whoever chose it", async () => {
  await put("ada", "p1", "transport");
  const ask = (user, to) => call(suggest.GET, user, `http://t/api/categories/suggest?to=${to}`).then((r) => r.body.suggestion);
  assert.equal((await ask("ada", "@bayo")).category, "transport");
  assert.equal(await ask("bayo", "ada"), null);
});

test("refuses someone else's payment and a made-up category", async () => {
  assert.equal((await put("bayo", "p1", "food")).status, 400);
  assert.equal((await put("ada", "p1", "yachts")).status, 400);
  assert.equal((db.payment_categories ?? []).length, 0);
});

test("changes and clears a category", async () => {
  await put("ada", "p1", "food");
  await put("ada", "p1", "bills");
  assert.deepEqual(db.payment_categories.map((c) => c.category), ["bills"]);
  await put("ada", "p1", null);
  assert.equal(db.payment_categories.length, 0);
});
