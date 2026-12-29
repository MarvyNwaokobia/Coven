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

test("looking someone up needs a sign-in and returns only their picture", async () => {
  reset();
  db.users = [
    { id: "ada", username: "ada" },
    { id: "bob", username: "bob", avatar_url: "https://example.test/bob.png", display_name: "Bob B", bio: "hi", wallet_address: "0xbob", total_sent: 40, total_received: 90 },
  ];

  const signedOut = await look(null, "bob");
  assert.equal(signedOut.status, 401);
  assert.equal(signedOut.body.user, undefined);

  for (const who of ["ada", "bob"]) {
    const seen = await look(who, "bob");
    assert.equal(seen.status, 200);
    assert.deepEqual(seen.body.user, { username: "bob", avatar_url: "https://example.test/bob.png" });
  }
});
