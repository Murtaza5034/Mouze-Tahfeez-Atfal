/**
 * Central Oracle Cloud API base URL resolver.
 * Routes all /api/* traffic to the Oracle VPS backend (PM2 + Nginx + HTTPS)
 * so Vercel only serves static frontend assets (dist/) with zero serverless invocations.
 */
export const ORACLE_API_BASE = (
  import.meta.env.VITE_ORACLE_API_URL || "https://137-23-60-182.sslip.io"
).replace(/\/+$/, "");

function isNativeApp() {
  if (typeof window === "undefined") return false;
  try {
    if (window.Capacitor?.isNativePlatform?.()) return true;
    const proto = window.location?.protocol || "";
    if (proto === "capacitor:" || proto === "ionic:" || proto === "file:") return true;
    if (window.location?.origin === "https://localhost" && window.Capacitor) return true;
  } catch (_) {}
  return false;
}

export function apiUrl(path) {
  const p = String(path || "");
  if (/^https?:\/\//i.test(p)) return p;
  const normalized = p.startsWith("/") ? p : `/${p}`;

  if (typeof window !== "undefined") {
    const hostname = window.location?.hostname || "";
    const origin = (window.location?.origin || "").replace(/\/+$/, "");
    const isLocalHost =
      hostname === "localhost" ||
      hostname === "127.0.0.1";
    const isSameOracleOrigin = origin === ORACLE_API_BASE;
    const isNative = isNativeApp();
    if (
      (isLocalHost || isSameOracleOrigin) &&
      !isNative &&
      !import.meta.env.VITE_FORCE_ORACLE_API
    ) {
      return normalized;
    }
  }
  return `${ORACLE_API_BASE}${normalized}`;
}

export function getApiEndpoints(path) {
  const normalized = String(path || "").startsWith("/") ? path : `/${path}`;
  const primary = apiUrl(normalized);
  const oracleFull = `${ORACLE_API_BASE}${normalized}`;
  return primary === oracleFull ? [oracleFull] : [primary, oracleFull];
}
