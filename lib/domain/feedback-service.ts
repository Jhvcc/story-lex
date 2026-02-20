import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/db/prisma";
import { createId } from "@/lib/id";
import type { GateResult, PolicyAdjustment } from "@/lib/domain/types";

type RecordGateEventInput = {
  requestId: string;
  storyId?: string;
  gate: GateResult;
};

type RecordGenerationRunInput = {
  storyId?: string;
  requestId: string;
  attempt: number;
  model: string;
  promptVersion: string;
  latencyMs: number;
  gate1Pass: boolean;
  gate2Pass: boolean;
  gate3Pass: boolean;
  gate4Pass: boolean;
  qualityScore?: number;
  finalAction: string;
  errorCode?: string;
};

export const recordGateEvent = async ({ requestId, storyId, gate }: RecordGateEventInput) => {
  return prisma.feedbackEvent.create({
    data: {
      id: createId("fe"),
      requestId,
      storyId,
      gateName: gate.gateName,
      pass: gate.pass,
      action: gate.action,
      issues: gate.issues,
      metadata: gate.metadata as Prisma.InputJsonValue | undefined,
    },
  });
};

export const recordGenerationRun = async (input: RecordGenerationRunInput) => {
  return prisma.storyGenerationRun.create({
    data: {
      id: createId("gr"),
      storyId: input.storyId,
      requestId: input.requestId,
      attempt: input.attempt,
      model: input.model,
      promptVersion: input.promptVersion,
      latencyMs: input.latencyMs,
      gate1Pass: input.gate1Pass,
      gate2Pass: input.gate2Pass,
      gate3Pass: input.gate3Pass,
      gate4Pass: input.gate4Pass,
      qualityScore: input.qualityScore,
      finalAction: input.finalAction,
      errorCode: input.errorCode,
    },
  });
};

export const saveStoryFeedback = async (input: {
  storyId: string;
  userId: string;
  difficultyScore: number;
  naturalnessScore: number;
  interestScore: number;
  comment?: string;
}) => {
  return prisma.userStoryFeedback.create({
    data: {
      id: createId("usf"),
      storyId: input.storyId,
      userId: input.userId,
      difficultyScore: input.difficultyScore,
      naturalnessScore: input.naturalnessScore,
      interestScore: input.interestScore,
      comment: input.comment,
    },
  });
};

export const computePolicyAdjustments = async (): Promise<PolicyAdjustment[]> => {
  const recent = await prisma.userStoryFeedback.findMany({
    orderBy: { createdAt: "desc" },
    take: 20,
  });

  if (recent.length === 0) {
    return [];
  }

  const difficultyAvg = recent.reduce((sum, item) => sum + item.difficultyScore, 0) / recent.length;
  const naturalnessAvg = recent.reduce((sum, item) => sum + item.naturalnessScore, 0) / recent.length;

  const adjustments: PolicyAdjustment[] = [];

  if (naturalnessAvg < 3.5) {
    adjustments.push({
      key: "sentence_length_target",
      value: "shorter",
      reason: `naturalness_avg=${naturalnessAvg.toFixed(2)} < 3.5`,
    });
  }

  if (difficultyAvg > 4) {
    adjustments.push({
      key: "difficulty_bias",
      value: "lower",
      reason: `difficulty_avg=${difficultyAvg.toFixed(2)} > 4.0`,
    });

    adjustments.push({
      key: "weak_first_boost",
      value: 1.2,
      reason: "difficulty feedback high",
    });
  }

  return adjustments;
};

export const recordPolicyFeedbackEvent = async (input: {
  requestId: string;
  storyId: string;
  adjustments: PolicyAdjustment[];
}) => {
  return prisma.feedbackEvent.create({
    data: {
      id: createId("fe"),
      requestId: input.requestId,
      storyId: input.storyId,
      gateName: "Policy",
      pass: true,
      action: "accept",
      issues: input.adjustments.map((item) => item.reason),
      metadata: input.adjustments as Prisma.InputJsonValue,
    },
  });
};

export const getFeedbackTraceByStoryId = async (storyId: string) => {
  const story = await prisma.story.findUnique({
    where: { id: storyId },
    include: {
      feedback: {
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!story) {
    return null;
  }

  const [generationRuns, gateEvents] = await Promise.all([
    prisma.storyGenerationRun.findMany({
      where: {
        requestId: story.requestId,
      },
      orderBy: { attempt: "asc" },
    }),
    prisma.feedbackEvent.findMany({
      where: {
        requestId: story.requestId,
      },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  return {
    storyId: story.id,
    userId: story.userId,
    requestId: story.requestId,
    status: story.status,
    degraded: story.degraded,
    attempts: generationRuns.length,
    generationRuns,
    gateEvents,
    userFeedback: story.feedback,
  };
};
