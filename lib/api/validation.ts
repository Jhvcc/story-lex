import { AppError, ErrorCode } from "@/lib/errors";
import type { StoryLength, StoryLevel, Strategy } from "@/lib/domain/types";

const isObject = (value: unknown): value is Record<string, unknown> => {
  return typeof value === "object" && value !== null;
};

const assertIn = <T extends string>(value: string, allowed: readonly T[], field: string): T => {
  if (!allowed.includes(value as T)) {
    throw new AppError(ErrorCode.INVALID_INPUT, `Invalid ${field}: ${value}`, 400);
  }
  return value as T;
};

export const parseGenerateStoryInput = (raw: unknown): {
  wordbookId: string;
  n: number;
  level: StoryLevel;
  strategy: Strategy;
  length: StoryLength;
} => {
  if (!isObject(raw)) {
    throw new AppError(ErrorCode.INVALID_INPUT, "Request body must be object", 400);
  }

  const wordbookId = String(raw.wordbookId ?? "").trim();
  const n = Number(raw.n);
  const level = assertIn(String(raw.level ?? ""), ["A2", "B1", "B2"] as const, "level");
  const strategy = assertIn(String(raw.strategy ?? ""), ["random", "weak_first"] as const, "strategy");
  const length = assertIn(String(raw.length ?? ""), ["short", "medium", "long"] as const, "length");

  if (!wordbookId) {
    throw new AppError(ErrorCode.INVALID_INPUT, "wordbookId is required", 400);
  }

  if (!Number.isInteger(n) || n <= 0 || n > 20) {
    throw new AppError(ErrorCode.INVALID_INPUT, "n must be an integer between 1 and 20", 400);
  }

  return {
    wordbookId,
    n,
    level,
    strategy,
    length,
  };
};

export const parseLearnSubmitInput = (raw: unknown): {
  storyId: string;
  wordScores: Array<{ wordId: string; score: number }>;
  timeSpentSec: number;
  completed: boolean;
} => {
  if (!isObject(raw)) {
    throw new AppError(ErrorCode.INVALID_INPUT, "Request body must be object", 400);
  }

  const storyId = String(raw.storyId ?? "").trim();
  const timeSpentSec = Number(raw.timeSpentSec ?? 0);
  const completed = Boolean(raw.completed);
  const scoresRaw = Array.isArray(raw.wordScores) ? raw.wordScores : [];

  const wordScores = scoresRaw.map((item) => {
    if (!isObject(item)) {
      throw new AppError(ErrorCode.INVALID_INPUT, "Invalid wordScores item", 400);
    }

    const wordId = String(item.wordId ?? "").trim();
    const score = Number(item.score);

    if (!wordId || !Number.isFinite(score)) {
      throw new AppError(ErrorCode.INVALID_INPUT, "wordScores items must have wordId and score", 400);
    }

    return {
      wordId,
      score,
    };
  });

  if (!storyId) {
    throw new AppError(ErrorCode.INVALID_INPUT, "storyId is required", 400);
  }

  if (!Number.isInteger(timeSpentSec) || timeSpentSec < 0) {
    throw new AppError(ErrorCode.INVALID_INPUT, "timeSpentSec must be a non-negative integer", 400);
  }

  return {
    storyId,
    wordScores,
    timeSpentSec,
    completed,
  };
};

export const parseStoryFeedbackInput = (raw: unknown): {
  storyId: string;
  difficultyScore: number;
  naturalnessScore: number;
  interestScore: number;
  comment?: string;
} => {
  if (!isObject(raw)) {
    throw new AppError(ErrorCode.INVALID_INPUT, "Request body must be object", 400);
  }

  const storyId = String(raw.storyId ?? "").trim();
  const difficultyScore = Number(raw.difficultyScore);
  const naturalnessScore = Number(raw.naturalnessScore);
  const interestScore = Number(raw.interestScore);
  const comment = raw.comment ? String(raw.comment) : undefined;

  if (!storyId) {
    throw new AppError(ErrorCode.INVALID_INPUT, "storyId is required", 400);
  }

  const scores = [difficultyScore, naturalnessScore, interestScore];
  if (scores.some((score) => !Number.isInteger(score) || score < 1 || score > 5)) {
    throw new AppError(ErrorCode.INVALID_INPUT, "Scores must be integers between 1 and 5", 400);
  }

  return {
    storyId,
    difficultyScore,
    naturalnessScore,
    interestScore,
    comment,
  };
};
