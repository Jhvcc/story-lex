import createMiddleware from "next-intl/middleware";
import { NextRequest, NextResponse } from "next/server";

import { AUTH_COOKIE_NAME } from "@/lib/constants";
import { routing } from "@/i18n/routing";

const handleI18nRouting = createMiddleware(routing);

const PUBLIC_LOCALE_PATHS = new Set(["login"]);

const detectLocale = (pathname: string): string => {
  const segment = pathname.split("/").filter(Boolean)[0];
  if (segment && routing.locales.includes(segment as "zh" | "en")) {
    return segment;
  }
  return routing.defaultLocale;
};

const isPublicPath = (pathname: string): boolean => {
  const segments = pathname.split("/").filter(Boolean);
  if (segments.length === 0) {
    return false;
  }

  const [first, second] = segments;

  if (first && routing.locales.includes(first as "zh" | "en") && second && PUBLIC_LOCALE_PATHS.has(second)) {
    return true;
  }

  return false;
};

export default async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (isPublicPath(pathname)) {
    return handleI18nRouting(request);
  }

  const hasSessionCookie = Boolean(request.cookies.get(AUTH_COOKIE_NAME)?.value);

  if (!hasSessionCookie) {
    const locale = detectLocale(pathname);
    const loginUrl = new URL(`/${locale}/login`, request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return handleI18nRouting(request);
}

export const config = {
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};
