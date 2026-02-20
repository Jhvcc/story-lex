import type { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";

import { prisma } from "@/lib/db/prisma";
import { AppError, ErrorCode } from "@/lib/errors";
import { createId } from "@/lib/id";
import { AUTH_COOKIE_NAME, SESSION_TTL_DAYS } from "@/lib/constants";
import { hashToken, randomToken } from "@/lib/auth/crypto";

const addDays = (date: Date, days: number): Date => {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
};

export type SessionUser = {
  id: string;
  email: string | null;
  name: string | null;
  role: "user" | "admin";
  status: "pending" | "active" | "blocked";
};

const getSessionTokenFromRequest = (request: NextRequest): string | null => {
  return request.cookies.get(AUTH_COOKIE_NAME)?.value ?? null;
};

const getSessionTokenFromCookies = async (): Promise<string | null> => {
  const cookieStore = await cookies();
  return cookieStore.get(AUTH_COOKIE_NAME)?.value ?? null;
};

const getSessionUserByToken = async (token: string): Promise<SessionUser | null> => {
  const now = new Date();
  const sessionHash = await hashToken(token);

  const session = await prisma.authSession.findFirst({
    where: {
      sessionTokenHash: sessionHash,
      revokedAt: null,
      expiresAt: {
        gt: now,
      },
    },
    include: {
      user: true,
    },
  });

  if (!session) {
    return null;
  }

  return {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name,
    role: session.user.role,
    status: session.user.status,
  };
};

export const getOptionalUserFromRequest = async (request: NextRequest): Promise<SessionUser | null> => {
  const token = getSessionTokenFromRequest(request);
  if (!token) {
    return null;
  }
  return getSessionUserByToken(token);
};

export const requireUserFromRequest = async (request: NextRequest): Promise<SessionUser> => {
  const user = await getOptionalUserFromRequest(request);
  if (!user) {
    throw new AppError(ErrorCode.SESSION_REQUIRED, "Login required", 401);
  }
  if (user.status !== "active") {
    throw new AppError(ErrorCode.INVITE_REQUIRED, "Account is not active", 403);
  }
  return user;
};

export const getOptionalServerUser = async (): Promise<SessionUser | null> => {
  const token = await getSessionTokenFromCookies();
  if (!token) {
    return null;
  }
  return getSessionUserByToken(token);
};

export const requireServerUser = async (): Promise<SessionUser> => {
  const user = await getOptionalServerUser();
  if (!user) {
    throw new AppError(ErrorCode.SESSION_REQUIRED, "Login required", 401);
  }
  if (user.status !== "active") {
    throw new AppError(ErrorCode.INVITE_REQUIRED, "Account is not active", 403);
  }
  return user;
};

export const assertAdmin = (user: SessionUser) => {
  if (user.role !== "admin") {
    throw new AppError(ErrorCode.ADMIN_REQUIRED, "Admin required", 403);
  }
};

export const createAuthSession = async (userId: string) => {
  const rawToken = randomToken();
  const expiresAt = addDays(new Date(), SESSION_TTL_DAYS);
  const sessionTokenHash = await hashToken(rawToken);

  await prisma.authSession.create({
    data: {
      id: createId("ses"),
      userId,
      sessionTokenHash,
      expiresAt,
    },
  });

  await prisma.user.update({
    where: { id: userId },
    data: {
      lastLoginAt: new Date(),
    },
  });

  return {
    rawToken,
    expiresAt,
  };
};

export const revokeAuthSessionByToken = async (token: string) => {
  const sessionTokenHash = await hashToken(token);

  await prisma.authSession.updateMany({
    where: {
      sessionTokenHash,
      revokedAt: null,
    },
    data: {
      revokedAt: new Date(),
    },
  });
};

export const applyAuthCookie = (response: NextResponse, token: string, expiresAt: Date) => {
  response.cookies.set({
    name: AUTH_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
};

export const clearAuthCookie = (response: NextResponse) => {
  response.cookies.set({
    name: AUTH_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
};
