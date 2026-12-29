// People are found by name, or by a whole phone number and never by part of one.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { installFakes, load } from "./helpers/fakes.mjs";

const { db, reset } = installFakes();
const search = await load("app/api/users/search/route.ts");

const find = async (q) => {
  const res = await search.GET(new Request(`http://t/api/users/search?q=${encodeURIComponent(q)}`, { headers: { authorization: "Bearer tok-ada" } }));
  return (await res.json()).users.map((u) => u.username);
};

beforeEach(() => {
  reset();
  db.users = [
    { id: "ada", username: "ada" },
    { id: "bayo", username: "bayo", display_name: "Bayo A", phone: "+2348012345678" },
  ];
});

test("finds by name, or by the whole number", async () => {
  assert.deepEqual(await find("@bay"), ["bayo"]);
  assert.deepEqual(await find("+234 801 234 5678"), ["bayo"]);
});

test("does not find by part of a number, or by slipping in another condition", async () => {
  assert.deepEqual(await find("80123456"), []);
  assert.deepEqual(await find("+234801234"), []);
  assert.deepEqual(await find("zz%,phone.ilike.%801%"), []);
});
