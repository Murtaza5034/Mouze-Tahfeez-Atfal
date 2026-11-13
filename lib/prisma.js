import { PrismaClient } from "@prisma/client";
import fs from "fs";
import path from "path";

const globalForPrisma = globalThis;

function readEnvFileKey(filePath, keys) {
  try {
    if (!fs.existsSync(filePath)) return "";
    const content = fs.readFileSync(filePath, "utf8");
    for (const key of keys) {
      const regex = new RegExp(`^${key}=(.+)$`, "m");
      const match = content.match(regex);
      if (match && match[1]) {
        const val = match[1].trim().replace(/^["']|["']$/g, "");
        if (val && !val.includes("USER:PASSWORD@HOST")) {
          return val;
        }
      }
    }
  } catch (_) {}
  return "";
}

function resolveDatabaseUrl() {
  const candidates = [
    process.env.DATABASE_URL,
    process.env.DATABASE_URL_POOLED,
    process.env.POSTGRES_URL,
  ];
  for (const val of candidates) {
    if (val && !val.includes("USER:PASSWORD@HOST")) {
      return val;
    }
  }

  // Fallback for local dev when .env.local was created/updated after server start
  const cwd = process.cwd();
  const keys = ["DATABASE_URL", "DATABASE_URL_POOLED", "POSTGRES_URL"];
  const fromLocal = readEnvFileKey(path.join(cwd, ".env.local"), keys);
  if (fromLocal) {
    process.env.DATABASE_URL = fromLocal;
    return fromLocal;
  }
  const fromEnv = readEnvFileKey(path.join(cwd, ".env"), keys);
  if (fromEnv) {
    process.env.DATABASE_URL = fromEnv;
    return fromEnv;
  }
  return "";
}

/**
 * Returns a shared PrismaClient singleton connected to PostgreSQL.
 * Avoids exhausting database connection pools across Vercel serverless invocations
 * and Vite HMR reloads.
 */
export function getPrisma() {
  const dbUrl = resolveDatabaseUrl();
  if (!dbUrl) {
    const err = new Error(
      "DATABASE_URL is not configured with real PostgreSQL credentials. Add DATABASE_URL to .env.local (local dev) and Vercel Environment Variables."
    );
    err.code = "DATABASE_URL_MISSING";
    throw err;
  }

  if (!globalForPrisma.__mauzePrismaClient) {
    globalForPrisma.__mauzePrismaClient = new PrismaClient({
      datasources: { db: { url: dbUrl } },
      log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
    });
  }

  return globalForPrisma.__mauzePrismaClient;
}
