// Nearby shows names only, to people who are both looking, and forgets them.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { installFakes, load } from "./helpers/fakes.mjs";

const { db, reset } = installFakes();
const nearby = await load("app/api/nearby/route.ts");

const call = async (method, user, body) => {
  const res = await nearby[method](
    new Request("http://t/api/nearby", { method, headers: { authorization: `Bearer tok-${user}`, "content-type": "application/json" }, body: body && JSON.stringify(body) })
  );
  return { status: res.status, body: await res.json() };
};
const here = { lat: 6.5244, lng: 3.3792, accuracy: 20 };
const look = (user, at = {}) => call("POST", user, { ...here, ...at });

beforeEach(() => {
  reset();
  db.users = ["ada", "bayo", "chi"].map((id) => ({ id, username: id }));
});

test("finds only those close by who are looking too, without saying where", async () => {
  await look("bayo", { lat: 6.5249 });
  await look("chi", { lat: 6.6 });
  const { body } = await look("ada");
  assert.deepEqual(body.people, [{ username: "bayo", avatar_url: null }]);
});

test("forgets whoever leaves or stops checking", async () => {
  await look("bayo");
  await call("DELETE", "bayo");
  assert.deepEqual((await look("ada")).body.people, []);
  await look("chi");
  db.nearby_presence.find((p) => p.user_id === "chi").seen_at = new Date(Date.now() - 120_000).toISOString();
  assert.deepEqual((await look("ada")).body.people, []);
  assert.deepEqual(db.nearby_presence.map((p) => p.user_id), ["ada"]);
});

test("refuses a place that is missing or too rough", async () => {
  for (const wrong of [{ lat: null }, { lat: 200 }, { accuracy: 5000 }]) assert.equal((await look("ada", wrong)).status, 400);
  assert.equal((db.nearby_presence ?? []).length, 0);
});
