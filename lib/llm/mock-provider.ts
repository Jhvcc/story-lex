import type { LlmProvider, LlmRepairInput, LlmStoryInput, StoryDraft } from "@/lib/domain/types";

const splitWords = (words: string[], paragraphCount: number): string[][] => {
  const chunks: string[][] = Array.from({ length: paragraphCount }, () => []);
  words.forEach((word, index) => {
    chunks[index % paragraphCount].push(word);
  });
  return chunks;
};

const createParagraphs = (input: LlmStoryInput): StoryDraft["paragraphs"] => {
  const groupedWords = splitWords(input.words, input.paragraphCount);

  return groupedWords.map((words, index) => {
    const safeWords = words.length > 0 ? words : [input.words[index % input.words.length]];
    const en = `On day ${index + 1}, Mia joined a small challenge at school. She tried to use ${safeWords
      .map((word) => `**${word}**`)
      .join(", ")} in real conversations, and each use made her feel more confident.`;

    const zh = `在第${index + 1}天，Mia 参加了学校的小挑战。她尝试在真实对话中使用${safeWords.join("、")}，每次使用都让她更有信心。`;

    return {
      en,
      zh,
      highlightedWords: safeWords,
    };
  });
};

const sanitizeWordList = (words: string[]): string[] => {
  return Array.from(new Set(words.map((word) => word.trim()).filter(Boolean)));
};

export const createMockProvider = (): LlmProvider => {
  return {
    name: "mock",
    model: "mock-storylex-v1",
    async generateStory(input: LlmStoryInput) {
      const uniqueWords = sanitizeWordList(input.words);
      return {
        paragraphs: createParagraphs({ ...input, words: uniqueWords }),
        wordList: uniqueWords,
        level: input.level,
      };
    },
    async repairStory(input: LlmRepairInput) {
      const fixedWordSet = sanitizeWordList(input.words);
      const rebuilt: StoryDraft = {
        paragraphs: createParagraphs({
          level: input.level,
          words: fixedWordSet,
          length: input.length,
          paragraphCount: Math.min(5, Math.max(3, input.original.paragraphs.length || 3)),
          style: "neutral",
        }),
        wordList: fixedWordSet,
        level: input.level,
      };

      return rebuilt;
    },
  };
};
