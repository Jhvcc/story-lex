import { NextRequest } from "next/server";

import { fail, ok } from "@/lib/api/response";
import { assertAdmin, requireUserFromRequest } from "@/lib/auth/session";
import { listAccessRequests } from "@/lib/auth/service";

export async function GET(request: NextRequest) {
  try {
    const user = await requireUserFromRequest(request);
    assertAdmin(user);

    const accessRequests = await listAccessRequests();

    return ok({ accessRequests });
  } catch (error) {
    return fail(error);
  }
}
