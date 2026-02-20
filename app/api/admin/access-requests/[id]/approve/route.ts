import { NextRequest } from "next/server";

import { fail, ok } from "@/lib/api/response";
import { assertAdmin, requireUserFromRequest } from "@/lib/auth/session";
import { approveAccessRequest } from "@/lib/auth/service";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUserFromRequest(request);
    assertAdmin(user);

    const body = (await request.json().catch(() => ({}))) as { note?: string };
    const { id } = await context.params;

    const result = await approveAccessRequest({
      accessRequestId: id,
      adminUserId: user.id,
      note: body.note,
    });

    return ok({
      approved: true,
      invitation: result.invitation,
      invitationTokenPreview: result.rawToken,
    });
  } catch (error) {
    return fail(error);
  }
}
