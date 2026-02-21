import { prisma } from "@/lib/db/prisma";
import { AppError, ErrorCode } from "@/lib/errors";
import { createId } from "@/lib/id";
import {
  ADMIN_EMAILS,
  ALLOW_PUBLIC_SIGNUP,
  APP_BASE_URL,
  INVITE_TTL_DAYS,
  MAGIC_LINK_TTL_MIN,
} from "@/lib/constants";
import { hashToken, randomToken } from "@/lib/auth/crypto";
import { createAuthSession } from "@/lib/auth/session";

const addMinutes = (date: Date, minutes: number) => {
  const next = new Date(date);
  next.setMinutes(next.getMinutes() + minutes);
  return next;
};

const addDays = (date: Date, days: number) => {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
};

const resolveBaseUrl = (requestBaseUrl?: string): string => {
  // APP_BASE_URL is the single source of truth for magic link host.
  // Request-derived origin is only a fallback when APP_BASE_URL is invalid.
  try {
    return new URL(APP_BASE_URL).origin;
  } catch {
    if (requestBaseUrl) {
      try {
        return new URL(requestBaseUrl).origin;
      } catch {
        // ignore invalid runtime origin and fallback below
      }
    }
    console.log("resolveBaseUrl fallback to localhost:3000");
    return "http://localhost:3000";
  }
};

export const normalizeEmail = (email: string): string => {
  return email.trim().toLowerCase();
};

export const isAdminEmail = (email: string): boolean => {
  return ADMIN_EMAILS.includes(normalizeEmail(email));
};

const getActiveInvitationForEmail = async (email: string) => {
  const now = new Date();
  return prisma.invitation.findFirst({
    where: {
      email,
      revokedAt: null,
      usedAt: null,
      expiresAt: {
        gt: now,
      },
    },
    orderBy: {
      createdAt: "desc",
    },
  });
};

export const requestMagicLink = async (emailRaw: string, locale = "zh", nextPath?: string, requestBaseUrl?: string) => {
  const email = normalizeEmail(emailRaw);
  const now = new Date();

  if (!email.includes("@")) {
    throw new AppError(ErrorCode.INVALID_INPUT, "Invalid email", 400);
  }

  const [invitation, existingUser] = await Promise.all([
    getActiveInvitationForEmail(email),
    prisma.user.findUnique({ where: { email } }),
  ]);

  const adminByConfig = isAdminEmail(email);
  const canLoginDirectly =
    adminByConfig || ALLOW_PUBLIC_SIGNUP || existingUser?.status === "active" || Boolean(invitation);

  if (!canLoginDirectly) {
    await prisma.user.upsert({
      where: { email },
      update: {
        status: "pending",
      },
      create: {
        id: createId("usr"),
        email,
        name: email.split("@")[0] ?? "Pending User",
        status: "pending",
        role: "user",
      },
    });

    await prisma.accessRequest.upsert({
      where: { email },
      update: {
        status: "pending",
        rejectionReason: null,
        reviewedAt: null,
        reviewedByUserId: null,
      },
      create: {
        id: createId("ar"),
        email,
        status: "pending",
      },
    });

    return {
      accepted: false,
      message: "Access request submitted. Wait for invitation approval.",
    };
  }

  if (existingUser?.status === "blocked") {
    throw new AppError(ErrorCode.INVITE_REQUIRED, "User is blocked", 403);
  }

  const rawToken = randomToken();
  const tokenHash = await hashToken(rawToken);
  const expiresAt = addMinutes(now, MAGIC_LINK_TTL_MIN);

  await prisma.magicLinkToken.create({
    data: {
      id: createId("mlt"),
      email,
      tokenHash,
      expiresAt,
      invitationId: invitation?.id,
    },
  });

  const safeNextPath =
    nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : `/${locale}`;
  const baseUrl = resolveBaseUrl(requestBaseUrl);
  const verifyUrl = `${baseUrl}/api/auth/verify?token=${rawToken}&locale=${locale}&next=${encodeURIComponent(
    safeNextPath,
  )}`;
  console.log(`[StoryLex] Magic login link for ${email}: ${verifyUrl}`);

  return {
    accepted: true,
    message: "Magic link generated.",
    previewUrl: verifyUrl,
    expiresAt,
  };
};

