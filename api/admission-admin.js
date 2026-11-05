
async function dispatchAdminStatusWhatsApp(trigger, application) {
  if (!application || !application.whatsapp_number) return;
  for (const botUrl of [
    "http://localhost:2785/api/whatsapp-admission",
    "http://127.0.0.1:2785/api/whatsapp-admission"
  ]) {
    try {
      await fetch(botUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trigger, application }),
        signal: AbortSignal.timeout ? AbortSignal.timeout(2000) : undefined
      });
      return;
    } catch (_) {}
  }
}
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

const CACHE_FILE = path.join("/tmp", "admission_applications_cache.json");
const PUBLIC_SEED_FILE = path.join(process.cwd(), "public", "admissions_data.json");

// Permanent-deletion tombstones. The static seed file in public/ is read-only
// on Vercel, so a deleted record would otherwise be re-seeded on every request
// (and again after every cold start). Tombstones are kept in /tmp for the life
// of the instance and in Firestore so they survive cold starts.
const DELETED_IDS_FILE = path.join("/tmp", "admission_deleted_ids.json");
const DELETED_IDS_COLLECTION = "admission_deleted_ids";

function readDeletedIdSet() {
  if (!global.__ADMISSION_DELETED_IDS__) {
    const set = new Set();
    try {
      if (fs.existsSync(DELETED_IDS_FILE)) {
        const list = JSON.parse(fs.readFileSync(DELETED_IDS_FILE, "utf8")) || [];
        if (Array.isArray(list)) list.forEach((id) => { if (id) set.add(String(id)); });
      }
    } catch (_) {}
    global.__ADMISSION_DELETED_IDS__ = set;
  }
  return global.__ADMISSION_DELETED_IDS__;
}

function persistDeletedIds() {
  try {
    fs.writeFileSync(DELETED_IDS_FILE, JSON.stringify(Array.from(readDeletedIdSet())), "utf8");
  } catch (_) {}
}

async function rememberDeletedIds(ids = []) {
  const set = readDeletedIdSet();
  ids.forEach((id) => { if (id) set.add(String(id)); });
  persistDeletedIds();

  // Durable copy so deletions survive cold starts. Best-effort and bounded:
  // a stalled/quota-limited Firestore must never block the delete response.
  try {
    const db = getAdminDb();
    await Promise.race([
      Promise.all(
        ids.filter(Boolean).map((id) =>
          db.collection(DELETED_IDS_COLLECTION).doc(String(id)).set(
            { application_id: String(id), deleted_at: new Date().toISOString() },
            { merge: true }
          )
        )
      ),
      new Promise((resolve) => setTimeout(resolve, 2500))
    ]);
  } catch (_) {}
}

async function hydrateDeletedIds() {
  // /tmp is wiped on a cold start; pull the durable tombstones back once.
  if (fs.existsSync(DELETED_IDS_FILE)) return readDeletedIdSet();
  try {
    const db = getAdminDb();
    const snap = await Promise.race([
      db.collection(DELETED_IDS_COLLECTION).get(),
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 1500))
    ]);
    const set = readDeletedIdSet();
    snap.forEach((doc) => { if (doc.id) set.add(String(doc.id)); });
  } catch (_) {}
  // Persist even when the lookup failed so a quota-limited Firestore is only
  // retried on the next cold start instead of on every single request.
  persistDeletedIds();
  return readDeletedIdSet();
}

const DELETED_DUMMY_IDS = new Set([
  "MT-1447-86769213",
  "MT-1447-11445807",
  "MT-1447-75674496",
  "MT-1447-58882134"
]);

function readDiskCache() {
  const map = new Map();
  const deletedIds = readDeletedIdSet();

  // 1. Seed from public/admissions_data.json
  try {
    if (fs.existsSync(PUBLIC_SEED_FILE)) {
      const pContent = fs.readFileSync(PUBLIC_SEED_FILE, "utf8");
      const pList = JSON.parse(pContent) || [];
      pList.forEach(item => {
        const k = item.application_id || item.id;
        if (k && !DELETED_DUMMY_IDS.has(k) && !deletedIds.has(String(k))) map.set(k, item);
      });
    }
  } catch (_) {}

  // 2. Read from /tmp cache
  try {
    if (fs.existsSync(CACHE_FILE)) {
      const content = fs.readFileSync(CACHE_FILE, "utf8");
      const cList = JSON.parse(content) || [];
      cList.forEach(item => {
        const k = item.application_id || item.id;
        if (k && !DELETED_DUMMY_IDS.has(k) && !deletedIds.has(String(k))) map.set(k, item);
      });
    }
  } catch (_) {}

  // 3. Read from global in-memory cache
  if (global.__ADMISSIONS_CACHE__) {
    for (const [k, v] of global.__ADMISSIONS_CACHE__.entries()) {
      if (!DELETED_DUMMY_IDS.has(k) && !deletedIds.has(String(k))) map.set(k, v);
    }
  }

  return Array.from(map.values());
}

