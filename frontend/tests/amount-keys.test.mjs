// The number pad's rules for building an amount.
import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./helpers/fakes.mjs";

const { pressKey } = await load("lib/amountKeys.ts");
const type = (keys) => keys.reduce((value, key) => pressKey(value, key).value, "");

test("builds an amount with one decimal point", () => {
  assert.equal(type(["1", "2", ".", "5", ".", "0"]), "12.50");
  assert.equal(type(["."]), "0.");
  assert.equal(type(["0", "5"]), "5");
});

test("stops at six decimal places", () => {
  assert.equal(type(["1", ".", "1", "2", "3", "4", "5", "6", "7"]), "1.123456");
});

test("deletes at the cursor and clears", () => {
  assert.deepEqual(pressKey("125", "back", 2, 2), { value: "15", caret: 1 });
  assert.equal(pressKey("125", "back", 0, 3).value, "");
  assert.equal(pressKey("125", "clear").value, "");
});

test("types and deletes text for the search keyboard", async () => {
  const { typeKey } = await load("lib/amountKeys.ts");
  assert.deepEqual(typeKey("yn", "e", 1, 1), { value: "yen", caret: 2 });
  assert.equal(typeKey("yen", "back").value, "ye");
  assert.equal(typeKey("yen", " ", 0, 3).value, " ");
});
