import { NextRequest } from "next/server";

import { fail, ok } from "@/lib/api/response";
import { assertAdmin, requireUserFromRequest } from "@/lib/auth/session";
import { createInvitation, listInvitations } from "@/lib/auth/service";

export async function GET(request: NextRequest) {
  try {
    const user = await requireUserFromRequest(request);
    assertAdmin(user);

    const invitations = await listInvitations();

    return ok({ invitations });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireUserFromRequest(request);
    assertAdmin(user);

    const body = (await request.json()) as { email?: string; note?: string };
    const email = String(body.email ?? "").trim();
    const note = body.note ? String(body.note) : undefined;

    const result = await createInvitation({
      adminUserId: user.id,
      email,
      note,
    });

    return ok({
      invitation: result.invitation,
      invitationTokenPreview: result.rawToken,
    });
  } catch (error) {
    return fail(error);
  }
}
