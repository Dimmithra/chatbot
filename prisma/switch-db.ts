import fs from "node:fs";
import path from "node:path";

type DbProvider = "mysql" | "mongodb";

function detectProvider(): DbProvider {
  const explicit = (process.env.DB_PROVIDER || "").trim().toLowerCase();
  if (explicit === "mysql" || explicit === "mongodb") {
    return explicit;
  }

  const url = (process.env.DATABASE_URL || "").trim().toLowerCase();
  if (url.startsWith("mysql://")) {
    return "mysql";
  }
  if (url.startsWith("mongodb://") || url.startsWith("mongodb+srv://")) {
    return "mongodb";
  }

  return "mongodb";
}

const provider = detectProvider();
const prismaDir = path.resolve(process.cwd(), "prisma");
const sourceSchema = path.join(prismaDir, `schema.${provider}.prisma`);
const targetSchema = path.join(prismaDir, "schema.prisma");

if (!fs.existsSync(sourceSchema)) {
  console.error(`[db:switch] Missing schema file: ${sourceSchema}`);
  process.exit(1);
}

const nextContent = fs.readFileSync(sourceSchema, "utf8");
const currentContent = fs.existsSync(targetSchema)
  ? fs.readFileSync(targetSchema, "utf8")
  : "";

if (nextContent !== currentContent) {
  fs.writeFileSync(targetSchema, nextContent, "utf8");
  console.log(`[db:switch] Switched prisma/schema.prisma -> ${provider}`);
} else {
  console.log(`[db:switch] prisma/schema.prisma already set to ${provider}`);
}

