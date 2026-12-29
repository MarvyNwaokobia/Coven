// Paying a request with your own amount: less leaves the rest owed, more settles it.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { callRoute, installFakes, load } from "./helpers/fakes.mjs";

const { db, world, reset } = installFakes();
const route = await load("app/api/payments/[requestId]/pay/route.ts");
const later = new Date(Date.now() + 86_400_000).toISOString();
const WALLET = "0x" + "a".repeat(40);

beforeEach(() => {
  reset();
  db.users = [
    { id: "ada", username: "ada", circle_wallet_id: "w-ada", wallet_address: "0x" + "b".repeat(40) },
    { id: "bob", username: "bob", wallet_address: WALLET },
  ];
  db.payment_requests = [{ id: "r1", from_user_id: "bob", to_user_id: "ada", amount_usdc: 2, status: "pending", expires_at: later }];
});

const sent = (id, amount) =>
  world.transfers.push({ id, destinationAddress: WALLET, amounts: [String(amount)], txHash: "0x" + id.repeat(32), createDate: new Date().toISOString() });
const pay = (amountUsdc) => callRoute(route, "ada", { amountUsdc }, { requestId: "r1" });

test("paying less keeps the rest owed, and paying that settles it", async () => {
  sent("11", 1.5);
  assert.equal((await pay(1.5)).status, 200);
  const [request] = db.payment_requests;
  assert.deepEqual([request.status, request.amount_usdc], ["pending", 0.5]);
  assert.equal(db.payments[0].amount_usdc, 1.5);
  assert.match(db.activity[0].note, /still owed/);
  sent("22", 0.5);
  assert.equal((await pay(0.5)).status, 200);
  assert.equal(request.status, "paid");
});

test("paying more settles it and records what was sent", async () => {
  sent("33", 3);
  assert.equal((await pay(3)).status, 200);
  assert.equal(db.payment_requests[0].status, "paid");
  assert.equal(db.payments[0].amount_usdc, 3);
});

test("claiming an amount that was never sent records nothing", async () => {
  sent("44", 1);
  assert.notEqual((await pay(2)).status, 200);
  assert.equal(db.payments.length, 0);
  assert.equal(db.payment_requests[0].status, "pending");
});
