import assert from "node:assert/strict";
import test from "node:test";

import { evaluateQuality } from "../lib/domain/quality-gate-service";

test("quality gate detects missing words", () => {
  const result = evaluateQuality({
    targetWords: ["adapt", "balance"],
    draft: {
      level: "B1",
      wordList: ["adapt", "balance"],
      paragraphs: [
        {
          en: "Mia wanted to adapt quickly to the new class.",
          zh: "Mia 想快速适应新班级。",
          highlightedWords: ["adapt"],
        },
        {
          en: "She practiced every night.",
          zh: "她每天晚上都练习。",
          highlightedWords: [],
        },
        {
          en: "After a week, she felt confident.",
          zh: "一周后她更有信心了。",
          highlightedWords: [],
        },
      ],
    },
  });

  assert.equal(result.pass, false);
  assert.deepEqual(result.missingWords, ["balance"]);
});

test("quality gate passes complete story", () => {
  const result = evaluateQuality({
    targetWords: ["adapt", "balance", "focus"],
    draft: {
      level: "B1",
      wordList: ["adapt", "balance", "focus"],
      paragraphs: [
        {
          en: "Mia learned to adapt to a new routine and keep her balance in stressful moments.",
          zh: "Mia 学会适应新节奏，并在压力时保持平衡。",
          highlightedWords: ["adapt", "balance"],
        },
        {
          en: "She used a notebook to focus on one task each afternoon.",
          zh: "她每天下午用笔记本专注做一件事。",
          highlightedWords: ["focus"],
        },
        {
          en: "By Friday, her classmates noticed she was calm and effective.",
          zh: "到周五，同学们发现她更冷静也更高效。",
          highlightedWords: [],
        },
      ],
    },
  });

  assert.equal(result.pass, true);
  assert.equal(result.missingWords.length, 0);
});
