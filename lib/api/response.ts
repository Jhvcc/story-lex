import { NextResponse } from "next/server";

import { AppError, ErrorCode, toAppError } from "@/lib/errors";

export const ok = <T>(data: T, init?: ResponseInit) => {
  return NextResponse.json(data, { status: 200, ...init });
};

export const fail = (error: unknown) => {
  const appError = toAppError(error);

  return NextResponse.json(
    {
      error: {
        code: appError.code,
        message: appError.message,
        details: appError.details,
      },
    },
    { status: appError.status },
  );
};

export const assert = (condition: unknown, message: string, code: ErrorCode = ErrorCode.INVALID_INPUT) => {
  if (!condition) {
    throw new AppError(code, message, 400);
  }
};
