// Accounts split up the money in one wallet: what goes in by hand or by rule, what is spent from
// them, and what the server refuses.
import { test } from "node:test";
import { callRoute, installFakes, load, makeChecker } from "./helpers/fakes.mjs";

const { db, world, reset } = installFakes();

const list = await load("app/api/accounts/route.ts");
const one = await load("app/api/accounts/[accountId]/route.ts");
const money = await load("app/api/accounts/money/route.ts");
const spend = await load("app/api/accounts/spend/route.ts");

const call = async (handler, who, method, body, params) => {
  const res = await handler(
    new Request("http://test.local", {
      method,
      headers: { authorization: `Bearer tok-${who}`, "content-type": "application/json" },
      body: method === "GET" || method === "DELETE" ? undefined : JSON.stringify(body ?? {}),
    }),
    { params: Promise.resolve(params ?? {}) }
  );
  return { status: res.status, body: await res.json() };
};

test("accounts", async (t) => {
  const { check, report } = makeChecker();
  reset();
  db.users = ["alice", "bob"].map((n) => ({ id: n, username: n, circle_wallet_id: "w-" + n, wallet_address: "0x" + n }));
  world.walletUsdc = 100;

  const summary = async (who = "alice") => (await call(list.GET, who, "GET")).body;
  // Everyone also has Savings, which these rules never fill.
  const balances = async () => (await summary()).accounts.filter((a) => a.name !== "Savings").map((a) => `${a.name}:${a.balance}`).join();
  const id = (name) => db.accounts.find((a) => a.name === name)?.id;
  const later = () => new Date(Date.now() + 1000).toISOString();
  const incoming = (pid, amount, extra = {}) =>
    db.payments.push({ id: pid, from_user_id: "bob", to_user_id: "alice", amount_usdc: amount, status: "completed", created_at: later(), ...extra });

  try {
    const starters = (await summary("bob")).accounts.map((a) => `${a.name}:${a.balance}`).join();
    check("someone new starts with the usual accounts", starters === "Savings:0,Flex:0,Emergency:0,Family:0,Friends:0", starters);
    await summary("bob");
    check("they are created once", db.accounts.length === 5);
    const savingsId = db.accounts.find((a) => a.name === "Savings").id;
    let fixed = await call(one.PATCH, "bob", "PATCH", { name: "Vault" }, { accountId: savingsId });
    check("Savings cannot be renamed", fixed.status === 400 && /keeps its name/.test(fixed.body.error), fixed);
    fixed = await call(one.DELETE, "bob", "DELETE", null, { accountId: savingsId });
    check("Savings cannot be deleted", fixed.status === 400 && db.accounts.length === 5, fixed);
    db.accounts = db.accounts.filter((a) => a.id !== savingsId);
    await summary("bob");
    check("someone without a Savings account gets one back, and nothing else", db.accounts.length === 5);
    reset();
    db.users = ["alice", "bob"].map((n) => ({ id: n, username: n, circle_wallet_id: "w-" + n, wallet_address: "0x" + n }));
    world.walletUsdc = 100;

    incoming("before", 500, { created_at: "2020-01-01T00:00:00Z" });
    let r = await callRoute(list, "alice", { name: "Family", autoType: "percent", autoValue: 20 });
    check("an account is created", r.status === 200, r);
    await callRoute(list, "alice", { name: "Emergency", autoType: "fixed", autoValue: 30 });
    await callRoute(list, "alice", { name: "Flex" });
    r = await callRoute(list, "alice", { name: "family" });
    check("a name is used once", r.status === 400 && /already have/.test(r.body.error), r);
    r = await callRoute(list, "alice", { name: "Bills", autoType: "percent", autoValue: 81 });
    check("percentages cannot pass 100 together", r.status === 400 && /up to 80%/.test(r.body.error), r);
    check("money from before a rule is left alone", (await balances()) === "Family:0,Emergency:0,Flex:0");

    incoming("salary", 100);
    check("money in is split by percent and fixed amount", (await balances()) === "Family:20,Emergency:30,Flex:0", await balances());
    check("reading again splits nothing more", (await balances()) === "Family:20,Emergency:30,Flex:0");
    check("the rest of the wallet is unassigned", (await summary()).unassigned === 50);

    world.walletUsdc = 140;
    incoming("small", 10);
    check("a split never gives out more than arrived", (await balances()) === "Family:22,Emergency:38,Flex:0", await balances());

    r = await callRoute(money, "alice", { toId: id("Flex"), amountUsdc: "40" });
    check("money can be added by hand", r.status === 200 && (await balances()).endsWith("Flex:40"), r);
    r = await callRoute(money, "alice", { toId: id("Flex"), amountUsdc: "41" });
    check("but only what is free in the wallet", r.status === 400 && /free in your wallet/.test(r.body.error), r);
    r = await callRoute(money, "alice", { fromId: id("Flex"), toId: id("Family"), amountUsdc: "15" });
    check("money moves between accounts", r.status === 200 && (await balances()) === "Family:37,Emergency:38,Flex:25", await balances());
    r = await callRoute(money, "alice", { fromId: id("Flex"), amountUsdc: "26" });
    check("an account cannot give more than it holds", r.status === 400, r);
    r = await callRoute(money, "bob", { toId: id("Flex"), amountUsdc: "1" });
    check("another user cannot touch it", r.status === 400 && /not found/.test(r.body.error), r);

    db.payments.push({ id: "sent", from_user_id: "alice", to_user_id: "bob", amount_usdc: 30, status: "completed", created_at: later() });
    r = await callRoute(spend, "alice", { accountId: id("Family"), paymentId: "sent" });
    let family = (await summary()).accounts.find((a) => a.name === "Family");
    check("a payment comes out of the account chosen", r.status === 200 && family.balance === 7 && family.spentThisMonth === 30, family);
    r = await callRoute(spend, "alice", { accountId: id("Flex"), paymentId: "sent" });
    check("a payment is counted once", r.status === 400 && /already counted/.test(r.body.error), r);
    r = await callRoute(spend, "alice", { accountId: id("Flex"), paymentId: "salary" });
    check("money received cannot be counted as spent", r.status === 400, r);

    r = await call(one.PATCH, "alice", "PATCH", { autoType: "none" }, { accountId: id("Emergency") });
    incoming("after", 100);
    check("a removed rule stops taking money", r.status === 200 && (await balances()) === "Family:27,Emergency:38,Flex:25", await balances());

    const family2 = (await summary()).accounts.find((a) => a.name === "Family");
    check("each entry says what was left after it", family2.recent[0].after === family2.balance, family2.recent);
    check("older entries undo the newer ones", family2.recent[1].after === family2.balance - family2.recent[0].amount, family2.recent);
    r = await call(one.PATCH, "alice", "PATCH", { name: "Home people" }, { accountId: id("Family") });
    check("an account can be renamed, keeping its money and rule", r.status === 200 && (await balances()).startsWith("Home people:27") && db.accounts[0].auto_type === "percent", r);
    r = await call(one.PATCH, "alice", "PATCH", { name: "Family" }, { accountId: id("Home people") });

    r = await call(one.DELETE, "alice", "DELETE", null, { accountId: id("Emergency") });
    check("deleting an account frees its money", r.status === 200 && (await balances()) === "Family:27,Flex:25", await balances());

    // Money sent to an account's code, or paid against a request made from it, lands there.
    const { fillFromPayment } = await load("lib/server/accounts.ts");
    incoming("coded", 12);
    await fillFromPayment("alice", id("Flex"), "coded", 12);
    check("a payment into an account fills it and nothing else", (await balances()) === "Family:27,Flex:37", await balances());
    await fillFromPayment("alice", id("Flex"), "coded", 12);
    check("it is not counted twice", (await balances()) === "Family:27,Flex:37");
    incoming("other", 5);
    await fillFromPayment("bob", id("Flex"), "other", 5);
    check("nobody else's account can be named", db.account_entries.every((e) => e.user_id === "alice" || e.account_id !== id("Flex")));
  } finally {
    await report(t);
  }
});
