import { NextRequest } from "next/server";

import { fail, ok } from "@/lib/api/response";
import { getOptionalUserFromRequest } from "@/lib/auth/session";

export async function GET(request: NextRequest) {
  try {
    const user = await getOptionalUserFromRequest(request);

    return ok({
      authenticated: Boolean(user),
      user,
    });
  } catch (error) {
    return fail(error);
  }
}
