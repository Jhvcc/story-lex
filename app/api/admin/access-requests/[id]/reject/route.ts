import { NextRequest } from "next/server";

import { fail, ok } from "@/lib/api/response";
import { assertAdmin, requireUserFromRequest } from "@/lib/auth/session";
import { rejectAccessRequest } from "@/lib/auth/service";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUserFromRequest(request);
    assertAdmin(user);

    const body = (await request.json().catch(() => ({}))) as { reason?: string };
    const { id } = await context.params;

    const result = await rejectAccessRequest({
      accessRequestId: id,
      adminUserId: user.id,
      reason: body.reason,
    });

    return ok(result);
  } catch (error) {
    return fail(error);
  }
}
