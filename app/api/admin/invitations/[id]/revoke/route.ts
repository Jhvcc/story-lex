import { NextRequest } from "next/server";

import { fail, ok } from "@/lib/api/response";
import { assertAdmin, requireUserFromRequest } from "@/lib/auth/session";
import { revokeInvitation } from "@/lib/auth/service";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUserFromRequest(request);
    assertAdmin(user);

    const { id } = await context.params;
    const invitation = await revokeInvitation(id);

    return ok({ revoked: true, invitation });
  } catch (error) {
    return fail(error);
  }
}
