// The help bot: everyday ways of asking must reach the right written answer.
import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./helpers/fakes.mjs";

const { findAnswer, looksSecret, smallTalk, STARTERS } = await load("lib/help.ts");
const { HELP_ANSWERS, TOPICS, LINKS } = await load("lib/help-answers.ts");

const CASES = {
  scammed: ["someone scammed me, what do I do?", "i have been scamed", "I paid a fraudster"],
  "lost-phone": ["my phone was stolen"],
  signin: ["i cant log in"],
  external: ["can i send to binance"],
  request: ["how does request work?", "how do i send a request?", "ask someone to pay me"],
  decline: ["how do i pay a request", "decline a request"],
  receive: ["how can someone send me money"],
  send: ["how does send work"],
  cashout: ["how do i withdraw money"],
  owed: ["who owes me money"],
  "wrong-person": ["i sent money to wrong account", "can you reverse my payment", "how do I get a refund"],
  pin: ["I cant remember my pin", "reset pin", "change my password"],
  failed: ["my payment is pending", "transaction failed", "the money did not arrive"],
  stranger: ["a scammer is requesting money", "how do I report someone"],
  delete: ["delete my account", "I want to close my account"],
  cashout: ["withdraw to my bank", "convert to naira and send to bank"],
  split: ["split the dinner bill", "how to split bills", "share a restaurant bill"],
  budget: ["set a monthly limit", "track my spending"],
  notifications: ["notifications not working"],
  hacked: ["someone hacked my account"],
  fees: ["how much do you charge"],
  lock: ["what happens if I break a lock early"],
};

test("everyday questions reach the right answer", () => {
  const wrong = Object.entries(CASES).flatMap(([id, asks]) =>
    asks.map((q) => [q, findAnswer(q, true).answer?.id]).filter(([, got]) => got !== id).map(([q, got]) => `${q} -> ${got}, not ${id}`)
  );
  assert.deepEqual(wrong, []);
});

test("every answer is found by its own question, and nonsense finds none", () => {
  for (const h of HELP_ANSWERS) assert.equal(findAnswer(h.q, true).answer?.id, h.id);
  for (const q of ["what is the weather in london", "tell me a joke", "hello"]) assert.equal(findAnswer(q, true).answer, null, q);
  assert.equal(findAnswer("break a lock early", false).answer?.id === "lock", false);
  assert.equal(STARTERS.length, 5);
});

test("notices a PIN typed into the chat", () => {
  assert.equal(looksSecret("my pin is 123456"), true);
  assert.equal(looksSecret("I forgot my PIN"), false);
});

test("every answer can be browsed, and every link belongs to an answer", () => {
  const listed = TOPICS.flatMap((t) => t.ids);
  assert.deepEqual([...listed].sort(), HELP_ANSWERS.map((h) => h.id).sort());
  assert.deepEqual(Object.keys(LINKS).filter((id) => !listed.includes(id)), []);
});

test("greets back instead of saying it has no answer", () => {
  assert.match(smallTalk("Hello!"), /Hello/);
  assert.match(smallTalk("thank you"), /welcome/);
  assert.equal(smallTalk("hello I was scammed"), null);
});
