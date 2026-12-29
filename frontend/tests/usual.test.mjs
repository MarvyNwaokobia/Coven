// "Usual now" is people paid more than once around this time of day, on the payer's clock.
import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./helpers/fakes.mjs";

const { usualNow } = await load("lib/usual.ts");
const now = Date.parse("2026-03-10T07:30:00Z");
const at = (to, day, time) => ({ to, at: `2026-0${day}T${time}:00Z` });

test("ranks those paid most around this time", () => {
  const paid = [at("driver", "3-09", "07:00"), at("driver", "3-08", "08:45"), at("driver", "3-07", "07:10"), at("cafe", "3-09", "06:00"), at("cafe", "3-05", "09:00"), at("once", "3-09", "07:30"), at("night", "3-09", "20:00"), at("night", "3-08", "20:00")];
  assert.deepEqual(usualNow(paid, now, 0), ["driver", "cafe"]);
});

test("uses the phone's own clock, across midnight, and forgets old habits", () => {
  // Lagos is an hour ahead, so its offset is -60.
  assert.deepEqual(usualNow([at("a", "3-09", "09:00"), at("a", "3-08", "09:00")], now, -60), ["a"]);
  const late = Date.parse("2026-03-10T23:30:00Z");
  assert.deepEqual(usualNow([at("b", "3-09", "00:45"), at("b", "3-08", "01:00")], late, 0), ["b"]);
  assert.deepEqual(usualNow([{ to: "c", at: "2025-01-01T07:30:00Z" }, { to: "c", at: "2025-01-02T07:30:00Z" }], now, 0), []);
});
