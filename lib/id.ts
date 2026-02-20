export const createId = (prefix: string): string => {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
};
