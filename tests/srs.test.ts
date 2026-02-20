import assert from "node:assert/strict";
import test from "node:test";

import { applySrsUpdate } from "../lib/domain/learning-service";

test("SRS update for remembered word increases interval", () => {
  const now = new Date("2026-02-20T00:00:00.000Z");
  const updated = applySrsUpdate(
    {
      familiarityScore: 3,
      easeFactor: 2.5,
      intervalDays: 2,
      wrongCount: 1,
      reviewCount: 5,
    },
    5,
    now,
  );

  assert.equal(updated.intervalDays, 5);
  assert.equal(updated.easeFactor, 2.6);
  assert.equal(updated.wrongCount, 1);
});

test("SRS update for forgotten word resets interval", () => {
  const now = new Date("2026-02-20T00:00:00.000Z");
  const updated = applySrsUpdate(
    {
      familiarityScore: 4,
      easeFactor: 2.5,
      intervalDays: 5,
      wrongCount: 0,
      reviewCount: 2,
    },
    1,
    now,
  );

  assert.equal(updated.intervalDays, 1);
  assert.equal(updated.easeFactor, 2.3);
  assert.equal(updated.wrongCount, 1);
});
