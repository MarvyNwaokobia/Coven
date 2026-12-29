// Auto-save without a chain: what stays permitted, what the screens are told, and that it is off without a keeper.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { installFakes, load } from "./helpers/fakes.mjs";

const { db, world, reset } = installFakes();
const { reservedUnits, rulesOf, runAutoSaves, autoSaveReady } = await load("lib/server/auto-save.ts");

beforeEach(() => {
  reset();
  world.missingTables = [];
  const row = (position_id, amount_usdc, turns_left) => ({ user_id: "ada", vault: "v", position_id, amount_usdc, period_seconds: 604800, turns_left });
  db.auto_saves = [row(1, 5, 4), row(2, 2.5, 2), row(3, 9, 0)];
});

test("keeps permitted only what the turns still to come need", async () => {
  assert.equal(await reservedUnits("ada", "v"), 25_000_000n);
  assert.equal(await reservedUnits("ada", "v", 1), 5_000_000n);
  assert.equal(await reservedUnits("someone else", "v"), 0n);
});

test("shows only the ones still running", async () => {
  assert.deepEqual([...(await rulesOf("ada", "v"))], [
    [1, { amount: 5, every: "every week", turnsLeft: 4 }],
    [2, { amount: 2.5, every: "every week", turnsLeft: 2 }],
  ]);
});

test("is off before the database is ready or without a keeper", async () => {
  world.missingTables = ["auto_saves"];
  assert.equal(await reservedUnits("ada", "v"), 0n);
  delete process.env.SAVINGS_KEEPER_PRIVATE_KEY;
  assert.equal(await autoSaveReady(), false);
  assert.deepEqual(await runAutoSaves(), { saved: 0, skipped: 0, ended: 0, failed: 0 });
});
