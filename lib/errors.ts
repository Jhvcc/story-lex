export enum ErrorCode {
  INVALID_INPUT = "INVALID_INPUT",
  NO_ENOUGH_CANDIDATES = "NO_ENOUGH_CANDIDATES",
  PICKER_DISTRIBUTION_FAIL = "PICKER_DISTRIBUTION_FAIL",
  GENERATION_TIMEOUT = "GENERATION_TIMEOUT",
  QUALITY_GATE_FAIL = "QUALITY_GATE_FAIL",
  MAX_ATTEMPTS_EXCEEDED = "MAX_ATTEMPTS_EXCEEDED",
  PROVIDER_UNAVAILABLE = "PROVIDER_UNAVAILABLE",
  NOT_FOUND = "NOT_FOUND",
  INVITE_REQUIRED = "INVITE_REQUIRED",
  INVITE_EXPIRED = "INVITE_EXPIRED",
  MAGIC_LINK_INVALID = "MAGIC_LINK_INVALID",
  MAGIC_LINK_EXPIRED = "MAGIC_LINK_EXPIRED",
  SESSION_REQUIRED = "SESSION_REQUIRED",
  ADMIN_REQUIRED = "ADMIN_REQUIRED",
  DICTIONARY_SYNC_UNAUTHORIZED = "DICTIONARY_SYNC_UNAUTHORIZED",
  DICTIONARY_ENTRY_NOT_FOUND = "DICTIONARY_ENTRY_NOT_FOUND",
  INTERNAL_ERROR = "INTERNAL_ERROR",
}

export class AppError extends Error {
  code: ErrorCode;
  status: number;
  details?: unknown;

  constructor(code: ErrorCode, message: string, status = 400, details?: unknown) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export const toAppError = (error: unknown): AppError => {
  if (error instanceof AppError) {
    return error;
  }

  if (error instanceof Error) {
    return new AppError(ErrorCode.INTERNAL_ERROR, error.message, 500);
  }

  return new AppError(ErrorCode.INTERNAL_ERROR, "Unknown error", 500);
};
