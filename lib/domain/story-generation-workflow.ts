import type { StoryLength, StoryLevel, Strategy } from "@/lib/domain/types";
import { getWordCandidates } from "@/lib/domain/wordbook-service";
import { pickWords } from "@/lib/domain/picker-service";
import { generateStoryDraft, repairStoryDraft } from "@/lib/domain/story-service";
import { evaluateQuality } from "@/lib/domain/quality-gate-service";
import { getTodayReviewList } from "@/lib/domain/learning-service";
import { recordGateEvent, recordGenerationRun } from "@/lib/domain/feedback-service";
import { MAX_GENERATION_ATTEMPTS, SEED_USER_ID } from "@/lib/constants";
import { AppError, ErrorCode } from "@/lib/errors";
import { createId } from "@/lib/id";
import { prisma } from "@/lib/db/prisma";

type GenerateWorkflowInput = {
  userId?: string;
  wordBookId: string;
  n: number;
  strategy: Strategy;
  level: StoryLevel;
  length: StoryLength;
  style?: string;
};

export const runGenerateStoryWorkflow = async (input: GenerateWorkflowInput) => {
  const userId = input.userId ?? SEED_USER_ID;
  const style = input.style ?? "neutral";
  const today = new Date();
  const requestId = createId("req");

  const { candidates, candidateStats, gate1 } = await getWordCandidates({
    userId,
    wordBookId: input.wordBookId,
    n: input.n,
    today,
    level: input.level,
  });

  await recordGateEvent({ requestId, gate: gate1 });

  const pickResult = pickWords(candidates, input.n, input.strategy);
  await recordGateEvent({ requestId, gate: pickResult.gate2 });

  const pickedWords = pickResult.pickedWords;
  const pickedWordTexts = pickedWords.map((word) => word.text);

  let lastErrorCode: string | undefined;
  let lastErrorMessage: string | undefined;
  let lastErrorDetails: unknown;
  let lastAttempt = 0;

  for (let attempt = 1; attempt <= MAX_GENERATION_ATTEMPTS; attempt += 1) {
    lastAttempt = attempt;
    try {
      let storyOutput = await generateStoryDraft({
        level: input.level,
        words: pickedWordTexts,
        length: input.length,
        paragraphCount: 4,
        style,
        attempt,
      });

      await recordGateEvent({ requestId, gate: storyOutput.gate3 });

      let quality = evaluateQuality({
        targetWords: pickedWordTexts,
        draft: storyOutput.draft,
      });

      await recordGateEvent({ requestId, gate: quality.gate4 });

      if (!quality.pass) {
        const repairIssues =
          quality.missingWords.length > 0
            ? [...quality.issues, `must_include_words(${quality.missingWords.join(",")})`]
            : quality.issues;

        storyOutput = await repairStoryDraft({
          original: storyOutput.draft,
          issues: repairIssues,
          words: pickedWordTexts,
          level: input.level,
          length: input.length,
          attempt,
        });

        await recordGateEvent({ requestId, gate: storyOutput.gate3 });

        quality = evaluateQuality({
          targetWords: pickedWordTexts,
          draft: storyOutput.draft,
        });

        await recordGateEvent({ requestId, gate: quality.gate4 });
      }

      if (!quality.pass) {
        lastErrorCode = ErrorCode.QUALITY_GATE_FAIL;
        lastErrorMessage = quality.issues.length > 0 ? `Gate-4 failed: ${quality.issues.join("; ")}` : "Gate-4 failed";
        lastErrorDetails = {
          missingWords: quality.missingWords,
          issues: quality.issues,
          action: quality.action,
        };
        await recordGenerationRun({
          requestId,
          attempt,
          model: storyOutput.generationMeta.model,
          promptVersion: storyOutput.generationMeta.promptVersion,
          latencyMs: storyOutput.generationMeta.latencyMs,
          gate1Pass: gate1.pass,
          gate2Pass: pickResult.gate2.pass,
          gate3Pass: storyOutput.gate3.pass,
          gate4Pass: false,
          qualityScore: quality.qualityScore,
          finalAction: quality.action,
          errorCode: ErrorCode.QUALITY_GATE_FAIL,
        });
        continue;
      }

      const storyId = createId("st");

      await prisma.$transaction(async (tx) => {
        await tx.story.create({
          data: {
            id: storyId,
            requestId,
            userId,
            wordBookId: input.wordBookId,
            level: input.level,
            length: input.length,
            style,
            status: "published",
            degraded: pickResult.strategyDegraded || storyOutput.degradedByRepair,
          },
        });

        await tx.storyParagraph.createMany({
          data: storyOutput.draft.paragraphs.map((paragraph, index) => ({
            id: createId("sp"),
            storyId,
            paragraphIndex: index,
            en: paragraph.en,
            zh: paragraph.zh,
            highlightedWords: paragraph.highlightedWords,
          })),
        });

        await tx.storyWord.createMany({
          data: pickedWords.map((word) => ({
            storyId,
            wordId: word.id,
            sourceCategory: word.category,
            pickedWeight:
              pickResult.pickedMeta.find((meta) => meta.wordId === word.id)?.weight ?? undefined,
          })),
          skipDuplicates: true,
        });
      });

      await recordGenerationRun({
        storyId,
        requestId,
        attempt,
        model: storyOutput.generationMeta.model,
        promptVersion: storyOutput.generationMeta.promptVersion,
        latencyMs: storyOutput.generationMeta.latencyMs,
        gate1Pass: gate1.pass,
        gate2Pass: pickResult.gate2.pass,
        gate3Pass: storyOutput.gate3.pass,
        gate4Pass: true,
        qualityScore: quality.qualityScore,
        finalAction: "accept",
      });

      await prisma.$transaction([
        prisma.feedbackEvent.updateMany({
          where: {
            requestId,
            storyId: null,
          },
          data: {
            storyId,
          },
        }),
        prisma.storyGenerationRun.updateMany({
          where: {
            requestId,
            storyId: null,
          },
          data: {
            storyId,
          },
        }),
      ]);

      return {
        degraded: false,
        storyId,
        requestId,
        paragraphs: storyOutput.draft.paragraphs,
        wordList: pickedWords.map((word) => ({ id: word.id, text: word.text })),
        gateSummary: {
          gate1,
          gate2: pickResult.gate2,
          gate3: storyOutput.gate3,
          gate4: quality.gate4,
        },
        pickedMeta: pickResult.pickedMeta,
        pickedDistribution: pickResult.pickedDistribution,
        strategyUsed: pickResult.strategyUsed,
        strategyDegraded: pickResult.strategyDegraded,
        candidateStats,
      };
    } catch (error) {
      let errorCode: string = ErrorCode.INTERNAL_ERROR;
      if (error instanceof AppError) {
        lastErrorCode = error.code;
        lastErrorMessage = error.message;
        lastErrorDetails = error.details;
        errorCode = error.code;
      } else if (error instanceof Error) {
        lastErrorCode = ErrorCode.INTERNAL_ERROR;
        lastErrorMessage = error.message;
      }

      await recordGenerationRun({
        requestId,
        attempt,
        model: process.env.LLM_MODEL ?? "unknown",
        promptVersion: process.env.PROMPT_VERSION ?? "v1",
        latencyMs: 0,
        gate1Pass: gate1.pass,
        gate2Pass: pickResult.gate2.pass,
        gate3Pass: false,
        gate4Pass: false,
        finalAction: "regenerate",
        errorCode,
      });

      if (attempt === MAX_GENERATION_ATTEMPTS) {
        break;
      }
    }
  }

  const recentStories = await prisma.story.findMany({
    where: {
      userId,
      wordBookId: input.wordBookId,
    },
    include: {
      paragraphs: {
        orderBy: {
          paragraphIndex: "asc",
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 3,
  });

  const todayReviewList = await getTodayReviewList(userId, input.wordBookId, today);

  await recordGenerationRun({
    requestId,
    attempt: Math.max(1, lastAttempt),
    model: process.env.LLM_MODEL ?? "unknown",
    promptVersion: process.env.PROMPT_VERSION ?? "v1",
    latencyMs: 0,
    gate1Pass: gate1.pass,
    gate2Pass: pickResult.gate2.pass,
    gate3Pass: false,
    gate4Pass: false,
    finalAction: "fallback",
    errorCode: lastErrorCode ?? ErrorCode.MAX_ATTEMPTS_EXCEEDED,
  });

  return {
    degraded: true,
    reason: lastErrorCode ?? ErrorCode.MAX_ATTEMPTS_EXCEEDED,
    attempts: Math.max(1, lastAttempt),
    requestId,
    message: "Generation degraded to fallback content",
    error: {
      code: lastErrorCode ?? ErrorCode.MAX_ATTEMPTS_EXCEEDED,
      message: lastErrorMessage,
      details: lastErrorDetails,
    },
    fallback: {
      todayReviewList,
      recentStories: recentStories.map((story) => ({
        storyId: story.id,
        createdAt: story.createdAt,
        preview: story.paragraphs[0]?.en ?? "",
      })),
    },
    gateSummary: {
      gate1,
      gate2: pickResult.gate2,
    },
  };
};
