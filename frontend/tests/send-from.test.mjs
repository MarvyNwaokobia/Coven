// What the amount screen allows.
import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./helpers/fakes.mjs";

const { checkAmount } = await load("lib/sendFrom.ts");
const show = (n) => `$${n}`;
const main = { id: "", name: "Main", balance: 80 };
const flex = { id: "f", name: "Flex", balance: 30 };

test("allows what the chosen place holds", () => {
  assert.deepEqual(checkAmount(30, flex, 100, show), {});
  assert.deepEqual(checkAmount(80, main, 100, show), {});
});

test("stops at the wallet balance and at an account's balance", () => {
  assert.match(checkAmount(101, main, 100, show).stop, /\$100/);
  assert.match(checkAmount(31, flex, 100, show).stop, /Flex only holds \$30/);
});

test("only warns when Main is short but the wallet is not", () => {
  const result = checkAmount(90, main, 100, show);
  assert.equal(result.stop, undefined);
  assert.match(result.note, /your accounts/);
});

test("says nothing until the balance is known", () => {
  assert.deepEqual(checkAmount(500, { id: "", name: "Main", balance: null }, null, show), {});
});
