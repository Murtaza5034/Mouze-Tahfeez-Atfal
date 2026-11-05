import { initializeApp, getApps, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import fs from "fs";
import path from "path";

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

const CACHE_FILE = path.join("/tmp", "parent_portal_logs.json");
const LOCAL_FILE = path.join(process.cwd(), "parent_portal_logs.json");
const PUBLIC_FILE = path.join(process.cwd(), "public", "parent_portal_logs.json");

global.__PARENT_PORTAL_LOGS__ = global.__PARENT_PORTAL_LOGS__ || [];

function getAdminDb() {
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
      credential = cert(FALLBACK_SA);
    }
    initializeApp({ credential, projectId });
  }
  return getFirestore();
}

function readStoredLogs() {
  const map = new Map();

  // 1. In-memory logs
  if (Array.isArray(global.__PARENT_PORTAL_LOGS__)) {
    global.__PARENT_PORTAL_LOGS__.forEach(item => {
      if (item && item.id) map.set(item.id, item);
    });
  }

  // 2. Local root file
  try {
    if (fs.existsSync(LOCAL_FILE)) {
      const data = JSON.parse(fs.readFileSync(LOCAL_FILE, "utf8")) || [];
      data.forEach(item => { if (item && item.id) map.set(item.id, item); });
    }
  } catch (_) {}

  // 3. /tmp cache file (Vercel serverless persistence)
  try {
    if (fs.existsSync(CACHE_FILE)) {
      const data = JSON.parse(fs.readFileSync(CACHE_FILE, "utf8")) || [];
      data.forEach(item => { if (item && item.id) map.set(item.id, item); });
    }
  } catch (_) {}

  // 4. Public seed file if present
  try {
    if (fs.existsSync(PUBLIC_FILE)) {
      const data = JSON.parse(fs.readFileSync(PUBLIC_FILE, "utf8")) || [];
      data.forEach(item => { if (item && item.id) map.set(item.id, item); });
    }
  } catch (_) {}

  const list = Array.from(map.values());
  list.sort((a, b) => {
    const tA = new Date(a.timestamp || a.created_at || 0).getTime();
    const tB = new Date(b.timestamp || b.created_at || 0).getTime();
    return tB - tA;
  });

  return list;
}

function writeStoredLogs(logsList) {
  // Cap at 2000 most recent logs
  const capped = logsList.slice(0, 2000);
  global.__PARENT_PORTAL_LOGS__ = capped;

  const content = JSON.stringify(capped);

  try {
    fs.writeFileSync(CACHE_FILE, content, "utf8");
  } catch (_) {}

  try {
    fs.writeFileSync(LOCAL_FILE, JSON.stringify(capped, null, 2), "utf8");
  } catch (_) {}

  try {
    if (fs.existsSync(path.dirname(PUBLIC_FILE))) {
      fs.writeFileSync(PUBLIC_FILE, content, "utf8");
    }
  } catch (_) {}
}

