import { NextRequest } from "next/server";

import { ok, fail } from "@/lib/api/response";
import { parseGenerateStoryInput } from "@/lib/api/validation";
import { runGenerateStoryWorkflow } from "@/lib/domain/story-generation-workflow";
import { requireUserFromRequest } from "@/lib/auth/session";

export async function POST(request: NextRequest) {
  try {
    const user = await requireUserFromRequest(request);
    const body = await request.json();
    const input = parseGenerateStoryInput(body);

    const result = await runGenerateStoryWorkflow({
      userId: user.id,
      wordBookId: input.wordbookId,
      n: input.n,
      strategy: input.strategy,
      level: input.level,
      length: input.length,
    });

    return ok(result);
  } catch (error) {
    return fail(error);
  }
}
