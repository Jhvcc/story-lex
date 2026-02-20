import { prisma } from "@/lib/db/prisma";
import { GATE1_MIN_CANDIDATE_MULTIPLIER } from "@/lib/constants";
import { AppError, ErrorCode } from "@/lib/errors";
import type { CandidateStats, GateResult, WordCandidate } from "@/lib/domain/types";

type CandidateInput = {
  userId: string;
  wordBookId: string;
  n: number;
  level?: string;
  frequencyRankRange?: [number, number];
  partOfSpeech?: string;
  today: Date;
};

type CandidateOutput = {
  candidates: WordCandidate[];
  candidateStats: CandidateStats;
  gate1: GateResult;
};

const daysBetween = (from?: Date | null, to = new Date()): number => {
  if (!from) {
    return 999;
  }

  const diff = to.getTime() - from.getTime();
  return Math.max(0, Math.floor(diff / (24 * 60 * 60 * 1000)));
};

const categorize = (candidate: WordCandidate): WordCandidate => {
  if (candidate.isNew) {
    return { ...candidate, category: "new" };
  }

  if (candidate.isDue) {
    return { ...candidate, category: "due" };
  }

  if (candidate.familiarityScore <= 2) {
    return { ...candidate, category: "weak" };
  }

  return { ...candidate, category: "new" };
};

const toStats = (candidates: WordCandidate[]): CandidateStats => {
  const dueCount = candidates.filter((item) => item.category === "due").length;
  const weakCount = candidates.filter((item) => item.category === "weak").length;
  const newCount = candidates.filter((item) => item.category === "new").length;

  return {
    total: candidates.length,
    dueCount,
    weakCount,
    newCount,
  };
};

const mapCandidates = (
  rows: Array<{
    word: {
      id: string;
      text: string;
      lemma: string;
      level: string;
      userProgress: Array<{
        familiarityScore: number;
        wrongCount: number;
        reviewCount: number;
        nextReviewDate: Date;
        lastReviewedAt: Date | null;
      }>;
    };
  }>,
  today: Date,
): WordCandidate[] => {
  return rows.map((row) => {
    const progress = row.word.userProgress[0];
    const isNew = !progress;
    const familiarityScore = progress?.familiarityScore ?? 0;
    const wrongCount = progress?.wrongCount ?? 0;
    const reviewCount = progress?.reviewCount ?? 0;
    const nextReviewDate = progress?.nextReviewDate;

    const candidate: WordCandidate = {
      id: row.word.id,
      text: row.word.text,
      lemma: row.word.lemma,
      level: row.word.level,
      familiarityScore,
      wrongCount,
      reviewCount,
      daysSinceLastReview: daysBetween(progress?.lastReviewedAt, today),
      isDue: Boolean(nextReviewDate && nextReviewDate <= today),
      isNew,
      category: "new",
    };

    return categorize(candidate);
  });
};

type FetchMode = "strict" | "relaxed" | "level_relaxed";

const fetchRows = async (input: CandidateInput, mode: FetchMode) => {
  const relaxed = mode !== "strict";
  const ignoreLevel = mode === "level_relaxed";
  const [minRank, maxRank] = input.frequencyRankRange ?? [1, 1_000_000];
  const wordWhere: {
    level?: string;
    partOfSpeech?: string;
    frequencyRank?: { gte: number; lte: number };
  } = {};

  if (!ignoreLevel && input.level) {
    wordWhere.level = input.level;
  }

  if (!relaxed && input.partOfSpeech) {
    wordWhere.partOfSpeech = input.partOfSpeech;
  }

  if (!relaxed) {
    wordWhere.frequencyRank = { gte: minRank, lte: maxRank };
  }

  return prisma.wordBookWord.findMany({
    where: {
      wordBookId: input.wordBookId,
      word: wordWhere,
    },
    include: {
      word: {
        include: {
          userProgress: {
            where: { userId: input.userId },
            take: 1,
          },
        },
      },
    },
  });
};

const evaluateGate1 = (candidates: WordCandidate[], n: number): GateResult => {
  const stats = toStats(candidates);
  const categoryBuckets = [stats.dueCount, stats.weakCount, stats.newCount].filter((count) => count > 0).length;

  const issues: string[] = [];

  if (stats.total < n * GATE1_MIN_CANDIDATE_MULTIPLIER) {
    issues.push(`candidate_count(${stats.total}) < ${n * GATE1_MIN_CANDIDATE_MULTIPLIER}`);
  }

  const isAllNewBootstrap = stats.newCount > 0 && stats.dueCount === 0 && stats.weakCount === 0;
  if (categoryBuckets < 2 && !isAllNewBootstrap) {
    issues.push("candidate_category_coverage < 2");
  }

  return {
    gateName: "Gate-1",
    pass: issues.length === 0,
    action: issues.length === 0 ? "accept" : "repair",
    issues,
    metadata: stats,
  };
};

export const getWordCandidates = async (input: CandidateInput): Promise<CandidateOutput> => {
  const strictRows = await fetchRows(input, "strict");
  let candidates = mapCandidates(strictRows, input.today);
  let gate1 = evaluateGate1(candidates, input.n);

  if (!gate1.pass) {
    const relaxedRows = await fetchRows(input, "relaxed");
    candidates = mapCandidates(relaxedRows, input.today);
    gate1 = evaluateGate1(candidates, input.n);
  }

  if (!gate1.pass && input.level) {
    const levelRelaxedRows = await fetchRows(input, "level_relaxed");
    candidates = mapCandidates(levelRelaxedRows, input.today);
    gate1 = evaluateGate1(candidates, input.n);
  }

  if (!gate1.pass) {
    throw new AppError(ErrorCode.NO_ENOUGH_CANDIDATES, "Not enough candidates for generation", 422, {
      gate1,
      suggestion: "Reduce n or relax filters",
    });
  }

  return {
    candidates,
    candidateStats: toStats(candidates),
    gate1,
  };
};
