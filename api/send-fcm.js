import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { readFileSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

// Embedded fallback service account credentials for project: mawaid-b929a (mauze-tahfeez-592)
// Ensures notifications NEVER fail even if environment variables are not configured in Vercel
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

// Module-level token cache (persists in warm Vercel serverless function instances)
const _tokenCache = new Map();

// Initialize Firebase Admin once using modular API
let appInstance = null;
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

const db = getFirestore(appInstance);
const messaging = getMessaging(appInstance);

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function notificationUrl(data) {
  let page = data?.redirectPage || data?.redirect_page || '';
  let studentId = data?.studentId || data?.student_id || '';
  if (page.startsWith('Jadwal:')) {
    const parts = page.split(':');
    page = parts[0];
    if (parts[1] && !studentId) studentId = parts[1];
  }
  const leaveId = data?.leaveId || data?.leave_id || '';
  const params = [];
  if (page) params.push('redirectPage=' + encodeURIComponent(page));
  if (studentId) params.push('studentId=' + encodeURIComponent(studentId));
  if (leaveId) params.push('leaveId=' + encodeURIComponent(leaveId));
  return params.length ? '/?' + params.join('&') : (data?.url || '/');
}

function roleMatches(tokenRole, targetRole) {
  if (!targetRole || targetRole === 'all' || targetRole === 'user') return true;
  const target = String(targetRole).toLowerCase().trim();
  const r = String(tokenRole || '').toLowerCase().trim();
  if (r === target) return true;

  const isTargetParents = target === 'parents' || target === 'parent' || target === 'students' || target === 'student';
  if (isTargetParents && (r === 'parents' || r === 'parent' || r === 'student' || r === 'students')) return true;

  const isTargetTeacher = target === 'teacher' || target === 'teachers';
  if (isTargetTeacher && (r === 'teacher' || r === 'teachers')) return true;

  const isTargetAdmin = target === 'admin' || target === 'admins' || target === 'superadmin';
  if (isTargetAdmin && (r === 'admin' || r === 'admins' || r === 'superadmin')) return true;

  const isTargetKibarStudent = target === 'kibar-student' || target === 'kibar-students' || target === 'kibar-parent' || target === 'kibar-parents';
  if (isTargetKibarStudent && (r === 'kibar-student' || r === 'kibar-students' || r === 'kibar-parent' || r === 'kibar-parents')) return true;

  const isTargetKibarTeacher = target === 'kibar-teacher' || target === 'kibar-teachers';
  if (isTargetKibarTeacher && (r === 'kibar-teacher' || r === 'kibar-teachers')) return true;

  const isTargetKibarAdmin = target === 'kibar-admin' || target === 'kibar-admins';
  if (isTargetKibarAdmin && (r === 'kibar-admin' || r === 'kibar-admins' || r === 'admin')) return true;

  return false;
}

async function tokensForUser(userId, section = 'atfal', targetRole = null) {
  if (!userId) return [];
  const out = [];
  const col = 'user_fcm_tokens';
  const rawId = String(userId).trim();
  const rawIdLower = rawId.toLowerCase();

  const isTargetParents = targetRole && roleMatches('parents', targetRole);
  const isTargetTeacher = targetRole && roleMatches('teacher', targetRole);

  // 0. Check in-memory token cache
  for (const [tkn, doc] of _tokenCache.entries()) {
    if (
      String(doc.user_id || '').toLowerCase() === rawIdLower ||
      String(doc.email || '').toLowerCase() === rawIdLower
    ) {
      if (roleMatches(doc.user_role, targetRole)) {
        out.push(tkn);
      }
    }
  }

  // 1. Direct query by user_id
  try {
    const snap = await db.collection(col).where('user_id', '==', rawId).limit(200).get();
    snap.docs.forEach((d) => {
      const data = d.data();
      const t = data.fcm_token || d.id;
      if (t) {
        _tokenCache.set(String(t), { ...data, fcm_token: String(t) });
        if (roleMatches(data.user_role, targetRole)) {
          out.push(String(t));
        }
      }
    });
  } catch (_) {}

  // 2. Direct query by email
  if (rawId.includes('@')) {
    const emNorm = normalizeEmail(rawId);
    try {
      const snapEmail = await db.collection(col).where('email', '==', emNorm).limit(200).get();
      snapEmail.docs.forEach((d) => {
        const data = d.data();
        const t = data.fcm_token || d.id;
        if (t) {
          _tokenCache.set(String(t), { ...data, fcm_token: String(t) });
          if (roleMatches(data.user_role, targetRole)) {
            out.push(String(t));
          }
        }
      });
    } catch (_) {}

    for (const accessCol of ['user_portal_access', 'kibar_user_portal_access']) {
      try {
        const accSnap = await db.collection(accessCol).where('email', '==', emNorm).limit(5).get();
        for (const ad of accSnap.docs) {
          const resolvedUid = String(ad.data().user_id || '');
          if (resolvedUid && resolvedUid !== rawId) {
            const snapUid = await db.collection(col).where('user_id', '==', resolvedUid).limit(200).get();
            snapUid.docs.forEach((d) => {
              const data = d.data();
              const t = data.fcm_token || d.id;
              if (t) {
                _tokenCache.set(String(t), { ...data, fcm_token: String(t) });
                if (roleMatches(data.user_role, targetRole)) {
                  out.push(String(t));
                }
              }
            });
          }
        }
      } catch (_) {}
    }
  }

  // 3. User Portal Access query by ITS or user_id
  for (const accessCol of ['user_portal_access', 'kibar_user_portal_access']) {
    try {
      const accSnap = await db.collection(accessCol).where('its', '==', rawId).limit(5).get();
      for (const ad of accSnap.docs) {
        const uid = String(ad.data().user_id || '');
        const em = ad.data().email ? normalizeEmail(String(ad.data().email)) : '';
        if (uid) {
          const su = await db.collection(col).where('user_id', '==', uid).limit(200).get();
          su.docs.forEach((d) => {
            const data = d.data();
            const t = data.fcm_token || d.id;
            if (t) {
              _tokenCache.set(String(t), { ...data, fcm_token: String(t) });
              if (roleMatches(data.user_role, targetRole)) {
                out.push(String(t));
              }
            }
          });
        }
        if (em) {
          const se = await db.collection(col).where('email', '==', em).limit(200).get();
          se.docs.forEach((d) => {
            const data = d.data();
            const t = data.fcm_token || d.id;
            if (t) {
              _tokenCache.set(String(t), { ...data, fcm_token: String(t) });
              if (roleMatches(data.user_role, targetRole)) {
                out.push(String(t));
              }
            }
          });
        }
      }
    } catch (_) {}
  }

  // 4. Student lookup in child_profiles & kibar_child_profiles (only if not strictly a teacher target)
  if (!isTargetTeacher) {
    for (const childCol of ['child_profiles', 'kibar_child_profiles']) {
      try {
        const pids = [];
        const pemails = [];

        const d1 = await db.collection(childCol).doc(rawId).get();
        if (d1.exists) {
          if (d1.data()?.parent_user_id) pids.push(String(d1.data().parent_user_id));
          if (d1.data()?.parent_id) pids.push(String(d1.data().parent_id));
          if (d1.data()?.parent_email) pemails.push(String(d1.data().parent_email));
        }
        if (rawIdLower !== rawId) {
          const d2 = await db.collection(childCol).doc(rawIdLower).get();
          if (d2.exists) {
            if (d2.data()?.parent_user_id) pids.push(String(d2.data().parent_user_id));
            if (d2.data()?.parent_id) pids.push(String(d2.data().parent_id));
            if (d2.data()?.parent_email) pemails.push(String(d2.data().parent_email));
          }
        }

        const rawNum = Number(rawId);
        const isNum = !isNaN(rawNum);

        const queries = [
          db.collection(childCol).where('student_id', '==', rawId).limit(5).get(),
          db.collection(childCol).where('its', '==', rawId).limit(5).get(),
          db.collection(childCol).where('id', '==', rawId).limit(5).get()
        ];
        if (isNum) {
          queries.push(db.collection(childCol).where('student_id', '==', rawNum).limit(5).get());
          queries.push(db.collection(childCol).where('its', '==', rawNum).limit(5).get());
          queries.push(db.collection(childCol).where('id', '==', rawNum).limit(5).get());
        }
        const childResults = await Promise.all(queries);
        for (const q of childResults) {
          q.docs.forEach((d) => {
            if (d.data()?.parent_user_id) pids.push(String(d.data().parent_user_id));
            if (d.data()?.parent_id) pids.push(String(d.data().parent_id));
            if (d.data()?.parent_email) pemails.push(String(d.data().parent_email));
            if (d.data()?.user_id) pids.push(String(d.data().user_id));
          });
        }

        for (const pid of [...new Set(pids)]) {
          const snapPid = await db.collection(col).where('user_id', '==', pid).limit(200).get();
          snapPid.docs.forEach((d) => {
            const data = d.data();
            const t = data.fcm_token || d.id;
            if (t) {
              _tokenCache.set(String(t), { ...data, fcm_token: String(t) });
              if (roleMatches(data.user_role, targetRole)) {
                out.push(String(t));
              }
            }
          });
        }

        for (const pem of [...new Set(pemails)]) {
          const pemNorm = normalizeEmail(pem);
          const snapPem = await db.collection(col).where('email', '==', pemNorm).limit(200).get();
          snapPem.docs.forEach((d) => {
            const data = d.data();
            const t = data.fcm_token || d.id;
            if (t) {
              _tokenCache.set(String(t), { ...data, fcm_token: String(t) });
              if (roleMatches(data.user_role, targetRole)) {
                out.push(String(t));
              }
            }
          });
        }
      } catch (_) {}
    }
  }

  // 5. Teacher lookup in teacher_profiles & kibar_teacher_profiles (only if not strictly a parent target)
  if (!isTargetParents) {
    for (const teacherCol of ['teacher_profiles', 'kibar_teacher_profiles']) {
      try {
        const teacherUids = [];
        const teacherEmails = [];

        const td = await db.collection(teacherCol).doc(rawId).get();
        if (td.exists) {
          if (td.data()?.user_id) teacherUids.push(String(td.data().user_id));
          if (td.data()?.email) teacherEmails.push(String(td.data().email));
        }

        const rawNum = Number(rawId);
        const isNum = !isNaN(rawNum);
        const tQueries = [
          db.collection(teacherCol).where('teacher_id', '==', rawId).limit(5).get(),
          db.collection(teacherCol).where('id', '==', rawId).limit(5).get()
        ];
        if (isNum) {
          tQueries.push(db.collection(teacherCol).where('teacher_id', '==', rawNum).limit(5).get());
        }
        const tResults = await Promise.all(tQueries);
        for (const qTeacher of tResults) {
          qTeacher.docs.forEach((d) => {
            if (d.data()?.user_id) teacherUids.push(String(d.data().user_id));
            if (d.data()?.email) teacherEmails.push(String(d.data().email));
          });
        }

        for (const tuid of [...new Set(teacherUids)]) {
          const st = await db.collection(col).where('user_id', '==', tuid).limit(200).get();
          st.docs.forEach((d) => {
            const data = d.data();
            const t = data.fcm_token || d.id;
            if (t) {
              _tokenCache.set(String(t), { ...data, fcm_token: String(t) });
              if (roleMatches(data.user_role, targetRole)) {
                out.push(String(t));
              }
            }
          });
        }

        for (const tem of [...new Set(teacherEmails)]) {
          const temNorm = normalizeEmail(tem);
          const ste = await db.collection(col).where('email', '==', temNorm).limit(200).get();
          ste.docs.forEach((d) => {
            const data = d.data();
            const t = data.fcm_token || d.id;
            if (t) {
              _tokenCache.set(String(t), { ...data, fcm_token: String(t) });
              if (roleMatches(data.user_role, targetRole)) {
                out.push(String(t));
              }
            }
          });
        }
      } catch (_) {}
    }
  }

  return [...new Set(out)];
}

async function tokensForRole(role, section = 'atfal') {
  const out = [];
  const col = 'user_fcm_tokens';
  const target = String(role || 'all').toLowerCase().trim();

  try {
    const snap = await db.collection(col).limit(3000).get();
    for (const d of snap.docs) {
      const data = d.data();
      const t = data.fcm_token || d.id;
      if (t) {
        _tokenCache.set(String(t), { ...data, fcm_token: String(t) });
      }
    }
  } catch (snapErr) {
    console.warn('[send-fcm] Firestore tokens read note (using cache fallback if available):', snapErr?.message);
  }

  for (const data of _tokenCache.values()) {
    const r = String(data.user_role || '').toLowerCase().trim();
    const t = data.fcm_token || data.token;
    if (!t) continue;

    const isKibarToken = r.startsWith('kibar-');
    if (section === 'kibar' ? !isKibarToken : isKibarToken) continue;

    if (!role || target === 'all' || target === 'user') {
      out.push(String(t));
      continue;
    }

    if (roleMatches(r, target)) {
      out.push(String(t));
    }
  }

  return [...new Set(out)];
}

// ---------------------------------------------------------------------------
// Result Live Notifier implementation
// ---------------------------------------------------------------------------
async function handleResultLiveNotifier(body) {
  const section = body.section === 'kibar' ? 'kibar' : 'atfal';
  const manual = Boolean(body.manual);
  const settingsCol = section === 'kibar' ? 'kibar_report_settings' : 'report_settings';
  const resultsCol = section === 'kibar' ? 'kibar_weekly_results' : 'weekly_results';
  const childCol = section === 'kibar' ? 'kibar_child_profiles' : 'child_profiles';

  // 1. Check settings
  const settingsSnap = await db.collection(settingsCol).limit(1).get();
  const settings = settingsSnap.empty ? {} : (settingsSnap.docs[0].data() || {});

  if (!settings.result_live_notify_enabled) {
    return { success: true, skipped: "NOTIFY_DISABLED" };
  }
  if (!settings.reports_live) {
    return { success: true, skipped: "NOT_LIVE" };
  }

  // 2. Fetch weekly results
  const resultsSnap = await db.collection(resultsCol).limit(1000).get();
  const allResults = resultsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
  if (!allResults.length) return { success: true, skipped: "NO_RESULTS" };

  const weekDates = allResults.map(r => r.week_date).filter(Boolean);
  const latestWeekDate = weekDates.reduce((max, d) => (d > max ? d : max), weekDates[0] || "");

  const pending = manual
    ? allResults.filter(r => r.week_date === latestWeekDate)
    : allResults.filter(r => !r._result_notified && r.week_date === latestWeekDate);

  if (!pending.length) return { success: true, skipped: "NO_PENDING" };

  // 3. Map children
  const childrenSnap = await db.collection(childCol).limit(1000).get();
  const childMap = new Map();
  childrenSnap.docs.forEach(d => {
    const data = d.data();
    const sid = String(data.student_id || d.id || '').trim().toLowerCase();
    if (sid) childMap.set(sid, data);
  });

  let deliveredCount = 0;
  let childrenCount = 0;
  const notifiedParents = new Set();

  for (const res of pending) {
    const sid = String(res.student_id || '').trim().toLowerCase();
    const child = childMap.get(sid);
    const childName = child?.name || child?.full_name || "Your child";
    const parentTarget = child?.parent_user_id || child?.parent_email || sid;

    if (parentTarget && !notifiedParents.has(String(parentTarget))) {
      const tokens = await tokensForUser(String(parentTarget), section);
      if (tokens.length) {
        const notifTag = `${section}-result-live-${sid}-${Date.now()}`;
        const notifUrl = '/?redirectPage=Progress&studentId=' + encodeURIComponent(sid);
        const title = `Result is Live: ${childName} 🏆`;
        const messageBody = `Weekly tahfeez report card for ${childName} is now published. Tap to check progress and marks.`;

        const messages = tokens.map(token => ({
          token,
          notification: { title, body: messageBody },
          data: {
            title,
            body: messageBody,
            tag: notifTag,
            redirectPage: "Progress",
            studentId: sid,
            section,
            url: notifUrl,
            timestamp: new Date().toISOString()
          },
          android: {
            priority: 'high',
            ttl: 86400 * 1000,
            notification: {
              title,
              body: messageBody,
              channelId: 'mauze-tahfeez-notifications',
              icon: 'ic_notification',
              color: '#C5A059',
              priority: 'max',
              defaultSound: true,
              defaultVibrateTimings: true,
              defaultLightSettings: true,
              visibility: 'public',
              tag: notifTag,
              clickAction: 'FCM_PLUGIN_ACTIVITY',
            }
          }
        }));

        try {
          const sendRes = await messaging.sendEach(messages);
          deliveredCount += sendRes.responses.filter(r => r.success).length;
          notifiedParents.add(String(parentTarget));
          childrenCount++;
        } catch (_) {}
      }
    }

    try {
      await db.collection(resultsCol).doc(res.id).update({ _result_notified: true });
    } catch (_) {}
  }

  // Also notify teachers that results are live
  try {
    const teacherTokens = await tokensForRole(section === 'kibar' ? 'kibar-teacher' : 'teacher', section);
    if (teacherTokens.length) {
      const tMessages = teacherTokens.map(token => ({
        token,
        notification: {
          title: "Weekly Results Published",
          body: "Weekly student progress reports are now live for parents."
        },
        data: {
          title: "Weekly Results Published",
          body: "Weekly student progress reports are now live for parents.",
          redirectPage: "Progress",
          section,
          url: "/?redirectPage=Progress"
        },
        android: {
          priority: 'high',
          notification: {
            channelId: 'mauze-tahfeez-notifications',
            icon: 'ic_notification',
            color: '#C5A059',
            priority: 'max',
            defaultSound: true,
            defaultVibrateTimings: true,
            clickAction: 'FCM_PLUGIN_ACTIVITY',
          }
        }
      }));
      await messaging.sendEach(tMessages).catch(() => {});
    }
  } catch (_) {}

  return {
    success: true,
    summary: {
      delivered: deliveredCount,
      children: childrenCount,
      parents: notifiedParents.size
    }
  };
}

// ---------------------------------------------------------------------------
// Scheduled notification dispatcher
//
// Scheduled notifications used to be dispatched only while an admin had the
// portal open (client-side 30s loop). This runs server-side so a schedule fires
// on its exact time even with nobody online. Every dispatch is claimed in a
// Firestore transaction first, so the always-on bot scheduler, Vercel cron and
// any open admin tab can all poll without ever sending the same message twice.
// ---------------------------------------------------------------------------

function istPartsOf(date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const get = (type) => Number(parts.find((part) => part.type === type)?.value);
  return { year: get('year'), month: get('month'), day: get('day') };
}

function addIstDays({ year, month, day }, days) {
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

// Port of the client-side calculateNextSendTime (Asia/Kolkata based) so the
// next fire time always matches what the admin UI showed when saving the schedule.
export function calculateNextSendTime(scheduleType, scheduleTime = '09:00', scheduleDay = null) {
  const now = new Date();
  const [rawHours, rawMinutes] = String(scheduleTime || '09:00').split(':');
  let hours = parseInt(rawHours, 10);
  let minutes = parseInt(rawMinutes, 10);
  if (!Number.isFinite(hours) || hours < 0 || hours > 23) hours = 9;
  if (!Number.isFinite(minutes) || minutes < 0 || minutes > 59) minutes = 0;
  const istWeekday = ({ year, month, day }) => new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const makeDateFromIST = ({ year, month, day }) =>
    new Date(Date.UTC(year, month - 1, day, hours - 5, minutes - 30, 0, 0));

  let candidateParts = istPartsOf(now);

  if (scheduleType === 'weekly') {
    const targetDay = parseInt(scheduleDay ?? '0', 10) || 0;
    while (istWeekday(candidateParts) !== targetDay) candidateParts = addIstDays(candidateParts, 1);
  } else if (scheduleType === 'monthly') {
    const targetDate = Math.min(parseInt(scheduleDay ?? '1', 10) || 1, 28);
    while (candidateParts.day !== targetDate) {
      candidateParts = addIstDays(candidateParts, 1);
      // Guard: if today is past the 28th and never matches, roll into next month
      if (candidateParts.day === 1 && candidateParts.month === 1) break;
      if (candidateParts.day === 1) {
        candidateParts = { ...candidateParts, day: targetDate };
        break;
      }
    }
  }

  let candidate = makeDateFromIST(candidateParts);

  if (candidate <= now) {
    if (scheduleType === 'weekly') {
      candidateParts = addIstDays(candidateParts, 7);
    } else if (scheduleType === 'monthly') {
      candidateParts = addIstDays(candidateParts, 30);
      const targetDate = Math.min(parseInt(scheduleDay ?? '1', 10) || 1, 28);
      while (candidateParts.day < targetDate && candidateParts.day !== 1) {
        candidateParts = addIstDays(candidateParts, 1);
      }
      candidateParts = { ...candidateParts, day: targetDate };
    } else {
      // daily (and unknown types behave as daily)
      candidateParts = addIstDays(candidateParts, 1);
    }
    candidate = makeDateFromIST(candidateParts);
  }

  // Absolute safety net: never hand back a due-in-the-past (or invalid)
  // timestamp, otherwise a malformed schedule would fire over and over.
  if (isNaN(candidate.getTime()) || candidate.getTime() <= now.getTime()) {
    candidate = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  }
  return candidate.toISOString();
}

async function dispatchScheduledNotification(notif, section, { dryRun = false } = {}) {
  const title = String(notif.title || '').trim();
  const messageBody = String(notif.body || '').trim();
  if (!title || !messageBody) return { status: 'skipped', reason: 'EMPTY_MESSAGE' };

  const targetRole = notif.target_role === 'user' ? null : (notif.target_role || 'all');
  const targetUser = notif.target_user || null;

  let tokens = [];
  if (targetUser && targetUser !== 'all') {
    tokens = await tokensForUser(String(targetUser), section);
  } else {
    tokens = await tokensForRole(targetRole, section);
  }
  tokens = [...new Set(tokens.filter(Boolean))];

  // Persist to the in-app Inbox (same collection the client inbox reads)
  const inboxCol = section === 'kibar' ? 'kibar_system_notifications' : 'system_notifications';
  let inboxId = '';
  if (!dryRun) {
    try {
      const inboxRef = await db.collection(inboxCol).add({
        title,
        body: messageBody,
        target_role: targetRole,
        target_user: targetUser,
        redirect_page: notif.redirect_page || '/?redirectPage=Inbox',
        file_url: notif.file_url || null,
        created_at: new Date().toISOString(),
        is_read: false,
        skip_push: true,
        fcm_sent: true,
        source: 'scheduled_notification',
      });
      if (inboxRef && inboxRef.id) inboxId = inboxRef.id;
    } catch (inboxErr) {
      console.warn('[send-fcm] Scheduled inbox write note:', inboxErr.message);
    }
  }

  if (!tokens.length) return { status: 'no_tokens', tokens: 0, inboxId };

  const notifTag = `mauze-sched-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const url = notif.redirect_page || '/?redirectPage=Inbox';
  const fcmData = {
    inbox_item_id: inboxId,
    id: inboxId,
    notification_id: inboxId,
    title,
    body: messageBody,
    tag: notifTag,
    url,
    section,
    redirectPage: notif.redirect_page || 'Inbox',
    fileUrl: notif.file_url || '',
    leaveId: '',
    studentId: '',
    type: 'scheduled',
    timestamp: new Date().toISOString(),
  };

  let delivered = 0;
  let stale = 0;
  let failed = 0;

  for (let i = 0; i < tokens.length; i += 100) {
    const chunk = tokens.slice(i, i + 100);
    const messages = chunk.map((token) => ({
      token,
      notification: { title, body: messageBody },
      data: fcmData,
      webpush: {
        headers: { Urgency: 'high', TTL: '86400' },
        notification: {
          title,
          body: messageBody,
          icon: '/mauze-tahfeez-logo.png',
          badge: '/favicon.png',
          tag: notifTag,
          renotify: true,
          requireInteraction: true,
          data: { ...fcmData, click_action: url, tag: notifTag },
        },
        fcm_options: { link: url },
      },
      android: {
        priority: 'high',
        ttl: 86400 * 1000,
        notification: {
          title,
          body: messageBody,
          channelId: 'mauze-tahfeez-notifications',
          icon: 'ic_notification',
          color: '#C5A059',
          priority: 'max',
          defaultSound: true,
          defaultVibrateTimings: true,
          defaultLightSettings: true,
          visibility: 'public',
          tag: notifTag,
          clickAction: 'FCM_PLUGIN_ACTIVITY',
        },
      },
      apns: {
        headers: { 'apns-priority': '10', 'apns-push-type': 'alert' },
        payload: { aps: { alert: { title, body: messageBody }, sound: 'default', badge: 1, 'content-available': 1 } },
      },
    }));

    const sendRes = await messaging.sendEach(messages, dryRun);
    sendRes.responses.forEach((r, idx) => {
      if (r.success) {
        delivered++;
      } else {
        const code = r.error?.code || '';
        const msg = r.error?.message || '';
        if (/not-registered|unregistered|registration-token-not-registered|invalid-registration-token|invalid-argument/i.test(code + ' ' + msg)) {
          stale++;
          if (!dryRun) {
            const tkn = chunk[idx];
            db.collection('user_fcm_tokens').doc(tkn).delete().catch(() => {});
            db.collection('user_fcm_tokens').where('fcm_token', '==', tkn).get()
              .then((sn) => sn.docs.forEach((d) => d.ref.delete().catch(() => {})))
              .catch(() => {});
          }
        } else {
          failed++;
        }
      }
    });
  }

  return { status: 'sent', tokens: tokens.length, delivered, stale, failed, inboxId };
}

async function handleProcessScheduled(body = {}) {
  const dryRun = Boolean(body.dryRun || body.dry_run);
  const nowIso = new Date().toISOString();
  const sections =
    body.section === 'kibar' || body.section === 'atfal' ? [body.section] : ['atfal', 'kibar'];

  const processed = [];
  const failed = [];
  const skipped = [];

  for (const section of sections) {
    const col = section === 'kibar' ? 'kibar_scheduled_notifications' : 'scheduled_notifications';
    let snap;
    try {
      snap = await db.collection(col).where('next_send_at', '<=', nowIso).limit(25).get();
    } catch (queryErr) {
      console.warn('[send-fcm] Scheduled query note:', queryErr.message);
      continue;
    }

    for (const docSnap of snap.docs) {
      const notif = docSnap.data() || {};
      if (notif.is_active === false) continue;

      if (!dryRun) {
        // Atomic claim: whoever wins this transaction owns the dispatch.
        let claimed = false;
        try {
          claimed = await db.runTransaction(async (tx) => {
            const fresh = (await tx.get(docSnap.ref)).data();
            if (!fresh || fresh.is_active === false) return false;
            if (String(fresh.next_send_at || '') > nowIso) return false;
            const next = calculateNextSendTime(fresh.schedule_type, fresh.schedule_time, fresh.schedule_day);
            tx.update(docSnap.ref, {
              last_sent_at: nowIso,
              next_send_at: next,
              fire_at: fresh.fire_at ?? next,
              updated_at: nowIso,
            });
            return true;
          });
        } catch (claimErr) {
          console.warn('[send-fcm] Schedule claim note:', claimErr.message);
        }
        if (!claimed) {
          skipped.push({ id: docSnap.id, reason: 'ALREADY_CLAIMED' });
          continue;
        }
      }

      try {
        const result = await dispatchScheduledNotification(notif, section, { dryRun });
        processed.push({ id: docSnap.id, section, title: notif.title, ...result });
      } catch (sendErr) {
        // Keep the claim (never re-send a schedule we are unsure about) and
        // record why so it can be inspected and re-queued manually.
        failed.push({ id: docSnap.id, section, error: sendErr.message });
        if (!dryRun) {
          docSnap.ref
            .update({ last_send_error: sendErr.message, last_send_error_at: nowIso })
            .catch(() => {});
        }
        console.warn('[send-fcm] Scheduled send note:', sendErr.message);
      }
    }
  }

  return { success: true, dryRun, now: nowIso, processed, failed, skipped };
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method === 'GET') {
    const action = String(req.query?.action || '');
    if (action === 'process-scheduled' || action === 'process-scheduled-notifications') {
      // Vercel cron protection: when CRON_SECRET is configured, only the cron
      // caller (Authorization: Bearer <secret>) may invoke it.
      const secret = process.env.CRON_SECRET;
      if (secret) {
        const auth = req.headers?.authorization || '';
        if (auth !== `Bearer ${secret}`) {
          return res.status(401).json({ error: 'Unauthorized' });
        }
      }
      try {
        const dry = req.query?.dryRun === '1' || req.query?.dryRun === 'true';
        const result = await handleProcessScheduled({ dryRun: dry });
        return res.status(200).json(result);
      } catch (cronErr) {
        return res.status(500).json({ error: cronErr.message });
      }
    }
    return res.status(200).json({ status: 'ok', service: 'Mauze Tahfeez FCM Push Engine v2' });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    let body = req.body || {};
    // Unwrap nested body if sent via supabase.functions.invoke({ body: { ... } })
    if (body.body && typeof body.body === 'object' && !Array.isArray(body.body)) {
      body = { ...body, ...body.body };
    }

    // 0. Scheduled notification dispatcher (server-side scheduler)
    if (body.action === 'process-scheduled' || body.action === 'process-scheduled-notifications') {
      const result = await handleProcessScheduled(body);
      return res.status(200).json(result);
    }

    // 0. Result Live Notifier action
    if (body.action === 'result-live-notifier' || body.action === 'sendResultLiveNotifier') {
      const result = await handleResultLiveNotifier(body);
      return res.status(200).json(result);
    }

    // 0.5 Direct Store Token action (reliable backup)
    if (body.action === 'store-token' && body.token) {
      const col = 'user_fcm_tokens';
      const cleanToken = String(body.token).trim();
      const userId = String(body.userId || body.user_id || '').trim();
      const email = normalizeEmail(body.email);
      const role = String(body.role || body.user_role || '').trim();
      const tokenDoc = {
        fcm_token: cleanToken,
        user_id: userId,
        email,
        user_role: role,
        device_info: body.deviceInfo || { platform: 'Web', isNative: false },
        updated_at: new Date().toISOString()
      };

      _tokenCache.set(cleanToken, tokenDoc);

      try {
        await db.collection(col).doc(cleanToken).set(tokenDoc, { merge: true });
      } catch (dbErr) {
        console.warn('[send-fcm] Note writing token to Firestore:', dbErr.message);
      }

      return res.status(200).json({ success: true, message: 'Token stored' });
    }

    const title = String(body.title || '').trim();
    const messageBody = String(body.body || '').trim();

    if (!title || !messageBody) {
      return res.status(400).json({ error: 'Missing title or body' });
    }

    const section = body.section === 'kibar' ? 'kibar' : 'atfal';
    const targetUser = body.targetUser || null;
    const targetRole = body.targetRole || null;
    const dataMap = body.data || {};

    // 1. Resolve tokens (support direct tokens in body for instant 0-latency delivery)
    let tokens = [];
    if (body.token) {
      tokens.push(String(body.token).trim());
    }
    if (Array.isArray(body.tokens)) {
      body.tokens.forEach((t) => {
        if (t) tokens.push(String(t).trim());
      });
    }

    try {
      if (targetUser && targetUser !== 'all') {
        const uTokens = await tokensForUser(targetUser, section, targetRole);
        tokens.push(...uTokens);
      } else if (targetRole) {
        const rTokens = await tokensForRole(targetRole, section);
        tokens.push(...rTokens);
      }
    } catch (lookupErr) {
      console.warn('Token lookup warning:', lookupErr.message);
    }

    if (targetRole && targetRole !== 'all' && targetRole !== 'user') {
      tokens = tokens.filter((t) => {
        const cached = _tokenCache.get(String(t));
        if (cached && cached.user_role) {
          return roleMatches(cached.user_role, targetRole);
        }
        return true;
      });
    }

    tokens = [...new Set(tokens.filter(Boolean))];

    // Realtime sync leave records to Firestore student_leaves so WhatsApp bot listener triggers instantly
    if (dataMap.type === 'leave_applied' || dataMap.type === 'leave' || dataMap.type === 'leave_action') {
      try {
        const lvDocId = String(dataMap.leaveId || dataMap.id || '');
        const lvData = {
          student_id: String(dataMap.studentId || ''),
          student_name: String(dataMap.student_name || dataMap.childName || ''),
          from_date: String(dataMap.from_date || dataMap.fromDate || ''),
          to_date: String(dataMap.to_date || dataMap.toDate || ''),
          reason: String(dataMap.reason || ''),
          status: String(dataMap.status || 'Pending'),
          admin_comment: String(dataMap.admin_comment || dataMap.comment || ''),
          phone: String(dataMap.phone || ''),
          its: String(dataMap.its || ''),
          section: section,
          updated_at: new Date().toISOString()
        };
        if (lvDocId) {
          await db.collection('student_leaves').doc(lvDocId).set(lvData, { merge: true });
        } else {
          await db.collection('student_leaves').add(lvData);
        }
      } catch (lvErr) {
        console.warn('[send-fcm] student_leaves sync note:', lvErr?.message);
      }
    }

    // 2. Write to Inbox if requested
    let createdInboxId = String(dataMap.inbox_item_id || dataMap.id || dataMap.notification_id || '');
    if (!body.skipInbox) {
      const inboxCol = section === 'kibar' ? 'kibar_system_notifications' : 'system_notifications';
      try {
        const inboxRef = await db.collection(inboxCol).add({
          title,
          body: messageBody,
          target_role: targetRole || null,
          target_user: targetUser || null,
          redirect_page: dataMap.redirectPage || notificationUrl(dataMap),
          created_at: new Date().toISOString(),
          is_read: false,
          skip_push: true,
          fcm_sent: true,
        });
        if (inboxRef && inboxRef.id) {
          createdInboxId = inboxRef.id;
        }
      } catch (inboxErr) {
        console.warn('Inbox write note:', inboxErr.message);
      }
    }

    if (!tokens.length) {
      return res.status(200).json({
        success: true,
        message: 'NO_TOKENS_FOUND',
        summary: { total: 0, delivered: 0, stale: 0, failed: 0 },
      });
    }

    // 3. Build FCM messages and dispatch
    const notifTag = dataMap.tag || `mauze-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const url = notificationUrl(dataMap);

    // Ensure all data fields are pure strings for FCM compatibility
    const fcmData = {
      inbox_item_id: createdInboxId,
      id: createdInboxId,
      notification_id: createdInboxId,
      title,
      body: messageBody,
      tag: notifTag,
      url,
      section,
      redirectPage: dataMap.redirectPage || dataMap.redirect_page || 'Inbox',
      leaveId: String(dataMap.leaveId || dataMap.leave_id || ''),
      studentId: String(dataMap.studentId || dataMap.student_id || ''),
      type: String(dataMap.type || ''),
      timestamp: String(dataMap.timestamp || new Date().toISOString())
    };
    for (const [k, v] of Object.entries(dataMap)) {
      if (fcmData[k] === undefined && v !== undefined && v !== null) {
        fcmData[k] = typeof v === 'object' ? JSON.stringify(v) : String(v);
      }
    }

    let delivered = 0;
    let stale = 0;
    let failed = 0;
    const col = 'user_fcm_tokens';

    for (let i = 0; i < tokens.length; i += 100) {
      const chunk = tokens.slice(i, i + 100);
      const messages = chunk.map((token) => ({
        token,
        notification: { title, body: messageBody },
        data: fcmData,
        webpush: {
          headers: {
            Urgency: 'high',
            TTL: '86400',
          },
          notification: {
            title,
            body: messageBody,
            icon: '/mauze-tahfeez-logo.png',
            badge: '/favicon.png',
            tag: notifTag,
            renotify: true,
            requireInteraction: true,
            data: { ...fcmData, click_action: url, tag: notifTag },
          },
          fcm_options: { link: url },
        },
        android: {
          priority: 'high',
          ttl: 86400 * 1000,
          notification: {
            title,
            body: messageBody,
            channelId: 'mauze-tahfeez-notifications',
            icon: 'ic_notification',
            color: '#C5A059',
            priority: 'max',
            defaultSound: true,
            defaultVibrateTimings: true,
            defaultLightSettings: true,
            visibility: 'public',
            tag: notifTag,
            clickAction: 'FCM_PLUGIN_ACTIVITY',
          },
        },
        apns: {
          headers: {
            'apns-priority': '10',
            'apns-push-type': 'alert',
          },
          payload: {
            aps: {
              alert: { title, body: messageBody },
              sound: 'default',
              badge: 1,
              'content-available': 1,
            },
          },
        },
      }));

      const sendRes = await messaging.sendEach(messages);
      sendRes.responses.forEach((r, idx) => {
        if (r.success) {
          delivered++;
        } else {
          const code = r.error?.code || '';
          const msg = r.error?.message || '';
          if (/not-registered|unregistered|registration-token-not-registered|invalid-registration-token|invalid-argument/i.test(code + ' ' + msg)) {
            stale++;
            const tkn = chunk[idx];
            // Prune both doc where doc ID is token AND where fcm_token field matches
            db.collection(col).doc(tkn).delete().catch(() => {});
            db.collection(col).where('fcm_token', '==', tkn).get().then((sn) => {
              sn.docs.forEach((d) => d.ref.delete().catch(() => {}));
            }).catch(() => {});
          } else {
            failed++;
          }
        }
      });
    }

    return res.status(200).json({
      success: true,
      summary: { total: tokens.length, delivered, stale, failed },
    });
  } catch (err) {
    console.error('Error in send-fcm handler:', err);
    return res.status(500).json({ error: err.message });
  }
}
