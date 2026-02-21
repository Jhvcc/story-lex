import { NextRequest } from "next/server";

import { fail, ok } from "@/lib/api/response";
import { requestMagicLink } from "@/lib/auth/service";
import { routing } from "@/i18n/routing";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { email?: string; locale?: string; next?: string };
    const email = String(body.email ?? "").trim();
    const requestedLocale = String(body.locale ?? "zh").trim() || "zh";
    const locale = routing.locales.includes(requestedLocale as "zh" | "en") ? requestedLocale : "zh";
    const nextPath = body.next ? String(body.next) : undefined;
    const result = await requestMagicLink(email, locale, nextPath, request.nextUrl.origin);

    return ok(result);
  } catch (error) {
    return fail(error);
  }
}
