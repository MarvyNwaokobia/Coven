import test from "node:test";
import assert from "node:assert/strict";
import { installFakes, load } from "./helpers/fakes.mjs";

const { db, reset } = installFakes();
const profile = await load("app/api/users/[username]/route.ts");

async function look(who, username) {
  const headers = who ? { authorization: `Bearer tok-${who}` } : {};
  const res = await profile.GET(new Request("http://test.local", { headers }), { params: Promise.resolve({ username }) });
  return { status: res.status, body: await res.json() };
}

test("other people's totals and wallet address stay private", async () => {
  reset();
  db.users = ["ada", "bob"].map((id) => ({ id, username: id, wallet_address: "0x" + id }));
  const [alice, bob] = db.users;
  Object.assign(bob, { total_sent: 40, total_received: 90 });

  const signedOut = await look(null, bob.username);
  assert.equal(signedOut.status, 401);
  assert.equal(signedOut.body.user, undefined);

  const other = await look(alice.username, bob.username);
  assert.equal(other.status, 200);
  assert.equal(other.body.user.username, bob.username);
  for (const key of ["total_sent", "total_received", "wallet_address"]) assert.equal(other.body.user[key], undefined, key);

  const own = await look(bob.username, bob.username);
  assert.equal(own.body.user.total_sent, 40);
  assert.equal(own.body.user.total_received, 90);
  assert.equal(own.body.user.wallet_address, undefined);
});
