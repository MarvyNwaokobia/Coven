// Scheduled money is private, only reminds, and moves on one turn at a time.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { installFakes, load } from "./helpers/fakes.mjs";

const { db, reset } = installFakes();
const scheduled = await load("app/api/scheduled/route.ts");
const { following, dueLabel } = await load("lib/schedule.ts");

const call = async (method, user, body, query = "") => {
  const res = await scheduled[method](
    new Request(`http://t/api/scheduled${query}`, { method, headers: { authorization: `Bearer tok-${user}`, "content-type": "application/json" }, body: body && JSON.stringify(body) })
  );
  return { status: res.status, body: await res.json() };
};
const rent = { name: "Rent", to: "@Bayo", amount: 20, every: "month", date: "2026-01-31", category: "rent" };
const items = async (user) => (await call("GET", user)).body.items;

beforeEach(() => {
  reset();
  db.users = ["ada", "bayo"].map((id) => ({ id, username: id }));
});

test("a monthly date keeps its day after a short month", () => {
  assert.equal(following("2026-01-31", "month", 31), "2026-02-28");
  assert.equal(following("2026-02-28", "month", 31), "2026-03-31");
  assert.equal(following("2026-12-05", "month", 5), "2027-01-05");
  assert.equal(following("2026-12-29", "week", 29), "2027-01-05");
  assert.deepEqual([dueLabel(-1), dueLabel(0), dueLabel(3)], ["1 day late", "Due today", "In 3 days"]);
});

test("adds one for its owner only, and refuses what cannot be paid", async () => {
  assert.equal((await call("POST", "ada", rent)).status, 200);
  assert.deepEqual((await items("ada")).map((s) => [s.name, s.to, s.amount, s.nextDate]), [["Rent", "bayo", 20, "2026-01-31"]]);
  assert.deepEqual(await items("bayo"), []);
  for (const wrong of [{ to: "nobody" }, { to: "ada" }, { amount: null }, { amount: -1 }, { date: "2026-02-31" }, { every: "day" }, { name: " " }]) {
    assert.equal((await call("POST", "ada", { ...rent, ...wrong })).status, 400, JSON.stringify(wrong));
  }
});

test("marking a turn paid twice moves it once, and only for its owner", async () => {
  await call("POST", "ada", rent);
  const [{ id }] = await items("ada");
  assert.equal((await call("PUT", "bayo", { id })).status, 400);
  await call("PUT", "ada", { id, from: "2026-01-31" });
  await call("PUT", "ada", { id, from: "2026-01-31" });
  assert.equal((await items("ada"))[0].nextDate, "2026-02-28");
  await call("DELETE", "bayo", undefined, `?id=${id}`);
  assert.equal((await items("ada")).length, 1);
  await call("DELETE", "ada", undefined, `?id=${id}`);
  assert.equal((await items("ada")).length, 0);
});
