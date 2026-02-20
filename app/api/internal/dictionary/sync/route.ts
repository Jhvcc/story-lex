import { NextRequest } from "next/server";

import { fail, ok } from "@/lib/api/response";
import { SYNC_JOB_SECRET } from "@/lib/constants";
import { syncDictionaryEntries } from "@/lib/dictionary/service";
import { AppError, ErrorCode } from "@/lib/errors";

export async function POST(request: NextRequest) {
  try {
    const headerSecret = request.headers.get("x-sync-secret") ?? "";

    if (!SYNC_JOB_SECRET || headerSecret !== SYNC_JOB_SECRET) {
      throw new AppError(ErrorCode.DICTIONARY_SYNC_UNAUTHORIZED, "Invalid sync secret", 401);
    }

    const body = (await request.json().catch(() => ({}))) as { limit?: number; trigger?: "manual" | "scheduled" | "on_demand" };

    const result = await syncDictionaryEntries({
      trigger: body.trigger ?? "scheduled",
      limit: body.limit,
    });

    return ok(result);
  } catch (error) {
    return fail(error);
  }
}
