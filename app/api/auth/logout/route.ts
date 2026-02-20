import { NextRequest } from "next/server";

import { clearAuthCookie, revokeAuthSessionByToken } from "@/lib/auth/session";
import { fail, ok } from "@/lib/api/response";
import { AUTH_COOKIE_NAME } from "@/lib/constants";

export async function POST(request: NextRequest) {
  try {
    const token = request.cookies.get(AUTH_COOKIE_NAME)?.value;
    const response = ok({ signedOut: true });

    if (token) {
      await revokeAuthSessionByToken(token);
    }

    clearAuthCookie(response);
    return response;
  } catch (error) {
    return fail(error);
  }
}
