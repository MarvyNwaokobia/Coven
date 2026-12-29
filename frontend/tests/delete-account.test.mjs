// Deleting an account: refused while money or shared plans are tied to it, and afterwards the
// private records are gone while other people's payment history stays.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { callRoute, installFakes, load } from "./helpers/fakes.mjs";

const { db, world, reset } = installFakes();
const route = await load("app/api/account/delete/route.ts");
const { isRetired } = await load("lib/server/delete-account.ts");
const { getAuthedUser } = await load("lib/supabase.ts");

// Sign-in ids are UUIDs, and the client library insists on it.
const ADA = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  reset();
  world.walletUsdc = 0;
  world.missingTables = [];
  db.users = [
    { id: ADA, username: "ada", email: "ada@x.com", full_name: "Ada", circle_wallet_id: "w-ada", wallet_address: "0x1" },
    { id: "bob", username: "bob", email: "bob@x.com" },
  ];
  db.payments = [{ id: "p1", from_user_id: ADA, to_user_id: "bob", amount_usdc: 5 }];
  db.profile_details = [{ user_id: ADA, full_name: "Ada L" }, { user_id: "bob", full_name: "Bob" }];
  db.cash_expenses = [{ id: "c1", user_id: ADA }];
  db.scheduled_payments = [{ id: "s1", user_id: "bob", to_username: "ada" }];
  db.payment_requests = [{ id: "r1", from_user_id: "bob", to_user_id: ADA, status: "pending" }];
});

const remove = (username = "ada") => callRoute(route, ADA, { username });
const untouched = () => db.users[0].username === "ada" && db.profile_details.length === 2 && db.deletedSignIns.length === 0;

test("removes what is private, keeps payments, and takes the name off", async () => {
  const { status, body } = await remove("@Ada");
  assert.equal(status, 200, JSON.stringify(body) + world.errors.join("\n"));
  const [ada] = db.users;
  assert.match(ada.username, /^deleted_/);
  assert.equal(ada.email, null);
  assert.equal(ada.wallet_address, null);
  assert.equal(db.payments.length, 1);
  assert.deepEqual(db.profile_details.map((p) => p.user_id), ["bob"]);
  assert.equal(db.cash_expenses.length, 0);
  assert.equal(db.scheduled_payments[0].to_username, null);
  assert.equal(db.payment_requests[0].status, "cancelled");
  assert.deepEqual(db.deletedSignIns, [ADA]);
  assert.equal(await isRetired("ADA"), true);
  assert.equal(await isRetired("bob"), false);
  const request = new Request("http://x", { headers: { authorization: "Bearer tok-" + ADA } });
  assert.equal(await getAuthedUser(request), null);
});

test("needs the username typed", async () => {
  assert.equal((await remove("bob")).status, 400);
  assert.ok(untouched());
});

test("refuses while there is money in the wallet", async () => {
  world.walletUsdc = 2;
  const { status, body } = await remove();
  assert.equal(status, 400);
  assert.match(body.error, /money in your wallet/);
  assert.ok(untouched());
});

test("refuses while in an open circle goal", async () => {
  db.goal_members = [{ goal_id: "g1", user_id: ADA }];
  db.circle_goals = [{ id: "g1", status: "open" }];
  assert.match((await remove()).body.error, /circle goal/);
  assert.ok(untouched());
});

test("refuses before the database has been prepared", async () => {
  world.missingTables = ["retired_usernames"];
  assert.match((await remove()).body.error, /not set up/);
  assert.ok(untouched());
});
