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

const budgetsRoute = await load("app/api/budgets/route.ts");
const { budgetState } = await load("lib/budgets.ts");
const budget = (user, method, body) =>
  call(method === "PUT" ? budgetsRoute.PUT : budgetsRoute.POST, user, "http://t/api/budgets", method, body);
const limits = async (user) =>
  (await call(tracking.GET, user, "http://t/api/tracking?from=2026-01-01T00:00:00Z&to=2026-01-31T23:59:59Z&month=2026-01")).body.budgets;

test("a limit warns at 80% and again when passed", () => {
  const b = { category: "food", limit: 100, extra: 0, spent: 50 };
  assert.equal(budgetState(b).level, "ok");
  assert.equal(budgetState(b, 30).level, "near");
  assert.equal(budgetState(b, 50).level, "near");
  assert.deepEqual([budgetState(b, 60).level, budgetState(b, 60).over], ["over", 10]);
  assert.equal(budgetState({ ...b, extra: 100 }, 60).level, "ok");
});

test("counts the month's spending against a limit, with room added for that month only", async () => {
  await put("ada", "p1", "food");
  assert.equal((await budget("ada", "PUT", { category: "food", limit: 40 })).status, 200);
  await budget("ada", "POST", { category: "food", month: "2026-01", amount: 5 });
  await budget("ada", "POST", { category: "food", month: "2026-01", amount: 5 });
  await budget("ada", "POST", { category: "food", month: "2026-02", amount: 99 });
  assert.deepEqual(await limits("ada"), [{ category: "food", limit: 40, extra: 10, spent: 30 }]);
  assert.deepEqual(await limits("bayo"), []);
});

test("changes and removes a limit, and refuses nonsense", async () => {
  await budget("ada", "PUT", { category: "rent", limit: 100 });
  await budget("ada", "PUT", { category: "rent", limit: 150 });
  assert.deepEqual(db.budgets.map((b) => b.limit_usdc), [150]);
  await budget("ada", "PUT", { category: "rent", limit: null });
  assert.equal(db.budgets.length, 0);
  for (const body of [{ category: "rent", limit: -1 }, { category: "rent", limit: "x" }, { category: "boats", limit: 5 }]) {
    assert.equal((await budget("ada", "PUT", body)).status, 400);
  }
  assert.equal((await budget("ada", "POST", { category: "rent", month: "2026-13", amount: 5 })).status, 400);
});

const business = await load("app/api/business/route.ts");
const { salesTotals } = await load("lib/sales.ts");
const sell = (user, name, category) => call(business.PUT, user, "http://t/api/business", "PUT", { name, category });
const ask = async (user, to) => (await call(suggest.GET, user, `http://t/api/categories/suggest?to=${to}`)).body;
const chosen = (user, category, to = "bayo") =>
  db.payment_categories.push({ user_id: user, ref: `r${db.payment_categories.length}`, category, to_user_id: to, updated_at: "2026-01-02T00:00:00Z" });

test("suggests what a seller says they sell, after your own last choice", async () => {
  assert.equal((await sell("bayo", "Mama Put", "food")).status, 200);
  let s = await ask("ada", "bayo");
  assert.deepEqual([s.suggestion.category, s.suggestion.because, s.business.name], ["food", "what they sell", "Mama Put"]);
  await put("ada", "p1", "family");
  s = await ask("ada", "bayo");
  assert.equal(s.suggestion.category, "family");
});

test("uses other people's choices only for a seller, and only when enough of them agree", async () => {
  for (const u of ["u1", "u2", "u3"]) chosen(u, "food");
  chosen("u4", "rent");
  await sell("bayo", "Mama Put", null);
  assert.equal((await ask("ada", "bayo")).others, null, "four payers are not enough");
  chosen("u4", "rent");
  chosen("u5", "food");
  assert.equal((await ask("ada", "bayo")).others.category, "food");
  await sell("bayo", null, null);
  const s = await ask("ada", "bayo");
  assert.deepEqual([s.business, s.others], [null, null], "nobody is labelled unless they sell");
});

