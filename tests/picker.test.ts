import assert from "node:assert/strict";
import test from "node:test";

import { pickWords } from "../lib/domain/picker-service";
import type { WordCandidate } from "../lib/domain/types";

const makeCandidate = (index: number, weak = true): WordCandidate => ({
  id: `w_${index}`,
  text: `word${index}`,
  lemma: `word${index}`,
  level: "B1",
  familiarityScore: weak ? 1 : 4,
  wrongCount: weak ? 2 : 0,
  reviewCount: weak ? 3 : 1,
  daysSinceLastReview: weak ? 10 : 2,
  isDue: weak,
  isNew: !weak,
  category: weak ? "weak" : "new",
});

test("pickWords returns n unique words", () => {
  const candidates = Array.from({ length: 20 }, (_, index) => makeCandidate(index, index < 18));
  const result = pickWords(candidates, 10, "weak_first");

  assert.equal(result.pickedWords.length, 10);
  assert.equal(new Set(result.pickedWords.map((word) => word.id)).size, 10);
  assert.equal(result.gate2.pass, true);
});
