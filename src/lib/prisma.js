import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis;

/**
 * Singleton PrismaClient instance to prevent connection exhaustion
 * during Next.js hot reloads and serverless/pooled Supabase execution.
 */
export const prisma =
  globalForPrisma.__prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.__prisma = prisma;
}

export default prisma;
