import { prisma } from "@/lib/db/prisma";
import { createId } from "@/lib/id";
import type { PolicyAdjustment } from "@/lib/domain/types";
import { computePolicyAdjustments } from "@/lib/domain/feedback-service";
import { AppError, ErrorCode } from "@/lib/errors";

const addDays = (date: Date, days: number): Date => {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
};

const clampScore = (score: number): number => {
  return Math.max(0, Math.min(5, Math.round(score)));
};

export const applySrsUpdate = (current: {
  familiarityScore: number;
  easeFactor: number;
  intervalDays: number;
  wrongCount: number;
  reviewCount: number;
}, score: number, today: Date) => {
  const normalizedScore = clampScore(score);
  let intervalDays = Math.max(1, current.intervalDays || 1);
  let easeFactor = current.easeFactor || 2.5;
  let wrongCount = current.wrongCount;

  if (normalizedScore >= 3) {
    intervalDays = Math.max(1, Math.round(intervalDays * easeFactor));
    easeFactor = easeFactor + 0.1;
  } else {
    intervalDays = 1;
    easeFactor = Math.max(1.3, easeFactor - 0.2);
    wrongCount += 1;
  }

  return {
    familiarityScore: normalizedScore,
    easeFactor,
    intervalDays,
    wrongCount,
    reviewCount: current.reviewCount + 1,
    nextReviewDate: addDays(today, intervalDays),
    lastReviewedAt: today,
  };
};

export const getTodayReviewList = async (userId: string, wordBookId: string, today = new Date()) => {
  const dueProgress = await prisma.userWordProgress.findMany({
    where: {
      userId,
      nextReviewDate: {
        lte: today,
      },
      word: {
        wordBooks: {
          some: {
            wordBookId,
          },
        },
      },
    },
    include: {
      word: true,
    },
    orderBy: [{ familiarityScore: "asc" }, { nextReviewDate: "asc" }],
    take: 200,
  });

  return dueProgress.map((row) => ({
    wordId: row.wordId,
    word: row.word.text,
    familiarityScore: row.familiarityScore,
    nextReviewDate: row.nextReviewDate,
    wrongCount: row.wrongCount,
  }));
};

export const submitLearningResult = async (input: {
  userId: string;
  storyId: string;
  wordScores: Array<{ wordId: string; score: number }>;
  timeSpentSec: number;
  completed: boolean;
}) => {
  const today = new Date();

  const story = await prisma.story.findUnique({
    where: { id: input.storyId },
    include: {
      storyWords: true,
    },
  });

  if (!story) {
    throw new AppError(ErrorCode.NOT_FOUND, "Story not found", 404);
  }

  if (story.userId !== input.userId) {
    throw new AppError(ErrorCode.NOT_FOUND, "Story not found", 404);
  }

  const storyWordSet = new Set(story.storyWords.map((item) => item.wordId));

  const updates = await prisma.$transaction(async (tx) => {
    const results = [];

    for (const item of input.wordScores.filter((score) => storyWordSet.has(score.wordId))) {
      const existing = await tx.userWordProgress.findUnique({
        where: {
          userId_wordId: {
            userId: input.userId,
            wordId: item.wordId,
          },
        },
      });

      const base = {
        familiarityScore: existing?.familiarityScore ?? 0,
        easeFactor: existing?.easeFactor ?? 2.5,
        intervalDays: existing?.intervalDays ?? 1,
        wrongCount: existing?.wrongCount ?? 0,
        reviewCount: existing?.reviewCount ?? 0,
      };

      const updated = applySrsUpdate(base, item.score, today);

      const row = await tx.userWordProgress.upsert({
        where: {
          userId_wordId: {
            userId: input.userId,
            wordId: item.wordId,
          },
        },
        update: updated,
        create: {
          userId: input.userId,
          wordId: item.wordId,
          ...updated,
        },
      });

      results.push(row);
    }

    return results;
  });

  await prisma.userStoryRecord.create({
    data: {
      id: createId("usr"),
      userId: input.userId,
      storyId: input.storyId,
      timeSpentSec: input.timeSpentSec,
      completed: input.completed,
    },
  });

  if (input.completed) {
    await prisma.story.update({
      where: { id: input.storyId },
      data: { status: "learned" },
    });
  }

  const todayReviewList = await getTodayReviewList(input.userId, story.wordBookId, today);
  const policyAdjustments: PolicyAdjustment[] = await computePolicyAdjustments();

  return {
    updatedProgress: updates.map((item) => ({
      wordId: item.wordId,
      familiarityScore: item.familiarityScore,
      nextReviewDate: item.nextReviewDate,
      easeFactor: item.easeFactor,
      intervalDays: item.intervalDays,
      wrongCount: item.wrongCount,
      reviewCount: item.reviewCount,
    })),
    todayReviewList,
    feedbackApplied: policyAdjustments.length > 0,
    policyAdjustments,
  };
};

export const getProgressSummary = async (userId: string) => {
  const rows = await prisma.userWordProgress.findMany({
    where: { userId },
  });

  const distribution = Array.from({ length: 6 }, (_, index) => ({
    score: index,
    count: rows.filter((row) => row.familiarityScore === index).length,
  }));

  const topWrong = await prisma.userWordProgress.findMany({
    where: { userId },
    include: { word: true },
    orderBy: { wrongCount: "desc" },
    take: 20,
  });

  return {
    totalTrackedWords: rows.length,
    familiarityDistribution: distribution,
    topWrongWords: topWrong.map((item) => ({
      wordId: item.wordId,
      word: item.word.text,
      wrongCount: item.wrongCount,
      familiarityScore: item.familiarityScore,
    })),
  };
};
