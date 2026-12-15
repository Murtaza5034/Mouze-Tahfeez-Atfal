/**
 * Standalone Oracle Cloud API Server
 * Runs all /api/* handlers + scheduled FCM cron on Oracle VPS (port 4000)
 * so Vercel only serves static frontend files (dist/) with zero serverless invocations.
 */
import fs from "fs";
import http from "http";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";
import dotenv from "dotenv";
import { isAllowedOrigin } from "../lib/corsSecurity.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const DIST_DIR = path.join(ROOT_DIR, "dist");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".apk": "application/vnd.android.package-archive",
};

function serveStaticDist(req, res, pathname) {
  if (!fs.existsSync(DIST_DIR)) return false;
  if (req.method !== "GET" && req.method !== "HEAD") return false;

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    return false;
  }

  const relPath = decodedPath === "/" ? "index.html" : decodedPath.replace(/^\/+/, "");
  let targetPath = path.resolve(DIST_DIR, relPath);
  if (targetPath !== DIST_DIR && !targetPath.startsWith(DIST_DIR + path.sep)) return false;

  if (fs.existsSync(targetPath) && fs.statSync(targetPath).isDirectory()) {
    targetPath = path.join(targetPath, "index.html");
  }

  if (!fs.existsSync(targetPath) || !fs.statSync(targetPath).isFile()) {
    // SPA fallback for client-side routes (only when not requesting a missing asset file)
    if (path.extname(relPath)) return false;
    targetPath = path.join(DIST_DIR, "index.html");
    if (!fs.existsSync(targetPath)) return false;
  }

  const ext = path.extname(targetPath).toLowerCase();
  const baseName = path.basename(targetPath);
  const isNoCache =
    baseName === "index.html" ||
    baseName === "sw.js" ||
    baseName === "firebase-messaging-sw.js" ||
    baseName === "manifest.webmanifest";

  res.statusCode = 200;
  res.setHeader("Content-Type", MIME_TYPES[ext] || "application/octet-stream");
  res.setHeader(
    "Cache-Control",
    isNoCache
      ? "no-cache, no-store, must-revalidate"
      : targetPath.includes(`${path.sep}assets${path.sep}`)
        ? "public, max-age=31536000, immutable"
        : "public, max-age=3600"
  );

  if (req.method === "HEAD") {
    res.end();
    return true;
  }

  fs.createReadStream(targetPath).pipe(res);
  return true;
}

dotenv.config({ path: path.join(ROOT_DIR, ".env.local") });
dotenv.config({ path: path.join(ROOT_DIR, ".env") });

process.env.DATABASE_URL =
  process.env.DATABASE_URL ||
  process.env.DATABASE_URL_POOLED ||
  process.env.POSTGRES_URL ||
  process.env.PRISMA_DATABASE_URL;

const PORT = Number(process.env.ORACLE_API_PORT || process.env.PORT || 4000);

const ROUTE_MAP = {
  "/api/admission-admin": "api/admission-admin.js",
  "/api/admission-cms": "api/admission-cms.js",
  "/api/atfal-db": "api/atfal-db.js",
  "/api/parent-logs": "api/parent-logs.js",
  "/api/portal-proxy": "api/portal-proxy.js",
  "/api/reset-password": "api/reset-password.js",
  "/api/send-fcm": "api/send-fcm.js",
  "/api/student-attendance": "api/student-attendance.js",
  "/api/submit-admission": "api/submit-admission.js",
  "/api/whatsapp-admission": "api/whatsapp-admission.js",
  "/api/whatsapp-bot": "api/whatsapp-bot.js",
  "/api/whatsapp-webhook": "api/whatsapp-webhook.js",
};

const loadedHandlers = new Map();

async function getHandler(relPath) {
  if (loadedHandlers.has(relPath)) return loadedHandlers.get(relPath);
  const absPath = path.join(ROOT_DIR, relPath);
  const mod = await import(pathToFileURL(absPath).href);
  const fn = mod.default;
  loadedHandlers.set(relPath, fn);
  return fn;
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    if (req.method === "GET" || req.method === "HEAD") {
      resolve(undefined);
      return;
    }
    const chunks = [];
    let totalBytes = 0;
    let aborted = false;
    const MAX_BYTES = 25 * 1024 * 1024; // 25MB limit for media/PDF uploads
    req.on("data", (chunk) => {
      if (aborted) return;
      totalBytes += chunk.length;
      if (totalBytes > MAX_BYTES) {
        aborted = true;
        const err = new Error("Payload too large");
        err.statusCode = 413;
        req.destroy();
        reject(err);
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (aborted) return;
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw) {
        resolve(undefined);
        return;
      }
      const ct = String(req.headers["content-type"] || "").toLowerCase();
      if (ct.includes("application/json") || raw.trim().startsWith("{") || raw.trim().startsWith("[")) {
        try {
          resolve(JSON.parse(raw));
          return;
        } catch (_) {}
      }
      resolve(raw);
    });
    req.on("error", () => {
      if (!aborted) resolve(undefined);
    });
  });
}

