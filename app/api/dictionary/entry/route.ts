import { NextRequest } from "next/server";

import { fail, ok } from "@/lib/api/response";
import { requireUserFromRequest } from "@/lib/auth/session";
import { getDictionaryEntryByWord } from "@/lib/dictionary/service";

export async function GET(request: NextRequest) {
  try {
    await requireUserFromRequest(request);

    const { searchParams } = new URL(request.url);
    const word = String(searchParams.get("word") ?? "").trim();

    const entry = await getDictionaryEntryByWord(word);

    return ok({ entry });
  } catch (error) {
    return fail(error);
  }
}