export function writeDiskCache(record) {
  try {
    if (record && record.application_id) {
      // A permanently deleted record must never be written back (e.g. by a
      // delayed status update that raced the delete).
      if (readDeletedIdSet().has(String(record.application_id))) return;
      global.__ADMISSIONS_CACHE__.set(record.application_id, record);
    }
    const list = readDiskCache();
    const idx = list.findIndex(r => r.application_id === record.application_id);
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...record };
    } else {
      list.unshift(record);
    }
    fs.writeFileSync(CACHE_FILE, JSON.stringify(list), "utf8");
    // Also update public/admissions_data.json if writable
    try {
      if (fs.existsSync(PUBLIC_SEED_FILE)) {
        fs.writeFileSync(PUBLIC_SEED_FILE, JSON.stringify(list, null, 2), "utf8");
      }
    } catch (_) {}
    // Invalidate the short-lived read cache so the next GET sees this write.
    if (global.__ADMISSION_FS_CACHE__) global.__ADMISSION_FS_CACHE__.at = 0;
  } catch (_) {}
}

export function getAdminDb() {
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

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,OPTIONS,PATCH,DELETE,POST,PUT");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version"
  );

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  // GET: Fetch applications with multi-tier fallback (Admin SDK -> REST API -> Local Cache)
  if (req.method === "GET") {
    await hydrateDeletedIds();
    const deletedIds = readDeletedIdSet();
    let applications = [];
    let success = false;

    const sinceRaw = req.query?.since;
    const sinceIso = Array.isArray(sinceRaw) ? sinceRaw[0] : sinceRaw;

    // Delta mode: the WhatsApp bot polls this endpoint continuously. Returning
    // only documents created after `since` keeps a full-collection scan (and the
    // 50k/day free-tier Firestore read quota) out of that polling loop.
    if (sinceIso && typeof sinceIso === "string") {
      const delta = [];
      let firestoreOk = false;
      try {
        const db = getAdminDb();
        const snap = await db
          .collection("admission_applications")
          .where("created_at", ">", sinceIso)
          .orderBy("created_at", "asc")
          .limit(200)
          .get();
        snap.forEach((doc) => delta.push({ id: doc.id, ...doc.data() }));
        firestoreOk = true;
      } catch (_) {}

      // The submitting instance also keeps a local copy in /tmp — include it so
      // a fresh submission is not lost when Firestore is momentarily unavailable.
      const cachedDelta = readDiskCache().filter(
        (r) => String(r.created_at || r.submitted_at || "") > sinceIso
      );

      const deltaMap = new Map();
      [...delta, ...cachedDelta].forEach((r) => {
        const key = r.application_id || r.id;
        if (key && !deletedIds.has(String(key))) deltaMap.set(key, r);
      });

      // `degraded` tells the polling client its window was not fully read, so it
      // must retry the same window instead of advancing its cursor past it.
      return res.status(200).json({
        success: true,
        data: Array.from(deltaMap.values()),
        since: sinceIso,
        degraded: !firestoreOk
      });
    }

    // 1. Try Firebase Admin SDK (cached briefly per instance so repeated page
    //    loads and admin refreshes do not re-read the whole collection).
    const fsCache = global.__ADMISSION_FS_CACHE__ = global.__ADMISSION_FS_CACHE__ || { at: 0, data: null };
    let firestoreOk = false;
    if (fsCache.data && Date.now() - fsCache.at < 30000) {
      applications = fsCache.data;
      success = true;
      firestoreOk = true;
    } else {
      try {
        const db = getAdminDb();
        const snap = await db.collection("admission_applications").limit(500).get();
        snap.forEach((doc) => {
          applications.push({ id: doc.id, ...doc.data() });
        });
        fsCache.data = applications;
        fsCache.at = Date.now();
        success = true;
        firestoreOk = true;
      } catch (grpcErr) {
        console.warn("Admin SDK get note (falling back to REST/cache):", grpcErr.message);
      }
    }

    // 2. Try Firestore REST API
    if (!success || applications.length === 0) {
      try {
        const restUrl = "https://firestore.googleapis.com/v1/projects/mawaid-b929a/databases/(default)/documents/admission_applications";
        const rRes = await fetch(restUrl);
        if (rRes.ok) {
          const rJson = await rRes.json();
          const docs = rJson.documents || [];
          docs.forEach((d) => {
            const f = d.fields || {};
            const parsed = {
              id: d.name.split("/").pop(),
              application_id: f.application_id?.stringValue,
              full_name: f.full_name?.stringValue,
              its_number: f.its_number?.stringValue,
              gender: f.gender?.stringValue,
              age: f.age?.integerValue ? parseInt(f.age.integerValue, 10) : null,
              jamaat: f.jamaat?.stringValue,
              email: f.email?.stringValue,
              whatsapp_number: f.whatsapp_number?.stringValue,
              program: f.program?.stringValue,
              status: f.status?.stringValue || "pending",
              last_achieved_sanad: f.last_achieved_sanad?.stringValue,
              venue_and_time: f.venue_and_time?.stringValue,
              dob: f.dob?.stringValue,
              hifz_till: f.hifz_till?.stringValue,
              created_at: f.created_at?.stringValue,
              submitted_at: f.submitted_at?.stringValue
            };
            if (parsed.application_id) applications.push(parsed);
          });
          if (applications.length > 0) success = true;
        }
      } catch (_) {}
    }

    // 3. Fallback to Disk Cache merge
    const cached = readDiskCache();
    const map = new Map();
    applications.forEach(a => map.set(a.application_id || a.id, a));
    cached.forEach(c => {
      if (!map.has(c.application_id || c.id)) {
        map.set(c.application_id || c.id, c);
      }
    });

    const merged = Array.from(map.values()).filter(
      (item) => !deletedIds.has(String(item.application_id || item.id || ""))
    );
    merged.sort((a, b) => {
      const da = new Date(b.created_at || b.submitted_at || 0).getTime();
      const dbTime = new Date(a.created_at || a.submitted_at || 0).getTime();
      return da - dbTime;
    });

    return res.status(200).json({
      success: true,
      data: merged,
      degraded: !firestoreOk
    });
  }

  // DELETE or action === 'permanent_delete' / 'empty_trash'
  if (req.method === "DELETE" || (req.body && (req.body.action === "permanent_delete" || req.body.action === "empty_trash"))) {
    try {
      let body = req.body || {};
      if (typeof body === "string") {
        try { body = JSON.parse(body); } catch (_) {}
      }

      if (body.action === "empty_trash") {
        let list = readDiskCache();
        const trashedIds = list.filter(r => r.status === "trash" || r.is_trash).map(r => r.application_id || r.id);
        list = list.filter(r => r.status !== "trash" && !r.is_trash);
        await rememberDeletedIds(trashedIds);
        try {
          const db = getAdminDb();
          for (const tid of trashedIds) {
            if (!tid) continue;
            await db.collection("admission_applications").doc(String(tid)).delete().catch(() => {});
          }
        } catch (_) {}
        try {
          fs.writeFileSync(CACHE_FILE, JSON.stringify(list), "utf8");
          if (fs.existsSync(PUBLIC_SEED_FILE)) {
            fs.writeFileSync(PUBLIC_SEED_FILE, JSON.stringify(list, null, 2), "utf8");
          }
        } catch (_) {}
        return res.status(200).json({ success: true, message: "Trash emptied" });
      }

      const appId = req.query?.applicationId || body.applicationId || body.application_id || body.id;
      if (appId) {
        await rememberDeletedIds([appId]);
        let list = readDiskCache();
        list = list.filter(r => r.application_id !== appId && r.id !== appId);
        try {
          const db = getAdminDb();
          const collection = db.collection("admission_applications");
          // The Firestore document id is not guaranteed to equal the
          // application_id, so delete both the direct doc and any query match.
          await Promise.race([
            (async () => {
              await collection.doc(String(appId)).delete().catch(() => {});
              const snap = await collection.where("application_id", "==", appId).get().catch(() => null);
              if (snap && !snap.empty) {
                for (const doc of snap.docs) await doc.ref.delete().catch(() => {});
              }
            })(),
            new Promise((resolve) => setTimeout(resolve, 4000))
          ]);
        } catch (_) {}
        try {
          fs.writeFileSync(CACHE_FILE, JSON.stringify(list), "utf8");
          if (fs.existsSync(PUBLIC_SEED_FILE)) {
            fs.writeFileSync(PUBLIC_SEED_FILE, JSON.stringify(list, null, 2), "utf8");
          }
        } catch (_) {}
        return res.status(200).json({ success: true, message: "Permanently deleted", applicationId: appId });
      }
    } catch (delErr) {
      return res.status(500).json({ success: false, error: delErr.message });
    }
  }

  // PATCH / POST: Update application status or record
  if (req.method === "PATCH" || req.method === "POST" || req.method === "PUT") {
    try {
      let body = req.body || {};
      if (typeof body === "string") {
        try { body = JSON.parse(body); } catch (_) {}
      }

      const appId = body.applicationId || body.application_id || body.id;
      if (!appId) {
        return res.status(400).json({ success: false, error: "Missing applicationId" });
      }

      const cachedList = readDiskCache();
      const existing = cachedList.find(r => r.application_id === appId || r.id === appId) || {};
      const prevStatus = existing.status || "pending";
      const timestamp = new Date().toISOString();

      let newStatus = existing.status || "pending";
      let isTrash = Boolean(existing.is_trash);
      let newEnrolled = existing.enrolled_count || 0;
      let newExit = existing.exit_count || 0;
      let newResume = existing.resume_count || 0;

      if (body.action === "move_to_trash") {
        newStatus = "trash";
        isTrash = true;
      } else if (body.action === "restore_from_trash") {
        newStatus = existing.trashed_from_status || "pending";
        isTrash = false;
      } else if (body.action === "exit") {
        newStatus = "exited";
        newExit += 1;
      } else if (body.action === "resume") {
        newStatus = "approved";
        newResume += 1;
      } else if (body.newStatus || body.status) {
        newStatus = body.newStatus || body.status;
        if (newStatus === "approved" && prevStatus !== "approved") {
          newEnrolled += 1;
        }
      }

      const newLog = {
        id: `log_${Date.now()}`,
        action: body.action || newStatus,
        from_status: prevStatus,
        to_status: newStatus,
        timestamp,
        actor: body.adminUser || "Admin",
        note: body.adminNote || (body.exitReason ? `Exited: ${body.exitReason}` : body.resumeNote ? `Resumed: ${body.resumeNote}` : `Status updated from ${prevStatus} to ${newStatus}`)
      };

      const existingLogs = Array.isArray(existing.timeline_audit_log) ? existing.timeline_audit_log : [];

      const updatedRecord = {
        ...existing,
        ...body,
        application_id: appId,
        status: newStatus,
        is_trash: isTrash,
        trashed_at: isTrash ? (existing.trashed_at || timestamp) : null,
        trashed_from_status: body.action === "move_to_trash" ? prevStatus : existing.trashed_from_status,
        enrolled_count: newEnrolled,
        exit_count: newExit,
        resume_count: newResume,
        timeline_audit_log: [newLog, ...existingLogs],
        updated_at: timestamp,
        last_action_by: body.adminUser || "Admin"
      };

      // Update disk cache
      writeDiskCache(updatedRecord);

      // Update Firestore
      try {
        const db = getAdminDb();
        await db.collection("admission_applications").doc(appId).set(updatedRecord, { merge: true });
      } catch (dbErr) {
        console.warn("Firestore update note:", dbErr.message);
      }

      // Dispatch WhatsApp notification for status change (Approved, Waiting, Rejected, etc.)
      if (prevStatus !== newStatus && ["approved", "waiting", "rejected", "pending"].includes(newStatus)) {
        try {
          await dispatchAdminStatusWhatsApp(newStatus, updatedRecord);
        } catch (_) {}
      }

      return res.status(200).json({ success: true, data: updatedRecord });
    } catch (err) {
      console.error("Error updating application:", err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  return res.status(405).json({ success: false, message: "Method not allowed" });
}
