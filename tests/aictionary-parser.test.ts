import assert from "node:assert/strict";
import test from "node:test";

import { __internal } from "../scripts/build-wordbooks-from-vendor";

test("parseAictionaryEntry extracts pronunciation and sense fields", () => {
  const parsed = __internal.parseAictionaryEntry({
    word: "abandon",
    pronunciation: "uh·bahn·duhn",
    definitions: [
      {
        pos: "verb",
        explanation_en: "To leave someone permanently.",
        explanation_cn: "永久离开某人。",
        example_en: "They abandoned the plan.",
        example_cn: "他们放弃了计划。",
      },
    ],
  });

  assert.ok(parsed);
  assert.equal(parsed.text, "abandon");
  assert.equal(parsed.pronunciation, "uh·bahn·duhn");
  assert.equal(parsed.partOfSpeech, "verb");
  assert.equal(parsed.senses.length, 1);
  assert.ok(parsed.definitionsZh.some((item) => item.includes("永久离开")));
  assert.ok(parsed.definitionsEn.some((item) => item.includes("leave someone")));
});

test("parseAictionaryEntry falls back to concise_definition", () => {
  const parsed = __internal.parseAictionaryEntry({
    word: "adapt",
    concise_definition: "v. 适应, 改编",
  });

  assert.ok(parsed);
  assert.equal(parsed.text, "adapt");
  assert.equal(parsed.partOfSpeech, "verb");
  assert.ok(parsed.definitionsZh.some((item) => item.includes("适应")));
});
