import { NextRequest } from "next/server";

import { ok, fail } from "@/lib/api/response";
import { requireUserFromRequest } from "@/lib/auth/session";
import { getFeedbackTraceByStoryId } from "@/lib/domain/feedback-service";

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUserFromRequest(request);
    const params = await context.params;
    const trace = await getFeedbackTraceByStoryId(params.id);

    if (!trace || trace.userId !== user.id) {
      return ok({ message: "Story not found" }, { status: 404 });
    }

    return ok(trace);
  } catch (error) {
    return fail(error);
  }
}
