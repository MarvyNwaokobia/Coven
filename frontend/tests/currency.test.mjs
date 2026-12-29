// Display currency follows the device location: time zone first, locale region second.
import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./helpers/fakes.mjs";

const { detectCurrency, getCurrency } = await load("lib/currency.ts");

test("time zone decides the currency", () => {
  assert.equal(detectCurrency("Africa/Accra", ["en-US"]), "GHS");
  assert.equal(detectCurrency("Africa/Nairobi", []), "KES");
});

test("falls back to the locale region, then to NGN", () => {
  assert.equal(detectCurrency("Europe/Paris", ["fr", "en-ZA"]), "ZAR");
  assert.equal(detectCurrency("Europe/Paris", ["fr-FR"]), "EUR");
  assert.equal(detectCurrency("Etc/UTC", ["en"]), "NGN");
  assert.equal(detectCurrency(undefined, []), "NGN");
});

test("rejects unsupported currency codes", () => {
  assert.equal(getCurrency("XYZ"), null);
  assert.equal(getCurrency("ghs")?.code, "GHS");
});

test("the list covers currencies worldwide, each with a name and symbol", async () => {
  const { DISPLAY_CURRENCIES } = await load("lib/currency.ts");
  const codes = DISPLAY_CURRENCIES.map((c) => c.code);
  assert.ok(codes.length > 140);
  assert.equal(new Set(codes).size, codes.length);
  assert.ok(DISPLAY_CURRENCIES.every((c) => c.name && c.symbol && c.countries.length));
  assert.equal(codes[0], "NGN");
  assert.equal(getCurrency("jpy")?.name, "Japanese Yen");
});
