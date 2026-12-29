// The keyboard fixes slips as a word is finished, and leaves names, money words and real words alone.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { load } from "./helpers/fakes.mjs";

const require = createRequire(import.meta.url);
const { correction, suggestions, wordsFrom, wordBefore } = await load("lib/autocorrect.ts");
const words = wordsFrom([10, 20, 35].map((n) => require(`wordlist-english/english-words-${n}.json`)));
const fix = (text) => correction(text, text.length, words);

test("fixes swapped, missing, extra and neighbouring-key slips", () => {
  assert.equal(fix("paid for teh"), "the");
  assert.equal(fix("money for foid"), "food");
  assert.equal(fix("dinnner"), "dinner");
  assert.equal(fix("my frend"), "friend");
  assert.equal(fix("Tranport"), "Transport");
});

test("adds the apostrophe and the capital I", () => {
  assert.equal(fix("i dont"), "don't");
  assert.equal(fix("so i"), "I");
});

test("leaves real words, local words, names and handles as typed", () => {
  for (const text of ["rent", "for jollof", "abeg", "send to Chinelo", "pay @bayo", "USDC", "ok", "item 4tb", "thanks bro", "for keke", "my owo", "last month's"]) {
    assert.equal(fix(text), null, text);
  }
});

test("leaves a word the writer asked to keep", () => {
  assert.equal(correction("frend", 5, words, new Set(["frend"])), null);
});

test("offers what was typed first, then what it may have meant", () => {
  const offered = suggestions("frend", 5, words);
  assert.equal(offered[0], "frend");
  assert.ok(offered.includes("friend"));
  assert.ok(offered.length <= 3);
});

test("reads the word just before the cursor", () => {
  assert.equal(wordBefore("school fees", 6), "school");
  assert.equal(wordBefore("school "), "");
});
