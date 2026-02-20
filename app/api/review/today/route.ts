import { NextRequest } from "next/server";

import { ok, fail } from "@/lib/api/response";
import { requireUserFromRequest } from "@/lib/auth/session";
import { getTodayReviewList } from "@/lib/domain/learning-service";
import { DEFAULT_WORD_BOOK_ID } from "@/lib/constants";

export async function GET(request: NextRequest) {
  try {
    const user = await requireUserFromRequest(request);
    const { searchParams } = new URL(request.url);
    const wordbookId = searchParams.get("wordbookId") || DEFAULT_WORD_BOOK_ID;

    const dueWords = await getTodayReviewList(user.id, wordbookId, new Date());

    return ok({
      dueWords,
      stats: {
        total: dueWords.length,
      },
    });
  } catch (error) {
    return fail(error);
  }
}
