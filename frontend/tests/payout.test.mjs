// The payout screens' sums and checks. No provider is connected.
import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./helpers/fakes.mjs";

const { quotePayout, recipientError, emptyRecipient, recipientLine } = await load("lib/payout.ts");

test("typed in local currency, that figure arrives and the fee is added", () => {
  const q = quotePayout(120, "local", 12);
  assert.equal(q.receive, 120);
  assert.equal(q.pay, 10.11);
  assert.equal(q.fee, 0.11);
  assert.ok((q.pay - q.fee) * 12 >= 120);
});

test("typed in USDC, the fee comes out of it", () => {
  assert.deepEqual(quotePayout(10, "usdc", 12), { pay: 10, fee: 0.1, receive: 118.8 });
});

test("details are checked by country", () => {
  const with_ = (country, part) => recipientError({ ...emptyRecipient(country), name: "Ama Mensah", ...part });
  assert.equal(with_("NG", { institution: "GTBank", number: "0123456789" }), null);
  assert.match(with_("NG", { institution: "GTBank", number: "123" }), /10-digit/);
  assert.match(with_("NG", { number: "0123456789" }), /bank/);
  assert.equal(with_("GH", { institution: "MTN", number: "0241234567" }), null);
  assert.match(with_("GH", { number: "0241234567" }), /network/);
  assert.equal(with_("GB", { sortCode: "12-34-56", number: "12345678" }), null);
  assert.match(with_("GB", { sortCode: "12", number: "12345678" }), /sort code/);
  assert.equal(with_("QA", { number: "QA58DOHB00001234567890ABCDEFG" }), null);
  assert.match(with_("QA", { number: "1234" }), /IBAN/);
  assert.match(with_("NG", { institution: "GTBank", number: "0123456789", name: " " }), /name/);
  assert.equal(recipientLine({ ...emptyRecipient("NG"), institution: "GTBank", number: "0123456789" }), "GTBank ···· 6789");
});
