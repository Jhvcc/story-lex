import { PrismaClient } from "@prisma/client";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaPg } from "@prisma/adapter-pg";

declare global {
  // eslint-disable-next-line no-var
  var __storylex_prisma__: PrismaClient | undefined;
}

const createPrismaClient = () => {
  const log = process.env.NODE_ENV === "development" ? (["warn", "error"] as const) : (["error"] as const);
  const databaseUrl = process.env.DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/storylex";
  const useNeonAdapter =
    process.env.PRISMA_USE_NEON === "true" || Boolean(databaseUrl && databaseUrl.includes("neon.tech"));

  if (useNeonAdapter) {
    const adapter = new PrismaNeon({ connectionString: databaseUrl });
    return new PrismaClient({ adapter, log: [...log] });
  }

  const adapter = new PrismaPg({ connectionString: databaseUrl });
  return new PrismaClient({ adapter, log: [...log] });
};

export const prisma =
  global.__storylex_prisma__ ??
  createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  global.__storylex_prisma__ = prisma;
}