test("lists and totals a seller's payments from other Coven users", async () => {
  await sell("ada", "Ada Stores", null);
  const body = (await call(business.GET, "ada", "http://t/api/business?from=2026-01-01T00:00:00Z")).body;
  assert.deepEqual(body.sales.map((x) => [x.id, x.amount, x.from]), [["p3", 100, "bayo"]]);
  const totals = salesTotals(body.sales, new Date("2026-01-05T23:00:00Z"));
  assert.deepEqual([totals.month, totals.monthCount, totals.customers], [100, 1, 1]);
  assert.equal((await sell("ada", "  ", null)).status, 400);
});

const insights = await load("lib/insights.ts");

test("puts six months and each day of this month on the user's calendar", async () => {
  pay("old", "ada", "bayo", 25, "10", { created_at: "2025-12-10T10:00:00Z" });
  // 23:30 on 31 January in London is already February in Lagos (getTimezoneOffset() is -60).
  pay("late", "ada", "bayo", 7, "31", { created_at: "2026-01-31T23:30:00Z" });
  const get = async (query) => (await call(tracking.GET, "ada", `http://t/api/tracking?${query}`)).body;
  const m = await get("from=2025-12-31T23:00:00Z&to=2026-01-31T22:59:59Z&month=2026-01&tz=-60");
  assert.deepEqual(m.trend.map((t) => t.month), ["2025-08", "2025-09", "2025-10", "2025-11", "2025-12", "2026-01"]);
  assert.deepEqual([m.trend[4].out, m.trend[5].out, m.trend[5].in, m.moneyOut], [25, 40, 100, 40]);
  assert.deepEqual([m.daily.length, m.daily[2], m.daily[3], m.dailyBefore[9]], [31, 30, 10, 25]);
  assert.deepEqual(m.accounts, ["Main", "Family"]);
  const next = await get("from=2026-01-31T23:00:00Z&to=2026-02-28T22:59:59Z&month=2026-02&tz=-60");
  assert.deepEqual([next.moneyOut, next.daily[0]], [7, 7]);
});

test("compares with the same days last month and says where the month is heading", () => {
  const { comparedWith, projected, perDay, monthsEnding, daysIn } = insights;
  assert.deepEqual(comparedWith([10, 5, 0], [20, 10, 99], 2), { then: 30, percent: 50, more: false });
  assert.deepEqual(comparedWith([10, 10], [5, 5, 10], 2), { then: 20, percent: 0, more: false });
  assert.equal(comparedWith([10], [0], 1), null);
  assert.equal(projected(70, 7, 28), 280);
  assert.equal(projected(70, 3, 28), null);
  assert.equal(perDay(30, 29, 31), 10);
  assert.deepEqual(monthsEnding("2026-02", 3), ["2025-12", "2026-01", "2026-02"]);
  assert.equal(daysIn("2028-02"), 29);
});

const cashRoute = await load("app/api/cash/route.ts");
const cashCall = (user, method, body, query = "") => call(cashRoute[method], user, `http://t/api/cash${query}`, method, body);
const january = async (user) =>
  (await call(tracking.GET, user, "http://t/api/tracking?from=2026-01-01T00:00:00Z&to=2026-01-31T23:59:59Z&month=2026-01&tz=0")).body;

test("counts cash written down in the month, its limits and charts, but not against the wallet", async () => {
  await budget("ada", "PUT", { category: "transport", limit: 50 });
  const saved = await cashCall("ada", "POST", { amount: 15, currency: "USD", category: "transport", note: "keke fare", at: "2026-01-09T12:00:00Z" });
  assert.equal(saved.status, 200, saved.body.error);
  const m = await january("ada");
  assert.deepEqual([m.moneyOut, m.cash, m.moneyIn, m.daily[8], m.trend[5].out], [55, 15, 100, 15, 55]);
  assert.equal(m.byCategory.find((g) => g.id === "transport").amount, 15);
  assert.deepEqual(m.byAccount.map((g) => [g.id, g.amount]), [["Main", 36], ["Cash", 15], ["Family", 4]]);
  assert.equal(m.budgets[0].spent, 15);
  const [item] = m.spending.filter((s) => s.cash);
  assert.deepEqual([item.title, item.canSort, item.cash.amount, item.cash.currency], ["keke fare", false, 15, "USD"]);
  assert.equal((await january("bayo")).cash, 0);
});