function setCorsHeaders(req, res) {
  const origin = req.headers.origin || "";
  res.setHeader("Vary", "Origin");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "geolocation=(self), camera=(), microphone=()");

  if (origin && isAllowedOrigin(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, X-Requested-With, X-Cron-Secret, X-Section"
  );
}

const apiRateBuckets = new Map();
function checkApiRateLimit(ip, pathname) {
  const isSensitive =
    pathname === "/api/reset-password" ||
    pathname === "/api/submit-admission" ||
    pathname === "/api/portal-proxy";
  if (!isSensitive) return true;
  const key = `${ip}:${pathname}`;
  const now = Date.now();
  const windowMs = 60 * 1000;
  const maxReq = pathname === "/api/reset-password" ? 10 : 30;
  const rec = apiRateBuckets.get(key);
  if (!rec || now > rec.resetAt) {
    apiRateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (rec.count >= maxReq) return false;
  rec.count += 1;
  return true;
}

function enhanceRes(res) {
  const wrapped = Object.assign(res, {
    status(code) {
      res.statusCode = code;
      return wrapped;
    },
    json(obj) {
      if (!res.headersSent) {
        res.setHeader("Content-Type", "application/json; charset=utf-8");
      }
      res.end(JSON.stringify(obj));
      return wrapped;
    },
    send(body) {
      if (Buffer.isBuffer(body)) {
        res.end(body);
      } else if (typeof body === "object" && body !== null) {
        if (!res.headersSent) {
          res.setHeader("Content-Type", "application/json; charset=utf-8");
        }
        res.end(JSON.stringify(body));
      } else {
        res.end(String(body ?? ""));
      }
      return wrapped;
    },
  });
  return wrapped;
}

const server = http.createServer(async (req, res) => {
  setCorsHeaders(req, res);

  const reqOrigin = req.headers.origin || "";
  if (reqOrigin && !isAllowedOrigin(reqOrigin)) {
    res.statusCode = 403;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ success: false, error: "Forbidden origin" }));
    return;
  }

  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return;
  }

  const parsedUrl = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  let pathname = parsedUrl.pathname.replace(/\/+$/, "") || "/";

  const clientIp = String(
    req.headers["x-forwarded-for"]?.split(",")[0] ||
    req.socket?.remoteAddress ||
    "unknown"
  ).trim();
  if (!checkApiRateLimit(clientIp, pathname)) {
    res.statusCode = 429;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ success: false, error: "Too many requests. Please slow down." }));
    return;
  }

  if (pathname === "/health" || pathname === "/api/health") {
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ ok: true, service: "mauze-oracle-api", time: new Date().toISOString() }));
    return;
  }

  const query = {};
  for (const [k, v] of parsedUrl.searchParams.entries()) {
    query[k] = v;
  }

  // Legacy rewrite compatibility
  if (pathname === "/api/image-proxy") {
    pathname = "/api/atfal-db";
    query.imageProxy = "1";
  } else if (pathname === "/api/atfal-media") {
    pathname = "/api/atfal-db";
    query.media = "1";
  }

  const handlerPath = ROUTE_MAP[pathname];
  if (!handlerPath) {
    if (!pathname.startsWith("/api/") && serveStaticDist(req, res, pathname)) {
      return;
    }
    res.statusCode = 404;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: `Not found: ${pathname}` }));
    return;
  }

  try {
    req.query = query;
    req.body = await parseBody(req);
    const handler = await getHandler(handlerPath);
    await handler(req, enhanceRes(res));
  } catch (err) {
    console.error(`[Oracle API] Error in ${pathname}:`, err);
    if (!res.headersSent) {
      res.statusCode = err?.statusCode || 500;
      res.setHeader("Content-Type", "application/json");
    }
    const safeMsg = err?.statusCode && err.statusCode < 500 ? err.message : "Internal server error";
    res.end(JSON.stringify({ success: false, error: safeMsg }));
  }
});

// Replace Vercel Cron: process scheduled notifications every 60 minutes (and at 00:00 UTC)
setInterval(async () => {
  try {
    const handler = await getHandler("api/send-fcm.js");
    const mockReq = {
      method: "GET",
      headers: { host: `127.0.0.1:${PORT}` },
      query: { action: "process-scheduled" },
      url: "/api/send-fcm?action=process-scheduled",
    };
    const mockRes = enhanceRes({
      statusCode: 200,
      headersSent: false,
      setHeader() {},
      end() {},
    });
    await handler(mockReq, mockRes);
  } catch (e) {
    console.warn("[Oracle Cron] scheduled FCM error:", e?.message);
  }
}, 60 * 60 * 1000);

server.listen(PORT, "0.0.0.0", () => {
  console.log(`[Oracle API] Listening on http://0.0.0.0:${PORT} (${Object.keys(ROUTE_MAP).length} routes mounted)`);
});
