import { randomUUID } from "node:crypto";

export const createId = (prefix: string): string => {
  return `${prefix}_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
};
