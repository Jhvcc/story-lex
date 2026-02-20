import { NextRequest } from "next/server";

import { fail, ok } from "@/lib/api/response";
import { requireUserFromRequest } from "@/lib/auth/session";
import { searchDictionaryWords } from "@/lib/dictionary/service";

export async function GET(request: NextRequest) {
  try {
    await requireUserFromRequest(request);

    const { searchParams } = new URL(request.url);
    const q = String(searchParams.get("q") ?? "");
    const limit = Number(searchParams.get("limit") ?? "10");

    const items = await searchDictionaryWords(q, Number.isFinite(limit) ? limit : 10);

    return ok({ items });
  } catch (error) {
    return fail(error);
  }
}
