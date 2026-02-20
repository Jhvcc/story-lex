import { createHash, randomBytes } from "crypto";

import { AUTH_COOKIE_SECRET } from "@/lib/constants";

export const randomToken = (size = 32): string => {
  return randomBytes(size).toString("hex");
};

export const hashToken = (token: string): string => {
  return createHash("sha256").update(`${AUTH_COOKIE_SECRET}:${token}`).digest("hex");
};
