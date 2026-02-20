export const SEED_USER_ID = process.env.SEED_USER_ID ?? "seed_user";
export const DEFAULT_WORD_BOOK_ID = "wb_001";
export const DEFAULT_PROMPT_VERSION = process.env.PROMPT_VERSION ?? "v1";

const parsedTimeoutMs = Number(process.env.LLM_TIMEOUT_MS ?? "30000");
export const GENERATION_TIMEOUT_MS = Number.isFinite(parsedTimeoutMs) ? Math.max(parsedTimeoutMs, 30000) : 30000;
export const MAX_GENERATION_ATTEMPTS = 3;
export const GATE1_MIN_CANDIDATE_MULTIPLIER = 3;
export const GATE2_WEAK_FIRST_MIN_RATIO = 0.6;
