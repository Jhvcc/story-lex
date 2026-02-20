import { NextRequest, NextResponse } from "next/server";

import { applyAuthCookie } from "@/lib/auth/session";
import { verifyMagicLinkToken } from "@/lib/auth/service";
import { routing } from "@/i18n/routing";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const token = String(searchParams.get("token") ?? "").trim();
  const requestedLocale = String(searchParams.get("locale") ?? "zh").trim() || "zh";
  const locale = routing.locales.includes(requestedLocale as "zh" | "en") ? requestedLocale : "zh";
  const nextPathRaw = String(searchParams.get("next") ?? `/${locale}`);
  const nextPath = nextPathRaw.startsWith("/") && !nextPathRaw.startsWith("//") ? nextPathRaw : `/${locale}`;

  if (!token) {
    return NextResponse.redirect(new URL(`/${locale}/login?error=missing_token`, request.url));
  }

  try {
    const result = await verifyMagicLinkToken(token);
    const response = NextResponse.redirect(new URL(nextPath, request.url));
    applyAuthCookie(response, result.session.rawToken, result.session.expiresAt);
    return response;
  } catch {
    return NextResponse.redirect(new URL(`/${locale}/login?error=invalid_token`, request.url));
  }
}
