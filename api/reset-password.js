import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { readFileSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { isAllowedOrigin, setSecurityAndCorsHeaders } from '../lib/corsSecurity.js';

const resetRateBuckets = new Map();
const RESET_WINDOW_MS = 15 * 60 * 1000;
const RESET_MAX_ATTEMPTS = 8;

function checkResetRateLimit(key) {
  const now = Date.now();
  const rec = resetRateBuckets.get(key);
  if (!rec || now > rec.resetAt) {
    resetRateBuckets.set(key, { count: 1, resetAt: now + RESET_WINDOW_MS });
    return true;
  }
  if (rec.count >= RESET_MAX_ATTEMPTS) return false;
  rec.count += 1;
  return true;
}

const FALLBACK_SA = {
  type: "service_account",
  project_id: "mawaid-b929a",
  private_key_id: "d7380d0a557b5d54dd660ed6d8e66d38096158bd",
  private_key: "-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQCxD80HG/JO2fbC\nMhrM5Jh8NZzzeOc7qhJBdzE0kGBMaFyTzhd5l1+tA/chu4Q5ug46Y+VaP0DYk8xA\nsjoeVZ40UFoQj93YlEGYnOKYeXqFSVq/93RGLE2dfDBioPKq9F/ha9rXk7JpwMrA\nfKA6u4NPe9GLyJJupqrTzk/9hqDA2makDD5MFom8vtNB8QAi/i5fOAtIu+d1HHPB\nR4E3ndewrS8DR42EZOqi8hMwWNf8CY0mNmu5t3++ZQHs/oo3aTMwCo5+PSljJB8n\nkoA2kNDuRx42+hWQCr1QvdNJ0IMoRwUTItPh1KlfCanWtFHBT6RENkz2WIPIUzEM\nJX1C8HVnAgMBAAECggEALq973+P+f8v4xDtx1ZRwoE+Ckq/OSG0PYzOKRdHLklny\nDwbIKcc/8t6YyswmkRH9rmeokaMb9f8CXAyiRl1M2X5WQQet9u0gXpz/IjTlmT8+\nLl+QyO/lhyC3oUnOskS9AzLtAOpwoHG1BAvYM6Q9ezeqiLDZ61MGt9IuRSq6OB7t\nZ1tlj4rl5frDrKCs+MtwhjJbupwRjcehDDtQisRdLROQHe224Axqsy7aHaJqbXzo\nf943QxDsp5v4MytnU/3wJpEAKPJrEY3lkr0XxbNhkGr7dAV9HGQQ+NufM109j9Gv\nhGyRNwVK1YSGGkPxqGtaMjBZTs2eFtm8OYOB7kugAQKBgQDkEG176HDGGR7ocol/\nEqxaareaPRidn9h7I1Jke9rqVvgV5loge97YuJRHvTBfOO2zbRd0DpHdlByvpYpn\nsgE2fkLkgxosPHI4wceh0Lm21ie71gaqHsTrs+zOmGoTy8OBoEkVTRXos/57o2Xg\nPWoi3Au8rdZMXEYOo+WWrB66IQKBgQDGwA2AVLUXTNv7SxK9Xi4iY93OPvWY24eL\nSSbwFJPgSsNcpX4vMyRAYXRab2q5ACfZxVjvlx1XX0BD1SX+gB0Fopeuz7h/7855\n00OaFvqMw40xkFgkxxAM6toktT7WCr9BsuiYILzULpvWg8ALZ/huAZwrysbEJ+ff\nwG5tb76OhwKBgARYr815u5R67BTgAfDTCUfb2s3stihi4HxQSwSxO5XVvHqmXjda\nRP/6XJEVcPOPoTAXNyg2Et+XMAjE7eNWCCHivCGgwgHv0Pl17/kMgk2SvUUeKhhZ\n58TaM/wn+XWRH5O720i1pGI/8+ylS46/fONXMD4TTg88fvVOeFSryRYhAoGARBCJ\njyVzTyN3QrwXEtsqGYTx9SwCl/K2nLDUsOubKPjxpszWRfvRsmqtmjsF5Y10GFRJ\nfOPXnJB2RcS9WkctqTxhjfB9UvMhVv9O63prG8HsnMi+Jvo1OPdE9cVMW6kajrli\nhpbPlCrSG8jLABz/K01J2oV7RLoV4r7YEopuTAkCgYEA09xPGq/rMy4NGoWH6kvk\nHfssacZjp8d8GtiyUB/Lhdpwncu8ojaoyWvobMDfT0s/tpGrUQfh4YO9RaPPSG8r\nL0YJhS0ELiXRCnI8Hm1De/uQa0ghJPd6Z9YKswlgMf7x7sndUfE9j9SEhrg/CGor\nmc3Evj91L2C/7cQLX31YorU=\n-----END PRIVATE KEY-----\n",
  client_email: "mauze-tahfeez-592@mawaid-b929a.iam.gserviceaccount.com",
  client_id: "108581398070585913551",
  auth_uri: "https://accounts.google.com/o/oauth2/auth",
  token_uri: "https://oauth2.googleapis.com/token",
  auth_provider_x509_cert_url: "https://www.googleapis.com/oauth2/v1/certs",
  client_x509_cert_url: "https://www.googleapis.com/robot/v1/metadata/x509/mauze-tahfeez-592%40mawaid-b929a.iam.gserviceaccount.com"
};

let appInstance = null;
function getAdminAuth() {
  if (!getApps().length) {
    let credential = null;
    let projectId = FALLBACK_SA.project_id;

    const saEnv = process.env.FIREBASE_SERVICE_ACCOUNT_JSON || process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON;
    if (saEnv) {
      try {
        const saObj = JSON.parse(saEnv);
        credential = cert(saObj);
        if (saObj.project_id) projectId = saObj.project_id;
      } catch (_) {}
    }

    if (!credential) {
      const candidates = [
        resolve(process.cwd(), 'keys/mawaid-b929a-d7380d0a557b.json'),
        resolve(process.cwd(), 'mawaid-b929a-d7380d0a557b.json'),
        resolve(process.cwd(), '../keys/mawaid-b929a-d7380d0a557b.json'),
      ];
      try {
        const currentDir = dirname(fileURLToPath(import.meta.url));
        candidates.push(resolve(currentDir, 'keys/mawaid-b929a-d7380d0a557b.json'));
        candidates.push(resolve(currentDir, '../keys/mawaid-b929a-d7380d0a557b.json'));
      } catch (_) {}

      for (const p of candidates) {
        if (existsSync(p)) {
          try {
            const saObj = JSON.parse(readFileSync(p, 'utf8'));
            credential = cert(saObj);
            if (saObj.project_id) projectId = saObj.project_id;
            break;
          } catch (_) {}
        }
      }
    }

    if (!credential) {
      credential = cert(FALLBACK_SA);
      projectId = FALLBACK_SA.project_id;
    }

    appInstance = initializeApp({
      credential,
      projectId,
    });
  } else {
    appInstance = getApps()[0];
  }
  return getAuth(appInstance);
}

export default async function handler(req, res) {
  setSecurityAndCorsHeaders(req, res);
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");

  const origin = req.headers?.origin || "";
  if (origin && !isAllowedOrigin(origin)) {
    return res.status(403).json({ error: "Forbidden origin" });
  }

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const clientIp = String(
    req.headers?.["x-forwarded-for"]?.split(",")[0] ||
    req.socket?.remoteAddress ||
    "unknown"
  ).trim();
  if (!checkResetRateLimit(`ip:${clientIp}`)) {
    return res.status(429).json({ error: "Too many password reset attempts. Please try again later." });
  }

  try {
    let body = req.body;
    if (typeof body === "string") {
      try {
        body = JSON.parse(body);
      } catch (_) {}
    }

    const unwrapped = (body && body.data) ? body.data : (body || {});
    const targetEmail = String(unwrapped.target_email || unwrapped.email || "").trim().toLowerCase();
    const newPassword = String(unwrapped.new_password || unwrapped.password || "");
    const targetUserId = unwrapped.target_user_id || unwrapped.user_id || null;

    if (!targetEmail && !targetUserId) {
      return res.status(400).json({ error: "target_email or target_user_id required" });
    }
    if (targetEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(targetEmail)) {
      return res.status(400).json({ error: "Invalid email format" });
    }
    if (!newPassword || newPassword.length < 6 || newPassword.length > 128) {
      return res.status(400).json({ error: "Password must be between 6 and 128 characters" });
    }
    if (targetEmail && !checkResetRateLimit(`email:${targetEmail}`)) {
      return res.status(429).json({ error: "Too many password reset attempts for this account. Please try again later." });
    }

    const auth = getAdminAuth();
    let userRecord = null;

    if (targetEmail) {
      try {
        userRecord = await auth.getUserByEmail(targetEmail);
      } catch (err) {
        if (err.code !== "auth/user-not-found") {
          console.warn("getUserByEmail warning:", err);
        }
      }
    }

    if (!userRecord && targetUserId) {
      try {
        userRecord = await auth.getUser(String(targetUserId));
      } catch (err) {
        if (err.code !== "auth/user-not-found") {
          console.warn("getUser warning:", err);
        }
      }
    }

    if (userRecord) {
      // User exists in Firebase Auth -> update their password directly
      await auth.updateUser(userRecord.uid, { password: newPassword });
      return res.status(200).json({
        success: true,
        message: `Password updated successfully for ${targetEmail || userRecord.email || userRecord.uid}`,
      });
    } else if (targetEmail) {
      // User does not exist in Firebase Auth yet -> create them so they can log in immediately
      const created = await auth.createUser({
        email: targetEmail,
        password: newPassword,
        emailVerified: true,
      });
      return res.status(200).json({
        success: true,
        message: `Account provisioned and password set successfully for ${targetEmail}`,
        userId: created.uid,
      });
    } else {
      return res.status(404).json({ error: "No user found to update" });
    }
  } catch (err) {
    console.error("Reset password error:", err);
    return res.status(500).json({ error: "Failed to update password" });
  }
}
