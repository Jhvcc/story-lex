export const SEED_USER_ID = process.env.SEED_USER_ID ?? "seed_user";
export const DEFAULT_WORD_BOOK_ID = "wb_oxford_3000";
export const DEFAULT_PROMPT_VERSION = process.env.PROMPT_VERSION ?? "v1";

const parsedTimeoutMs = Number(process.env.LLM_TIMEOUT_MS ?? "30000");
export const GENERATION_TIMEOUT_MS = Number.isFinite(parsedTimeoutMs) ? Math.max(parsedTimeoutMs, 30000) : 30000;
export const MAX_GENERATION_ATTEMPTS = 3;
export const GATE1_MIN_CANDIDATE_MULTIPLIER = 3;
export const GATE2_WEAK_FIRST_MIN_RATIO = 0.6;

export const AUTH_COOKIE_NAME = "storylex_session";
export const APP_BASE_URL = process.env.APP_BASE_URL ?? "http://localhost:3000";
export const AUTH_COOKIE_SECRET = process.env.AUTH_COOKIE_SECRET ?? "dev_auth_cookie_secret_change_me";
export const MAGIC_LINK_TTL_MIN = Math.max(1, Number(process.env.MAGIC_LINK_TTL_MIN ?? "15"));
export const SESSION_TTL_DAYS = Math.max(1, Number(process.env.SESSION_TTL_DAYS ?? "30"));
export const INVITE_TTL_DAYS = Math.max(1, Number(process.env.INVITE_TTL_DAYS ?? "7"));
export const ADMIN_EMAILS = (process.env.ADMIN_EMAILS ?? "")
  .split(",")
  .map((email) => email.trim().toLowerCase())
  .filter(Boolean);
export const ALLOW_PUBLIC_SIGNUP = String(process.env.ALLOW_PUBLIC_SIGNUP ?? "false").toLowerCase() === "true";
export const SYNC_JOB_SECRET = process.env.SYNC_JOB_SECRET ?? "";
export const OFFLINE_DICTIONARY_PACK_URL = process.env.OFFLINE_DICTIONARY_PACK_URL ?? "";
export const R2_DICTIONARY_PACK_KEY = process.env.R2_DICTIONARY_PACK_KEY ?? "dictionary/latest.json";
export const DICTIONARYAPI_BASE_URL =
  process.env.DICTIONARYAPI_BASE_URL ?? "https://api.dictionaryapi.dev/api/v2/entries/en";
