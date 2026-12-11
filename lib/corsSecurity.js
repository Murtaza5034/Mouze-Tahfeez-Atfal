const EXACT_ALLOWED_ORIGINS = new Set([
  "https://137-23-60-182.sslip.io",
  "https://mouze-tahfeez-atfal.vercel.app",
  "https://localhost",
  "http://localhost",
  "capacitor://localhost",
  "ionic://localhost",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:4173",
  "http://127.0.0.1:4173",
]);

export function isAllowedOrigin(origin) {
  if (!origin) return true;
  if (EXACT_ALLOWED_ORIGINS.has(origin)) return true;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
    return true;
  }
  // Allow LAN development / local network testing (192.168.x.x, 10.x.x.x, 172.16-31.x.x)
  if (/^https?:\/\/(192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+)(:\d+)?$/i.test(origin)) {
    return true;
  }
  if (/^https:\/\/mouze-tahfeez-atfal-[a-z0-9-]+\.vercel\.app$/i.test(origin)) {
    return true;
  }
  if (/^(capacitor|ionic|file):\/\//i.test(origin)) {
    return true;
  }
  return false;
}

export function setSecurityAndCorsHeaders(req, res) {
  const origin = req.headers?.origin || "";
  res.setHeader("Vary", "Origin");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");

  if (origin && isAllowedOrigin(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, PUT, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Section");
}

