import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

export function isMongoDatabase(): boolean {
  const provider = (process.env.DB_PROVIDER || "").trim().toLowerCase();
  if (provider === "mongodb") return true;
  if (provider === "mysql") return false;
  const url = (process.env.DATABASE_URL || "").trim().toLowerCase();
  return url.startsWith("mongodb://") || url.startsWith("mongodb+srv://");
}

export function ciContains(value: string): any {
  return isMongoDatabase()
    ? { contains: value, mode: "insensitive" }
    : { contains: value };
}

export async function checkDatabaseConnection(): Promise<{
  ok: boolean;
  error?: string;
}> {
  try {
    await prisma.$connect();
    if (isMongoDatabase()) {
      await (prisma as any).$runCommandRaw({ ping: 1 });
    } else {
      await (prisma as any).$queryRawUnsafe("SELECT 1");
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Database error",
    };
  }
}

export default prisma;