export const verifyMagicLinkToken = async (rawToken: string) => {
  const tokenHash = await hashToken(rawToken);
  const now = new Date();

  const magicToken = await prisma.magicLinkToken.findFirst({
    where: {
      tokenHash,
    },
    include: {
      invitation: true,
    },
  });

  if (!magicToken) {
    throw new AppError(ErrorCode.MAGIC_LINK_INVALID, "Invalid magic link", 400);
  }

  if (magicToken.consumedAt) {
    throw new AppError(ErrorCode.MAGIC_LINK_INVALID, "Magic link already used", 400);
  }

  if (magicToken.expiresAt <= now) {
    throw new AppError(ErrorCode.MAGIC_LINK_EXPIRED, "Magic link expired", 400);
  }

  const email = normalizeEmail(magicToken.email);
  const adminByConfig = isAdminEmail(email);

  const invitation = magicToken.invitation;
  const invitationValid = Boolean(
    invitation && !invitation.revokedAt && !invitation.usedAt && invitation.expiresAt > now,
  );

  const existingUser = await prisma.user.findUnique({ where: { email } });

  if (!adminByConfig && !invitationValid && existingUser?.status !== "active") {
    throw new AppError(ErrorCode.INVITE_REQUIRED, "Invite required", 403);
  }

  const user = await prisma.user.upsert({
    where: { email },
    update: {
      status: "active",
      role: adminByConfig ? "admin" : existingUser?.role ?? "user",
      emailVerifiedAt: now,
      name: existingUser?.name ?? email.split("@")[0] ?? "StoryLex User",
    },
    create: {
      id: createId("usr"),
      email,
      name: email.split("@")[0] ?? "StoryLex User",
      status: "active",
      role: adminByConfig ? "admin" : "user",
      emailVerifiedAt: now,
    },
  });

  await prisma.$transaction(async (tx) => {
    await tx.magicLinkToken.update({
      where: { id: magicToken.id },
      data: { consumedAt: now },
    });

    if (invitationValid && invitation) {
      await tx.invitation.update({
        where: { id: invitation.id },
        data: { usedAt: now },
      });
    }
  });

  const session = await createAuthSession(user.id);

  return {
    user,
    session,
  };
};

export const listInvitations = async () => {
  return prisma.invitation.findMany({
    orderBy: { createdAt: "desc" },
    take: 200,
  });
};

export const createInvitation = async (input: {
  adminUserId: string;
  email: string;
  note?: string;
}) => {
  const email = normalizeEmail(input.email);
  if (!email.includes("@")) {
    throw new AppError(ErrorCode.INVALID_INPUT, "Invalid email", 400);
  }

  const rawToken = randomToken();
  const tokenHash = await hashToken(rawToken);

  const invitation = await prisma.invitation.create({
    data: {
      id: createId("inv"),
      email,
      tokenHash,
      expiresAt: addDays(new Date(), INVITE_TTL_DAYS),
      createdByUserId: input.adminUserId,
      note: input.note,
    },
  });

  await prisma.accessRequest.updateMany({
    where: { email, status: "pending" },
    data: {
      status: "approved",
      reviewedAt: new Date(),
      reviewedByUserId: input.adminUserId,
      rejectionReason: null,
    },
  });

  return {
    invitation,
    rawToken,
  };
};

export const revokeInvitation = async (invitationId: string) => {
  return prisma.invitation.update({
    where: { id: invitationId },
    data: {
      revokedAt: new Date(),
    },
  });
};

export const listAccessRequests = async () => {
  return prisma.accessRequest.findMany({
    orderBy: { requestedAt: "desc" },
    take: 200,
  });
};

export const approveAccessRequest = async (input: {
  accessRequestId: string;
  adminUserId: string;
  note?: string;
}) => {
  const accessRequest = await prisma.accessRequest.findUnique({
    where: { id: input.accessRequestId },
  });

  if (!accessRequest) {
    throw new AppError(ErrorCode.NOT_FOUND, "Access request not found", 404);
  }

  await prisma.accessRequest.update({
    where: { id: accessRequest.id },
    data: {
      status: "approved",
      reviewedAt: new Date(),
      reviewedByUserId: input.adminUserId,
      rejectionReason: null,
    },
  });

  return createInvitation({
    adminUserId: input.adminUserId,
    email: accessRequest.email,
    note: input.note,
  });
};

export const rejectAccessRequest = async (input: {
  accessRequestId: string;
  adminUserId: string;
  reason?: string;
}) => {
  const accessRequest = await prisma.accessRequest.findUnique({
    where: { id: input.accessRequestId },
  });

  if (!accessRequest) {
    throw new AppError(ErrorCode.NOT_FOUND, "Access request not found", 404);
  }

  await prisma.accessRequest.update({
    where: { id: accessRequest.id },
    data: {
      status: "rejected",
      reviewedAt: new Date(),
      reviewedByUserId: input.adminUserId,
      rejectionReason: input.reason,
    },
  });

  await prisma.user.updateMany({
    where: {
      email: accessRequest.email,
    },
    data: {
      status: "pending",
    },
  });

  return {
    rejected: true,
  };
};
