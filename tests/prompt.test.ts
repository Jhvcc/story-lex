import assert from "node:assert/strict";
import test from "node:test";

import { createStoryPrompt } from "../lib/llm/prompt";

test("story prompt includes all required target words", () => {
  const words = ["adapt", "focus", "balance"];
  const prompt = createStoryPrompt({
    level: "B1",
    words,
    length: "medium",
    paragraphCount: 4,
    style: "neutral",
  });

  for (const word of words) {
    assert.equal(prompt.includes(word), true);
  }

  assert.equal(prompt.includes("Return strict JSON"), true);
});
