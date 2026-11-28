/**
 * Central Oracle Cloud API base URL resolver.
 * Routes all /api/* traffic to the Oracle VPS backend (PM2 + Nginx + HTTPS)
 * so Vercel only serves static frontend assets (dist/) with zero serverless invocations.
 */
export const ORACLE_API_BASE = (
  import.meta.env.VITE_ORACLE_API_URL || "https://137-23-60-182.sslip.io"
).replace(/\/+$/, "");

export function apiUrl(path) {
  const p = String(path || "");
  if (/^https?:\/\//i.test(p)) return p;
  const normalized = p.startsWith("/") ? p : `/${p}`;

  if (typeof window !== "undefined") {
    const isLocalHost =
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1";
    const isNative = Boolean(window.Capacitor?.isNativePlatform?.());
    if (isLocalHost && !isNative && !import.meta.env.VITE_FORCE_ORACLE_API) {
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