export default async function handler(req, res) {
  // CORS
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  // ─── GET: Fetch recent logs ───
  if (req.method === "GET") {
    try {
      let logs = readStoredLogs();

      // If empty or small, try to query Firestore parent_portal_logs with 1200ms timeout
      if (logs.length < 5) {
        try {
          const fetchPromise = (async () => {
            const db = getAdminDb();
            return await db.collection("parent_portal_logs").orderBy("timestamp", "desc").limit(100).get();
          })();
          const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 1200));
          const snap = await Promise.race([fetchPromise, timeoutPromise]);
          if (snap && !snap.empty) {
            const fsLogs = [];
            snap.forEach(doc => {
              fsLogs.push({ id: doc.id, ...doc.data() });
            });
            // Merge with local logs
            const map = new Map();
            fsLogs.forEach(l => map.set(l.id, l));
            logs.forEach(l => map.set(l.id, l));
            logs = Array.from(map.values()).sort((a, b) => {
              const tA = new Date(a.timestamp || a.created_at || 0).getTime();
              const tB = new Date(b.timestamp || b.created_at || 0).getTime();
              return tB - tA;
            });
            writeStoredLogs(logs);
          }
        } catch (_) {
          // Firestore quota exceeded, timeout or unavailable - serve stored logs instantly
        }
      }

      return res.status(200).json({
        success: true,
        count: logs.length,
        logs: logs.slice(0, 500)
      });
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message, logs: [] });
    }
  }

  // ─── POST: Record log entry or entries ───
  if (req.method === "POST") {
    try {
      const body = req.body || {};
      const entries = Array.isArray(body) ? body : (Array.isArray(body.logs) ? body.logs : [body]);
      const validEntries = [];

      for (const raw of entries) {
        if (!raw || typeof raw !== "object") continue;
        const timestamp = raw.timestamp || new Date().toISOString();
        const id = raw.id || `log_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

        const item = {
          id,
          timestamp,
          created_at: raw.created_at || timestamp,
          section: raw.section || "atfal",
          log_type: raw.log_type || "PAGE_VIEW",
          category: raw.category || "General",
          status: raw.status || "success",

          // User / Parent
          user_id: raw.user_id || "",
          parent_email: raw.parent_email || "",
          parent_name: raw.parent_name || "",

          // Student
          student_id: raw.student_id ? String(raw.student_id) : "",
          student_name: raw.student_name || "",
          student_arabic_name: raw.student_arabic_name || "",
          its_number: raw.its_number ? String(raw.its_number) : "",
          group_name: raw.group_name || "",
          teacher_name: raw.teacher_name || "",

          // Page & Action
          page: raw.page || "Home",
          action: raw.action || "Activity",
          message: raw.message || "",
          duration_seconds: typeof raw.duration_seconds === "number" ? raw.duration_seconds : null,

          // Telemetry
          device_info: raw.device_info || null,
          data_health: raw.data_health || null,
          error_details: raw.error_details || null
        };
        validEntries.push(item);
      }

      if (validEntries.length === 0) {
        return res.status(400).json({ success: false, message: "No valid log entries provided." });
      }

      // 1. Write to local / tmp storage immediately
      const current = readStoredLogs();
      const map = new Map();
      validEntries.forEach(item => map.set(item.id, item));
      current.forEach(item => {
        if (!map.has(item.id)) map.set(item.id, item);
      });
      const updatedList = Array.from(map.values()).sort((a, b) => {
        const tA = new Date(a.timestamp || a.created_at || 0).getTime();
        const tB = new Date(b.timestamp || b.created_at || 0).getTime();
        return tB - tA;
      });
      writeStoredLogs(updatedList);

      // 2. Best-effort Firestore persistence (non-blocking, ignore quota exceeded)
      try {
        const db = getAdminDb();
        const batch = db.batch();
        for (const entry of validEntries.slice(0, 10)) {
          const docRef = db.collection("parent_portal_logs").doc(entry.id);
          batch.set(docRef, entry, { merge: true });
        }
        batch.commit().catch(() => {});
      } catch (_) {}

      return res.status(200).json({
        success: true,
        savedCount: validEntries.length,
        totalCount: updatedList.length,
        entries: validEntries
      });
    } catch (err) {
      console.error("[api/parent-logs] POST Error:", err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  // ─── DELETE: Clear logs ───
  if (req.method === "DELETE") {
    try {
      global.__PARENT_PORTAL_LOGS__ = [];
      try { if (fs.existsSync(CACHE_FILE)) fs.writeFileSync(CACHE_FILE, "[]", "utf8"); } catch (_) {}
      try { if (fs.existsSync(LOCAL_FILE)) fs.writeFileSync(LOCAL_FILE, "[]", "utf8"); } catch (_) {}
      try { if (fs.existsSync(PUBLIC_FILE)) fs.writeFileSync(PUBLIC_FILE, "[]", "utf8"); } catch (_) {}

      return res.status(200).json({ success: true, message: "Logs cleared successfully." });
    } catch (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  return res.status(405).json({ success: false, message: "Method not allowed" });
}
