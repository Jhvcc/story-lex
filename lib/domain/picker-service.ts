import { GATE2_WEAK_FIRST_MIN_RATIO } from "@/lib/constants";
import { AppError, ErrorCode } from "@/lib/errors";
import type { GateResult, PickResult, PickedWordMeta, Strategy, WordCandidate } from "@/lib/domain/types";

const randomFrom = <T>(items: T[]): T => {
  return items[Math.floor(Math.random() * items.length)] as T;
};

const computeBaseWeight = (candidate: WordCandidate): number => {
  return Math.max(1, (6 - candidate.familiarityScore) * 2 + candidate.wrongCount + candidate.daysSinceLastReview);
};

const weightedSampleWithoutReplacement = (candidates: WordCandidate[], n: number, strategy: Strategy): PickResult => {
  const pool = [...candidates];
  const picked: WordCandidate[] = [];
  const pickedMeta: PickedWordMeta[] = [];

  for (let i = 0; i < n && pool.length > 0; i += 1) {
    if (strategy === "random") {
      const selected = randomFrom(pool);
      picked.push(selected);
      pickedMeta.push({
        wordId: selected.id,
        weight: 1,
        category: selected.category,
      });
      pool.splice(pool.findIndex((item) => item.id === selected.id), 1);
      continue;
    }

    const weights = pool.map((candidate) => {
      const weakBoost = candidate.familiarityScore <= 2 ? 1.8 : 1;
      const dueBoost = candidate.isDue ? 1.3 : 1;
      return computeBaseWeight(candidate) * weakBoost * dueBoost;
    });

    const total = weights.reduce((sum, weight) => sum + weight, 0);
    let threshold = Math.random() * total;
    let chosenIndex = 0;

    for (let index = 0; index < weights.length; index += 1) {
      threshold -= weights[index] ?? 0;
      if (threshold <= 0) {
        chosenIndex = index;
        break;
      }
    }

    const selected = pool[chosenIndex] as WordCandidate;
    picked.push(selected);
    pickedMeta.push({
      wordId: selected.id,
      weight: weights[chosenIndex] ?? 1,
      category: selected.category,
    });
    pool.splice(chosenIndex, 1);
  }

  const dueCount = picked.filter((item) => item.category === "due").length;
  const weakCount = picked.filter((item) => item.category === "weak").length;
  const newCount = picked.filter((item) => item.category === "new").length;
  const lowFamiliarityCount = picked.filter((item) => item.familiarityScore <= 2).length;

  return {
    pickedWords: picked,
    pickedMeta,
    gate2: {
      gateName: "Gate-2",
      pass: true,
      action: "accept",
      issues: [],
    },
    strategyUsed: strategy,
    strategyDegraded: false,
    pickedDistribution: {
      dueRatio: picked.length > 0 ? dueCount / picked.length : 0,
      weakRatio: picked.length > 0 ? weakCount / picked.length : 0,
      newRatio: picked.length > 0 ? newCount / picked.length : 0,
      lowFamiliarityRatio: picked.length > 0 ? lowFamiliarityCount / picked.length : 0,
    },
  };
};

const evaluateGate2 = (result: PickResult, requestedN: number): GateResult => {
  const issues: string[] = [];
  const uniqueCount = new Set(result.pickedWords.map((word) => word.id)).size;

  if (result.pickedWords.length !== requestedN) {
    issues.push("picked_length_mismatch");
  }

  if (uniqueCount !== result.pickedWords.length) {
    issues.push("duplicate_words_detected");
  }

  if (result.strategyUsed === "weak_first" && result.pickedDistribution.lowFamiliarityRatio < GATE2_WEAK_FIRST_MIN_RATIO) {
    issues.push(`low_familiarity_ratio_below_threshold(${result.pickedDistribution.lowFamiliarityRatio.toFixed(2)})`);
  }

  return {
    gateName: "Gate-2",
    pass: issues.length === 0,
    action: issues.length === 0 ? "accept" : "regenerate",
    issues,
    metadata: {
      distribution: result.pickedDistribution,
      strategyUsed: result.strategyUsed,
    },
  };
};

export const pickWords = (candidates: WordCandidate[], n: number, strategy: Strategy): PickResult => {
  let workingStrategy: Strategy = strategy;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const result = weightedSampleWithoutReplacement(candidates, n, workingStrategy);
    const gate2 = evaluateGate2(result, n);

    if (gate2.pass) {
      return { ...result, gate2 };
    }

    if (attempt < 2) {
      continue;
    }

    workingStrategy = "random";
    const degradedResult = weightedSampleWithoutReplacement(candidates, n, "random");
    const degradedGate2 = evaluateGate2(degradedResult, n);

    if (!degradedGate2.pass) {
      throw new AppError(ErrorCode.PICKER_DISTRIBUTION_FAIL, "Picker failed to satisfy gate constraints", 422, {
        gate2: degradedGate2,
      });
    }

    return {
      ...degradedResult,
      gate2: degradedGate2,
      strategyDegraded: true,
      strategyUsed: "random",
    };
  }

  throw new AppError(ErrorCode.PICKER_DISTRIBUTION_FAIL, "Picker failed unexpectedly", 500);
};
