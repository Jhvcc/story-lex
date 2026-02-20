import { NextRequest } from "next/server";

import { ok, fail } from "@/lib/api/response";
import { parseStoryFeedbackInput } from "@/lib/api/validation";
import { computePolicyAdjustments, recordPolicyFeedbackEvent, saveStoryFeedback } from "@/lib/domain/feedback-service";
import { requireUserFromRequest } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";

export async function POST(request: NextRequest) {
  try {
    const user = await requireUserFromRequest(request);
    const body = await request.json();
    const input = parseStoryFeedbackInput(body);

    const story = await prisma.story.findUnique({ where: { id: input.storyId } });
    if (!story || story.userId !== user.id) {
      return ok({ saved: false, message: "Story not found" }, { status: 404 });
    }

    await saveStoryFeedback({
      storyId: input.storyId,
      userId: user.id,
      difficultyScore: input.difficultyScore,
      naturalnessScore: input.naturalnessScore,
      interestScore: input.interestScore,
      comment: input.comment,
    });

    const adjustments = await computePolicyAdjustments();
    if (adjustments.length > 0) {
      await recordPolicyFeedbackEvent({
        requestId: story.requestId,
        storyId: story.id,
        adjustments,
      });
    }

    return ok({ saved: true, policyAdjustments: adjustments });
  } catch (error) {
    return fail(error);
  }
}
