import { NextRequest } from "next/server";

import { ok, fail } from "@/lib/api/response";
import { getFeedbackTraceByStoryId } from "@/lib/domain/feedback-service";

export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const params = await context.params;
    const trace = await getFeedbackTraceByStoryId(params.id);

    if (!trace) {
      return ok({ message: "Story not found" }, { status: 404 });
    }

    return ok(trace);
  } catch (error) {
    return fail(error);
  }
}
