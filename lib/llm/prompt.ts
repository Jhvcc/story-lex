import type { LlmRepairInput, LlmStoryInput } from "@/lib/domain/types";

export const createStoryPrompt = (input: LlmStoryInput): string => {
  return [
    "You are an English textbook writer.",
    "Write a coherent short story for English learners.",
    `Level: ${input.level}`,
    `Length: ${input.length}`,
    `Paragraph count: ${input.paragraphCount}`,
    `Style: ${input.style}`,
    "Target words:",
    input.words.join(", "),
    "Rules:",
    "1. Every target word must appear at least once in EN paragraphs.",
    "2. Use natural context and a clear plot.",
    "3. Keep sentences short and clear.",
    "4. Provide 3-5 paragraphs.",
    "5. After each English paragraph, provide fluent Chinese translation.",
    "Return strict JSON with shape:",
    '{"paragraphs":[{"en":"...","zh":"...","highlightedWords":["word1"]}],"wordList":["..."],"level":"B1"}',
  ].join("\n");
};

export const createRepairPrompt = (input: LlmRepairInput): string => {
  return [
    "Repair the story below according to issues.",
    `Level: ${input.level}`,
    `Length: ${input.length}`,
    "Target words:",
    input.words.join(", "),
    "Issues:",
    ...input.issues.map((issue, index) => `${index + 1}. ${issue}`),
    "Original JSON:",
    JSON.stringify(input.original),
    "Return strict JSON with the same shape as input.",
  ].join("\n");
};
