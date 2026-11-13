import crypto from "crypto";

const GOOGLE_CERTS_URL =
  "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
const DEFAULT_PROJECT_ID = "mawaid-b929a";

let cachedCerts = null;
let certsExpireAt = 0;

function getFirebaseProjectId() {
  return (
    process.env.FIREBASE_PROJECT_ID ||
    process.env.VITE_FIREBASE_PROJECT_ID ||
    DEFAULT_PROJECT_ID
  );
}

function base64UrlDecode(str) {
  const normalized = String(str || "").replace(/-/g, "+").replace(/_/g, "/");
  const pad = normalized.length % 4;
  const padded = pad ? normalized + "=".repeat(4 - pad) : normalized;
  return Buffer.from(padded, "base64");
}

async function getGooglePublicCerts(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && cachedCerts && now < certsExpireAt) {
    return cachedCerts;
  }

  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    if (cachedCerts) return cachedCerts;
    throw new Error(`Failed to fetch Firebase public certificates (${res.status})`);
  }

  const certs = await res.json();
  const cacheControl = res.headers.get("cache-control") || "";
  const match = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = match ? Number(match[1]) : 3600;

  cachedCerts = certs;
  certsExpireAt = now + Math.max(60, maxAgeSec) * 1000;
  return certs;
}

function authError(message = "Unauthorized") {
  const err = new Error(message);
  err.statusCode = 401;
  err.code = "UNAUTHORIZED";
  return err;
}

/**
 * Cryptographically verifies a Firebase Auth ID token (RS256) against
 * Google's public X.509 certificates for this Firebase project.
 */
export async function verifyFirebaseIdToken(idToken) {
  if (!idToken || typeof idToken !== "string") {
    throw authError("Missing authentication token");
  }

  const parts = idToken.trim().split(".");
  if (parts.length !== 3) {
    throw authError("Malformed authentication token");
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  let header;
  let payload;
  try {
    header = JSON.parse(base64UrlDecode(headerB64).toString("utf8"));
    payload = JSON.parse(base64UrlDecode(payloadB64).toString("utf8"));
  } catch (_) {
    throw authError("Invalid token encoding");
  }

  if (header?.alg !== "RS256" || !header?.kid) {
    throw authError("Unsupported token algorithm");
  }

  let certs = await getGooglePublicCerts(false);
  let cert = certs?.[header.kid];
  if (!cert) {
    certs = await getGooglePublicCerts(true);
    cert = certs?.[header.kid];
  }
  if (!cert) {
    throw authError("Unknown signing key");
  }

  const verifier = crypto.createVerify("RSA-SHA256");
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const signatureBuf = base64UrlDecode(signatureB64);

  let isValid = false;
  try {
    isValid = verifier.verify(cert, signatureBuf);
  } catch (_) {
    isValid = false;
  }
  if (!isValid) {
    throw authError("Invalid token signature");
  }

  const projectId = getFirebaseProjectId();
  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;

  if (payload?.aud !== projectId) {
    throw authError("Invalid token audience");
  }
  if (payload?.iss !== expectedIssuer) {
    throw authError("Invalid token issuer");
  }
  if (!payload?.sub || typeof payload.sub !== "string" || payload.sub.length > 128) {
    throw authError("Invalid token subject");
  }
  if (typeof payload.exp !== "number" || payload.exp <= nowSec) {
    throw authError("Authentication token expired");
  }
  if (typeof payload.iat !== "number" || payload.iat > nowSec + 300) {
    throw authError("Invalid token issue time");
  }
  if (typeof payload.auth_time !== "number" || payload.auth_time > nowSec + 300) {
    throw authError("Invalid token auth time");
  }

  return {
    uid: payload.sub,
    email: payload.email || null,
    claims: payload,
  };
}

/**
 * Extracts and verifies the Firebase Bearer token (or optional server-only internal key)
 * from an incoming HTTP request.
 */
export async function requireAuthenticatedRequest(req) {
  const internalKey = process.env.ATTENDANCE_INTERNAL_KEY;
  const headerKey = req.headers?.["x-internal-key"];
  if (internalKey && typeof headerKey === "string" && headerKey.length > 0) {
    const expectedBuf = Buffer.from(internalKey, "utf8");
    const actualBuf = Buffer.from(headerKey, "utf8");
    if (
      expectedBuf.length === actualBuf.length &&
      crypto.timingSafeEqual(expectedBuf, actualBuf)
    ) {
      return { uid: "internal-service", email: null, internal: true };
    }
  }

  const authHeader = req.headers?.authorization || req.headers?.Authorization || "";
  if (typeof authHeader !== "string" || !authHeader.startsWith("Bearer ")) {
    throw authError("Authentication required");
  }

  const token = authHeader.slice(7).trim();
  return await verifyFirebaseIdToken(token);
}

