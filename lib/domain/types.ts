export type Strategy = "random" | "weak_first";
export type StoryLevel = "A2" | "B1" | "B2";
export type StoryLength = "short" | "medium" | "long";

export type CandidateCategory = "due" | "weak" | "new";

export type WordCandidate = {
  id: string;
  text: string;
  lemma: string;
  level: string;
  familiarityScore: number;
  wrongCount: number;
  reviewCount: number;
  daysSinceLastReview: number;
  isDue: boolean;
  isNew: boolean;
  category: CandidateCategory;
};

export type CandidateStats = {
  total: number;
  dueCount: number;
  weakCount: number;
  newCount: number;
};

export type GateResult = {
  gateName: "Gate-1" | "Gate-2" | "Gate-3" | "Gate-4";
  pass: boolean;
  action: "accept" | "repair" | "regenerate" | "fallback";
  issues: string[];
  metadata?: Record<string, unknown>;
};

export type PickedWordMeta = {
  wordId: string;
  weight: number;
  category: CandidateCategory;
};

export type PickResult = {
  pickedWords: WordCandidate[];
  pickedMeta: PickedWordMeta[];
  gate2: GateResult;
  strategyUsed: Strategy;
  strategyDegraded: boolean;
  pickedDistribution: {
    dueRatio: number;
    weakRatio: number;
    newRatio: number;
    lowFamiliarityRatio: number;
  };
};

export type StoryParagraphDraft = {
  en: string;
  zh: string;
  highlightedWords: string[];
};

export type StoryDraft = {
  paragraphs: StoryParagraphDraft[];
  wordList: string[];
  level: StoryLevel;
};

export type GenerationMeta = {
  model: string;
  promptVersion: string;
  latencyMs: number;
  attempt: number;
};

export type QualityReport = {
  pass: boolean;
  missingWords: string[];
  issues: string[];
  action: "accept" | "repair" | "regenerate";
  qualityScore: number;
  gate4: GateResult;
};

export type PolicyAdjustment = {
  key: string;
  value: string | number | boolean;
  reason: string;
};

export type LlmStoryInput = {
  level: StoryLevel;
  words: string[];
  length: StoryLength;
  paragraphCount: number;
  style: string;
};

export type LlmRepairInput = {
  original: StoryDraft;
  issues: string[];
  words: string[];
  level: StoryLevel;
  length: StoryLength;
};

export type LlmProvider = {
  name: string;
  model: string;
  generateStory: (input: LlmStoryInput) => Promise<StoryDraft>;
  repairStory: (input: LlmRepairInput) => Promise<StoryDraft>;
};
