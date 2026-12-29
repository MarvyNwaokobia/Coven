// Who owes what: both directions of unpaid requests and split shares, and one reminder a day.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { callRoute, installFakes, load } from "./helpers/fakes.mjs";

const { db, reset } = installFakes();
const route = await load("app/api/owed/route.ts");
const { owedFor } = await load("lib/server/owed.ts");
const later = new Date(Date.now() + 86_400_000).toISOString();
const earlier = new Date(Date.now() - 86_400_000).toISOString();

beforeEach(() => {
  reset();
  db.users = ["ada", "bob", "cy"].map((id) => ({ id, username: id }));
  db.users.push({ id: "gone", username: "deleted_abc" });
  db.payment_requests = [
    { id: "r1", from_user_id: "ada", to_user_id: "bob", amount_usdc: 5, status: "pending", expires_at: later, created_at: earlier },
    { id: "r2", from_user_id: "cy", to_user_id: "ada", amount_usdc: 3, status: "pending", expires_at: later, created_at: earlier },
    { id: "old", from_user_id: "ada", to_user_id: "bob", amount_usdc: 9, status: "pending", expires_at: earlier, created_at: earlier },
    { id: "paid", from_user_id: "ada", to_user_id: "bob", amount_usdc: 9, status: "paid", expires_at: later, created_at: earlier },
  ];
  db.splits = [
    { id: "s1", creator_id: "ada", circle_id: "c1", description: "Dinner", status: "open", deadline: later, created_at: earlier },
    { id: "s2", creator_id: "bob", circle_id: "c1", description: "Taxi", status: "open", deadline: earlier, created_at: earlier },
  ];
  db.split_members = [
    { split_id: "s1", user_id: "cy", amount_owed_usdc: 4, paid: false },
    { split_id: "s1", user_id: "bob", amount_owed_usdc: 4, paid: true },
    { split_id: "s1", user_id: "gone", amount_owed_usdc: 4, paid: false },
    { split_id: "s2", user_id: "ada", amount_owed_usdc: 2, paid: false },
  ];
});

const brief = (list) => list.map((o) => `${o.id}:${o.username}:${o.amount}`).sort();
const remind = (id, personId) => callRoute(route, "ada", { id, personId });

test("lists what is unpaid both ways, leaving out paid, expired and deleted", async () => {
  const { toYou, byYou } = await owedFor("ada");
  assert.deepEqual(brief(toYou), ["r1:bob:5", "s1:cy:4"]);
  assert.deepEqual(brief(byYou), ["r2:cy:3", "s2:bob:2"]);
  assert.equal(byYou.find((o) => o.id === "s2").late, true);
});

test("a reminder reaches the person once a day and moves no money", async () => {
  assert.equal((await remind("s1", "cy")).status, 200);
  const [sent] = db.activity;
  assert.deepEqual([sent.user_id, sent.type, sent.actor_id, sent.amount_usdc], ["cy", "payment_reminder", "ada", 4]);
  assert.ok((await owedFor("ada")).toYou.find((o) => o.id === "s1").remindedAt);
  assert.match((await remind("s1", "cy")).body.error, /last day/);
  assert.equal(db.activity.length, 1);
  assert.equal(db.payments.length, 0);
});

test("you can only remind someone about what they owe you", async () => {
  for (const [id, person] of [["r2", "cy"], ["s2", "bob"], ["s1", "bob"], ["paid", "bob"]]) {
    assert.equal((await remind(id, person)).status, 400);
  }
  assert.equal(db.activity.length, 0);
});

test("open invoices count as owed, and an overdue one can still be chased", async () => {
  db.invoices = [
    { id: "i1", from_user_id: "ada", to_user_id: "bob", total_usdc: 83, items: [{ name: "Rice" }, { name: "Delivery" }], status: "open", due_date: "2020-01-01", created_at: earlier },
    { id: "i2", from_user_id: "cy", to_user_id: "ada", total_usdc: 7, items: [{ name: "Work" }], status: "open", due_date: null, created_at: earlier },
    { id: "i3", from_user_id: "ada", to_user_id: "bob", total_usdc: 9, items: [{ name: "Old" }], status: "paid", due_date: null, created_at: earlier },
  ];
  const { toYou, byYou } = await owedFor("ada");
  const bill = toYou.find((o) => o.id === "i1");
  assert.deepEqual([bill.kind, bill.amount, bill.what, bill.overdue, bill.late], ["invoice", 83, "Rice, Delivery", true, false]);
  assert.ok(byYou.some((o) => o.id === "i2" && o.kind === "invoice"));
  assert.ok(!toYou.some((o) => o.id === "i3"));
  assert.equal((await remind("i1", "bob")).status, 200);
});
