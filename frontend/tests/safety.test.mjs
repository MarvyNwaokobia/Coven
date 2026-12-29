// Scam requests: new people are flagged, and blocking declines and stops further requests.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { callRoute, installFakes, load } from "./helpers/fakes.mjs";

const { db, world, reset } = installFakes();
const blocks = await load("app/api/blocks/route.ts");
const requests = await load("app/api/payments/request/route.ts");
const { owedFor } = await load("lib/server/owed.ts");
const later = new Date(Date.now() + 86_400_000).toISOString();
const ask = (id, from) => ({ id, from_user_id: from, to_user_id: "ada", amount_usdc: 2, status: "pending", expires_at: later, created_at: later });

beforeEach(() => {
  reset();
  world.missingTables = [];
  db.users = ["ada", "bob", "mal"].map((id) => ({ id, username: id }));
  db.payments = [{ id: "p1", from_user_id: "ada", to_user_id: "bob", status: "completed" }];
  db.payment_requests = [ask("r1", "bob"), ask("r2", "mal"), ask("r3", "mal")];
});

test("flags a requester you have never paid", async () => {
  const known = Object.fromEntries((await owedFor("ada")).byYou.map((o) => [o.username, o.known]));
  assert.deepEqual(known, { bob: true, mal: false });
});

test("blocking declines what they asked, tells them nothing and stops new requests", async () => {
  assert.equal((await callRoute(blocks, "ada", { requestId: "r2" })).status, 200);
  assert.deepEqual(db.payment_requests.map((r) => r.status), ["pending", "rejected", "rejected"]);
  assert.equal(db.activity.length, 0);
  const again = await callRoute(requests, "mal", { toUsername: "ada", amountUsdc: 2 });
  assert.equal(again.status, 403);
  assert.equal(db.payment_requests.length, 3);
  await callRoute(blocks, "ada", { unblock: "mal" });
  assert.equal(db.blocks.length, 0);
});

test("only the person asked can block from a request", async () => {
  assert.equal((await callRoute(blocks, "bob", { requestId: "r2" })).status, 400);
  assert.equal(db.blocks.length, 0);
});

test("says so before the database is ready, and leaves the request", async () => {
  world.missingTables = ["blocks"];
  assert.match((await callRoute(blocks, "ada", { requestId: "r2" })).body.error, /not switched on/);
  assert.equal(db.payment_requests[1].status, "pending");
});
