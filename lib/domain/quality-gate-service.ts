import { normalizeWord, stemWord, tokenizeWords } from "@/lib/domain/text-utils";
import type { GateResult, QualityReport, StoryDraft } from "@/lib/domain/types";

type QualityInput = {
  targetWords: string[];
  draft: StoryDraft;
};

const expandTokenForms = (token: string): string[] => {
  const normalized = normalizeWord(token);
  if (!normalized) {
    return [];
  }

  const forms = new Set<string>([normalized, stemWord(normalized)]);

  if (normalized.endsWith("ing") && normalized.length > 5) {
    const base = normalized.slice(0, -3);
    forms.add(base);
    if (/(.)\1$/.test(base)) {
      forms.add(base.slice(0, -1));
    }
    if (!base.endsWith("e")) {
      forms.add(`${base}e`);
    }
  }

  if (normalized.endsWith("ed") && normalized.length > 4) {
    const base = normalized.slice(0, -2);
    forms.add(base);
    if (/(.)\1$/.test(base)) {
      forms.add(base.slice(0, -1));
    }
    if (!base.endsWith("e")) {
      forms.add(`${base}e`);
    }
  }

  if (normalized.endsWith("es") && normalized.length > 4) {
    const base = normalized.slice(0, -2);
    forms.add(base);
    if (base.endsWith("i")) {
      forms.add(`${base.slice(0, -1)}y`);
    }
  }

  return Array.from(forms).filter(Boolean);
};

const buildWordSet = (text: string, highlightedWords: string[] = []): Set<string> => {
  const tokens = tokenizeWords(text);
  const highlights = highlightedWords.flatMap((word) => expandTokenForms(word));
  return new Set(tokens.flatMap((token) => expandTokenForms(token)).concat(highlights));
};

const findMissingWords = (targetWords: string[], text: string, highlightedWords: string[]): string[] => {
  const set = buildWordSet(text, highlightedWords);

  return targetWords.filter((word) => {
    const normalized = normalizeWord(word);
    const stemmed = stemWord(word);
    return !set.has(normalized) && !set.has(stemmed);
  });
};

const detectStuffingRisk = (targetWords: string[], text: string): { riskScore: number; issue?: string } => {
  const tokens = tokenizeWords(text);
  if (tokens.length === 0) {
    return { riskScore: 1, issue: "empty_en_content" };
  }

  const targetSet = new Set(targetWords.map((word) => normalizeWord(word)));
  const targetTokenCount = tokens.filter((token) => targetSet.has(normalizeWord(token))).length;
  const ratio = targetTokenCount / tokens.length;

  if (ratio > 0.25) {
    return { riskScore: ratio, issue: `word_stuffing_ratio_high(${ratio.toFixed(2)})` };
  }

  return { riskScore: ratio };
};

const evaluateDistribution = (targetWords: string[], paragraphs: StoryDraft["paragraphs"]): string[] => {
  const issues: string[] = [];
  const targetSet = new Set(targetWords.map((word) => normalizeWord(word)));

  const containsTarget = paragraphs.map((paragraph) => {
    const tokens = tokenizeWords(paragraph.en);
    return tokens.some((token) => targetSet.has(normalizeWord(token)));
  });

  if (containsTarget.some((value) => !value)) {
    issues.push("target_words_not_distributed_across_paragraphs");
  }

  return issues;
};

export const evaluateQuality = ({ targetWords, draft }: QualityInput): QualityReport => {
  const issues: string[] = [];

  if (draft.paragraphs.some((paragraph) => !paragraph.en.trim() || !paragraph.zh.trim())) {
    issues.push("missing_en_zh_pair");
  }

  const wholeEnText = draft.paragraphs.map((paragraph) => paragraph.en).join("\n");
  const highlightedWords = draft.paragraphs.flatMap((paragraph) => paragraph.highlightedWords ?? []);
  const missingWords = findMissingWords(targetWords, wholeEnText, highlightedWords);

  if (missingWords.length > 0) {
    issues.push(`missing_words(${missingWords.join(",")})`);
  }

  issues.push(...evaluateDistribution(targetWords, draft.paragraphs));

  const stuffing = detectStuffingRisk(targetWords, wholeEnText);
  if (stuffing.issue) {
    issues.push(stuffing.issue);
  }

  const qualityScore = Math.max(0, 100 - missingWords.length * 15 - issues.length * 5 - stuffing.riskScore * 10);
  const pass = missingWords.length === 0 && !issues.includes("missing_en_zh_pair");

  let action: "accept" | "repair" | "regenerate" = "accept";
  if (!pass) {
    action = missingWords.length <= 3 ? "repair" : "regenerate";
  }

  const gate4: GateResult = {
    gateName: "Gate-4",
    pass,
    action,
    issues,
    metadata: {
      missingWordCount: missingWords.length,
      qualityScore,
    },
  };

  return {
    pass,
    missingWords,
    issues,
    action,
    qualityScore,
    gate4,
  };
};
