import { NextRequest } from "next/server";

import { ok, fail } from "@/lib/api/response";
import { parseLearnSubmitInput } from "@/lib/api/validation";
import { submitLearningResult } from "@/lib/domain/learning-service";
import { requireUserFromRequest } from "@/lib/auth/session";

export async function POST(request: NextRequest) {
  try {
    const user = await requireUserFromRequest(request);
    const body = await request.json();
    const input = parseLearnSubmitInput(body);

    const result = await submitLearningResult({
      userId: user.id,
      storyId: input.storyId,
      wordScores: input.wordScores,
      timeSpentSec: input.timeSpentSec,
      completed: input.completed,
    });

    return ok(result);
  } catch (error) {
    return fail(error);
  }
}
