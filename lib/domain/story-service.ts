import { DEFAULT_PROMPT_VERSION, GENERATION_TIMEOUT_MS } from "@/lib/constants";
import { averageSentenceWordCount } from "@/lib/domain/text-utils";
import type { GateResult, GenerationMeta, LlmProvider, StoryDraft, StoryLength, StoryLevel } from "@/lib/domain/types";
import { AppError, ErrorCode } from "@/lib/errors";
import { getLlmProvider } from "@/lib/llm/provider";

type GenerateStoryInput = {
  level: StoryLevel;
  words: string[];
  length: StoryLength;
  paragraphCount: number;
  style: string;
  attempt: number;
  provider?: LlmProvider;
};

type GenerateStoryOutput = {
  draft: StoryDraft;
  gate3: GateResult;
  generationMeta: GenerationMeta;
  degradedByRepair: boolean;
};

type RepairStoryInput = {
  original: StoryDraft;
  issues: string[];
  words: string[];
  level: StoryLevel;
  length: StoryLength;
  attempt: number;
  provider?: LlmProvider;
};

const withTimeout = async <T>(promise: Promise<T>, timeoutMs: number): Promise<T> => {
  let timeoutHandle: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutHandle = setTimeout(() => {
      reject(new AppError(ErrorCode.GENERATION_TIMEOUT, "LLM generation timed out", 504));
    }, timeoutMs);
  });

  try {
    const result = await Promise.race([promise, timeoutPromise]);
    return result as T;
  } finally {
    if (timeoutHandle) {
      clearTimeout(timeoutHandle);
    }
  }
};

const evaluateGate3 = (draft: StoryDraft): GateResult => {
  const issues: string[] = [];

  if (draft.paragraphs.length < 3 || draft.paragraphs.length > 5) {
    issues.push("paragraph_count_out_of_range");
  }

  if (draft.paragraphs.some((paragraph) => !paragraph.en?.trim() || !paragraph.zh?.trim())) {
    issues.push("missing_en_or_zh");
  }

  const allEnglishText = draft.paragraphs.map((paragraph) => paragraph.en).join(" ");
  const avgSentenceLength = averageSentenceWordCount(allEnglishText);
  if (avgSentenceLength < 8 || avgSentenceLength > 20) {
    issues.push(`avg_sentence_length_out_of_range(${avgSentenceLength.toFixed(2)})`);
  }

  return {
    gateName: "Gate-3",
    pass: issues.length === 0,
    action: issues.length === 0 ? "accept" : "repair",
    issues,
    metadata: {
      paragraphCount: draft.paragraphs.length,
      avgSentenceLength,
    },
  };
};

export const generateStoryDraft = async (input: GenerateStoryInput): Promise<GenerateStoryOutput> => {
  const provider = input.provider ?? getLlmProvider();
  const startedAt = Date.now();

  const initialDraft = await withTimeout(
    provider.generateStory({
      level: input.level,
      words: input.words,
      length: input.length,
      paragraphCount: input.paragraphCount,
      style: input.style,
    }),
    GENERATION_TIMEOUT_MS,
  );

  let gate3 = evaluateGate3(initialDraft);
  let finalDraft = initialDraft;
  let degradedByRepair = false;

  if (!gate3.pass) {
    const repaired = await withTimeout(
      provider.repairStory({
        original: initialDraft,
        issues: gate3.issues,
        words: input.words,
        level: input.level,
        length: input.length,
      }),
      GENERATION_TIMEOUT_MS,
    );

    const repairedGate = evaluateGate3(repaired);
    if (repairedGate.pass) {
      finalDraft = repaired;
      gate3 = repairedGate;
      degradedByRepair = true;
    }
  }

  const generationMeta: GenerationMeta = {
    model: provider.model,
    promptVersion: DEFAULT_PROMPT_VERSION,
    latencyMs: Date.now() - startedAt,
    attempt: input.attempt,
  };

  return {
    draft: finalDraft,
    gate3,
    generationMeta,
    degradedByRepair,
  };
};

export const repairStoryDraft = async (input: RepairStoryInput): Promise<GenerateStoryOutput> => {
  const provider = input.provider ?? getLlmProvider();
  const startedAt = Date.now();

  const repairedDraft = await withTimeout(
    provider.repairStory({
      original: input.original,
      issues: input.issues,
      words: input.words,
      level: input.level,
      length: input.length,
    }),
    GENERATION_TIMEOUT_MS,
  );

  const gate3 = evaluateGate3(repairedDraft);
  const generationMeta: GenerationMeta = {
    model: provider.model,
    promptVersion: DEFAULT_PROMPT_VERSION,
    latencyMs: Date.now() - startedAt,
    attempt: input.attempt,
  };

  return {
    draft: repairedDraft,
    gate3,
    generationMeta,
    degradedByRepair: true,
  };
};
