// "Other" can say what it was; only for Other, only the payer's own, and kept short.
import assert from "node:assert/strict";
import { test } from "node:test";
import { callRoute, installFakes, load } from "./helpers/fakes.mjs";

const { db, reset } = installFakes();
const route = await load("app/api/categories/route.ts");
const { detailsOf } = await load("lib/server/categories.ts");

test("what Other was", async () => {
  reset();
  db.users = [{ id: "ada", username: "ada" }, { id: "bob", username: "bob" }];
  db.payments = [{ id: "p1", from_user_id: "ada", to_user_id: "bob", amount_usdc: 5, status: "completed" }];
  const put = (body) => callRoute({ POST: route.PUT }, "ada", { ref: "p1", ...body });

  assert.equal((await put({ category: "other", detail: "  Gym   membership, monthly, at the new place " })).status, 200);
  assert.equal(db.payment_categories[0].detail, "Gym membership, monthly, at th");
  assert.equal((await detailsOf("ada")).get("p1"), "Gym membership, monthly, at th");
  assert.equal((await detailsOf("bob")).size, 0);

  await put({ category: "other" });
  assert.equal(db.payment_categories.length, 1);
  assert.equal(db.payment_categories[0].detail, undefined);

  await put({ category: "food", detail: "ignored" });
  assert.equal(db.payment_categories[0].detail, undefined);
});