test("lets only its owner change or delete a cash entry", async () => {
  await cashCall("ada", "POST", { amount: 15, currency: "USD", at: "2026-01-09T12:00:00Z" });
  const id = db.cash_expenses[0].id;
  const change = { id, amount: 20, currency: "USD", category: "food", at: "2026-01-09T12:00:00Z" };
  assert.equal((await cashCall("bayo", "PUT", change)).status, 400);
  await cashCall("bayo", "DELETE", undefined, `?id=${id}`);
  assert.equal(db.cash_expenses.length, 1);
  assert.equal((await cashCall("ada", "PUT", change)).status, 200);
  assert.deepEqual([db.cash_expenses[0].amount_usdc, db.cash_expenses[0].category], [20, "food"]);
  await cashCall("ada", "DELETE", undefined, `?id=${id}`);
  assert.equal(db.cash_expenses.length, 0);
});

test("refuses cash that makes no sense", async () => {
  for (const body of [{ amount: 0, currency: "USD" }, { amount: 5, currency: "ZZZ" }, { amount: 5, currency: "USD", category: "boats" }, { amount: 5, currency: "USD", at: "2999-01-01T00:00:00Z" }]) {
    assert.equal((await cashCall("ada", "POST", body)).status, 400);
  }
  assert.equal((db.cash_expenses ?? []).length, 0);
});

const { adviceFor } = await load("lib/advice.ts");

test("says what went well, what to watch and what to do next", () => {
  const advice = adviceFor({
    current: true,
    lastMonth: "Nov",
    spent: 150,
    spentBefore: 200,
    moneyIn: 400,
    kept: 250,
    categories: [
      { id: "food", label: "Food", amount: 90, before: 40 },
      { id: "transport", label: "Transport", amount: 20, before: 80 },
      { id: "none", label: "Not sorted", amount: 40, before: 0 },
    ],
    limits: [{ category: "transport", label: "Transport", level: "over", over: 5, left: 0, perDay: 0 }],
  });
  const titles = (tone) => advice.filter((a) => a.tone === tone).map((a) => a.title);
  assert.deepEqual(titles("watch"), ["Transport is over its limit", "Food is up"]);
  assert.deepEqual(titles("good"), ["You are spending less", "You kept 63% of your money", "Transport is down"]);
  assert.deepEqual(titles("next"), ["Say what your spending was for", "Set a limit for Food"]);
});

test("has nothing to say about an empty month", () => {
  assert.deepEqual(adviceFor({ current: true, lastMonth: "Nov", spent: 0, spentBefore: 0, moneyIn: 0, kept: 0, categories: [], limits: [] }), []);
});

test("one limit can cover everything spent in the month", async () => {
  await put("ada", "p1", "food");
  assert.equal((await budget("ada", "PUT", { category: "food", limit: 50 })).status, 200);
  assert.equal((await budget("ada", "PUT", { category: "all", limit: 45 })).status, 200);
  assert.deepEqual((await limits("ada")).map((b) => [b.category, b.spent]), [["all", 40], ["food", 30]]);
  assert.equal((await put("ada", "p1", "all")).status, 400, "it is not a category to file a payment under");
});

test("example earnings follow how long a lock was made for, and count no real money", async () => {
  const { demoMonthly, demoRateOf } = await load("lib/savings.ts");
  const opened = "2026-01-01T00:00:00Z";
  const lock = { kind: "lock", balance: 1200, openedAt: opened, date: Date.parse(opened) / 1000 + 180 * 86400 };
  assert.equal(demoRateOf(lock), 10);
  assert.equal(demoMonthly([lock, { kind: "target", balance: 240 }]), 11);
});
