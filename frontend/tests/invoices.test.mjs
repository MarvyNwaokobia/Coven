// Invoices: what can be sent, who can see one, and that only a real transfer marks it paid.
import assert from "node:assert/strict";
import { test } from "node:test";
import { callRoute, installFakes, load, makeChecker } from "./helpers/fakes.mjs";

const { db, world, reset } = installFakes();
const { totalOf, cleanItems, isOverdue } = await load("lib/invoices.ts");
const list = await load("app/api/invoices/route.ts");
const one = await load("app/api/invoices/[id]/route.ts");
const pay = await load("app/api/invoices/[id]/pay/route.ts");
const challenge = await load("app/api/circle/transfer-challenge/route.ts");
const blocks = await load("app/api/blocks/route.ts");

test("lines and totals", () => {
  assert.equal(totalOf([{ name: "a", qty: 3, price: 0.1 }, { name: "b", qty: 1, price: 2 }]), 2.3);
  assert.equal(cleanItems([{ name: "  Bag   of rice ", qty: 2, price: "40" }]).items[0].name, "Bag of rice");
  for (const bad of [[], [{ name: "", price: 1 }], [{ name: "a", qty: 1.5, price: 1 }], [{ name: "a", price: 0 }], [{ name: "a", price: "x" }]]) {
    assert.ok(cleanItems(bad).error, JSON.stringify(bad));
  }
  assert.equal(isOverdue({ status: "open", dueDate: "2026-01-01" }, "2026-01-02"), true);
  assert.equal(isOverdue({ status: "paid", dueDate: "2026-01-01" }, "2026-01-02"), false);
});

test("sending, seeing, declining and paying", async (t) => {
  const { check, report } = makeChecker();
  reset();
  db.users = ["sel", "cus", "eve"].map((n) => ({ id: n, username: n, circle_wallet_id: "w-" + n, wallet_address: "0x" + n }));
  world.walletUsdc = 1000;
  const items = [{ name: "Rice", qty: 2, price: 40 }, { name: "Delivery", qty: 1, price: 3 }];
  const send = (who, to, extra = {}) => callRoute(list, who, { toUsername: to, items, ...extra });
  const get = async (who, id) => {
    const res = await one.GET(new Request("http://test.local", { headers: { authorization: `Bearer tok-${who}` } }), { params: Promise.resolve({ id }) });
    return { status: res.status, body: await res.json() };
  };
  const act = (who, id, body) => callRoute(one, who, body, { id });

  try {
    let r = await send("sel", "cus", { note: "Thanks", dueDate: "2030-01-01" });
    const id = r.body.id;
    check("an invoice is sent with its total worked out", r.status === 200 && db.invoices[0].total_usdc === 83, r);
    check("and the customer is told", db.activity.some((a) => a.type === "invoice_received" && a.user_id === "cus"), db.activity);
    r = await send("sel", "cus");
    check("a stranger gets one at a time", r.status === 400 && /already have an invoice/.test(r.body.error), r);
    check("you cannot invoice yourself", (await send("sel", "sel")).status === 400);

    r = await get("cus", id);
    check("the customer sees it, and that the sender is new to them", r.status === 200 && r.body.invoice.mine === false && r.body.invoice.known === false, r);
    check("nobody else can", (await get("eve", id)).status === 400);
    check("only the sender cancels", (await act("cus", id, { action: "cancel" })).status === 400);
    check("only the customer declines", (await act("sel", id, { action: "decline" })).status === 400);

    r = await callRoute(challenge, "eve", { kind: "invoice", invoiceId: id });
    check("someone else cannot pay it", r.status === 409, r);
    r = await callRoute(challenge, "cus", { kind: "invoice", invoiceId: id });
    check("the PIN step is for the total, to the sender", r.status === 200 && JSON.stringify(world.transferChallenges.at(-1)).includes("0xsel") && JSON.stringify(world.transferChallenges.at(-1)).includes("83"), world.transferChallenges);
    r = await callRoute(pay, "cus", {}, { id });
    check("it is not paid without a transfer on the chain", r.status >= 400 && db.invoices[0].status === "open" && !db.payments?.length, r);

    const settle = (tag, amount) => world.transfers.push({ id: tag, destinationAddress: "0xsel", amounts: [String(amount)], txHash: "0x" + tag.repeat(32), createDate: new Date().toISOString() });
    const paidOne = db.invoices[0];
    settle("aa", 83);
    r = await callRoute(pay, "cus", {}, { id });
    check("a real transfer of the total marks it paid", r.status === 200 && paidOne.status === "paid" && db.payments.length === 1 && paidOne.payment_id === r.body.payment.id, r);
    check("and the sender is told", db.activity.some((a) => a.type === "invoice_paid" && a.user_id === "sel"), db.activity);
    check("it cannot be paid twice", (await callRoute(pay, "cus", {}, { id })).status === 409 && db.payments.length === 1);
    db.invoices.length = 0;
    db.payments.length = 0;
    world.transfers.length = 0;
    const again = (await send("sel", "cus")).body.id;

    r = await act("cus", again, { action: "decline", reason: "Wrong order" });
    check("declining keeps the reason", r.status === 200 && db.invoices[0].status === "declined" && db.invoices[0].decline_reason === "Wrong order", r);
    check("a declined one cannot be paid", (await callRoute(challenge, "cus", { kind: "invoice", invoiceId: again })).status === 409);

    const second = (await send("sel", "cus")).body.id;
    r = await callRoute(blocks, "cus", { invoiceId: second, report: false });
    check("blocking the sender declines what they sent", r.status === 200 && db.invoices[1].status === "declined", r);
    check("and stops more", (await send("sel", "cus")).status === 400);

    world.missingTables = ["invoices"];
    r = await send("sel", "eve");
    check("refused plainly before the database is ready", r.status === 400 && /not switched on/.test(r.body.error), r);
    world.missingTables = [];
  } finally {
    await report(t);
  }
});
