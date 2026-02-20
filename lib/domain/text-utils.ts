const WORD_REGEX = /[a-zA-Z']+/g;

export const tokenizeWords = (text: string): string[] => {
  const matches = text.match(WORD_REGEX);
  if (!matches) {
    return [];
  }
  return matches.map((word) => word.toLowerCase());
};

export const normalizeWord = (word: string): string => {
  return word.trim().toLowerCase().replace(/[^a-z']/g, "");
};

export const stemWord = (word: string): string => {
  const normalized = normalizeWord(word);

  if (normalized.length <= 3) {
    return normalized;
  }

  if (normalized.endsWith("ies") && normalized.length > 4) {
    return `${normalized.slice(0, -3)}y`;
  }

  if (normalized.endsWith("ing") && normalized.length > 5) {
    return normalized.slice(0, -3);
  }

  if (normalized.endsWith("ed") && normalized.length > 4) {
    return normalized.slice(0, -2);
  }

  if (normalized.endsWith("es") && normalized.length > 4) {
    return normalized.slice(0, -2);
  }

  if (normalized.endsWith("s") && normalized.length > 3) {
    return normalized.slice(0, -1);
  }

  return normalized;
};

export const averageSentenceWordCount = (text: string): number => {
  const sentences = text
    .split(/[.!?。！？]/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);

  if (sentences.length === 0) {
    return 0;
  }

  const totalWords = sentences.reduce((sum, sentence) => sum + tokenizeWords(sentence).length, 0);
  return totalWords / sentences.length;
};
