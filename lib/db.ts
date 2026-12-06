import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  dbConnectPromise: Promise<void> | undefined;
};

function createPrismaClient(): PrismaClient {
  if (!process.env.DATABASE_URL) {
    console.warn(
      "[db] DATABASE_URL environment variable is not set. Database operations will fail until it is configured."
    );
  }

  return new PrismaClient({
    log:
      process.env.NODE_ENV === "development"
        ? ["query", "error", "warn"]
        : ["error"],
  });
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

/**
 * Establish and cache the database connection.
 * Safe to call repeatedly across serverless/route handlers and scripts.
 */
export async function connectDB(): Promise<PrismaClient> {
  if (!globalForPrisma.dbConnectPromise) {
    globalForPrisma.dbConnectPromise = prisma.$connect().catch((err) => {
      globalForPrisma.dbConnectPromise = undefined;
      throw err;
    });
  }
  await globalForPrisma.dbConnectPromise;
  return prisma;
}

/**
 * Gracefully close the database connection (e.g., CLI scripts, shutdown hooks).
 */
export async function disconnectDB(): Promise<void> {
  globalForPrisma.dbConnectPromise = undefined;
  await prisma.$disconnect();
}

/**
 * Verify database connectivity (supports both MongoDB and MySQL).
 */
export async function checkDatabaseConnection(): Promise<{
  ok: boolean;
  error?: string;
}> {
  try {
    await connectDB();
    const provider = (process.env.DB_PROVIDER || "").toLowerCase();
    const url = (process.env.DATABASE_URL || "").toLowerCase();
    const isMongo =
      provider === "mongodb" ||
      (!provider &&
        (url.startsWith("mongodb://") || url.startsWith("mongodb+srv://")));

    if (isMongo) {
      await (prisma as any).$runCommandRaw({ ping: 1 });
    } else {
      await (prisma as any).$queryRawUnsafe("SELECT 1");
    }
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown database error";
    return { ok: false, error: message };
  }
}

export default prisma;
