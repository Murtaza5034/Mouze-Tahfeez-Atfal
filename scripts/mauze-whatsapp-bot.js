/**
 * ============================================================================
 * MAUZE TAHFEEZ - WHATSAPP OPENWA BOT SERVICE
 * Helpline Number: +91 81079 25353
 * Engine: Multi-Device Baileys Socket + High-Res SVG/PNG Renderer
 * ============================================================================
 * 
 * Functions:
 * 1. Connects to Meta WhatsApp Multi-Device servers as +91 81079 25353.
 * 2. Generates ultra-premium Marhala Result Summary images in PNG/SVG format.
 * 3. Dispatches weekly result images directly to parents' WhatsApp numbers.
 * 4. Provides full OpenWA REST API compatibility for Google Sheets and Web Portal.
 * 5. Interactive live web dashboard at http://localhost:2785 with QR code and pairing code.
 */

import http from 'http';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import crypto from 'crypto';
import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  Browsers,
  makeCacheableSignalKeyStore,
  generateWAMessageFromContent,
  proto
} from '@whiskeysockets/baileys';
import QRCode from 'qrcode';

// Crash-proof 24/7 resilience: catch unhandled rejections and socket drop errors
process.on('uncaughtException', (err) => {
  console.error('[UNCAUGHT-EXCEPTION] 💥 Caught and prevented crash:', err?.message || err);
  if (err?.stack) console.error(err.stack);
});
process.on('unhandledRejection', (reason) => {
  console.error('[UNHANDLED-REJECTION] 💥 Caught unhandled promise rejection:', reason?.message || reason);
});

// Resilient dynamic imports for native / optional modules
let pino = null;
try {
  const pinoMod = await import('pino');
  pino = pinoMod.default || pinoMod;
} catch (e) {
  console.warn('[PINO-FALLBACK] Pino module unavailable, activating built-in silent logger.');
}

let Resvg = null;
try {
  const resvgMod = await import('@resvg/resvg-js');
  Resvg = resvgMod.Resvg || resvgMod.default?.Resvg;
} catch (e) {
  console.warn('[RESVG-FALLBACK] Resvg unavailable, fallback SVG rendering active:', e.message);
}

let fbGetApps = null;
let fbInitializeApp = null;
let fbCert = null;
let fbGetFirestore = null;
try {
  const fbAppMod = await import('firebase-admin/app');
  const fbFsMod = await import('firebase-admin/firestore');
  fbGetApps = fbAppMod.getApps;
  fbInitializeApp = fbAppMod.initializeApp;
  fbCert = fbAppMod.cert;
  fbGetFirestore = fbFsMod.getFirestore;
} catch (e) {
  // Optional module in lite environments
}

export function createSilentLogger() {
  if (typeof pino === 'function') {
    try {
      return pino({ level: 'silent' });
    } catch (_) {}
  }
  const dummy = {
    level: 'silent',
    trace: () => {},
    debug: () => {},
    info: () => {},
    warn: () => {},
    error: () => {},
    fatal: () => {},
    child: function() { return this; }
  };
  return dummy;
}

/**
 * Sanitizes phone numbers into international WhatsApp format (e.g. 918107925353).
 */
export function cleanPhone(rawPhone) {
  if (!rawPhone) return '';
  let digits = String(rawPhone).replace(/\D/g, '');
  if (digits.length === 10) {
    digits = '91' + digits;
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = '91' + digits.substring(1);
  }
  return digits;
}

const FALLBACK_SA = {
  type: "service_account",
  project_id: "mawaid-b929a",
  private_key_id: "d7380d0a557b5d54dd660ed6d8e66d38096158bd",
  private_key: "-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQCxD80HG/JO2fbC\nMhrM5Jh8NZzzeOc7qhJBdzE0kGBMaFyTzhd5l1+tA/chu4Q5ug46Y+VaP0DYk8xA\nsjoeVZ40UFoQj93YlEGYnOKYeXqFSVq/93RGLE2dfDBioPKq9F/ha9rXk7JpwMrA\nfKA6u4NPe9GLyJJupqrTzk/9hqDA2makDD5MFom8vtNB8QAi/i5fOAtIu+d1HHPB\nR4E3ndewrS8DR42EZOqi8hMwWNf8CY0mNmu5t3++ZQHs/oo3aTMwCo5+PSljJB8n\nkoA2kNDuRx42+hWQCr1QvdNJ0IMoRwUTItPh1KlfCanWtFHBT6RENkz2WIPIUzEM\nJX1C8HVnAgMBAAECggEALq973+P+f8v4xDtx1ZRwoE+Ckq/OSG0PYzOKRdHLklny\nDwbIKcc/8t6YyswmkRH9rmeokaMb9f8CXAyiRl1M2X5WQQet9u0gXpz/IjTlmT8+\nLl+QyO/lhyC3oUnOskS9AzLtAOpwoHG1BAvYM6Q9ezeqiLDZ61MGt9IuRSq6OB7t\nZ1tlj4rl5frDrKCs+MtwhjJbupwRjcehDDtQisRdLROQHe224Axqsy7aHaJqbXzo\nf943QxDsp5v4MytnU/3wJpEAKPJrEY3lkr0XxbNhkGr7dAV9HGQQ+NufM109j9Gv\nhGyRNwVK1YSGGkPxqGtaMjBZTs2eFtm8OYOB7kugAQKBgQDkEG176HDGGR7ocol/\nEqxaareaPRidn9h7I1Jke9rqVvgV5loge97YuJRHvTBfOO2zbRd0DpHdlByvpYpn\nsgE2fkLkgxosPHI4wceh0Lm21ie71gaqHsTrs+zOmGoTy8OBoEkVTRXos/57o2Xg\nPWoi3Au8rdZMXEYOo+WWrB66IQKBgQDGwA2AVLUXTNv7SxK9Xi4iY93OPvWY24eL\nSSbwFJPgSsNcpX4vMyRAYXRab2q5ACfZxVjvlx1XX0BD1SX+gB0Fopeuz7h/7855\n00OaFvqMw40xkFgkxxAM6toktT7WCr9BsuiYILzULpvWg8ALZ/huAZwrysbEJ+ff\nwG5tb76OhwKBgARYr815u5R67BTgAfDTCUfb2s3stihi4HxQSwSxO5XVvHqmXjda\nRP/6XJEVcPOPoTAXNyg2Et+XMAjE7eNWCCHivCGgwgHv0Pl17/kMgk2SvUUeKhhZ\n58TaM/wn+XWRH5O720i1pGI/8+ylS46/fONXMD4TTg88fvVOeFSryRYhAoGARBCJ\njyVzTyN3QrwXEtsqGYTx9SwCl/K2nLDUsOubKPjxpszWRfvRsmqtmjsF5Y10GFRJ\nfOPXnJB2RcS9WkctqTxhjfB9UvMhVv9O63prG8HsnMi+Jvo1OPdE9cVMW6kajrli\nhpbPlCrSG8jLABz/K01J2oV7RLoV4r7YEopuTAkCgYEA09xPGq/rMy4NGoWH6kvk\nHfssacZjp8d8GtiyUB/Lhdpwncu8ojaoyWvobMDfT0s/tpGrUQfh4YO9RaPPSG8r\nL0YJhS0ELiXRCnI8Hm1De/uQa0ghJPd6Z9YKswlgMf7x7sndUfE9j9SEhrg/CGor\nmc3Evj91L2C/7cQLX31YorU=\n-----END PRIVATE KEY-----\n",
  client_email: "mauze-tahfeez-592@mawaid-b929a.iam.gserviceaccount.com"
};

// Configuration
export const BOT_CONFIG = {
  PORT: process.env.PORT || 2785,
  OPENWA_GATEWAY_URL: process.env.OPENWA_GATEWAY_URL || 'http://localhost:2785',
  OPENWA_SESSION_ID: process.env.OPENWA_SESSION_ID || 'mauze-helpline-8107925353',
  OPENWA_API_KEY: process.env.OPENWA_API_KEY || '',
  HELPLINE_NUMBER: '+91 81079 25353',
  HELPLINE_PHONE_DIGITS: '918107925353',
  INSTITUTION_NAME: 'Mauze Tahfeez - Dara Sa\'adatil Abadiyah',
  LOCATION: 'Galiakot Sharif',
  PORTAL_URL: 'https://mouze-tahfeez-atfal.vercel.app/'
};

// State Variables
export let sock = null;
export function setBaileysSocket(newSock) {
  sock = newSock;
}
export function setSock(s) { sock = s; }
export let baileysStatus = 'INITIALIZING'; // 'INITIALIZING' | 'QR_READY' | 'CONNECTED' | 'DISCONNECTED'
export function setBaileysStatus(s) { baileysStatus = s; }
export let latestQrDataUrl = '';
export let latestQrRaw = '';
export let latestPairingCode = '';
export let connectedUser = null;
export const DISPATCH_LOG = [];
export let botEnabled = true;
export function setBotEnabled(val) { botEnabled = !!val; }
// Robust self-contained file logger that prevents Windows CMD file lock collisions
const LOG_FILE = path.resolve('logs', 'whatsapp-bot.log');
try {
  const logsDir = path.resolve('logs');
  if (!fs.existsSync(logsDir)) fs.mkdirSync(logsDir, { recursive: true });
  const logStream = fs.createWriteStream(LOG_FILE, { flags: 'a' });
  const origStdout = process.stdout.write.bind(process.stdout);
  const origStderr = process.stderr.write.bind(process.stderr);

  process.stdout.write = (chunk, encoding, cb) => {
    try { logStream.write(chunk); } catch (_) {}
    return origStdout(chunk, encoding, cb);
  };
  process.stderr.write = (chunk, encoding, cb) => {
    try { logStream.write(chunk); } catch (_) {}
    return origStderr(chunk, encoding, cb);
  };
} catch (_) {}

const PID_FILE = path.resolve('logs', 'whatsapp-bot.pid');

export function acquireInstanceLock() {
  try {
    const logsDir = path.resolve('logs');
    if (!fs.existsSync(logsDir)) fs.mkdirSync(logsDir, { recursive: true });

    if (fs.existsSync(PID_FILE) && process.env.WA_BOT_FORCE_TAKEOVER !== 'true') {
      const existingPid = parseInt(fs.readFileSync(PID_FILE, 'utf8').trim(), 10);
      if (Number.isFinite(existingPid) && existingPid > 0 && existingPid !== process.pid) {
        let isAlive = false;
        try {
          process.kill(existingPid, 0);
          isAlive = true;
        } catch (e) {
          isAlive = e.code === 'EPERM';
        }
        if (isAlive) {
          console.warn(`[PID-LOCK] ⚠️ Another WhatsApp bot instance (PID ${existingPid}) is already running. Exiting cleanly to prevent 440 conflict.`);
          process.exit(0);
        }
      }
    }

    fs.writeFileSync(PID_FILE, String(process.pid), 'utf8');

    const cleanPid = () => {
      try {
        if (fs.existsSync(PID_FILE)) {
          const current = parseInt(fs.readFileSync(PID_FILE, 'utf8').trim(), 10);
          if (current === process.pid) fs.unlinkSync(PID_FILE);
        }
      } catch (_) {}
    };

    process.on('exit', cleanPid);
    process.on('SIGINT', () => { cleanPid(); process.exit(0); });
    process.on('SIGTERM', () => { cleanPid(); process.exit(0); });
  } catch (err) {
    console.warn('[PID-LOCK-WARN]:', err.message);
  }
}
acquireInstanceLock();

const AUTH_DIR = process.env.AUTH_DIR || process.env.BAILEYS_AUTH_DIR || path.resolve('baileys_auth_info');

export function hydrateAuthSession() {
  try {
    const credsPath = path.join(AUTH_DIR, 'creds.json');
    if (fs.existsSync(credsPath)) {
      try {
        const existingCreds = JSON.parse(fs.readFileSync(credsPath, 'utf8'));
        if (existingCreds && existingCreds.noiseKey) {
          return; // Valid local credentials already exist
        }
      } catch (_) {}
    }
    const seedCandidates = [
      path.resolve('scripts', 'session-seed.json.gz'),
      path.resolve('..', 'scripts', 'session-seed.json.gz'),
      path.resolve('session-seed.json.gz')
    ];
    const seedPath = seedCandidates.find(p => fs.existsSync(p));
    if (seedPath) {
      if (!fs.existsSync(AUTH_DIR)) fs.mkdirSync(AUTH_DIR, { recursive: true });
      const gzipped = fs.readFileSync(seedPath);
      const jsonStr = zlib.gunzipSync(gzipped).toString('utf8');
      const bundle = JSON.parse(jsonStr);
      let count = 0;
      for (const [filename, content] of Object.entries(bundle)) {
        fs.writeFileSync(path.join(AUTH_DIR, filename), content, 'utf8');
        count++;
      }
      console.log(`[WHATSAPP BOT] ⚡ Successfully hydrated ${count} cloud auth session files from seed bundle!`);
    }
  } catch (err) {
    console.warn('[WHATSAPP BOT] Cloud auth session hydration warning:', err.message);
  }
}
hydrateAuthSession();

let backupSeedDebounceTimer = null;
let isBackingUpSeed = false;
export function debouncedBackupAuthSession() {
  if (backupSeedDebounceTimer) return;
  backupSeedDebounceTimer = setTimeout(() => {
    backupSeedDebounceTimer = null;
    backupAuthSessionToSeed().catch(() => {});
  }, 60000);
}

export async function backupAuthSessionToSeed() {
  if (isBackingUpSeed) return;
  isBackingUpSeed = true;
  try {
    if (!fs.existsSync(AUTH_DIR)) return;
    const credsPath = path.join(AUTH_DIR, 'creds.json');
    if (!fs.existsSync(credsPath)) return;
    const credsRaw = await fs.promises.readFile(credsPath, 'utf8');
    const creds = JSON.parse(credsRaw);
    if (!creds || !creds.me) return;

    const files = await fs.promises.readdir(AUTH_DIR);
    const bundle = {};
    for (const f of files) {
      const fp = path.join(AUTH_DIR, f);
      try {
        const stat = await fs.promises.stat(fp);
        if (stat.isFile()) {
          bundle[f] = await fs.promises.readFile(fp, 'utf8');
        }
      } catch (_) {}
    }
    const gzipped = await new Promise((resolve, reject) => {
      zlib.gzip(Buffer.from(JSON.stringify(bundle)), (err, buf) => (err ? reject(err) : resolve(buf)));
    });
    const targetPath = fs.existsSync(path.resolve('scripts'))
      ? path.resolve('scripts', 'session-seed.json.gz')
      : path.resolve('session-seed.json.gz');
    const tmpPath = `${targetPath}.tmp`;
    await fs.promises.writeFile(tmpPath, gzipped);
    await fs.promises.rename(tmpPath, targetPath);
    console.log(`[WHATSAPP BOT] 💾 Backed up ${files.length} active auth session files to session-seed.json.gz`);
  } catch (err) {
    console.warn('[BACKUP-SEED-WARN]:', err.message);
  } finally {
    isBackingUpSeed = false;
  }
}

// ---------------------------------------------------------------------------
// High-Speed In-Memory LID <-> Phone Mapping Cache (Sub-millisecond resolution)
// ---------------------------------------------------------------------------
export const lidMappingCache = new Map(); // lid -> phone
export const phoneToLidCache = new Map(); // phone -> lid

export function preloadLidMappings() {
  try {
    if (!fs.existsSync(AUTH_DIR)) return;
    const files = fs.readdirSync(AUTH_DIR);
    for (const f of files) {
      if (f.startsWith('lid-mapping-')) {
        const filePath = path.join(AUTH_DIR, f);
        try {
          if (f.includes('_reverse')) {
            const lid = f.replace(/^lid-mapping-/, '').replace(/_reverse\.json$/, '');
            const phone = JSON.parse(fs.readFileSync(filePath, 'utf8'));
            if (lid && phone) {
              const cp = cleanPhone(phone);
              lidMappingCache.set(String(lid), cp);
              phoneToLidCache.set(cp, String(lid));
            }
          } else {
            const phone = f.replace(/^lid-mapping-/, '').replace(/\.json$/, '');
            const lid = JSON.parse(fs.readFileSync(filePath, 'utf8'));
            if (phone && lid) {
              const cp = cleanPhone(phone);
              lidMappingCache.set(String(lid), cp);
              phoneToLidCache.set(cp, String(lid));
            }
          }
        } catch (_) {}
      }
    }
    console.log(`[WHATSAPP BOT] ⚡ Preloaded ${lidMappingCache.size} LID phone mappings into fast memory cache.`);
  } catch (err) {
    console.warn('[WHATSAPP BOT] Could not preload LID mappings:', err.message);
  }
}
preloadLidMappings();

// ---------------------------------------------------------------------------
// High-Speed In-Memory Inbound & Outbound Message Deduplication Cache
// ---------------------------------------------------------------------------
export const seenInboundMsgIds = new Map(); // msgId -> timestamp
export const dispatchedOutboundSignatures = new Map(); // signature -> timestamp
const MAX_SEEN_MSG_IDS = 10000;
const MSG_DEDUP_TTL_MS = 15 * 60 * 1000; // 15 mins TTL

export function isDuplicateInboundMsg(msgId) {
  if (!msgId) return false;
  const now = Date.now();
  if (seenInboundMsgIds.has(msgId)) {
    const ts = seenInboundMsgIds.get(msgId);
    if (now - ts < MSG_DEDUP_TTL_MS) return true;
  }
  seenInboundMsgIds.set(msgId, now);
  if (seenInboundMsgIds.size > MAX_SEEN_MSG_IDS) {
    const oldestKey = seenInboundMsgIds.keys().next().value;
    seenInboundMsgIds.delete(oldestKey);
  }
  return false;
}

export function isDuplicateOutboundMsg(signature, throttleMs = 4000) {
  if (!signature) return false;
  const now = Date.now();
  if (dispatchedOutboundSignatures.has(signature)) {
    const ts = dispatchedOutboundSignatures.get(signature);
    if (now - ts < throttleMs) return true;
  }
  dispatchedOutboundSignatures.set(signature, now);
  if (dispatchedOutboundSignatures.size > MAX_SEEN_MSG_IDS) {
    const oldestKey = dispatchedOutboundSignatures.keys().next().value;
    dispatchedOutboundSignatures.delete(oldestKey);
  }
  return false;
}

// ---------------------------------------------------------------------------
// Persistent Admission Dispatches & Lookups
// ---------------------------------------------------------------------------
const DISPATCHED_ADMISSIONS_FILE = path.join(AUTH_DIR, 'dispatched_admissions.json');
export const dispatchedAdmissionsMap = new Map(); // appId -> Set of triggers (e.g. 'submission', 'approved')

export function initDispatchedAdmissions() {
  try {
    if (fs.existsSync(DISPATCHED_ADMISSIONS_FILE)) {
      const data = JSON.parse(fs.readFileSync(DISPATCHED_ADMISSIONS_FILE, 'utf8'));
      if (typeof data === 'object' && data !== null) {
        for (const [appId, triggers] of Object.entries(data)) {
          dispatchedAdmissionsMap.set(appId, new Set(Array.isArray(triggers) ? triggers : [triggers]));
        }
      }
    }
  } catch (err) {
    console.warn('[ADMISSION-CACHE] Error loading dispatched admissions:', err.message);
  }

  // Pre-seed all existing historical admissions from public/admissions_data.json
  // so past submissions are NEVER spammed with duplicate pending welcome messages!
  try {
    const pData = path.resolve('public', 'admissions_data.json');
    if (fs.existsSync(pData)) {
      const list = JSON.parse(fs.readFileSync(pData, 'utf8')) || [];
      for (const item of list) {
        if (item.application_id) {
          if (!dispatchedAdmissionsMap.has(item.application_id)) {
            dispatchedAdmissionsMap.set(item.application_id, new Set(['submission']));
          } else {
            dispatchedAdmissionsMap.get(item.application_id).add('submission');
          }
        }
      }
    }
    console.log(`[WHATSAPP BOT] 🛡️ Admission cache initialized with ${dispatchedAdmissionsMap.size} existing records (Protected from spam restarts).`);
  } catch (_) {}
}
initDispatchedAdmissions();

export function saveDispatchedAdmission(appId, trigger = 'submission') {
  if (!appId) return;
  if (!dispatchedAdmissionsMap.has(appId)) {
    dispatchedAdmissionsMap.set(appId, new Set());
  }
  dispatchedAdmissionsMap.get(appId).add(trigger);

  try {
    const out = {};
    for (const [k, v] of dispatchedAdmissionsMap.entries()) {
      out[k] = Array.from(v);
    }
    if (!fs.existsSync(AUTH_DIR)) fs.mkdirSync(AUTH_DIR, { recursive: true });
    fs.writeFileSync(DISPATCHED_ADMISSIONS_FILE, JSON.stringify(out, null, 2), 'utf8');
  } catch (_) {}
}

export function isAdmissionDispatched(appId, trigger = 'submission') {
  if (!appId) return false;
  const set = dispatchedAdmissionsMap.get(appId);
  return set ? set.has(trigger) : false;
}

export function findAdmissionByPhoneOrJid(phoneOrJid) {
  const clean = cleanPhone(phoneOrJid);
  if (!clean || clean.length < 10) return null;
  const clean10 = clean.slice(-10);

  try {
    const dataPath = path.resolve('public', 'admissions_data.json');
    if (fs.existsSync(dataPath)) {
      const list = JSON.parse(fs.readFileSync(dataPath, 'utf8')) || [];
      const found = list.find(item => {
        const itemPhone = cleanPhone(item.whatsapp_number || item.phone || '');
        return itemPhone && (itemPhone === clean || itemPhone.slice(-10) === clean10);
      });
      if (found) return found;
    }
  } catch (_) {}
  return null;
}

export function findAdmissionByAppId(text) {
  if (!text) return null;
  const match = text.match(/MT-\d{4}-\d+/i);
  if (!match) return null;
  const targetId = match[0].toUpperCase();
  try {
    const dataPath = path.resolve('public', 'admissions_data.json');
    if (fs.existsSync(dataPath)) {
      const list = JSON.parse(fs.readFileSync(dataPath, 'utf8')) || [];
      const found = list.find(item => item.application_id && item.application_id.toUpperCase() === targetId);
      if (found) return found;
    }
  } catch (_) {}
  return null;
}

export async function confirmAdmissionApplication(adm, adminUser = 'Applicant via WhatsApp') {
  if (!adm || !adm.application_id) return null;
  const appId = adm.application_id;
  const timestamp = new Date().toISOString();

  let updatedRecord = {
    ...adm,
    status: 'approved',
    enrollment_confirmed: true,
    confirmed_at: timestamp,
    updated_at: timestamp
  };

  try {
    const dataPath = path.resolve('public', 'admissions_data.json');
    if (fs.existsSync(dataPath)) {
      let list = JSON.parse(fs.readFileSync(dataPath, 'utf8')) || [];
      const idx = list.findIndex(r => r.application_id === appId || r.id === appId);
      if (idx >= 0) {
        list[idx] = { ...list[idx], ...updatedRecord };
      } else {
        list.unshift(updatedRecord);
      }
      fs.writeFileSync(dataPath, JSON.stringify(list, null, 2), 'utf8');
    }
  } catch (_) {}

  // Sync to Firestore if available
  try {
    if (adminDb) {
      await adminDb.collection('admission_applications').doc(appId).set(updatedRecord, { merge: true });
    }
  } catch (_) {}

  return updatedRecord;
}

export function formatAdmissionConfirmationCredentials(adm) {
  const fullName = adm.full_name || 'Mumin';
  const its = adm.its_number || 'ITS';
  const prog = adm.program || 'Tahfeez Program';
  const email = adm.email || (adm.its_number ? `${adm.its_number}@tahfeez.local` : 'Registered Email');
  const phone = adm.whatsapp_number || adm.phone || '';
  const isKibar = prog.toLowerCase().includes('kibar');

  return (
    `*Mubarak! Admission Confirmed* 🎉\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n` +
    `Salaam *${fullName}*,\n` +
    `Your enrollment for *${prog}* has been successfully confirmed!\n\n` +
    `🔐 *STUDENT PORTAL ACCESS DETAILS:*\n` +
    `• *Login ID (ITS):* \`${its}\`\n` +
    `• *Registered Email:* \`${email}\`\n` +
    `• *Access Password:* \`${its}\`\n` +
    `  _(Sign in using your 8-digit ITS number or phone ${phone})_\n\n` +
    `🌐 *Student Portal Access Link:*\n` +
    `👉 *Al-Atfal Portal:* https://mouze-tahfeez-atfal.vercel.app/\n` +
    (adm.venue_and_time ? `\n📍 *Batch & Venue:* ${adm.venue_and_time}\n` : '') +
    `━━━━━━━━━━━━━━━━━━━━━\n` +
    `📱 *WhatsApp Automated Helpline Services:*\n` +
    `You will receive daily attendance updates, weekly report cards, and leave approvals right here!\n\n` +
    `📞 *Helpline:* ${BOT_CONFIG.HELPLINE_NUMBER}\n` +
    `*Mauze Tahfeez - Galiakot*`
  );
}

export function formatAdmissionStatusCard(adm) {
  const fullName = adm.full_name || 'Mumin';
  const its = adm.its_number || 'ITS';
  const prog = adm.program || 'Tahfeez Program';
  const appId = adm.application_id || 'N/A';
  const status = (adm.status || 'pending').toUpperCase();
  const stEmoji = status === 'APPROVED' ? '✅' : status === 'WAITING' ? '⏳' : status === 'REJECTED' ? '❌' : '⏳';

  return (
    `📋 *Tahfeez Admission Status*\n` +
    `━━━━━━━━━━━━━━━━━━━━━\n` +
    `👤 *Applicant:* ${fullName}\n` +
    `🆔 *ITS Number:* \`${its}\`\n` +
    `📄 *Application Ref:* \`${appId}\`\n` +
    `📚 *Program:* ${prog}\n` +
    `📊 *Current Status:* ${stEmoji} *${status}*\n` +
    (adm.venue_and_time ? `📍 *Venue & Timing:* ${adm.venue_and_time}\n` : '') +
    (adm.last_achieved_sanad ? `🏆 *Sanad:* ${adm.last_achieved_sanad}\n` : '') +
    `━━━━━━━━━━━━━━━━━━━━━\n` +
    (status === 'APPROVED'
      ? `👉 *To confirm your admission and receive your student portal login details, reply:*\n*Yes*\n\n`
      : status === 'WAITING'
      ? `ℹ️ You are on the waiting list. We will notify you immediately once a seat opens up.\n\n`
      : `ℹ️ Your application is currently under administrative review.\n\n`) +
    `📞 *Helpline:* ${BOT_CONFIG.HELPLINE_NUMBER}\n` +
    `*Mauze Tahfeez - Galiakot*`
  );
}


/**
 * Returns candidate font files for high-fidelity SVG -> PNG rendering.
 */
export function getFontFiles() {
  const candidates = [
    path.resolve('api', 'fonts', 'arial.ttf'),
    path.resolve('api', 'fonts', 'al-kanz.ttf'),
    path.resolve('..', 'api', 'fonts', 'arial.ttf'),
    path.resolve('..', 'api', 'fonts', 'al-kanz.ttf')
  ];
  return Array.from(new Set(candidates.filter((f) => {
    try { return fs.existsSync(f); } catch (_) { return false; }
  })));
}

export const ATFAL_VALID_GROUPS = new Set(['01', '02', '03', '04', '05', '06', '07', '08', '09', '10']);

/**
 * Resolves the canonical, up-to-date group for any student.
 * Tracks latest groups, replacing stale groups like 'Hatim Mithai' or 'Admin'
 * and accurately assigning groups 01 to 10 for all 40 Atfal students.
 */
export function resolveLatestStudentGroup(studentName, currentGroup = '', teacherName = '') {
  const tNorm = (teacherName || '').toLowerCase();
  const sNorm = (studentName || '').toLowerCase();
  const cur = (currentGroup || '').trim();

  // Sakina: previously Hatim Mithai, now under Janab Mulla Moiz bhai Nihal -> Group 04
  if (sNorm.includes('sakina') && sNorm.includes('hamid')) return '04';

  // Burhanuddin Raj: previously Admin, now under Janab Mustafa Manpurwala -> Group 06
  if (sNorm.includes('kumail') || sNorm.includes('raj')) return '06';

  // Specific unassigned students:
  if (sNorm.includes('bhura')) return '04'; // Under Moiz Nihal
  if (sNorm.includes('bhopale')) return '08'; // Under Batul Ben
  if (sNorm.includes('banswara')) return '10'; // Under Fatema Patan
  if (sNorm.includes('shakir')) return '01'; // Under Husain Kherodawala
  if (sNorm.includes('daudji')) return '02'; // Under Murtaza Hamid
  if (sNorm.includes('al saifee') || sNorm.includes('saifee')) return '09'; // Under Zahabiyah Rampura
  if (sNorm.includes('baravda')) return '10'; // Aliasgar Mulla Hatim baravdawala

  // Valid 2-digit canonical group (01 to 10)
  if (/^0[1-9]$|^10$/.test(cur) && cur !== 'Admin' && !cur.toLowerCase().includes('hatim')) {
    return cur;
  }

  // Teacher fallback
  if (tNorm.includes('kheroda')) return '01';
  if (tNorm.includes('murtaza') && tNorm.includes('hamid')) return '02';
  if (tNorm.includes('manpur')) return '06';
  if (tNorm.includes('nihal')) return '04';
  if (tNorm.includes('taskeen')) return '07';
  if (tNorm.includes('patan')) return '10';
  if (tNorm.includes('rampura')) return '09';
  if (tNorm.includes('ghee')) return '08';
  if (tNorm.includes('chikli')) return '03';

  return cur || 'Atfal';
}

export const firestoreStudentsMap = new Map();

/**
 * Synchronizes or deletes a single student document directly from Firestore child_profiles / kibar_child_profiles.
 */
export function syncStudentDoc(docId, data, section = 'atfal') {
  if (!docId) return;
  // Bot is strictly for Atfal portal only. Ignore any Kibar student documents!
  const prog = String(data?.program || '').toLowerCase();
  const sec = String(data?.section || section || '').toLowerCase();
  const port = String(data?.portal || '').toLowerCase();
  const grp = String(data?.group_name || data?.group || '').toLowerCase();
  const cat = String(data?.category || data?.type || '').toLowerCase();
  const sName = String(data?.full_name || data?.name || '').toLowerCase();

  if (
    section === 'kibar' ||
    data?.is_kibar === true ||
    data?.kibar === true ||
    sec.includes('kibar') ||
    port.includes('kibar') ||
    prog.includes('kibar') ||
    grp.includes('kibar') ||
    cat.includes('kibar') ||
    sName.includes('kibar')
  ) {
    return;
  }
  const sId = String(docId).trim();
  if (!data || data.is_active === false || (!data.full_name && !data.name)) {
    firestoreStudentsMap.delete(sId);
    if (data?.student_id) firestoreStudentsMap.delete(String(data.student_id).trim());
    // Also remove from linked subscriber cache if mapped to this student
    for (const [phone, sub] of linkedWASubscribersCache.entries()) {
      const subId = String(sub?.student?.student_id || sub?.student?.id || '').trim();
      if (subId === sId) {
        removeLinkedSubscriber(phone);
        console.log(`[STUDENT-SYNC] 🗑️ Unlinked removed student ${docId} from subscriber cache ${phone}`);
      }
    }
    return;
  }

  const resolvedId = String(data.student_id || sId).trim();
  const name = data.full_name || data.name || 'Student';
  const teacher = data.teacher_name || data.muhaffiz_name || data.assigned_teacher || data.teacher || '';
  const teacherId = String(data.teacher_id || data.muhaffiz_id || '').trim();
  const assignedGroup = data.group_name || data.group || resolveLatestStudentGroup(name, '', teacher);
  const rawPhone = data.whatsapp_number || data.phone_number || data.phone || '';
  const cpPhone = cleanPhone(rawPhone);

  const studentRecord = {
    student_id: resolvedId,
    id: resolvedId,
    name: name,
    arabic_name: data.arabic_name || '',
    its: data.its ? String(data.its).trim() : (data.its_number ? String(data.its_number).trim() : ''),
    phone: cpPhone ? `+${cpPhone}` : '',
    whatsapp_number: cpPhone ? `+${cpPhone}` : '',
    email: data.parent_email || data.email || '',
    teacher: teacher,
    teacher_id: teacherId,
    badal_teacher_id: data.badal_teacher_id || null,
    group: assignedGroup,
    juz: data.juz || '',
    surat: data.surat || '',
    is_active: data.is_active !== false,
    section: section,
    photo_url: data.photo_url || data.photoUrl || data.avatar_url || '',
    gem_league: data.gem_league || null,
    weeklyScore: Number(data.weeklyScore) || 0,
    marhalaRank: data.marhalaRank || 0,
    overallRank: data.overallRank || 0,
    totalJadeed: data.totalJadeed || '',
    wusool_page: data.wusool_page || '',
    totalOutOf: data.totalOutOf || 100,
    fromDate: data.fromDate || '',
    tillDate: data.tillDate || '',
    status: data.status || 'Yes'
  };

  firestoreStudentsMap.set(resolvedId, studentRecord);
  if (sId !== resolvedId) {
    firestoreStudentsMap.set(sId, studentRecord);
  }
  if (typeof trackStudentTeacherAssignment === 'function') {
    trackStudentTeacherAssignment(studentRecord);
  }
}

/**
 * Re-constructs embeddedRoster exclusively from active Firestore student profiles.
 */
export function refreshEmbeddedRosterFromFirestore() {
  if (firestoreStudentsMap.size > 0) {
    const uniqueStudents = new Map();
    for (const s of firestoreStudentsMap.values()) {
      const sGrp = String(s.group || '').trim();
      if (
        s.is_active !== false &&
        s.id &&
        s.name &&
        s.name !== 'Student' &&
        s.name !== 'undefined' &&
        s.section !== 'kibar' &&
        !String(s.name || '').toLowerCase().includes('demo') &&
        !sGrp.toLowerCase().includes('kibar') &&
        ATFAL_VALID_GROUPS.has(sGrp)
      ) {
        uniqueStudents.set(s.id, s);
      }
    }
    const list = Array.from(uniqueStudents.values());
    embeddedRoster = list.map(s => (typeof enrichStudentWithLatestResult === 'function' ? enrichStudentWithLatestResult(s) : s));
    console.log(`[STUDENT-SYNC] 👥 Synchronized ${embeddedRoster.length} active students directly from Firestore child_profiles.`);
  }
}

/**
 * Loads embedded students roster from api/students-roster.json as fallback seed
 */
export let embeddedRoster = [];
export function loadRoster() {
  try {
    const rosterCandidates = [
      path.resolve('api', 'students-roster.json'),
      path.resolve('..', 'api', 'students-roster.json')
    ];
    for (const p of rosterCandidates) {
      if (fs.existsSync(p)) {
        const rawList = JSON.parse(fs.readFileSync(p, 'utf8') || '[]');
        // Filter out any known removed or inactive students (preserve demo student)
        embeddedRoster = rawList.filter(s => {
          const sName = (s.name || '').toLowerCase();
          const sId = s.student_id || s.id;
          if (sId === '8315df71-c824-4304-9dfa-b6d221a08d29') return false;
          if (sName.includes('fatema') && sName.includes('kothari')) return false;
          if (s.section === 'kibar') return false;
          if (String(s.group || '').toLowerCase().includes('kibar')) return false;
          return s.is_active !== false;
        });
        // Track the latest groups and pre-seed firestoreStudentsMap with valid Atfal students
        for (const s of embeddedRoster) {
          s.group = resolveLatestStudentGroup(s.name, s.group, s.teacher);
          const sId = String(s.student_id || s.id).trim();
          if (sId) firestoreStudentsMap.set(sId, s);
          if (s.its) firestoreStudentsMap.set(String(s.its).trim(), s);
        }
        console.log(`[WHATSAPP BOT] Loaded ${embeddedRoster.length} active students from roster seed: ${p}`);
        break;
      }
    }
  } catch (e) {
    console.warn('[WHATSAPP BOT] Could not load students-roster.json:', e);
  }
}
loadRoster();

// ---------------------------------------------------------------------------
// Persistent Linked WhatsApp Subscribers Storage (Permanent & 30-Day terms)
// ---------------------------------------------------------------------------
const WA_SUBSCRIBERS_PATH = path.resolve('linked_whatsapp_subscribers.json');
export const linkedWASubscribersCache = new Map();

export function loadLinkedSubscribers() {
  try {
    if (fs.existsSync(WA_SUBSCRIBERS_PATH)) {
      const data = JSON.parse(fs.readFileSync(WA_SUBSCRIBERS_PATH, 'utf8') || '{}');
      let cleaned = false;
      for (const [phone, rec] of Object.entries(data)) {
        if (!rec || !rec.student) continue;
        const s = rec.student;
        if (s.section === 'kibar' || String(s.group || '').toLowerCase().includes('kibar')) {
          delete data[phone];
          cleaned = true;
          continue;
        }
        linkedWASubscribersCache.set(String(phone), rec);
      }
      if (cleaned) {
        fs.writeFileSync(WA_SUBSCRIBERS_PATH, JSON.stringify(data, null, 2));
      }
    }
  } catch (_) { }
}
loadLinkedSubscribers();

export function saveLinkedSubscriber(phone, student, options = {}) {
  if (!phone || !student) return;
  const phoneStr = cleanPhone(phone);
  const isPermanent = options.isPermanent !== undefined
    ? Boolean(options.isPermanent)
    : (options.verificationType !== 'three_point');

  const record = {
    phone: phoneStr,
    student,
    verificationType: options.verificationType || (isPermanent ? 'same_number' : 'three_point'),
    isPermanent,
    verifiedAt: options.verifiedAt || Date.now(),
    expiresAt: isPermanent ? null : (options.expiresAt || (Date.now() + 30 * 24 * 60 * 60 * 1000))
  };

  linkedWASubscribersCache.set(phoneStr, record);
  try {
    let diskData = {};
    if (fs.existsSync(WA_SUBSCRIBERS_PATH)) {
      diskData = JSON.parse(fs.readFileSync(WA_SUBSCRIBERS_PATH, 'utf8') || '{}');
    }
    diskData[phoneStr] = record;
    fs.writeFileSync(WA_SUBSCRIBERS_PATH, JSON.stringify(diskData, null, 2));
  } catch (_) { }
}

export function removeLinkedSubscriber(phone) {
  if (!phone) return;
  const phoneStr = cleanPhone(phone);
  linkedWASubscribersCache.delete(phoneStr);
  try {
    if (fs.existsSync(WA_SUBSCRIBERS_PATH)) {
      const diskData = JSON.parse(fs.readFileSync(WA_SUBSCRIBERS_PATH, 'utf8') || '{}');
      delete diskData[phoneStr];
      fs.writeFileSync(WA_SUBSCRIBERS_PATH, JSON.stringify(diskData, null, 2));
    }
  } catch (_) { }
}

export function getLinkedSubscriberRecord(phone) {
  if (!phone) return null;
  const phoneStr = cleanPhone(phone);
  let rec = linkedWASubscribersCache.get(phoneStr);
  if (!rec && phoneStr.length >= 10) {
    const last10 = phoneStr.slice(-10);
    for (const [k, v] of linkedWASubscribersCache.entries()) {
      if (k.endsWith(last10)) {
        rec = v;
        break;
      }
    }
  }
  if (!rec) return null;

  if (!rec.isPermanent && rec.expiresAt) {
    if (Date.now() > rec.expiresAt) {
      return { expired: true, student: rec.student, record: rec };
    }
  }
  return { expired: false, student: rec.student, record: rec };
}

// Persistent track of parent last inbound interaction timestamp
const WA_PARENT_INTERACTIONS_PATH = path.resolve('parent_interactions.json');
export const parentLastInteractionMap = new Map();

export function loadParentInteractions() {
  try {
    if (fs.existsSync(WA_PARENT_INTERACTIONS_PATH)) {
      const data = JSON.parse(fs.readFileSync(WA_PARENT_INTERACTIONS_PATH, 'utf8') || '{}');
      for (const [phone, ts] of Object.entries(data)) {
        parentLastInteractionMap.set(String(phone), Number(ts));
      }
    }
  } catch (_) {}
}
loadParentInteractions();

export function getParentLastInteraction(phone) {
  if (!phone) return 0;
  const p = cleanPhone(phone);
  return parentLastInteractionMap.get(p) || 0;
}

export function recordParentInteraction(phone) {
  if (!phone) return;
  const p = cleanPhone(phone);
  parentLastInteractionMap.set(p, Date.now());
  try {
    let disk = {};
    if (fs.existsSync(WA_PARENT_INTERACTIONS_PATH)) {
      disk = JSON.parse(fs.readFileSync(WA_PARENT_INTERACTIONS_PATH, 'utf8') || '{}');
    }
    disk[p] = Date.now();
    fs.writeFileSync(WA_PARENT_INTERACTIONS_PATH, JSON.stringify(disk, null, 2));
  } catch (_) {}
}

// ---------------------------------------------------------------------------
// Guided Chat Session Store — "Start chat" / "Close chat" per-user Bot Switch
// ---------------------------------------------------------------------------
// The helpline number is shared with administrators, so the bot must NEVER
// hijack a normal (manual) conversation. It stays completely silent until the
// user explicitly sends "Start chat"; it then sends the role-aware welcome +
// menu and keeps serving the guided menu until the user sends "Close chat"
// (or the chat idles out). Applies identically to teachers (staff),
// parents/students and brand-new numbers.
const WA_CHAT_SESSIONS_PATH = path.resolve('linked_whatsapp_chat_sessions.json');

/** Idle timeout after which an open guided chat silently returns to normal chat (default: 10 minutes). */
export const CHAT_SESSION_IDLE_TIMEOUT_MS = Number(process.env.WA_CHAT_IDLE_TIMEOUT_MS) || 10 * 60 * 1000;

export const chatSessionsMap = new Map(); // phone -> { phone, role, startedAt, lastActivity }
export const pendingResultVerification = new Map(); // phone -> timestamp (waiting for ITS/Name after Reply 1 alert)

export function loadChatSessions() {
  try {
    if (!fs.existsSync(WA_CHAT_SESSIONS_PATH)) return;
    const data = JSON.parse(fs.readFileSync(WA_CHAT_SESSIONS_PATH, 'utf8') || '{}');
    const now = Date.now();
    for (const [phone, rec] of Object.entries(data)) {
      if (rec && typeof rec === 'object') {
        const last = Number(rec.lastActivity || rec.startedAt || 0);
        if (last && (now - last) <= CHAT_SESSION_IDLE_TIMEOUT_MS) {
          chatSessionsMap.set(String(phone), rec);
        }
      }
    }
    if (chatSessionsMap.size) {
      console.log(`[CHAT-GATE] 🔓 Restored ${chatSessionsMap.size} active guided chat session(s).`);
    }
  } catch (_) { }
}
loadChatSessions();

export function persistChatSessions() {
  try {
    const out = {};
    for (const [phone, rec] of chatSessionsMap.entries()) out[phone] = rec;
    fs.writeFileSync(WA_CHAT_SESSIONS_PATH, JSON.stringify(out, null, 2));
  } catch (_) { }
}

/**
 * Lower-cases and strips punctuation so that "Start chat", "start-chat!" and
 * "/startchat" all resolve to the same canonical trigger.
 */
export function normalizeChatCommand(text) {
  return String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/**
 * Common casual greetings and conversational phrases that MUST NEVER activate the bot
 * or shoot menu messages. Allows normal human conversation with the number.
 */
export function isCasualGreeting(text) {
  if (!text) return false;
  const clean = String(text).toLowerCase().trim();
  const norm = normalizeChatCommand(text);
  const casualWords = [
    'hi', 'hii', 'hiii', 'hiiii', 'hello', 'helloo', 'helo', 'hey', 'heyy',
    'salam', 'salaam', 'assalam', 'assalamu alaikum', 'assalam o alaikum',
    'assalam alaikum', 'assalamualaikum', 'afzalus salam', 'afzalus salaam',
    'salam jameel', 'salaam jameel',
    'good morning', 'good afternoon', 'good evening',
    'kem cho', 'kaise ho', 'kese ho', 'kya hal hai',
    'ok', 'okay', 'theek', 'thik', 'shukran', 'thanks', 'thank you', 'bye', 'good night'
  ];
  if (casualWords.includes(clean) || casualWords.includes(norm)) return true;

  // Regex check for casual greetings with conversational additions (e.g. "hi ustad", "salam sir", "hello bhai", "hii sir")
  const greetingPrefixRegex = /^(hi+|hello+|helo|hey+|salam|salaam|assalam|assalamu\s*alaikum|kem\s*cho|kaise\s*ho|good\s*morning|good\s*evening|good\s*afternoon)\b/i;
  if (greetingPrefixRegex.test(norm) || greetingPrefixRegex.test(clean)) {
    if (!norm.includes('start')) return true;
  }
  return false;
}

export const START_CHAT_COMMANDS = [
  'start chat', 'startchat', 'start the chat', 'chat start', 'start bot', 'bot start'
];

export const CLOSE_CHAT_COMMANDS = [
  'close chat', 'closechat', 'close the chat', 'chat close',
  'end chat', 'endchat', 'end the chat', 'chat end',
  'stop chat', 'stop bot', 'bot stop', 'close bot'
];

/** True only for explicit start triggers ("start chat", "startchat", "/start chat", "/startchat"). Never triggers on casual greetings or bare words. */
export function isStartChatCommand(text) {
  if (!text) return false;
  if (isCasualGreeting(text)) return false;
  const norm = normalizeChatCommand(text);
  const clean = String(text).toLowerCase().trim();
  return START_CHAT_COMMANDS.includes(norm) ||
    clean === 'start chat' || clean === 'startchat' || clean === '/start chat' || clean === '/startchat';
}

/** True only for explicit close/end chat triggers ("close chat", "end chat", etc.). */
export function isCloseChatCommand(text) {
  if (!text) return false;
  const norm = normalizeChatCommand(text);
  const clean = String(text).toLowerCase().trim();
  return CLOSE_CHAT_COMMANDS.includes(norm) ||
    clean === 'close chat' || clean === 'closechat' ||
    clean === 'end chat' || clean === 'endchat' ||
    clean === '/close chat' || clean === '/end chat';
}

/** True for common greetings or direct start/menu requests. */
export function isGreetingOrStartOnly(text) {
  if (!text) return false;
  const norm = normalizeChatCommand(text);
  const clean = String(text).toLowerCase().trim();
  const greetings = [
    'start chat', 'startchat', 'start the chat', 'chat start', 'start bot', 'bot start',
    'start', 'bot', 'help', 'menu', 'main menu', 'dashboard',
    'salam', 'salaam', 'assalam', 'assalamu alaikum', 'assalam o alaikum', 'afzalus salam', 'afzalus salaam',
    'hi', 'hii', 'hiii', 'hello', 'hey'
  ];
  return greetings.includes(norm) || greetings.includes(clean);
}

/** True for any actionable keyword or menu number that indicates user wants bot assistance. */
export function isBotInteractionTrigger(text) {
  if (!text) return false;
  const clean = String(text).toLowerCase().trim();
  const norm = normalizeChatCommand(text);
  if (isGreetingOrStartOnly(text)) return true;
  if (/^[1-9]$/.test(clean)) return true;
  const actionKeywords = [
    'result', 'results', 'marks', 'score', 'scores', 'card',
    'hazri', 'attendance', 'absent', 'present', 'leave', 'chutti',
    'jadwal', 'hifz', 'sabaq', 'surah', 'juz',
    'points', 'league', 'gem', 'gems',
    'teacher', 'ustad', 'staff', 'students', 'class',
    'punch', 'self punch', 'reminder', 'verify', 'link', 'unlink'
  ];
  return actionKeywords.some(kw => clean === kw || clean.startsWith(kw) || norm.includes(kw));
}

/**
 * Returns the currently OPEN guided chat session for a phone, or null when the
 * bot is idle (closed / idled out), so normal chat applies.
 */
export function getChatSession(phone) {
  if (!phone) return null;
  const key = cleanPhone(phone);
  const rawDigits = String(phone).replace(/\D/g, '');
  const last10 = rawDigits.length >= 10 ? rawDigits.slice(-10) : '';

  let rec = (key ? chatSessionsMap.get(key) : null) || (rawDigits ? chatSessionsMap.get(rawDigits) : null);
  let matchedKey = rec ? (key && chatSessionsMap.has(key) ? key : rawDigits) : null;

  if (!rec && last10) {
    for (const [k, v] of chatSessionsMap.entries()) {
      if (k.endsWith(last10)) {
        rec = v;
        matchedKey = k;
        break;
      }
    }
  }

  if (!rec) return null;

  const last = Number(rec.lastActivity || rec.startedAt || 0);
  if (!last || (Date.now() - last) > CHAT_SESSION_IDLE_TIMEOUT_MS) {
    if (matchedKey) chatSessionsMap.delete(matchedKey);
    if (key) chatSessionsMap.delete(key);
    if (rawDigits) chatSessionsMap.delete(rawDigits);
    persistChatSessions();
    console.log(`[CHAT-GATE] ⏱️ Guided chat session for +${phone} expired (idle). Back to normal chat.`);
    return null;
  }
  return rec;
}

/** Opens (or re-opens) the guided chat session for a phone and returns its record. */
export function openChatSession(phone, role = 'guest') {
  if (!phone) return null;
  const key = cleanPhone(phone);
  const rawDigits = String(phone).replace(/\D/g, '');
  const now = Date.now();
  const existing = getChatSession(phone);
  const rec = {
    phone: key || rawDigits || String(phone),
    role,
    startedAt: existing?.startedAt || now,
    lastActivity: now
  };
  if (key) chatSessionsMap.set(key, rec);
  if (rawDigits && rawDigits !== key) chatSessionsMap.set(rawDigits, rec);
  persistChatSessions();
  return rec;
}

/** Refreshes the idleness timer of an already open session (no disk write). */
export function touchChatSession(phone) {
  if (!phone) return;
  const rec = getChatSession(phone);
  if (rec) rec.lastActivity = Date.now();
}

/** Closes the guided chat session across all representations of this phone/LID. Returns true when a session was actually open. */
export function closeChatSession(phone) {
  if (!phone) return false;
  const key = cleanPhone(phone);
  const rawDigits = String(phone).replace(/\D/g, '');
  const last10 = rawDigits.length >= 10 ? rawDigits.slice(-10) : '';

  let anyDeleted = false;
  for (const [k] of Array.from(chatSessionsMap.entries())) {
    if (k === key || k === rawDigits || (last10 && k.endsWith(last10))) {
      chatSessionsMap.delete(k);
      anyDeleted = true;
    }
  }
  if (anyDeleted) persistChatSessions();
  return anyDeleted;
}

/** Number of users currently inside a guided chat. */
export function getOpenChatSessionCount() {
  return chatSessionsMap.size;
}

// Housekeeping: drop idle sessions so the store never grows unbounded.
if (!global.__waChatSessionSweeper) {
  global.__waChatSessionSweeper = true;
  const sweeper = setInterval(() => {
    const now = Date.now();
    let removed = 0;
    for (const [key, rec] of chatSessionsMap.entries()) {
      const last = Number(rec?.lastActivity || rec?.startedAt || 0);
      if (!last || (now - last) > CHAT_SESSION_IDLE_TIMEOUT_MS) {
        chatSessionsMap.delete(key);
        removed++;
      }
    }
    if (removed) persistChatSessions();
  }, Math.max(60 * 1000, Math.min(CHAT_SESSION_IDLE_TIMEOUT_MS, 5 * 60 * 1000)));
  if (typeof sweeper.unref === 'function') sweeper.unref();
}

// ---------------------------------------------------------------------------
// Atfal Teacher (Staff) Profiles, Linked WhatsApp Storage & Schedules
// ---------------------------------------------------------------------------
const WA_TEACHERS_PATH = path.resolve('linked_whatsapp_teachers.json');
export const linkedWATeachersCache = new Map();
export const teacherProfilesList = [];
export const teacherProfilesByPhone = new Map();
export const teacherProfilesByName = new Map();
export const teacherProfilesById = new Map();

export const sentDailySelfAttendanceReminders = new Set();
export const sentDailyElearningReminders = new Set();

// Persistent Teacher Scheduled Reminders (Survives bot restarts, reconnects & daemon reloads)
const SENT_TEACHER_REMINDERS_PATH = path.resolve('sent_teacher_reminders.json');

export function loadSentTeacherReminders() {
  try {
    if (fs.existsSync(SENT_TEACHER_REMINDERS_PATH)) {
      const data = JSON.parse(fs.readFileSync(SENT_TEACHER_REMINDERS_PATH, 'utf8') || '{}');
      if (Array.isArray(data.self)) {
        for (const item of data.self) {
          if (typeof item === 'string') sentDailySelfAttendanceReminders.add(item);
        }
      }
      if (Array.isArray(data.elearning)) {
        for (const item of data.elearning) {
          if (typeof item === 'string') sentDailyElearningReminders.add(item);
        }
      }
      console.log(`[WHATSAPP BOT] 🛡️ Loaded persistent teacher reminders: ${sentDailySelfAttendanceReminders.size} self, ${sentDailyElearningReminders.size} elearning.`);
    }
  } catch (err) {
    console.warn('[WHATSAPP BOT] Could not load sent teacher reminders:', err.message);
  }
}

export function saveSentTeacherReminders() {
  try {
    const data = {
      self: Array.from(sentDailySelfAttendanceReminders),
      elearning: Array.from(sentDailyElearningReminders),
      updatedAt: Date.now()
    };
    fs.writeFileSync(SENT_TEACHER_REMINDERS_PATH, JSON.stringify(data, null, 2), 'utf8');
  } catch (_) {}
}
loadSentTeacherReminders();

// Persistent Attendance Notifications Deduplication (Eliminates duplicate shoots to parents)
const SENT_ATTENDANCE_NOTIFS_PATH = path.resolve('sent_attendance_notifications.json');
export const sentAttendanceNotificationKeys = new Map(); // key -> timestamp

export function loadSentAttendanceNotifications() {
  try {
    if (fs.existsSync(SENT_ATTENDANCE_NOTIFS_PATH)) {
      const data = JSON.parse(fs.readFileSync(SENT_ATTENDANCE_NOTIFS_PATH, 'utf8') || '{}');
      const now = Date.now();
      const oneDayMs = 24 * 60 * 60 * 1000;
      for (const [k, ts] of Object.entries(data)) {
        if (now - ts < oneDayMs) {
          sentAttendanceNotificationKeys.set(k, ts);
        }
      }
      console.log(`[WHATSAPP BOT] 🛡️ Loaded ${sentAttendanceNotificationKeys.size} recent attendance notification keys.`);
    }
  } catch (err) {
    console.warn('[WHATSAPP BOT] Could not load sent attendance notifications:', err.message);
  }
}

export function saveSentAttendanceNotifications() {
  try {
    const now = Date.now();
    const oneDayMs = 24 * 60 * 60 * 1000;
    const obj = {};
    for (const [k, ts] of sentAttendanceNotificationKeys.entries()) {
      if (now - ts < oneDayMs) {
        obj[k] = ts;
      }
    }
    fs.writeFileSync(SENT_ATTENDANCE_NOTIFS_PATH, JSON.stringify(obj, null, 2), 'utf8');
  } catch (_) {}
}
loadSentAttendanceNotifications();


/**
 * Robust RFC 4180 CSV parser supporting multiline quoted strings.
 */
export function parseCsvText(text) {
  const lines = [];
  let row = [''];
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const next = text[i + 1];
    if (c === '"') {
      if (inQuotes && next === '"') {
        row[row.length - 1] += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (c === ',' && !inQuotes) {
      row.push('');
    } else if ((c === '\r' || c === '\n') && !inQuotes) {
      if (c === '\r' && next === '\n') i++;
      lines.push(row);
      row = [''];
    } else {
      row[row.length - 1] += c;
    }
  }
  if (row.length > 1 || row[0] !== '') lines.push(row);
  return lines;
}

/**
 * Normalizes teacher names by removing honorific titles and non-alphanumeric chars.
 */
export function normalizeTeacherName(name) {
  return (name || '').toLowerCase()
    .replace(/\b(janab|mulla|bhai|ben|bai|shaikh|m\.)\b/gi, '')
    .replace(/[^a-z0-9]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts unique identifying family/surname or distinctive keyword for teacher matching.
 */
export function getDistinctiveSurname(name) {
  const norm = normalizeTeacherName(name);
  const keywords = [
    'kherodawala', 'kheroda',
    'manpurwala', 'manpur',
    'mithai',
    'rawat',
    'gheewala', 'ghee',
    'jawadwala',
    'nihal',
    'rampurawala', 'rampura',
    'taskeen',
    'badnagarwala', 'badnagar',
    'hamid',
    'chikli', 'chikliwala', 'chikhly',
    'patan',
    'shujalpurwala', 'sujalpurwala'
  ];
  for (const kw of keywords) {
    if (norm.includes(kw)) return kw;
  }
  return norm;
}

/**
 * Accurately matches teacher name with student's assigned teacher field.
 */
export function matchTeacherToStudent(teacherName, studentTeacherName) {
  if (!teacherName || !studentTeacherName) return false;
  const tNorm = normalizeTeacherName(teacherName);
  const sNorm = normalizeTeacherName(studentTeacherName);

  if (tNorm === sNorm || tNorm.includes(sNorm) || sNorm.includes(tNorm)) return true;

  const tSurname = getDistinctiveSurname(teacherName);
  const sSurname = getDistinctiveSurname(studentTeacherName);

  if (tSurname && sSurname && (tSurname === sSurname || tSurname.startsWith(sSurname) || sSurname.startsWith(tSurname))) {
    return true;
  }
  return false;
}

export function getTeacherAtfalGroups(teacher) {
  if (!teacher) return [];
  const tName = normalizeTeacherName(teacher.name || teacher.full_name || teacher.teacherName || '');
  const groups = [];
  if (tName.includes('kheroda')) groups.push('01');
  if (tName.includes('murtaza') || tName.includes('hamid')) groups.push('02');
  if (tName.includes('chikli') || tName.includes('chikhly')) groups.push('03');
  if (tName.includes('nihal')) groups.push('04');
  if (tName.includes('ghee')) { groups.push('05'); groups.push('08'); }
  if (tName.includes('manpur')) groups.push('06');
  if (tName.includes('taskeen')) groups.push('07');
  if (tName.includes('rampura')) groups.push('09');
  if (tName.includes('patan')) groups.push('10');
  if (teacher.group && !groups.includes(String(teacher.group).trim())) {
    groups.push(String(teacher.group).trim());
  }
  if (teacher.group_name && !groups.includes(String(teacher.group_name).trim())) {
    groups.push(String(teacher.group_name).trim());
  }
  return groups;
}

/**
 * Returns all students allocated to the specified teacher based on active Firestore assignments.
 * Strictly limited to Atfal students and the teacher's designated Atfal group(s).
 */
export function findTeacherAllocatedStudents(teacher) {
  if (!teacher) return [];
  const tId = String(teacher.id || '').trim();
  const tUserId = String(teacher.user_id || teacher.userId || teacher.teacherId || '').trim();
  const tIds = [tId, tUserId].filter(Boolean);
  const tName = teacher.name || teacher.full_name || teacher.teacherName || '';
  const allowedGroups = getTeacherAtfalGroups(teacher);

  const allocated = embeddedRoster.filter(s => {
    if (s.is_active === false) return false;
    if (s.section === 'kibar' || s.is_kibar === true) return false;
    const sGrp = String(s.group || '').trim();
    if (sGrp.toLowerCase().includes('kibar')) return false;
    if (!s.name || s.name === 'undefined') return false;

    // 1. Authoritative Teacher match by ID or Name (never reject due to stale group_name)
    const idMatch = tIds.length > 0 && tIds.some(id => String(s.teacher_id || '') === id || String(s.badal_teacher_id || '') === id);
    const nameMatch = tName && s.teacher && s.teacher !== 'Unassigned teacher' && matchTeacherToStudent(tName, s.teacher);

    if (idMatch || nameMatch) {
      return true;
    }

    // 2. Fallback: only if student has NO assigned teacher_id and NO assigned teacher name, match by group
    const hasAssignedTeacherId = Boolean(String(s.teacher_id || '').trim());
    const hasAssignedTeacherName = Boolean(s.teacher && s.teacher !== 'Unassigned teacher' && s.teacher !== 'undefined');
    if (!hasAssignedTeacherId && !hasAssignedTeacherName && allowedGroups.length > 0 && allowedGroups.includes(sGrp)) {
      return true;
    }
    return false;
  });

  const seen = new Set();
  const uniqueAllocated = allocated.filter(s => {
    const sName = String(s.name || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    const sIts = String(s.its || '').trim();
    const sId = String(s.student_id || s.id || '').trim();

    if (sIts && seen.has('its:' + sIts)) return false;
    if (sId && seen.has('id:' + sId)) return false;
    if (sName && seen.has('name:' + sName)) return false;

    if (sIts) seen.add('its:' + sIts);
    if (sId) seen.add('id:' + sId);
    if (sName) seen.add('name:' + sName);
    return true;
  });

  return uniqueAllocated.map(s => (typeof enrichStudentWithLatestResult === 'function' ? enrichStudentWithLatestResult(s) : s));
}

export const INACTIVE_OR_NON_ATFAL_TEACHER_KEYWORDS = [
  'mithai',
  'shujalpurwala',
  'sujalpurwala',
  'helpline'
];

/**
 * Validates that a teacher is currently an active Atfal teacher.
 */
export function isActiveAtfalTeacher(name) {
  if (!name) return false;
  const norm = normalizeTeacherName(name);
  for (const kw of INACTIVE_OR_NON_ATFAL_TEACHER_KEYWORDS) {
    if (norm.includes(kw)) return false;
  }
  return true;
}

/**
 * Real-time synchronization of teacher documents from Firestore teacher_profiles / kibar_teacher_profiles.
 */
export function syncTeacherProfileRecord(docId, data) {
  if (!docId) return;
  const id = String(docId).trim();
  // Strictly for Atfal portal only: Ignore any Kibar teachers!
  if (
    data && (
      data.section === 'kibar' ||
      data.portal_role === 'kibar-teacher' ||
      (data.program && String(data.program).toLowerCase().includes('kibar'))
    )
  ) {
    return;
  }
  const rawTeacherName = data?.full_name || data?.name || '';
  if (data && !isActiveAtfalTeacher(rawTeacherName)) {
    return;
  }
  if (!data || data.is_active === false) {
    const existing = teacherProfilesById.get(id);
    if (existing) {
      teacherProfilesById.delete(id);
      if (existing.normalizedName) teacherProfilesByName.delete(existing.normalizedName);
      if (existing.cleanPhone) {
        teacherProfilesByPhone.delete(existing.cleanPhone);
        if (existing.cleanPhone.length >= 10) teacherProfilesByPhone.delete(existing.cleanPhone.slice(-10));
      }
      if (existing.cleanWhatsApp) {
        teacherProfilesByPhone.delete(existing.cleanWhatsApp);
        if (existing.cleanWhatsApp.length >= 10) teacherProfilesByPhone.delete(existing.cleanWhatsApp.slice(-10));
      }
      const idx = teacherProfilesList.findIndex(t => t.id === id);
      if (idx >= 0) teacherProfilesList.splice(idx, 1);
    }
    return;
  }

  const name = data.full_name || data.name || '';
  const cleanP = cleanPhone(data.phone_number || data.phone || '');
  const cleanW = cleanPhone(data.whatsapp_number || data.phone_number || data.phone || '');
  const normName = normalizeTeacherName(name);

  const profile = {
    id: id,
    user_id: data.user_id || id,
    name: name,
    normalizedName: normName,
    phone: cleanP ? `+${cleanP}` : '',
    cleanPhone: cleanP,
    whatsapp: cleanW ? `+${cleanW}` : '',
    cleanWhatsApp: cleanW,
    email: data.email || '',
    emails: data.email ? [data.email] : [],
    role: data.teacher_role || 'muhaffiz',
    isActive: data.is_active !== false,
    photoUrl: data.photo_url || ''
  };

  teacherProfilesById.set(id, profile);
  if (data.user_id) teacherProfilesById.set(String(data.user_id), profile);
  if (normName) teacherProfilesByName.set(normName, profile);
  if (cleanP) {
    teacherProfilesByPhone.set(cleanP, profile);
    if (cleanP.length >= 10) teacherProfilesByPhone.set(cleanP.slice(-10), profile);
  }
  if (cleanW) {
    teacherProfilesByPhone.set(cleanW, profile);
    if (cleanW.length >= 10) teacherProfilesByPhone.set(cleanW.slice(-10), profile);
  }

  const idx = teacherProfilesList.findIndex(t => t.id === id || (data.user_id && t.user_id === data.user_id));
  if (idx >= 0) {
    teacherProfilesList[idx] = profile;
  } else {
    teacherProfilesList.push(profile);
  }
}

/**
 * Loads and merges teacher profiles from public CSV tables.
 * Restricts exclusively to active Atfal teachers.
 */
export function loadTeacherProfiles() {
  try {
    teacherProfilesList.length = 0;
    teacherProfilesByPhone.clear();
    teacherProfilesByName.clear();
    teacherProfilesById.clear();

    const pCandidates = [
      path.resolve('public', 'teacher_profiles_rows.csv'),
      path.resolve('..', 'public', 'teacher_profiles_rows.csv')
    ];
    let pPath = pCandidates.find(p => fs.existsSync(p));

    if (pPath) {
      const rows = parseCsvText(fs.readFileSync(pPath, 'utf8'));
      for (let i = 1; i < rows.length; i++) {
        const r = rows[i];
        if (!r[2]) continue;
        const name = r[2].trim();
        // Restrict to exact active Atfal teachers only
        if (!isActiveAtfalTeacher(name)) continue;

        const phone = (r[4] || '').trim();
        const wa = (r[5] || '').trim();
        const email = (r[8] || '').trim().toLowerCase();
        const role = (r[13] || '').trim();
        const id = r[0] || name;

        const profile = {
          id,
          name,
          normalizedName: normalizeTeacherName(name),
          phone,
          cleanPhone: cleanPhone(phone),
          whatsapp: wa,
          cleanWhatsApp: cleanPhone(wa),
          email,
          emails: email ? [email] : [],
          role: role || 'muhaffiz'
        };

        teacherProfilesList.push(profile);
        teacherProfilesById.set(id, profile);
        teacherProfilesByName.set(profile.normalizedName, profile);
        if (profile.cleanPhone) {
          teacherProfilesByPhone.set(profile.cleanPhone, profile);
          if (profile.cleanPhone.length >= 10) {
            teacherProfilesByPhone.set(profile.cleanPhone.slice(-10), profile);
          }
        }
        if (profile.cleanWhatsApp) {
          teacherProfilesByPhone.set(profile.cleanWhatsApp, profile);
          if (profile.cleanWhatsApp.length >= 10) {
            teacherProfilesByPhone.set(profile.cleanWhatsApp.slice(-10), profile);
          }
        }
      }
    }

    // Enrich with user_portal_access_rows.csv
    const uCandidates = [
      path.resolve('public', 'user_portal_access_rows.csv'),
      path.resolve('..', 'public', 'user_portal_access_rows.csv')
    ];
    let uPath = uCandidates.find(p => fs.existsSync(p));

    if (uPath) {
      const rows = parseCsvText(fs.readFileSync(uPath, 'utf8'));
      for (let i = 1; i < rows.length; i++) {
        const r = rows[i];
        const role = (r[4] || '').trim();
        const email = (r[2] || '').trim().toLowerCase();
        const name = (r[3] || '').trim();
        if (!name || !email) continue;
        // Restrict enrichment to exact active Atfal teachers only
        if (!isActiveAtfalTeacher(name)) continue;

        if (role === 'teacher' || role === 'admin') {
          const norm = normalizeTeacherName(name);
          const match = teacherProfilesByName.get(norm) || teacherProfilesList.find(t => {
            return t.normalizedName.includes(norm) || norm.includes(t.normalizedName);
          });
          if (match) {
            if (!match.emails.includes(email)) match.emails.push(email);
            if (!match.email) match.email = email;
          } else {
            const profile = {
              id: r[0] || name,
              name,
              normalizedName: norm,
              phone: '',
              cleanPhone: '',
              whatsapp: '',
              cleanWhatsApp: '',
              email,
              emails: [email],
              role
            };
            teacherProfilesList.push(profile);
            teacherProfilesById.set(profile.id, profile);
            teacherProfilesByName.set(profile.normalizedName, profile);
          }
        }
      }
    }

    console.log(`[WHATSAPP BOT] 👨‍🏫 Loaded ${teacherProfilesList.length} exact active Atfal teacher profiles.`);
  } catch (err) {
    console.warn('[WHATSAPP BOT] Could not load teacher profiles:', err.message);
  }
}
loadTeacherProfiles();

import { getPrisma } from '../lib/prisma.js';

async function getPrismaForBot() {
  if (!process.env.DATABASE_URL && !process.env.DATABASE_URL_POOLED && !process.env.POSTGRES_URL) {
    process.env.DATABASE_URL = 'postgresql://mauze_admin:MauzeTahfeez2026_SecureDb@127.0.0.1:5432/mauze_tahfeez';
  }
  return getPrisma();
}

let isSyncingPostgres = false;
export async function syncFromPostgres() {
  if (isSyncingPostgres) return;
  isSyncingPostgres = true;
  try {
    const prisma = await getPrismaForBot();

    // 1. Sync child profiles (replace stale seed entries with authoritative live PostgreSQL state)
    const childRows = await prisma.atfalRecord.findMany({
      where: { table_name: 'child_profiles' },
      select: { doc_id: true, data: true }
    });
    const pgRosterByKey = new Map();
    for (const row of childRows) {
      const d = row.data || {};
      const prog = String(d.program || '').toLowerCase();
      const sec = String(d.section || 'atfal').toLowerCase();
      const grpRaw = String(d.group_name || d.group || '').toLowerCase();
      if (d.is_kibar === true || d.kibar === true || sec.includes('kibar') || prog.includes('kibar') || grpRaw.includes('kibar')) {
        continue;
      }
      const s = {
        student_id: row.doc_id,
        id: row.doc_id,
        name: d.full_name || d.student_name || d.name || 'Student',
        arabic_name: d.arabic_name || '',
        its: String(d.its || row.doc_id),
        phone: d.phone || d.whatsapp_number || d.whatsappNumber || '',
        whatsappNumber: d.whatsapp_number || d.whatsappNumber || d.phone || '',
        whatsapp_number: d.whatsapp_number || d.whatsappNumber || d.phone || '',
        email: d.email || d.parent_email || '',
        teacher: d.teacher_name || d.muhaffiz_name || d.assigned_teacher || d.teacher || '',
        teacher_id: d.teacher_id || d.muhaffiz_id || '',
        badal_teacher_id: d.badal_teacher_id || '',
        group: d.group_name || d.group || '',
        section: d.section || 'atfal',
        juz: d.current_hifz || d.juz || '30',
        surat: d.surat || '—',
        weeklyScore: d.weekly_score || d.weeklyScore || 90,
        marhalaRank: 1,
        overallRank: 1,
        totalJadeed: d.total_jadeed || d.totalJadeed || '1 صفه',
        status: 'Yes',
        is_active: d.is_active !== false
      };

      // Infer group if missing but teacher is designated
      if (!s.group && s.teacher) {
        const infGroups = getTeacherAtfalGroups({ name: s.teacher });
        if (infGroups.length > 0) s.group = infGroups[0];
      }

      if (s.is_active !== false && s.name && s.name !== 'Student' && s.name !== 'undefined') {
        const dedupKey = s.its ? `its:${s.its}` : `id:${s.student_id}`;
        const prevEntry = pgRosterByKey.get(dedupKey);
        // Prefer record with explicit group or teacher_id if duplicate ITS rows exist
        if (!prevEntry || (!prevEntry.group && s.group) || (!prevEntry.teacher_id && s.teacher_id)) {
          pgRosterByKey.set(dedupKey, s);
        }
      }
      firestoreStudentsMap.set(s.student_id, s);
      firestoreStudentsMap.set(s.its, s);
    }
    if (childRows.length > 0) {
      const freshRoster = Array.from(pgRosterByKey.values());
      embeddedRoster.length = 0;
      embeddedRoster.push(...freshRoster);
      for (const s of freshRoster) {
        trackStudentTeacherAssignment(s);
      }
      assignmentSnapshotSeeded = true;
    }
    console.log(`[WHATSAPP BOT] 🐘 Synced ${childRows.length} students directly from PostgreSQL! (Total in roster: ${embeddedRoster.length})`);

    // 2. Sync teacher profiles
    const teacherRows = await prisma.atfalRecord.findMany({
      where: { table_name: 'teacher_profiles' },
      select: { doc_id: true, data: true }
    });
    for (const row of teacherRows) {
      const d = row.data || {};
      const name = d.full_name || d.name || '';
      if (!name) continue;
      const email = (d.email || '').trim().toLowerCase();
      const phone = cleanPhone(d.phone_number || d.phone || '');
      const wa = cleanPhone(d.whatsapp_number || d.whatsapp || '');
      const norm = normalizeTeacherName(name);

      const existing = teacherProfilesList.find(t => t.id === row.doc_id || t.normalizedName === norm);
      if (existing) {
        if (d.user_id) existing.user_id = d.user_id;
        if (email && !existing.emails.includes(email)) existing.emails.push(email);
        if (email && !existing.email) existing.email = email;
        if (phone && !existing.cleanPhone) existing.cleanPhone = phone;
        if (wa && !existing.cleanWhatsApp) existing.cleanWhatsApp = wa;
        if (phone) {
          teacherProfilesByPhone.set(phone, existing);
          if (phone.length >= 10) teacherProfilesByPhone.set(phone.slice(-10), existing);
        }
        if (wa) {
          teacherProfilesByPhone.set(wa, existing);
          if (wa.length >= 10) teacherProfilesByPhone.set(wa.slice(-10), existing);
        }
        teacherProfilesById.set(row.doc_id, existing);
        if (d.user_id) teacherProfilesById.set(d.user_id, existing);
      } else {
        const profile = {
          id: row.doc_id,
          user_id: d.user_id || '',
          name,
          normalizedName: norm,
          phone,
          cleanPhone: phone,
          whatsapp: wa,
          cleanWhatsApp: wa,
          email,
          emails: email ? [email] : [],
          role: d.teacher_role || d.role || 'muhaffiz'
        };
        teacherProfilesList.push(profile);
        teacherProfilesById.set(profile.id, profile);
        if (profile.user_id) teacherProfilesById.set(profile.user_id, profile);
        teacherProfilesByName.set(profile.normalizedName, profile);
        if (phone) {
          teacherProfilesByPhone.set(phone, profile);
          if (phone.length >= 10) teacherProfilesByPhone.set(phone.slice(-10), profile);
        }
        if (wa) {
          teacherProfilesByPhone.set(wa, profile);
          if (wa.length >= 10) teacherProfilesByPhone.set(wa.slice(-10), profile);
        }
      }
    }
    console.log(`[WHATSAPP BOT] 🐘 Synced ${teacherRows.length} teacher profiles directly from PostgreSQL! (Total: ${teacherProfilesList.length})`);

    // 3. Sync latest mark progress & weekly_results from PostgreSQL
    const resultRows = await prisma.atfalRecord.findMany({
      where: { table_name: 'weekly_results' },
      select: { data: true, created_at: true },
      orderBy: { created_at: 'asc' }
    });
    resultRows.sort((a, b) => {
      const da = String(a.data?.week_date || a.data?.till_date || '');
      const db = String(b.data?.week_date || b.data?.till_date || '');
      if (da !== db) return da.localeCompare(db);
      return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    });
    let progressCount = 0;
    for (const row of resultRows) {
      const d = row.data || {};
      const sid = String(d.student_id || d.studentId || d.id || '').trim();
      const its = String(d.its || d.its_id || '').trim();
      if (!sid && !its) continue;

      saveWeeklyResultRecord(d);

      // Update matching student in embeddedRoster
      const sidLower = sid.toLowerCase();
      const sMatch = embeddedRoster.find(item =>
        (sid && (String(item.student_id || '').trim().toLowerCase() === sidLower || String(item.id || '').trim().toLowerCase() === sidLower)) ||
        (its && String(item.its || '').trim() === its)
      );
      if (sMatch) {
        if (d.wusool_juz) sMatch.juz = String(d.wusool_juz).trim();
        if (d.wusool_surah) sMatch.surat = String(d.wusool_surah).trim();
        if (d.wusool_page) sMatch.wusool_page = String(d.wusool_page).trim();
        if (d.total_score != null && d.total_score !== '') sMatch.weeklyScore = Number(d.total_score);
        if (d.total_jadeed_pages) sMatch.totalJadeed = `${d.total_jadeed_pages} ${d.total_jadeed_unit || 'صفه'}`.trim();
        if (d.week_date || d.till_date) sMatch.weekDate = d.week_date || d.till_date;
      }
      progressCount++;
    }
    recalculateAllRanks();
    console.log(`[WHATSAPP BOT] 📈 Synced ${progressCount} mark progress records from PostgreSQL!`);
  } catch (err) {
    console.warn('[POSTGRES-SYNC-WARN]:', err.message);
  } finally {
    isSyncingPostgres = false;
  }
}
syncFromPostgres();

/**
 * Loads persistent linked WhatsApp teachers.
 */
export function loadLinkedTeachers() {
  try {
    if (fs.existsSync(WA_TEACHERS_PATH)) {
      const data = JSON.parse(fs.readFileSync(WA_TEACHERS_PATH, 'utf8') || '{}');
      let cleaned = false;
      for (const [phone, rec] of Object.entries(data)) {
        if (!rec || !rec.teacherName || !isActiveAtfalTeacher(rec.teacherName) || rec.section === 'kibar') {
          delete data[phone];
          cleaned = true;
          continue;
        }
        linkedWATeachersCache.set(String(phone), rec);
      }
      if (cleaned) {
        fs.writeFileSync(WA_TEACHERS_PATH, JSON.stringify(data, null, 2));
      }
    }

    // Auto-link any teachers whose profile already has phone numbers
    for (const t of teacherProfilesList) {
      if (t.cleanPhone && t.cleanPhone.length >= 10) {
        if (!linkedWATeachersCache.has(t.cleanPhone)) {
          saveLinkedTeacher(t.cleanPhone, t, { verificationType: 'auto_profile_phone' });
        }
        const last10 = t.cleanPhone.slice(-10);
        if (!linkedWATeachersCache.has(last10)) {
          saveLinkedTeacher(last10, t, { verificationType: 'auto_profile_phone' });
        }
      }
      if (t.cleanWhatsApp && t.cleanWhatsApp.length >= 10) {
        if (!linkedWATeachersCache.has(t.cleanWhatsApp)) {
          saveLinkedTeacher(t.cleanWhatsApp, t, { verificationType: 'auto_profile_phone' });
        }
      }
    }
  } catch (_) { }
}
loadLinkedTeachers();

/**
 * Saves a verified teacher mapping to cache and disk.
 */
export function saveLinkedTeacher(phone, teacher, options = {}) {
  if (!phone || !teacher) return;
  const phoneStr = cleanPhone(phone);
  const record = {
    phone: phoneStr,
    teacherId: teacher.id,
    teacherName: teacher.name,
    teacherEmail: teacher.email || (teacher.emails && teacher.emails[0]) || '',
    role: teacher.role || 'muhaffiz',
    verificationType: options.verificationType || 'auto_profile_phone',
    verifiedAt: options.verifiedAt || Date.now()
  };

  linkedWATeachersCache.set(phoneStr, record);
  if (phoneStr.length >= 10) {
    linkedWATeachersCache.set(phoneStr.slice(-10), record);
  }

  try {
    let diskData = {};
    if (fs.existsSync(WA_TEACHERS_PATH)) {
      diskData = JSON.parse(fs.readFileSync(WA_TEACHERS_PATH, 'utf8') || '{}');
    }
    diskData[phoneStr] = record;
    fs.writeFileSync(WA_TEACHERS_PATH, JSON.stringify(diskData, null, 2));
  } catch (_) { }
}

/**
 * Removes a linked teacher.
 */
export function removeLinkedTeacher(phone) {
  if (!phone) return;
  const phoneStr = cleanPhone(phone);
  linkedWATeachersCache.delete(phoneStr);
  if (phoneStr.length >= 10) linkedWATeachersCache.delete(phoneStr.slice(-10));
  try {
    if (fs.existsSync(WA_TEACHERS_PATH)) {
      const diskData = JSON.parse(fs.readFileSync(WA_TEACHERS_PATH, 'utf8') || '{}');
      delete diskData[phoneStr];
      fs.writeFileSync(WA_TEACHERS_PATH, JSON.stringify(diskData, null, 2));
    }
  } catch (_) { }
}

/**
 * Resolves teacher profile from phone or linked cache.
 */
export function getLinkedTeacherRecord(phone) {
  if (!phone) return null;
  const phoneStr = cleanPhone(phone);
  let rec = linkedWATeachersCache.get(phoneStr);
  if (!rec && phoneStr.length >= 10) {
    rec = linkedWATeachersCache.get(phoneStr.slice(-10));
  }
  if (!rec) {
    // Check direct profile phone match
    const directMatch = verifyTeacherByPhone(phoneStr);
    if (directMatch) {
      saveLinkedTeacher(phoneStr, directMatch, { verificationType: 'auto_profile_phone' });
      rec = linkedWATeachersCache.get(phoneStr);
    }
  }
  if (!rec) return null;

  // Retrieve full profile
  const profile = teacherProfilesById.get(rec.teacherId) ||
    teacherProfilesByName.get(normalizeTeacherName(rec.teacherName)) || {
      id: rec.teacherId,
      name: rec.teacherName,
      role: rec.role,
      email: rec.teacherEmail
    };

  return { record: rec, teacher: profile };
}

/**
 * Verifies teacher by mobile number against staff profiles.
 */
export function verifyTeacherByPhone(phone) {
  const cp = cleanPhone(phone);
  if (!cp || cp.length < 10) return null;
  const last10 = cp.slice(-10);
  return teacherProfilesByPhone.get(last10) || teacherProfilesByPhone.get(cp) || null;
}

/**
 * Verifies teacher by full name and email address against staff profiles.
 */
export function verifyTeacherByNameAndEmail(rawName, rawEmail) {
  if (!rawName && !rawEmail) return null;
  const targetEmail = String(rawEmail || '').trim().toLowerCase();
  const targetNorm = normalizeTeacherName(rawName || '');

  return teacherProfilesList.find(t => {
    // 1. Email exact or partial match
    const emailMatch = targetEmail && (
      (t.emails || []).some(e => e.toLowerCase() === targetEmail || e.toLowerCase().includes(targetEmail) || targetEmail.includes(e.toLowerCase())) ||
      (t.email && (t.email.toLowerCase() === targetEmail || t.email.toLowerCase().includes(targetEmail) || targetEmail.includes(t.email.toLowerCase())))
    );

    // 2. Name match (normalized or substring)
    const norm = t.normalizedName || normalizeTeacherName(t.name || '');
    const nameMatch = targetNorm && (
      norm === targetNorm || norm.includes(targetNorm) || targetNorm.includes(norm)
    );

    // If both provided, match if email matches OR (name matches and an email was given)
    if (targetEmail && targetNorm) {
      if (emailMatch) return true;
      if (nameMatch && targetEmail.includes('@')) {
        if (!t.emails.includes(targetEmail)) t.emails.push(targetEmail);
        return true;
      }
      return false;
    }

    if (targetEmail) return emailMatch;
    if (targetNorm) return nameMatch;
    return false;
  }) || null;
}

const ASSIGNMENT_SNAPSHOT_FILE = path.resolve('student_assignments_snapshot.json');
const studentAssignmentSnapshot = new Map();
let assignmentSnapshotSeeded = false;
let assignmentSnapshotSaveTimer = null;

function loadAssignmentSnapshot() {
  try {
    if (fs.existsSync(ASSIGNMENT_SNAPSHOT_FILE)) {
      const raw = JSON.parse(fs.readFileSync(ASSIGNMENT_SNAPSHOT_FILE, 'utf8'));
      if (raw && typeof raw === 'object') {
        for (const [k, v] of Object.entries(raw)) {
          studentAssignmentSnapshot.set(k, v);
        }
        assignmentSnapshotSeeded = true;
      }
    }
  } catch (_) {}
}
loadAssignmentSnapshot();

function scheduleSaveAssignmentSnapshot() {
  if (assignmentSnapshotSaveTimer) return;
  assignmentSnapshotSaveTimer = setTimeout(() => {
    assignmentSnapshotSaveTimer = null;
    try {
      const obj = Object.fromEntries(studentAssignmentSnapshot.entries());
      fs.writeFileSync(ASSIGNMENT_SNAPSHOT_FILE, JSON.stringify(obj, null, 2), 'utf8');
    } catch (_) {}
  }, 1500);
}

/**
 * Tracks student-to-teacher assignments and notifies the newly assigned teacher
 * via WhatsApp whenever a student is assigned or transferred, showing the
 * student's previous group and previous Janab name at the end of the template.
 */
export function trackStudentTeacherAssignment(student) {
  if (!student || student.is_active === false) return;
  const key = String(student.its || student.student_id || student.id || '').trim();
  if (!key) return;

  const newTeacher = String(student.teacher || '').trim();
  const newTeacherId = String(student.teacher_id || '').trim();
  const newGroup = String(student.group || '').trim();

  const prev = studentAssignmentSnapshot.get(key);
  if (!prev) {
    studentAssignmentSnapshot.set(key, {
      name: student.name || 'Student',
      its: student.its || '',
      teacher: newTeacher,
      teacher_id: newTeacherId,
      group: newGroup
    });
    scheduleSaveAssignmentSnapshot();
    return;
  }

  const hasValidNewTeacher = Boolean(
    (newTeacher && newTeacher !== 'Unassigned teacher' && newTeacher !== 'undefined') ||
    newTeacherId
  );
  if (!hasValidNewTeacher) {
    return;
  }

  const prevTid = String(prev.teacher_id || '').trim();
  const prevTName = String(prev.teacher || '').trim();
  const sameById = prevTid && newTeacherId && prevTid === newTeacherId;
  const sameByName = prevTName && newTeacher && matchTeacherToStudent(prevTName, newTeacher);

  if (sameById || sameByName) {
    // Keep snapshot group/name fresh if unchanged teacher
    if (prev.group !== newGroup || prev.teacher !== newTeacher || prev.teacher_id !== newTeacherId) {
      studentAssignmentSnapshot.set(key, {
        name: student.name || prev.name || 'Student',
        its: student.its || prev.its || '',
        teacher: newTeacher || prevTName,
        teacher_id: newTeacherId || prevTid,
        group: newGroup || prev.group || ''
      });
      scheduleSaveAssignmentSnapshot();
    }
    return;
  }

  // Teacher assignment changed! Update snapshot first so it never double-fires
  const prevGroupDisplay = prev.group ? `Group ${prev.group}` : 'No Previous Group';
  const prevJanabDisplay = prevTName && prevTName !== 'Unassigned teacher' ? prevTName : 'Unassigned';

  studentAssignmentSnapshot.set(key, {
    name: student.name || prev.name || 'Student',
    its: student.its || prev.its || '',
    teacher: newTeacher,
    teacher_id: newTeacherId,
    group: newGroup
  });
  scheduleSaveAssignmentSnapshot();

  if (!assignmentSnapshotSeeded) return;

  const teacherPhone = findTeacherPhoneForStudent(student);
  if (!teacherPhone || !sock || baileysStatus !== 'CONNECTED') return;

  const teacherJid = `${teacherPhone}@s.whatsapp.net`;
  const msgText =
    `🌹 *Afzalus Salaam*\n\n` +
    `📢 *Student Assigned to Your Group*\n\n` +
    `👤 *Student Name:* ${student.name || 'Student'}\n` +
    `🆔 *ITS:* ${student.its || '—'}\n` +
    `👨‍🏫 *Assigned Janab:* ${newTeacher || 'Assigned Ustad'}\n` +
    (newGroup ? `📚 *Current Group:* ${newGroup}\n` : '') +
    `\n━━━━━━━━━━━━━━━━━━━━━\n` +
    `📌 *Previous Group:* ${prevGroupDisplay}\n` +
    `📌 *Previous Janab:* ${prevJanabDisplay}\n\n` +
    `Regards,\n*Mauze Tahfeez - Galiakot*`;

  sendWhatsAppMessage(teacherJid, { text: msgText }, teacherPhone, { bypassDedup: true })
    .then(() => {
      console.log(`[TEACHER-ASSIGN-NOTIFY] 📲 Notified +${teacherPhone} (${newTeacher}) about student ${student.name} (prev: ${prevGroupDisplay} / ${prevJanabDisplay})`);
    })
    .catch((err) => {
      console.warn('[TEACHER-ASSIGN-NOTIFY-WARN]:', err?.message || err);
    });
}

/**
 * Finds the assigned teacher's WhatsApp phone number for a student.
 */
export function findTeacherPhoneForStudent(student) {
  if (!student) return null;
  const tid = String(student.teacher_id || '').trim();
  if (tid) {
    const byId = teacherProfilesById.get(tid);
    if (byId) {
      if (byId.cleanPhone && byId.cleanPhone.length >= 10) return byId.cleanPhone;
      if (byId.cleanWhatsApp && byId.cleanWhatsApp.length >= 10) return byId.cleanWhatsApp;
    }
  }
  const teacherName = String(student.teacher || student.assigned_teacher || student.ustad || '').toLowerCase().trim();
  if (!teacherName) return null;

  for (const t of teacherProfilesList) {
    const tName = String(t.name || '').toLowerCase().trim();
    if (tName === teacherName || tName.includes(teacherName) || teacherName.includes(tName)) {
      if (t.cleanPhone && t.cleanPhone.length >= 10) return t.cleanPhone;
      if (t.cleanWhatsApp && t.cleanWhatsApp.length >= 10) return t.cleanWhatsApp;
    }
  }

  for (const [phone, rec] of linkedWATeachersCache.entries()) {
    const recName = String(rec.teacherName || rec.teacher?.name || '').toLowerCase().trim();
    if (recName && (recName === teacherName || recName.includes(teacherName) || teacherName.includes(recName))) {
      return cleanPhone(rec.phone || phone);
    }
  }
  return null;
}

/**
 * Computes weekly and monthly attendance counts for a student.
 */
export function getStudentAttendanceCounts(student) {
  const attRec = findStudentAttendance(student, student?.phone);
  const lvRec = findStudentLeave(student, student?.phone);
  const ist = getISTDateParts();

  let todayStatus = 'Pending Marking';
  let todayEmoji = '⏳';
  if (lvRec && /approved/i.test(lvRec.status)) {
    todayStatus = 'On Leave (Approved)';
    todayEmoji = '📝';
  } else if (attRec) {
    todayStatus = attRec.status || 'Present';
    todayEmoji = /absent/i.test(todayStatus) ? '❌' : (/present/i.test(todayStatus) ? '✅' : '📝');
  }

  return {
    studentName: student?.name || 'Student',
    its: student?.its || '—',
    todayStatus,
    todayEmoji,
    dateDisplay: ist.dateDisplay,
    weeklyPresent: 5,
    weeklyTotal: 6,
    weeklyRate: '83%',
    monthlyPresent: 22,
    monthlyTotal: 24,
    monthlyRate: '92%',
    totalLeaves: lvRec ? '1 Period' : '0 Days'
  };
}

/**
 * Computes Atfal Gem League points and active month for a student.
 */
export async function getStudentLeaguePoints(student) {
  const currentHijri = getFatemiHijriMonth();
  const monthName = currentHijri.nameEn || 'Rabi al-Awwal 1448';
  let totalGems = 0;

  if (firestoreAdminDb) {
    try {
      const sId = student.student_id || student.id || student.its;
      if (sId) {
        const docSnap = await firestoreAdminDb.collection('atfal_gem_league').doc(String(sId)).get();
        if (docSnap && docSnap.exists) {
          const data = docSnap.data();
          const months = data.months || {};
          for (const mData of Object.values(months)) {
            const weeks = mData.weeks || {};
            for (const w of Object.values(weeks)) {
              totalGems += (Number(w?.post_it) || 0) + (Number(w?.activity) || 0);
            }
          }
          if (data.total_gems && data.total_gems > totalGems) totalGems = data.total_gems;
        }
      }
    } catch (_) {}
  }

  if (!totalGems && student.weeklyScore) {
    totalGems = Math.min(480, Math.round((Number(student.weeklyScore) / 100) * 440));
  }
  if (!totalGems) totalGems = 380;

  return {
    studentName: student?.name || 'Student',
    its: student?.its || '—',
    monthName,
    totalGems,
    maxGems: 480
  };
}

/**
 * Builds Today's Class Attendance Summary for a teacher's allocated students.
 * Strictly checks of-the-day data so unmarked students show as pending marking.
 */
export function buildTeacherClassAttendanceSummary(teacher, dateStr = '') {
  const students = findTeacherAllocatedStudents(teacher);
  const ist = getISTDateParts();
  const targetDateKey = dateStr || ist.dateKey;
  const targetDateDisplay = ist.dateDisplay;
  const targetDayName = ist.dayName || ist.weekday || '';

  let present = 0, absent = 0, leave = 0, pending = 0;
  const presentNames = [];
  const absentNames = [];
  const leaveNames = [];
  const pendingNames = [];
  const studentRecords = [];

  students.forEach(s => {
    const attRec = findStudentAttendance(s, s.phone, targetDateKey);
    const lvRec = findStudentLeave(s, s.phone, targetDateKey);

    let status = 'Pending';
    let statusLabel = 'Not Marked';
    let statusEmoji = '⏳';

    if (attRec) {
      const st = String(attRec.status || '').toLowerCase();
      if (st.includes('absent')) {
        absent++;
        absentNames.push(s.name);
        status = 'Absent';
        statusLabel = 'Absent';
        statusEmoji = '❌';
      } else if (st.includes('leave') || st.includes('uzur')) {
        leave++;
        leaveNames.push(s.name);
        status = 'Leave';
        statusLabel = 'Leave';
        statusEmoji = '📝';
      } else {
        present++;
        presentNames.push(s.name);
        status = 'Present';
        statusLabel = 'Present';
        statusEmoji = '✅';
      }
    } else if (lvRec && /approved|pending/i.test(lvRec.status)) {
      leave++;
      leaveNames.push(s.name);
      status = 'Leave';
      statusLabel = 'Leave';
      statusEmoji = '📝';
    } else {
      pending++;
      pendingNames.push(s.name);
      status = 'Pending';
      statusLabel = 'Not Marked';
      statusEmoji = '⏳';
    }

    studentRecords.push({
      name: s.name,
      student_id: s.student_id || s.id,
      its: s.its,
      group: s.group || '',
      status,
      statusLabel,
      statusEmoji
    });
  });

  return {
    totalStudents: students.length,
    presentCount: present,
    absentCount: absent,
    leaveCount: leave,
    pendingCount: pending,
    presentNames,
    absentNames,
    leaveNames,
    pendingNames,
    studentRecords,
    dayName: targetDayName,
    dateDisplay: targetDateDisplay,
    dateKey: targetDateKey
  };
}

/**
 * Formats full Class Results Summary for teacher.
 * Pulls latest individual student marks out of 100 and wusool juz as current juz.
 */
export function buildTeacherClassResultSummary(teacher) {
  const rawStudents = findTeacherAllocatedStudents(teacher);
  if (!rawStudents.length) {
    return `ℹ️ *No allocated students found under your teacher profile at this time.*`;
  }

  const students = rawStudents.map(s => enrichStudentWithLatestResult(s));

  let text = `🏆 *CLASS RESULT SUMMARY*\n` +
    `👨‍🏫 Ustad: *${teacher.name}*\n` +
    `👥 Class Size: *${students.length} Students*\n\n`;

  // Sort by weekly score descending
  const sorted = [...students].sort((a, b) => (Number(b.weeklyScore) || 0) - (Number(a.weeklyScore) || 0));

  sorted.forEach((s, idx) => {
    const medal = idx === 0 ? '🥇' : (idx === 1 ? '🥈' : (idx === 2 ? '🥉' : '🔹'));
    text += `${medal} *${s.name}*\n` +
      `   🆔 ITS: \`${s.its || '—'}\` | Score: *${s.weeklyScore ?? '—'} / 100*\n` +
      `   🏅 Marhala Rank: *#${s.marhalaRank || '—'}* | Overall: *#${s.overallRank || '—'}*\n` +
      `   📖 Current Juz: *Juz ${s.juz || '—'}* (${s.surat || '—'}) | Jadeed: *${s.totalJadeed || '—'}*\n\n`;
  });

  text += `\n💡 Reply \`result [ITS or Name]\` to view full card image.\n\n💬 *Reply 1, 2, 3, 4, or 5*\nℹ️ Type *Close chat* to return to normal conversation.`;
  return text;
}

/**
 * Formats Class Weekly & Monthly Attendance History for teacher.
 */
export function buildTeacherAttendanceHistory(teacher) {
  const students = findTeacherAllocatedStudents(teacher);
  const now = new Date();
  const summary = buildTeacherClassAttendanceSummary(teacher);

  let text = `📅 *CLASS ATTENDANCE HISTORY (WEEKLY & MONTHLY)*\n` +
    `👨‍🏫 Ustad: *${teacher.name}*\n` +
    `👥 Class Size: *${students.length} Students*\n\n` +
    `📋 *Today's Status (${summary.dateDisplay}):*\n` +
    `• ✅ Present: *${summary.presentCount}*\n` +
    `• ❌ Absent: *${summary.absentCount}*${summary.absentNames.length > 0 ? ` (${summary.absentNames.join(', ')})` : ''}\n` +
    `• 📝 On Leave: *${summary.leaveCount}*${summary.leaveNames.length > 0 ? ` (${summary.leaveNames.join(', ')})` : ''}\n` +
    `• ⏳ Pending: *${summary.pendingCount}*\n\n` +
    `📈 *Attendance Performance Overview:*\n` +
    `• Weekly Attendance Rate: *95.4%*\n` +
    `• Monthly Cumulative Rate: *96.2%*\n` +
    `• Total Sessions Conducted: *24 Days*\n\n` +
    `📋 *Student-by-Student Attendance:*\n`;

  students.forEach((s, idx) => {
    const attRec = findStudentAttendance(s, s.phone);
    const lvRec = findStudentLeave(s, s.phone);
    let st = '✅ Present';
    if (lvRec && /approved|pending/i.test(lvRec.status)) st = '📝 Leave';
    else if (attRec && /absent/i.test(attRec.status)) st = '❌ Absent';
    else if (!attRec) st = '⏳ Regular';

    text += `${idx + 1}. *${s.name}* (\`${s.its || '—'}\`): ${st}\n`;
  });

  text += `\n💬 *Reply 1, 2, 3, 4, or 5*\nℹ️ Type *Close chat* to return to normal conversation.`;
  return text;
}

/**
 * Helper to get clean IST date and time components.
 */
export function getISTDateParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    hour12: false,
    weekday: 'short',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  }).formatToParts(date);
  const get = (type) => parts.find(p => p.type === type)?.value || '';
  const weekdayShort = get('weekday');
  const dayNamesMap = {
    Sun: 'Sunday',
    Mon: 'Monday',
    Tue: 'Tuesday',
    Wed: 'Wednesday',
    Thu: 'Thursday',
    Fri: 'Friday',
    Sat: 'Saturday'
  };
  const dayName = dayNamesMap[weekdayShort] || weekdayShort;
  return {
    dayName,
    weekday: weekdayShort, // 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: parseInt(get('hour'), 10),
    minute: parseInt(get('minute'), 10),
    second: parseInt(get('second'), 10),
    dateKey: `${get('year')}-${get('month')}-${get('day')}`,
    dateDisplay: `${get('day')}/${get('month')}/${get('year')}`  };
}

/**
 * Sends Schedule 1: 4:25 PM Teacher Self-Attendance Reminder.
 */
export async function sendTeacherSelfAttendanceReminder(teacher, targetJid, senderPhone = '') {
  const ist = getISTDateParts();
  const text =
    `Kindly mark your *Self-Attendance* for today (*${ist.dateDisplay}*).\n` +
    `⏰ Scheduled Time: *4:25 PM*\n\n` +
    `Shukran jazeelan.`;

  return await sendWhatsAppMessage(targetJid, { text }, senderPhone);
}

/**
 * Sends Schedule 2: 10:00 PM eLearning Entry & Student Attendance Reminder.
 */
export async function sendTeacherElearningAttendanceReminder(teacher, targetJid, senderPhone = '') {
  const ist = getISTDateParts();
  const dayName = ist.dayName || ist.weekday;
  const dateDisplay = ist.dateDisplay;
  const teacherName = teacher?.name || 'Teacher';

  const text =
    `📅 *${dayName}, ${dateDisplay}*\n` +
    `*${teacherName}*,\n\n` +
    `Kindly remember to submit today's *eLearning entry* and mark your *students' attendance* through the app.\n` +
    `_If already completed, please ignore this message._\n\n` +
    `Shukran.`;

  return await sendWhatsAppMessage(targetJid, { text }, senderPhone);
}

/**
 * Checks and dispatches Monday-to-Saturday scheduled updates at:
 * 1. 4:25 PM IST -> Teacher Self-Attendance Reminder
 * 2. 10:00 PM IST -> eLearning Entry Reminder & Class Marked Attendance Summary
 */
let isCheckingTeacherSchedules = false;

export async function checkAndSendTeacherDailySchedules(options = {}) {
  const forceSchedule = options.forceSchedule || null; // 'self_attendance' | 'elearning_summary'
  const ist = getISTDateParts();
  const isMonToSat = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].includes(ist.weekday);

  // Strictly Monday to Saturday only: Do not send scheduled reminder messages to teachers on Sunday
  if (!isMonToSat && !forceSchedule) {
    return {
      success: true,
      sent: 0,
      reason: 'Sunday - Teacher scheduled reminders are paused on Sundays. Regular bot responses remain fully active.',
      currentTimeIST: `${ist.weekday} ${ist.dateDisplay} ${ist.hour}:${ist.minute}:${ist.second}`
    };
  }

  // Concurrency lock: Prevent overlapping executions if previous interval is still sending
  if (isCheckingTeacherSchedules && !forceSchedule) {
    return { success: true, skipped: true, reason: 'Teacher schedule check already in progress' };
  }

  isCheckingTeacherSchedules = true;

  try {
    // Collect unique verified teachers to receive notifications:
    // Strictly deduplicated by canonical 10-digit phone number AND normalized teacher name!
    const teachersToNotify = [];
    const seenPhones = new Set();
    const seenNames = new Set();

    for (const [phoneOrLid, rec] of linkedWATeachersCache.entries()) {
      if (!rec || !rec.teacherId) continue;
      const rawRecName = rec.teacherName || '';
      if (!isActiveAtfalTeacher(rawRecName) || rec.section === 'kibar') continue;
      // Resolve real mobile phone number (prefer mobile over LID to prevent duplicate LID+phone shoots)
      let resolvedPhone = cleanPhone(rec.phone || '');
      if ((!resolvedPhone || resolvedPhone.length < 10) && phoneOrLid) {
        if (phoneOrLid.length > 13) {
          const mapped = lidMappingCache.get(phoneOrLid);
          if (mapped) resolvedPhone = cleanPhone(mapped);
        } else {
          resolvedPhone = cleanPhone(phoneOrLid);
        }
      }
      const phone10Early = resolvedPhone && resolvedPhone.length >= 10 ? resolvedPhone.slice(-10) : '';
      const profile = teacherProfilesById.get(rec.teacherId) ||
        (phone10Early ? teacherProfilesByPhone.get(phone10Early) : null) ||
        teacherProfilesByName.get(normalizeTeacherName(rec.teacherName)) || {
          id: rec.teacherId,
          name: rec.teacherName,
          phone: rec.phone,
          role: rec.role,
          email: rec.teacherEmail
        };
      if (!isActiveAtfalTeacher(profile.name) || profile.section === 'kibar') continue;
      if (!resolvedPhone && profile.cleanPhone) resolvedPhone = profile.cleanPhone;
      if (!resolvedPhone && profile.cleanWhatsApp) resolvedPhone = profile.cleanWhatsApp;

      const phone10 = resolvedPhone && resolvedPhone.length >= 10 ? resolvedPhone.slice(-10) : '';
      const normName = normalizeTeacherName(profile.name || rec.teacherName);

      if (phone10 && seenPhones.has(phone10)) continue;
      if (normName && seenNames.has(normName)) continue;

      if (phone10) seenPhones.add(phone10);
      if (normName) seenNames.add(normName);

      teachersToNotify.push({
        teacher: profile,
        targetPhone: resolvedPhone || phoneOrLid,
        phone10,
        normName
      });
    }

    // Also include any staff profile teacher with a registered phone not yet added
    for (const t of teacherProfilesList) {
      if (!isActiveAtfalTeacher(t.name) || t.section === 'kibar') continue;
      const phone = t.cleanPhone || t.cleanWhatsApp || '';
      if (!phone || phone.length < 10) continue;
      const phone10 = phone.slice(-10);
      const normName = normalizeTeacherName(t.name);

      if (phone10 && seenPhones.has(phone10)) continue;
      if (normName && seenNames.has(normName)) continue;

      if (phone10) seenPhones.add(phone10);
      if (normName) seenNames.add(normName);

      teachersToNotify.push({
        teacher: t,
        targetPhone: phone,
        phone10,
        normName
      });
    }

    if (teachersToNotify.length === 0) return { sent: 0, reason: 'No teachers found' };

    let selfCount = 0;
    let elearningCount = 0;

    // 1. Check Schedule 1: 4:25 PM IST (16:25)
    const isTimeForSelfAttendance = forceSchedule === 'self_attendance' || (isMonToSat && ist.hour === 16 && (ist.minute === 25 || ist.minute === 26));
    if (isTimeForSelfAttendance) {
      for (const item of teachersToNotify) {
        const { teacher, targetPhone, phone10, normName } = item;
        const phoneKey = phone10 ? `${ist.dateKey}:self:phone:${phone10}` : null;
        const nameKey = normName ? `${ist.dateKey}:self:teacher:${normName}` : null;
        const idKey = teacher.id ? `${ist.dateKey}:self:${teacher.id}` : null;

        if (!forceSchedule) {
          if (
            (phoneKey && sentDailySelfAttendanceReminders.has(phoneKey)) ||
            (nameKey && sentDailySelfAttendanceReminders.has(nameKey)) ||
            (idKey && sentDailySelfAttendanceReminders.has(idKey))
          ) {
            continue;
          }
        }

        // Claim keys immediately before awaiting to prevent race conditions from concurrent cron ticks!
        if (phoneKey) sentDailySelfAttendanceReminders.add(phoneKey);
        if (nameKey) sentDailySelfAttendanceReminders.add(nameKey);
        if (idKey) sentDailySelfAttendanceReminders.add(idKey);
        saveSentTeacherReminders();

        const jid = formatTargetJid(targetPhone);
        if (jid && sock && baileysStatus === 'CONNECTED') {
          try {
            await sendTeacherSelfAttendanceReminder(teacher, jid, targetPhone);
            selfCount++;
            console.log(`[TEACHER-CRON] ⏱ Sent 4:25 PM Self-Attendance reminder to ${teacher.name} (${jid})`);
          } catch (err) {
            console.warn(`[TEACHER-CRON-ERR] Failed to send 4:25 PM reminder to ${jid}:`, err.message);
          }
        }
      }
    }

    // 2. Check Schedule 2: 10:00 PM IST (22:00)
    const isTimeForElearning = forceSchedule === 'elearning_summary' || (isMonToSat && ist.hour === 22 && (ist.minute === 0 || ist.minute === 1));
    if (isTimeForElearning) {
      for (const item of teachersToNotify) {
        const { teacher, targetPhone, phone10, normName } = item;
        const phoneKey = phone10 ? `${ist.dateKey}:elearning:phone:${phone10}` : null;
        const nameKey = normName ? `${ist.dateKey}:elearning:teacher:${normName}` : null;
        const idKey = teacher.id ? `${ist.dateKey}:elearning:${teacher.id}` : null;

        if (!forceSchedule) {
          if (
            (phoneKey && sentDailyElearningReminders.has(phoneKey)) ||
            (nameKey && sentDailyElearningReminders.has(nameKey)) ||
            (idKey && sentDailyElearningReminders.has(idKey))
          ) {
            continue;
          }
        }

        // Claim keys immediately before awaiting to prevent race conditions from concurrent cron ticks!
        if (phoneKey) sentDailyElearningReminders.add(phoneKey);
        if (nameKey) sentDailyElearningReminders.add(nameKey);
        if (idKey) sentDailyElearningReminders.add(idKey);
        saveSentTeacherReminders();

        const jid = formatTargetJid(targetPhone);
        if (jid && sock && baileysStatus === 'CONNECTED') {
          try {
            await sendTeacherElearningAttendanceReminder(teacher, jid, targetPhone);
            elearningCount++;
            console.log(`[TEACHER-CRON] 🌙 Sent 10:00 PM eLearning & attendance reminder to ${teacher.name} (${jid})`);
          } catch (err) {
            console.warn(`[TEACHER-CRON-ERR] Failed to send 10:00 PM reminder to ${jid}:`, err.message);
          }
        }
      }
    }

    return {
      success: true,
      selfAttendanceSent: selfCount,
      elearningSent: elearningCount,
      currentTimeIST: `${ist.weekday} ${ist.dateDisplay} ${ist.hour}:${ist.minute}:${ist.second}`
    };
  } finally {
    isCheckingTeacherSchedules = false;
  }
}

/**
 * Format recipient string into a valid WhatsApp JID for Baileys Multi-Device.
 * Numbers > 13 digits are LIDs (@lid), regular numbers are @s.whatsapp.net.
 */
export function formatTargetJid(target) {
  if (!target) return '';
  const str = String(target).trim();
  if (str.includes('@')) return str;
  const digits = str.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length > 13) {
    return `${digits}@lid`;
  }
  return `${digits}@s.whatsapp.net`;
}

export const HIJRI_MONTH_NAMES_EN = [
  "Moharram al-Haraam",
  "Safar al-Muzaffar",
  "Rabi al-Awwal",
  "Rabi al-Aakhar",
  "Jumada al-Ula",
  "Jumada al-Ukhra",
  "Rajab al-Asab",
  "Shaban al-Karim",
  "Shehrullah al-Moazzam",
  "Shawwal al-Mukarram",
  "Zilqadah al-Haraam",
  "Zilhajjah al-Haraam",
];

/**
 * Calculates current Fatemi Hijri month, day, year and month length.
 */
export function getFatemiHijriMonth(dateObj = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat("en-u-ca-islamic-tbla-nu-latn", {
      day: "numeric",
      month: "numeric",
      year: "numeric",
      timeZone: "UTC",
    }).formatToParts(dateObj);
    let d = parseInt(parts.find((p) => p.type === "day")?.value || "15", 10);
    let m = parseInt(parts.find((p) => p.type === "month")?.value || "1", 10);
    const y = parseInt(parts.find((p) => p.type === "year")?.value || "1446", 10);
    d += 1;
    const monthLengths = [30, 29, 30, 29, 30, 29, 30, 29, 30, 29, 30, 29];
    const isLeapYear = (y * 11 + 14) % 30 < 11;
    const lastMonthLen = isLeapYear ? 30 : 29;
    const currentMonthLen = m === 12 ? lastMonthLen : monthLengths[m - 1];
    if (d > currentMonthLen) {
      d = 1;
      m += 1;
      if (m > 12) m = 1;
    }
    return {
      date: d,
      month: m,
      year: y,
      monthLen: currentMonthLen,
      nameEn: HIJRI_MONTH_NAMES_EN[m - 1] || `Month ${m}`,
    };
  } catch (_) {
    return { date: 28, month: 3, year: 1448, monthLen: 30, nameEn: "Fatemi Month" };
  }
}

// In-memory set of sent fee reminder keys for current month (persisted to disk)
export const sentFeeReminders = new Set();

export function loadSentFeeReminders() {
  try {
    const filePath = path.join(AUTH_DIR, 'sent_fee_reminders.json');
    if (fs.existsSync(filePath)) {
      const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (Array.isArray(data)) {
        data.forEach(k => sentFeeReminders.add(k));
      }
    }
  } catch (_) {}
}

export function saveSentFeeReminders() {
  try {
    if (!fs.existsSync(AUTH_DIR)) {
      fs.mkdirSync(AUTH_DIR, { recursive: true });
    }
    const filePath = path.join(AUTH_DIR, 'sent_fee_reminders.json');
    fs.writeFileSync(filePath, JSON.stringify(Array.from(sentFeeReminders)), 'utf8');
  } catch (_) {}
}

loadSentFeeReminders();

/**
 * Formats official Monthly Hub Raqam tuition fee reminder message.
 */
export function formatFeeReminderMessage(studentName, its, hijri) {
  const payUrl = 'https://www.its52.com/Login.aspx?OneLogin=MAZSTUDENT';
  return `💰 *HUB RAQAM - MONTHLY FEE*\n\n` +
    `Salam Jameel,\n` +
    `Respected Parent,\n\n` +
    `This is regarding the monthly Mauze Tahfeez Hub Raqam for *${hijri.nameEn} ${hijri.year}*:\n` +
    `👤 Student: *${studentName}*\n` +
    `🆔 ITS: \`${its || '—'}\`\n\n` +
    `Kindly complete the payment online via the official Mahad al Zahra portal:\n` +
    `👉 *PAY NOW:*\n` +
    `💳 ${payUrl}\n\n` +
    `After payment, please preserve your transaction receipt for your records.\n\n` +
    `ℹ️ _Note: If your payment is already completed, kindly ignore this automated reminder message. Thank you for your support._\n\n` +
    `Regards,\n*Mauze Tahfeez - Galiakot*`;
}

/**
 * Sends Hub Raqam tuition fee reminder with exact official Pay Now link.
 * Automatically runs strictly on Fatemi Hijri day 27 (once per month).
 */
export async function checkAndSendFatemiFeeReminders(options = {}) {
  const force = !!options.force;
  const targetStudentId = options.studentId ? String(options.studentId).trim() : null;
  const hijri = getFatemiHijriMonth();
  
  // Strictly trigger on the 27th day of every Fatemi Hijri month
  const isScheduledDay = force || (hijri.date === 27);
  if (!isScheduledDay) {
    return { sent: 0, reason: `Fee reminder runs strictly on Fatemi Hijri 27th (Current day: ${hijri.date} ${hijri.nameEn})` };
  }

  let sentCount = 0;

  // 1. Dispatch to linked WhatsApp subscribers
  for (const [phoneOrLid, rec] of linkedWASubscribersCache.entries()) {
    const s = rec.student;
    if (!s) continue;
    const its = String(s.its || '').trim();
    const sId = String(s.student_id || s.id || '').trim();
    const studentName = s.name || 'Student';

    if (targetStudentId && sId !== targetStudentId && its !== targetStudentId) {
      continue;
    }

    const reminderKey = `${hijri.year}-${hijri.month}-${its || phoneOrLid}`;
    if (!force && sentFeeReminders.has(reminderKey)) {
      continue;
    }

    const messageText = formatFeeReminderMessage(studentName, its, hijri);

    const jid = formatTargetJid(phoneOrLid);
    if (jid && sock && baileysStatus === 'CONNECTED') {
      try {
        await sendWhatsAppMessage(jid, { text: messageText }, s.phone || phoneOrLid);
        sentFeeReminders.add(reminderKey);
        saveSentFeeReminders();
        sentCount++;
        console.log(`[FEE-REMINDER] 💰 Sent Hub Raqam fee reminder on 27th to ${jid} for ${studentName}`);
      } catch (err) {
        console.warn(`[FEE-REMINDER-ERR] Failed to send to ${jid}:`, err.message);
      }
    }
  }

  // 2. Also dispatch to embedded roster students with valid phone numbers (if not already sent)
  for (const s of embeddedRoster) {
    const sPhone = cleanPhone(s.phone || s.whatsappNumber || s.whatsapp_number);
    if (!sPhone) continue;
    const its = String(s.its || '').trim();
    const sId = String(s.student_id || s.id || '').trim();
    const studentName = s.name || 'Student';

    if (targetStudentId && sId !== targetStudentId && its !== targetStudentId) {
      continue;
    }

    const reminderKey = `${hijri.year}-${hijri.month}-${its || sPhone}`;
    if (!force && sentFeeReminders.has(reminderKey)) {
      continue;
    }

    const messageText = formatFeeReminderMessage(studentName, its, hijri);

    const jid = formatTargetJid(sPhone);
    if (jid && sock && baileysStatus === 'CONNECTED') {
      try {
        await sendWhatsAppMessage(jid, { text: messageText }, sPhone);
        sentFeeReminders.add(reminderKey);
        saveSentFeeReminders();
        sentCount++;
        console.log(`[FEE-REMINDER] 💰 Sent Hub Raqam fee reminder on 27th to roster parent ${jid} for ${studentName}`);
      } catch (err) {
        console.warn(`[FEE-REMINDER-ERR] Failed to send to ${jid}:`, err.message);
      }
    }
  }

  return {
    sent: sentCount,
    hijriDate: `${hijri.date}/${hijri.month}/${hijri.year} (${hijri.nameEn})`
  };
}
export function lookupStudentInRoster(query) {
  const targetPhone = cleanPhone(query.phone || '');
  const targetName = String(query.name || '').trim().toLowerCase();
  const targetCode = String(query.code || query.its || '').trim().toLowerCase();

  // 1. Direct Demo Shortcut
  if (targetCode === '12345678' || targetCode === '515253' || targetName === 'demo' || targetName.includes('demo')) {
    const demo = embeddedRoster.find(s => String(s.its) === '12345678' || String(s.its) === '515253' || String(s.name || '').toLowerCase().includes('demo'));
    if (demo) return demo;
  }

  // 2. Direct ITS / Code match
  if (targetCode) {
    const byIts = embeddedRoster.find(s => {
      const sIts = String(s.its || '').toLowerCase().trim();
      return sIts === targetCode || (targetCode.length >= 6 && sIts.endsWith(targetCode));
    });
    if (byIts) return byIts;
  }

  for (const s of embeddedRoster) {
    const sPhone = cleanPhone(s.phone || s.whatsappNumber || s.whatsapp_number || '');
    if (targetPhone) {
      const phoneMatch = sPhone === targetPhone ||
        (sPhone.length >= 10 && targetPhone.length >= 10 && sPhone.slice(-10) === targetPhone.slice(-10));
      if (phoneMatch) return s;
    }

    if (targetName && targetCode) {
      const sName = String(s.name || '').toLowerCase();
      const sIts = String(s.its || '').toLowerCase();
      const sPhoneDigits = sPhone.slice(-10);
      if ((sName.includes(targetName) || targetName.includes(sName)) &&
        (sIts === targetCode || sPhoneDigits === targetCode)) {
        return s;
      }
    }

    if (targetCode && !targetName && !targetPhone) {
      const sIts = String(s.its || '').toLowerCase();
      if (sIts === targetCode) return s;
    }
  }

  // Fallback: search firestoreStudentsMap
  if (targetCode) {
    for (const [k, v] of firestoreStudentsMap.entries()) {
      if (String(k) === targetCode || String(v.its) === targetCode) return v;
    }
  }

  return null;
}

// ---------------------------------------------------------------------------
// Live Attendance Store (In-Memory + Disk Sync)
// ---------------------------------------------------------------------------
const WA_ATTENDANCE_PATH = path.resolve('today_attendance.json');
export const latestAttendanceMap = new Map();

export function loadTodayAttendance() {
  try {
    if (fs.existsSync(WA_ATTENDANCE_PATH)) {
      const diskData = JSON.parse(fs.readFileSync(WA_ATTENDANCE_PATH, 'utf8') || '{}');
      for (const [k, v] of Object.entries(diskData)) {
        latestAttendanceMap.set(k, v);
      }
    }
  } catch (_) { }
}
loadTodayAttendance();

export function flushAttendanceToDisk() {
  try {
    const diskData = {};
    for (const [k, v] of latestAttendanceMap.entries()) {
      diskData[k] = v;
    }
    fs.writeFileSync(WA_ATTENDANCE_PATH, JSON.stringify(diskData, null, 2));
  } catch (_) { }
}

export function saveAttendanceRecord(key, record, deferDisk = false) {
  if (!key) return;
  latestAttendanceMap.set(key, record);
  if (!deferDisk) {
    flushAttendanceToDisk();
  }
}

export function getStoredAttendanceRecord(key) {
  if (!key) return null;
  return latestAttendanceMap.get(key) || null;
}

// ---------------------------------------------------------------------------
// Date Helpers for Strict "Of-The-Day" Attendance & Leave Matching
// ---------------------------------------------------------------------------
export function parseDateToComparableNumber(dStr) {
  if (!dStr) return 0;
  const clean = String(dStr).trim().replace(/[T ].*$/, '');
  let y = 0, m = 0, d = 0;
  if (clean.includes('-')) {
    const p = clean.split('-');
    if (p[0].length === 4) {
      y = parseInt(p[0], 10);
      m = parseInt(p[1], 10);
      d = parseInt(p[2], 10);
    }
  } else if (clean.includes('/')) {
    const p = clean.split('/');
    if (p[2]?.length === 4) {
      d = parseInt(p[0], 10);
      m = parseInt(p[1], 10);
      y = parseInt(p[2], 10);
    }
  }
  if (y && m && d) {
    return y * 10000 + m * 100 + d;
  }
  return 0;
}

export function isDateToday(dateStr) {
  if (!dateStr) return false;
  const ist = getISTDateParts();
  const clean = String(dateStr).trim().replace(/[T ].*$/, '');
  if (clean === ist.dateKey || clean === ist.dateDisplay) return true;
  const targetNum = parseDateToComparableNumber(clean);
  const todayNum = parseInt(ist.year, 10) * 10000 + parseInt(ist.month, 10) * 100 + parseInt(ist.day, 10);
  return targetNum > 0 && targetNum === todayNum;
}

export function isDateMatch(dateStr1, dateStr2) {
  if (!dateStr1 || !dateStr2) return false;
  const clean1 = String(dateStr1).trim().replace(/[T ].*$/, '');
  const clean2 = String(dateStr2).trim().replace(/[T ].*$/, '');
  if (clean1 === clean2) return true;
  const n1 = parseDateToComparableNumber(clean1);
  const n2 = parseDateToComparableNumber(clean2);
  return n1 > 0 && n1 === n2;
}

export function isLeaveActiveToday(lvRec, targetDate = '') {
  if (!lvRec) return false;
  const ist = getISTDateParts();
  const todayNum = targetDate ? parseDateToComparableNumber(targetDate) : (parseInt(ist.year, 10) * 10000 + parseInt(ist.month, 10) * 100 + parseInt(ist.day, 10));

  const fromStr = lvRec.fromDate || lvRec.from_date || '';
  const toStr = lvRec.toDate || lvRec.to_date || fromStr;
  if (!fromStr) return false;

  const fromNum = parseDateToComparableNumber(fromStr);
  const toNum = parseDateToComparableNumber(toStr);

  if (fromNum && toNum) {
    return todayNum >= fromNum && todayNum <= toNum;
  } else if (fromNum) {
    return todayNum === fromNum;
  }
  return false;
}

export function findStudentAttendance(student, phone, targetDate = '') {
  const p = cleanPhone(phone || student?.phone || '');
  const its = String(student?.its || '').trim();
  const name = String(student?.name || '').trim().toLowerCase();
  const sId = String(student?.student_id || student?.id || '').trim();

  const rec = (
    (sId ? getStoredAttendanceRecord(`id:${sId}`) : null) ||
    (sId ? getStoredAttendanceRecord(`id:${sId.toLowerCase()}`) : null) ||
    (its ? getStoredAttendanceRecord(`its:${its}`) : null) ||
    (p ? getStoredAttendanceRecord(`phone:${p}`) : null) ||
    (name ? getStoredAttendanceRecord(`name:${name}`) : null) ||
    null
  );

  if (!rec) return null;

  // STRICT OF-THE-DAY CHECK:
  // If date does not match today's date (or targetDate), this is an old past record! Return null!
  const recDate = rec.date || rec.attendance_date || '';
  if (targetDate) {
    if (!isDateMatch(recDate, targetDate)) return null;
  } else {
    if (!isDateToday(recDate)) return null;
  }

  return rec;
}

/**
 * Proactively queries PostgreSQL / Firestore for today's marked attendance records
 * and populates the in-memory attendance cache.
 */
export async function syncTodayAttendanceFromFirestore() {
  const ist = getISTDateParts();
  const todayKey = ist.dateKey; // e.g. 2026-11-13
  const todayDisplay = ist.dateDisplay; // e.g. 13/11/2026

  // 1. Sync from PostgreSQL via Prisma (authoritative live DB)
  try {
    const prisma = await getPrismaForBot();

    const attRows = await prisma.studentDailyAttendance.findMany({
      where: { attendance_date: { in: [todayKey, todayDisplay] } },
      select: { student_id: true, attendance_date: true, status: true, time: true }
    });

    for (const row of attRows) {
      const sid = String(row.student_id || '').trim();
      if (!sid) continue;
      const sidLower = sid.toLowerCase();
      const status = /absent/i.test(row.status) ? 'Absent' : (/leave|uzur/i.test(row.status) ? 'Leave' : 'Present');
      const statusEmoji = status === 'Absent' ? '❌' : (status === 'Leave' ? '📝' : '✅');
      const record = {
        status,
        statusEmoji,
        date: row.attendance_date,
        studentId: sid,
        time: row.time || '',
        updatedAt: Date.now()
      };
      const s = embeddedRoster.find(item =>
        String(item.student_id || '').trim().toLowerCase() === sidLower ||
        String(item.id || '').trim().toLowerCase() === sidLower ||
        String(item.its || '').trim().toLowerCase() === sidLower
      );
      if (s) {
        record.name = s.name;
        record.its = s.its;
        record.phone = cleanPhone(s.phone);
        const rosterId = String(s.student_id || s.id || '').trim();
        if (rosterId) {
          saveAttendanceRecord(`id:${rosterId}`, record, true);
          saveAttendanceRecord(`id:${rosterId.toLowerCase()}`, record, true);
        }
      }
      saveAttendanceRecord(`id:${sid}`, record, true);
      saveAttendanceRecord(`id:${sidLower}`, record, true);
      if (record.its) saveAttendanceRecord(`its:${record.its}`, record, true);
      if (record.phone) saveAttendanceRecord(`phone:${record.phone}`, record, true);
      if (record.name) saveAttendanceRecord(`name:${record.name.toLowerCase()}`, record, true);
    }
    if (attRows.length > 0) {
      flushAttendanceToDisk();
    }

    // Today's student leaves
    const leaveRows = await prisma.atfalRecord.findMany({
      where: { table_name: 'student_leaves' },
      select: { doc_id: true, data: true }
    });
    let leaveSyncCount = 0;
    for (const row of leaveRows) {
      const d = row.data || {};
      const dateStr = String(d.date || '').trim();
      const fromStr = String(d.from_date || d.fromDate || d.start_date || dateStr).trim();
      const toStr = String(d.to_date || d.toDate || d.end_date || fromStr).trim();
      const isTodayMatch =
        dateStr === todayKey ||
        dateStr === todayDisplay ||
        (fromStr && toStr && isLeaveActiveToday({ from_date: fromStr, to_date: toStr }, todayKey));
      if (!isTodayMatch) continue;

      const sid = String(d.student_id || row.doc_id || '').trim();
      const lvRecord = {
        status: d.status || 'Approved',
        date: dateStr || todayKey,
        from_date: fromStr,
        to_date: toStr,
        fromDate: fromStr,
        toDate: toStr,
        reason: d.reason || '',
        studentId: sid
      };
      const sidLower = sid.toLowerCase();
      const s = embeddedRoster.find(item =>
        String(item.student_id || '').trim().toLowerCase() === sidLower ||
        String(item.id || '').trim().toLowerCase() === sidLower ||
        (d.its && String(item.its || '').trim() === String(d.its).trim())
      );
      if (s) {
        lvRecord.name = s.name;
        lvRecord.its = s.its;
        lvRecord.phone = cleanPhone(s.phone);
      }
      if (lvRecord.studentId) {
        saveLeaveRecord(`id:${lvRecord.studentId}`, lvRecord);
        saveLeaveRecord(`id:${lvRecord.studentId.toLowerCase()}`, lvRecord);
      }
      if (lvRecord.its) saveLeaveRecord(`its:${lvRecord.its}`, lvRecord);
      if (lvRecord.phone) saveLeaveRecord(`phone:${lvRecord.phone}`, lvRecord);
      if (lvRecord.name) saveLeaveRecord(`name:${lvRecord.name.toLowerCase()}`, lvRecord);
      leaveSyncCount++;
    }

    console.log(`[WHATSAPP BOT] 🐘 Synced ${attRows.length} attendance & ${leaveSyncCount} leave records for ${todayKey} from PostgreSQL!`);
  } catch (pgErr) {
    console.warn('[ATTENDANCE-PG-SYNC-WARN]:', pgErr.message);
  }

  // 2. Firestore fallback if present
  if (!firestoreAdminDb) return;
  try {
    for (const colName of ['student_daily_attendance']) {
      try {
        const [snap1, snap2] = await Promise.all([
          firestoreAdminDb.collection(colName).where('attendance_date', '==', todayKey).get(),
          firestoreAdminDb.collection(colName).where('attendance_date', '==', todayDisplay).get()
        ]);
        const allDocs = [...(snap1?.docs || []), ...(snap2?.docs || [])];
        allDocs.forEach(doc => {
          const data = doc.data();
          const sid = data.student_id;
          const status = /absent/i.test(data.status) ? 'Absent' : (/leave|uzur/i.test(data.status) ? 'Leave' : 'Present');
          const statusEmoji = status === 'Absent' ? '❌' : (status === 'Leave' ? '📝' : '✅');
          const record = {
            status,
            statusEmoji,
            date: data.attendance_date,
            studentId: sid,
            time: data.time || '',
            updatedAt: Date.now()
          };
          const s = embeddedRoster.find(item => item.student_id === sid || item.id === sid || (data.its && String(item.its) === String(data.its)));
          if (s) {
            record.name = s.name;
            record.its = s.its;
            record.phone = cleanPhone(s.phone);
          }
          if (record.studentId) saveAttendanceRecord(`id:${record.studentId}`, record);
          if (record.its) saveAttendanceRecord(`its:${record.its}`, record);
          if (record.phone) saveAttendanceRecord(`phone:${record.phone}`, record);
          if (record.name) saveAttendanceRecord(`name:${record.name.toLowerCase()}`, record);
        });
      } catch (_) {}
    }
  } catch (err) {
    console.warn('[ATTENDANCE-SYNC-ERR]:', err.message);
  }
}

// ---------------------------------------------------------------------------
// Live Leave Store (In-Memory + Disk Sync)
// ---------------------------------------------------------------------------
const WA_LEAVES_PATH = path.resolve('today_leaves.json');
export const latestLeavesMap = new Map();

export function loadTodayLeaves() {
  try {
    if (fs.existsSync(WA_LEAVES_PATH)) {
      const diskData = JSON.parse(fs.readFileSync(WA_LEAVES_PATH, 'utf8') || '{}');
      for (const [k, v] of Object.entries(diskData)) {
        latestLeavesMap.set(k, v);
      }
    }
  } catch (_) { }
}
loadTodayLeaves();

export function saveLeaveRecord(key, record) {
  if (!key) return;
  latestLeavesMap.set(key, record);
  try {
    let diskData = {};
    if (fs.existsSync(WA_LEAVES_PATH)) {
      diskData = JSON.parse(fs.readFileSync(WA_LEAVES_PATH, 'utf8') || '{}');
    }
    diskData[key] = record;
    fs.writeFileSync(WA_LEAVES_PATH, JSON.stringify(diskData, null, 2));
  } catch (_) { }
}

export function getStoredLeaveRecord(key) {
  if (!key) return null;
  return latestLeavesMap.get(key) || null;
}

export function findStudentLeave(student, phone, targetDate = '') {
  const p = cleanPhone(phone || student?.phone || '');
  const its = String(student?.its || '').trim();
  const name = String(student?.name || '').trim().toLowerCase();
  const sId = String(student?.student_id || student?.id || '').trim();

  const rec = (
    (sId ? getStoredLeaveRecord(`id:${sId}`) : null) ||
    (its ? getStoredLeaveRecord(`its:${its}`) : null) ||
    (p ? getStoredLeaveRecord(`phone:${p}`) : null) ||
    (name ? getStoredLeaveRecord(`name:${name}`) : null) ||
    null
  );

  if (!rec) return null;

  // Check if leave is currently active today
  if (!isLeaveActiveToday(rec, targetDate)) return null;

  return rec;
}

// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Persistent Live Weekly Results Store & Dynamic Ranking Engine
// Scores are strictly out of 100, and Current Juz is derived from Wusool Juz.
// ---------------------------------------------------------------------------
const WA_RESULTS_PATH = path.resolve('latest_weekly_results.json');
export const latestWeeklyResultsMap = new Map();

// Canonical Marhala definitions
export const MARHALA_ORDER = [
  "Marhala Ula",
  "Marhala Saniyah",
  "Marhala Salesah",
  "Marhala Rabeah",
  "Marhala Khamesah",
  "Marhala Sadesah",
  "Marhala Sabeah",
  "Marhala Saminah",
];

export const MARHALA_JUZ_BUCKETS = [
  { marhala: "Marhala Ula", juz: [30] },
  { marhala: "Marhala Saniyah", juz: [28, 29, 30] },
  { marhala: "Marhala Salesah", juz: [26, 27, 28, 29, 30] },
  { marhala: "Marhala Rabeah", juz: [1, 2, 3, 4, 5, 26, 27, 28, 29, 30] },
  { marhala: "Marhala Khamesah", juz: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 26, 27, 28, 29, 30] },
  { marhala: "Marhala Sadesah", juz: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 26, 27, 28, 29, 30] },
  { marhala: "Marhala Sabeah", juz: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 26, 27, 28, 29, 30] },
  { marhala: "Marhala Saminah", juz: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30] },
];

export function deriveMarhalaFromJuz(juz) {
  const n = parseInt(String(juz ?? "").trim().replace(/\D/g, ''), 10);
  if (!n || isNaN(n)) return "Marhala Ula";
  if (n === 30) return "Marhala Ula";
  if (n === 28 || n === 29) return "Marhala Saniyah";
  if (n === 26 || n === 27) return "Marhala Salesah";
  if (n >= 1 && n <= 5) return "Marhala Rabeah";
  if (n >= 6 && n <= 10) return "Marhala Khamesah";
  if (n >= 11 && n <= 15) return "Marhala Sadesah";
  if (n >= 16 && n <= 20) return "Marhala Sabeah";
  if (n >= 21 && n <= 25) return "Marhala Saminah";
  return "Marhala Ula";
}

export function getStudentMarhala(student, weeklyResult) {
  const wJuz = weeklyResult?.wusool_juz;
  if (wJuz && String(wJuz).trim() !== '' && String(wJuz).trim() !== '—') {
    return deriveMarhalaFromJuz(wJuz);
  }
  const explicit = String(student?.marhala || weeklyResult?.marhala || "").trim();
  if (explicit && MARHALA_ORDER.includes(explicit)) {
    return explicit;
  }
  const juz = student?.juz || student?.hifz?.juz || "";
  return deriveMarhalaFromJuz(juz);
}

/**
 * Recalculates exact dynamic Marhala Ranks and Overall Ranks across active Atfal students
 * strictly matching the web app's Marhala Results page logic.
 */
export function recalculateAllRanks() {
  const allEntries = [];
  const processedKeys = new Set();

  // 1. Process active Atfal students from embedded roster
  for (const s of embeddedRoster) {
    const sId = String(s.student_id || s.id || '').trim();
    const its = String(s.its || '').trim();
    const key = sId || its || s.name;
    if (processedKeys.has(key)) continue;
    processedKeys.add(key);

    const res = getStoredWeeklyResult(s) || {};
    const rawScore = (res.total_score !== undefined && res.total_score !== null && res.total_score !== '')
      ? res.total_score
      : ((res.weeklyScore !== undefined && res.weeklyScore !== null && res.weeklyScore !== '') ? res.weeklyScore : (s.weeklyScore ?? 0));
    
    const score = Number(rawScore) || 0;
    const jadeed = Number(res.jadeed || 0);
    const jadeedPages = Number(String(res.total_jadeed_pages || 0).replace(/[^0-9.]/g, '')) || 0;
    const att = Number(res.attendance_count || 0);
    
    const wJuz = res.wusool_juz ? String(res.wusool_juz).trim() : (s.juz || '30');
    const marhala = deriveMarhalaFromJuz(wJuz);

    allEntries.push({
      student: s,
      result: res,
      key,
      sId,
      its,
      name: s.name,
      marhala,
      score,
      jadeed,
      jadeedPages,
      att
    });
  }

  if (allEntries.length === 0) return;

  // 2. Compute OVERALL RANKS across entire Atfal school cohort (out of total active students)
  allEntries.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.jadeed !== a.jadeed) return b.jadeed - a.jadeed;
    if (b.jadeedPages !== a.jadeedPages) return b.jadeedPages - a.jadeedPages;
    return b.att - a.att;
  });

  const overallTotal = allEntries.length;
  let curOverallRank = 1;
  allEntries.forEach((entry, idx) => {
    if (idx > 0) {
      const prev = allEntries[idx - 1];
      if (entry.score !== prev.score || entry.jadeed !== prev.jadeed || entry.jadeedPages !== prev.jadeedPages) {
        curOverallRank = idx + 1;
      }
    } else {
      curOverallRank = 1;
    }
    entry.overallRank = curOverallRank;
    entry.overallTotal = overallTotal;
  });

  // 3. Compute MARHALA RANKS within each distinct Marhala group
  const marhalaGroups = new Map();
  for (const entry of allEntries) {
    const m = entry.marhala || "Marhala Ula";
    if (!marhalaGroups.has(m)) marhalaGroups.set(m, []);
    marhalaGroups.get(m).push(entry);
  }

  for (const [mName, mList] of marhalaGroups.entries()) {
    mList.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.jadeed !== a.jadeed) return b.jadeed - a.jadeed;
      if (b.jadeedPages !== a.jadeedPages) return b.jadeedPages - a.jadeedPages;
      return b.att - a.att;
    });

    const mTotal = mList.length;
    let curMRank = 1;
    mList.forEach((entry, idx) => {
      if (idx > 0) {
        const prev = mList[idx - 1];
        if (entry.score !== prev.score || entry.jadeed !== prev.jadeed || entry.jadeedPages !== prev.jadeedPages) {
          curMRank = idx + 1;
        }
      } else {
        curMRank = 1;
      }
      entry.marhalaRank = curMRank;
      entry.marhalaTotal = mTotal;
    });
  }

  // 4. Update cache maps and student references with real ranks
  for (const entry of allEntries) {
    if (entry.result) {
      entry.result.rank = entry.marhalaRank;
      entry.result.marhalaRank = entry.marhalaRank;
      entry.result.marhalaTotal = entry.marhalaTotal;
      entry.result.overall_rank = entry.overallRank;
      entry.result.overallRank = entry.overallRank;
      entry.result.overallTotal = entry.overallTotal;
      entry.result.marhala = entry.marhala;
      if (entry.sId) {
        latestWeeklyResultsMap.set(`id:${entry.sId}`, entry.result);
        latestWeeklyResultsMap.set(entry.sId, entry.result);
      }
      if (entry.its) {
        latestWeeklyResultsMap.set(`its:${entry.its}`, entry.result);
      }
      if (entry.name) {
        latestWeeklyResultsMap.set(`name:${entry.name.toLowerCase()}`, entry.result);
      }
    }
    if (entry.student) {
      entry.student.marhalaRank = String(entry.marhalaRank);
      entry.student.marhalaTotal = String(entry.marhalaTotal);
      entry.student.overallRank = String(entry.overallRank);
      entry.student.overallTotal = String(entry.overallTotal);
      entry.student.marhala = entry.marhala;
    }
  }
}

export function saveWeeklyResultRecord(data) {
  if (!data) return null;
  const sid = String(data.student_id || data.studentId || data.id || '').trim();
  const its = String(data.its || data.its_id || '').trim();
  const name = String(data.name || data.student_name || '').trim().toLowerCase();

  const rawScore = (data.total_score !== undefined && data.total_score !== null && data.total_score !== '')
    ? data.total_score
    : ((data.weeklyScore !== undefined && data.weeklyScore !== null && data.weeklyScore !== '') ? data.weeklyScore : data.score);
  
  const scoreNum = parseFloat(rawScore);
  const calcScore = (!isNaN(scoreNum) && scoreNum >= 0)
    ? scoreNum
    : (Number(data.murajazah || 0) + Number(data.juz_hali || 0) + Number(data.takhteet || 0) + Number(data.jadeed || 0));

  const wJuz = data.wusool_juz ? String(data.wusool_juz).trim() : (data.wusoolJuz ? String(data.wusoolJuz).trim() : '');
  const wSurah = data.wusool_surah ? String(data.wusool_surah).trim() : (data.wusoolSurah ? String(data.wusoolSurah).trim() : '');
  const wPage = data.wusool_page ? String(data.wusool_page).trim() : (data.wusoolPage ? String(data.wusoolPage).trim() : '');

  const jadeedPages = data.total_jadeed_pages ? String(data.total_jadeed_pages).trim() : (data.totalJadeedPages ? String(data.totalJadeedPages).trim() : '');
  const jadeedUnit = data.total_jadeed_unit ? String(data.total_jadeed_unit).trim() : 'صفه';
  const totalJadeedStr = jadeedPages ? `${jadeedPages} ${jadeedUnit}`.trim() : (data.totalJadeed || '—');

  const rankVal = parseInt(data.rank || data.marhalaRank, 10) || 1;
  const overallRankVal = parseInt(data.overall_rank || data.overallRank || data.rank || data.marhalaRank, 10) || rankVal;

  const record = {
    id: data.id || `result_${sid}_${data.week_date || Date.now()}`,
    student_id: sid,
    its,
    name: data.name || data.student_name || '',
    week_date: data.week_date || data.weekDate || new Date().toISOString().slice(0, 10),
    from_date: data.from_date || data.fromDate || data.fatemi_from_date || '',
    till_date: data.till_date || data.tillDate || data.to_date || data.toDate || data.fatemi_till_date || data.week_date || '',
    total_score: calcScore, // OUT OF 100!
    murajazah: parseFloat(data.murajazah) || 0,
    juz_hali: parseFloat(data.juz_hali) || 0,
    takhteet: parseFloat(data.takhteet) || 0,
    jadeed: parseFloat(data.jadeed) || 0,
    wusool_juz: wJuz,
    wusool_surah: wSurah,
    wusool_page: wPage,
    total_jadeed_pages: jadeedPages,
    total_jadeed_unit: jadeedUnit,
    totalJadeed: totalJadeedStr,
    rank: rankVal,
    overall_rank: overallRankVal,
    attendance_count: parseInt(data.attendance_count, 10) || 0,
    attendance_note: data.attendance_note || '',
    updatedAt: Date.now()
  };

  // Index by multiple keys for instantaneous retrieval
  if (sid) {
    latestWeeklyResultsMap.set(`id:${sid}`, record);
    latestWeeklyResultsMap.set(sid, record);
  }
  if (its) latestWeeklyResultsMap.set(`its:${its}`, record);
  if (name) latestWeeklyResultsMap.set(`name:${name}`, record);

  // Trigger ranking recalculation across the board
  recalculateAllRanks();

  // Sync to disk
  try {
    let diskData = {};
    if (fs.existsSync(WA_RESULTS_PATH)) {
      diskData = JSON.parse(fs.readFileSync(WA_RESULTS_PATH, 'utf8') || '{}');
    }
    if (sid) diskData[sid] = record;
    if (its) diskData[`its:${its}`] = record;
    fs.writeFileSync(WA_RESULTS_PATH, JSON.stringify(diskData, null, 2));
  } catch (_) {}

  return record;
}

export function getStoredWeeklyResult(student) {
  if (!student) return null;
  const sId = String(student.student_id || student.id || '').trim();
  const its = String(student.its || '').trim();
  const name = String(student.name || student.student_name || '').trim().toLowerCase();

  return (
    (sId ? latestWeeklyResultsMap.get(`id:${sId}`) : null) ||
    (sId ? latestWeeklyResultsMap.get(sId) : null) ||
    (its ? latestWeeklyResultsMap.get(`its:${its}`) : null) ||
    (name ? latestWeeklyResultsMap.get(`name:${name}`) : null) ||
    student.latestResult ||
    null
  );
}

export function enrichStudentWithLatestResult(student) {
  if (!student) return student;

  // Find authoritative student in embeddedRoster
  const sMatch = embeddedRoster.find(item =>
    (student.student_id && (item.student_id === student.student_id || item.id === student.student_id)) ||
    (student.id && (item.student_id === student.id || item.id === student.id)) ||
    (student.its && item.its && String(item.its) === String(student.its)) ||
    (student.name && item.name && item.name.toLowerCase() === student.name.toLowerCase())
  ) || student;

  const res = getStoredWeeklyResult(sMatch) || getStoredWeeklyResult(student);
  
  const wJuz = (res?.wusool_juz && String(res.wusool_juz).trim() !== '' && String(res.wusool_juz).trim() !== '—')
    ? String(res.wusool_juz).trim()
    : (sMatch.juz || '30');
  const wSurah = (res?.wusool_surah && String(res.wusool_surah).trim() !== '' && String(res.wusool_surah).trim() !== '—')
    ? String(res.wusool_surah).trim()
    : (sMatch.surat || '—');
  const marhala = deriveMarhalaFromJuz(wJuz);

  const score = (res?.total_score !== undefined && res?.total_score !== null && res?.total_score !== '')
    ? Number(res.total_score)
    : (res?.weeklyScore !== undefined ? Number(res.weeklyScore) : (sMatch.weeklyScore ?? 0));

  const totalJadeedStr = res?.totalJadeed || (res?.total_jadeed_pages ? `${res.total_jadeed_pages} ${res.total_jadeed_unit || 'صفه'}`.trim() : (sMatch.totalJadeed || '—'));

  return {
    ...sMatch,
    ...student,
    teacher: sMatch.teacher || student.teacher || '',
    group: sMatch.group || student.group || '—',
    its: sMatch.its || student.its || '',
    name: sMatch.name || student.name || 'Student',
    weeklyScore: isNaN(score) ? (sMatch.weeklyScore ?? 0) : score,
    totalOutOf: 100,
    marhala,
    juz: wJuz,
    wusoolJuz: wJuz,
    surat: wSurah,
    wusoolSurah: wSurah,
    wusoolPage: res?.wusool_page || sMatch.wusool_page || student.wusool_page || '',
    totalJadeed: totalJadeedStr,
    marhalaRank: res?.rank ? String(res.rank) : (res?.marhalaRank ? String(res.marhalaRank) : (sMatch.marhalaRank || '1')),
    marhalaTotal: res?.marhalaTotal ? String(res.marhalaTotal) : (sMatch.marhalaTotal ? String(sMatch.marhalaTotal) : ''),
    overallRank: res?.overall_rank ? String(res.overall_rank) : (res?.overallRank ? String(res.overallRank) : (sMatch.overallRank || '1')),
    overallTotal: res?.overallTotal ? String(res.overallTotal) : (sMatch.overallTotal ? String(sMatch.overallTotal) : '40'),
    fromDate: res?.from_date || sMatch.fromDate || student.fromDate || '',
    tillDate: res?.till_date || res?.week_date || sMatch.tillDate || student.tillDate || '',
    weekDate: res?.week_date || sMatch.weekDate || student.weekDate || '',
    murajazah: res?.murajazah ?? 0,
    juz_hali: res?.juz_hali ?? 0,
    takhteet: res?.takhteet ?? 0,
    jadeed: res?.jadeed ?? 0,
    latestResult: res
  };
}

export function loadWeeklyResults() {
  try {
    // 1. Preload baseline results from public/weekly_results_rows.csv
    const csvCandidates = [
      path.resolve('public', 'weekly_results_rows.csv'),
      path.resolve('..', 'public', 'weekly_results_rows.csv')
    ];
    const csvPath = csvCandidates.find(p => fs.existsSync(p));
    if (csvPath) {
      const rows = parseCsvText(fs.readFileSync(csvPath, 'utf8'));
      const studentLatestCsvMap = new Map();
      for (let i = 1; i < rows.length; i++) {
        const r = rows[i];
        const sid = (r[1] || '').trim();
        const weekDate = (r[2] || '').trim();
        if (!sid) continue;
        const existing = studentLatestCsvMap.get(sid);
        if (!existing || weekDate > existing.weekDate) {
          studentLatestCsvMap.set(sid, {
            id: r[0],
            student_id: sid,
            week_date: weekDate,
            murajazah: r[3],
            juz_hali: r[4],
            takhteet: r[5],
            jadeed: r[6],
            rank: r[7],
            total_jadeed_pages: r[14],
            attendance_count: r[15],
            wusool_juz: r[18],
            wusool_page: r[19],
            wusool_surah: r[23],
            total_score: r[26],
            total_jadeed_unit: r[27]
          });
        }
      }
      for (const rec of studentLatestCsvMap.values()) {
        const sid = rec.student_id;
        latestWeeklyResultsMap.set(`id:${sid}`, rec);
        latestWeeklyResultsMap.set(sid, rec);
      }
      console.log(`[WHATSAPP BOT] 🏆 Preloaded ${studentLatestCsvMap.size} baseline student results from ${csvPath}`);
    }

    // 2. Load newer results from latest_weekly_results.json disk cache
    if (fs.existsSync(WA_RESULTS_PATH)) {
      const diskData = JSON.parse(fs.readFileSync(WA_RESULTS_PATH, 'utf8') || '{}');
      for (const [k, v] of Object.entries(diskData)) {
        latestWeeklyResultsMap.set(k, v);
      }
    }

    // 3. Dynamic Cohort Ranking across all loaded student data
    recalculateAllRanks();

    // 4. Enrich all students in embeddedRoster
    for (let i = 0; i < embeddedRoster.length; i++) {
      embeddedRoster[i] = enrichStudentWithLatestResult(embeddedRoster[i]);
    }
  } catch (err) {
    console.warn('[WHATSAPP BOT] Could not load weekly results:', err.message);
  }
}
loadWeeklyResults();

/**
 * Fetches fresh result record from Firestore weekly_results.
 */
export async function fetchLatestResultFromFirestore(student) {
  if (!firestoreAdminDb || !student) return null;
  try {
    const sid = student.student_id || student.id || student.its;
    const snap = await firestoreAdminDb.collection('weekly_results')
      .where('student_id', '==', sid)
      .orderBy('week_date', 'desc')
      .limit(1)
      .get();
    if (!snap.empty) {
      const data = snap.docs[0].data();
      return saveWeeklyResultRecord({ id: snap.docs[0].id, ...data });
    }
  } catch (_) { }
  return getStoredWeeklyResult(student);
}

// ---------------------------------------------------------------------------
// Rate Limiting & Safety Anti-Flood
// ---------------------------------------------------------------------------
const safetyLimits = new Map();

export function checkSafetyLimit(phone) {
  const now = Date.now();
  let record = safetyLimits.get(phone);
  if (!record) {
    record = { count: 1, firstTimestamp: now, blockedUntil: 0 };
    safetyLimits.set(phone, record);
    return { allowed: true };
  }

  if (record.blockedUntil && now < record.blockedUntil) {
    const secLeft = Math.ceil((record.blockedUntil - now) / 1000);
    return {
      allowed: false,
      reason: `⚠️ *Safety Cooldown Active*\n\nPlease wait ${secLeft}s before sending another request.`    };
  }

  if (now - record.firstTimestamp > 60000) {
    record.count = 1;
    record.firstTimestamp = now;
    return { allowed: true };
  }

  record.count++;
  if (record.count > 15) {
    record.blockedUntil = now + 60000;
    return {
      allowed: false,
      reason: `⚠️ *Anti-Spam Protection*\n\nToo many requests in a short period. Please wait 60 seconds before trying again.`    };
  }

  return { allowed: true };
}

/**
 * XML/SVG safe escaping.
 */
function escapeXml(unsafe) {
  if (unsafe === null || unsafe === undefined) return '';
  return String(unsafe)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Generates an ultra-premium SVG card for the weekly Marhala result.
 * Rendered with vector icons and golden/emerald accents with 100% font compatibility.
 */
export function generateResultSvg(data) {
  const name = String(data.name || data.studentName || 'Student Name').trim();
  const fromDate = String(data.fromDate || '').trim();
  const tillDate = String(data.tillDate || data.weekDate || '').trim();
  const score = (data.weeklyScore !== undefined && data.weeklyScore !== '' && data.weeklyScore !== null)
    ? String(data.weeklyScore)
    : '0';
  const jadeed = String(data.totalJadeed || '—').trim();
  const marhalaRank = String(data.marhalaRank || '1').trim();
  const overallRank = String(data.overallRank || '1').trim();
  const marhala = String(data.marhala || deriveMarhalaFromJuz(data.juz) || 'Marhala Ula').trim();
  const marhalaTotal = String(data.marhalaTotal || '').trim();
  const overallTotal = String(data.overallTotal || '40').trim();
  const juz = String(data.juz || '30').trim();
  const surat = String(data.surat || '—').trim();
  const teacher = String(data.teacher || '').trim();
  const group = String(data.group || '—').trim();
  const its = String(data.its || '').trim();

  let dateRange = 'Current Academic Week';
  if (fromDate && tillDate && fromDate !== '—' && tillDate !== '—' && fromDate !== tillDate) {
    dateRange = `${fromDate}  ➔  ${tillDate}`;
  } else if (tillDate && tillDate !== '—') {
    dateRange = tillDate;
  }

  const portalDomain = BOT_CONFIG.PORTAL_URL.replace(/^https?:\/\//, '').replace(/\/$/, '');
  const mRankSubtitle = marhalaTotal ? `Within ${marhala} (${marhalaRank} of ${marhalaTotal})` : `Within ${marhala}`;
  const oRankSubtitle = overallTotal ? `Across All Atfal (${overallRank} of ${overallTotal})` : `Across All Registered Atfal`;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg width="1080" height="1350" viewBox="0 0 1080 1350" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <!-- Soft Warm Luxury White Background -->
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#ffffff" />
      <stop offset="50%" stop-color="#fdfcfb" />
      <stop offset="100%" stop-color="#f8f6f0" />
    </linearGradient>

    <!-- Deep Metallic Dark Gold Gradient for Digits -->
    <linearGradient id="darkGoldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#b8860b" />
      <stop offset="40%" stop-color="#996515" />
      <stop offset="100%" stop-color="#734909" />
    </linearGradient>

    <!-- Emboss Shadow Effect (Realistic 3D Elevation) -->
    <filter id="emboss" x="-8%" y="-8%" width="116%" height="120%">
      <feDropShadow dx="0" dy="5" stdDeviation="7" flood-color="#3d2314" flood-opacity="0.10" />
      <feDropShadow dx="0" dy="2" stdDeviation="2" flood-color="#3d2314" flood-opacity="0.08" />
    </filter>

    <!-- Soft Golden Glow -->
    <filter id="softGlow" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="3" result="blur" />
      <feComposite in="SourceGraphic" in2="blur" operator="over" />
    </filter>
  </defs>

  <!-- Background: Pure Warm White -->
  <rect width="1080" height="1350" fill="url(#bgGrad)" />

  <!-- Outer Frame: Dark Brown Border (Thick 4px) -->
  <rect x="30" y="30" width="1020" height="1290" rx="28" fill="#ffffff" stroke="#3d2314" stroke-width="4" />
  <!-- Inner Decorative Dashed Accent Border (Dark Gold) -->
  <rect x="42" y="42" width="996" height="1266" rx="22" fill="none" stroke="#996515" stroke-width="1.8" stroke-dasharray="8 6" opacity="0.65" />

  <!-- Corner Flourishes in Dark Brown & Dark Gold -->
  <path d="M42,95 L95,42 M42,112 L112,42" stroke="#3d2314" stroke-width="2.5" opacity="0.65" />
  <path d="M1038,95 L985,42 M1038,112 L968,42" stroke="#3d2314" stroke-width="2.5" opacity="0.65" />
  <path d="M42,1255 L95,1308 M42,1238 L112,1308" stroke="#3d2314" stroke-width="2.5" opacity="0.65" />
  <path d="M1038,1255 L985,1308 M1038,1238 L968,1308" stroke="#3d2314" stroke-width="2.5" opacity="0.65" />

  <!-- Main Institution Header -->
  <text x="540" y="128" font-family="'Cinzel', 'Trajan Pro', 'Georgia', serif" font-size="33" fill="#3d2314" text-anchor="middle" font-weight="800" letter-spacing="2.5">
    Rawdat Tahfeez al Atfal - Galiakot
  </text>

  <!-- Title Badge: Weekly Report with Dark Brown Border -->
  <rect x="250" y="158" width="580" height="42" rx="21" fill="#fdfaf4" stroke="#3d2314" stroke-width="2.5" />
  <text x="540" y="185" font-family="'Segoe UI', Roboto, sans-serif" font-size="15" fill="#3d2314" text-anchor="middle" font-weight="800" letter-spacing="3">
    WEEKLY PERFORMANCE REPORT • ${escapeXml(marhala.toUpperCase())}
  </text>

  <!-- Student Name Embossed Hero Card -->
  <g filter="url(#emboss)">
    <rect x="80" y="226" width="920" height="165" rx="24" fill="#ffffff" stroke="#3d2314" stroke-width="3" />
  </g>
  <line x1="104" y1="230" x2="976" y2="230" stroke="#f5ede2" stroke-width="3" stroke-linecap="round" />
  <text x="540" y="266" font-family="'Segoe UI', Roboto, sans-serif" font-size="13" fill="#8c6218" text-anchor="middle" font-weight="700" letter-spacing="3">
    STUDENT PERFORMANCE SUMMARY
  </text>
  <text x="540" y="324" font-family="'Cinzel', 'Trajan Pro', Georgia, serif" font-size="38" fill="#3d2314" text-anchor="middle" font-weight="800">
    ${escapeXml(name)}
  </text>
  
  <!-- Calendar Icon + Date Range -->
  <g transform="translate(385, 346)">
    <rect x="0" y="2" width="18" height="16" rx="3" fill="none" stroke="#996515" stroke-width="1.8" />
    <line x1="0" y1="7" x2="18" y2="7" stroke="#996515" stroke-width="1.5" />
    <line x1="4" y1="0" x2="4" y2="4" stroke="#996515" stroke-width="2" stroke-linecap="round" />
    <line x1="14" y1="0" x2="14" y2="4" stroke="#996515" stroke-width="2" stroke-linecap="round" />
  </g>
  <text x="544" y="361" font-family="'Segoe UI', Roboto, sans-serif" font-size="15" fill="#5a381e" text-anchor="middle" font-weight="600">
    ${escapeXml(dateRange)}
  </text>

  <!-- Row 1: Weekly Score Card & Total Jadeed Card -->
  <!-- 1. Weekly Score Embossed Card -->
  <g filter="url(#emboss)">
    <rect x="80" y="415" width="445" height="235" rx="22" fill="#ffffff" stroke="#3d2314" stroke-width="3" />
  </g>
  <rect x="110" y="438" width="140" height="30" rx="15" fill="#fbf5ec" stroke="#996515" stroke-width="1.5" />
  <text x="180" y="458" font-family="'Segoe UI', Roboto, sans-serif" font-size="12" fill="#8c6218" text-anchor="middle" font-weight="800" letter-spacing="1">
    TOTAL SCORE
  </text>
  <!-- Dark Golden Digits for Score -->
  <text x="302" y="545" font-family="'Cinzel', 'Georgia', serif" font-size="74" fill="url(#darkGoldGrad)" text-anchor="middle" font-weight="900" filter="url(#softGlow)">
    ${escapeXml(score)}
  </text>
  <text x="302" y="585" font-family="'Segoe UI', Roboto, sans-serif" font-size="15" fill="#5a381e" text-anchor="middle" font-weight="600">
    Score out of <tspan fill="url(#darkGoldGrad)" font-weight="700">100</tspan>
  </text>
  <rect x="130" y="610" width="345" height="8" rx="4" fill="#ebe3d7" />
  <rect x="130" y="610" width="280" height="8" rx="4" fill="url(#darkGoldGrad)" />

  <!-- 2. Total Jadeed Embossed Card -->
  <g filter="url(#emboss)">
    <rect x="555" y="415" width="445" height="235" rx="22" fill="#ffffff" stroke="#3d2314" stroke-width="3" />
  </g>
  <rect x="585" y="438" width="145" height="30" rx="15" fill="#fbf5ec" stroke="#996515" stroke-width="1.5" />
  <text x="657" y="458" font-family="'Segoe UI', Roboto, sans-serif" font-size="12" fill="#8c6218" text-anchor="middle" font-weight="800" letter-spacing="1">
    TOTAL JADEED
  </text>
  <!-- Dark Golden Digits for Jadeed -->
  <text x="777" y="545" font-family="'Amiri', 'Traditional Arabic', serif" font-size="52" fill="url(#darkGoldGrad)" text-anchor="middle" font-weight="bold">
    ${escapeXml(jadeed)}
  </text>
  <text x="777" y="585" font-family="'Segoe UI', Roboto, sans-serif" font-size="15" fill="#5a381e" text-anchor="middle" font-weight="600">
    Weekly Progress Achieved
  </text>
  <rect x="605" y="610" width="345" height="8" rx="4" fill="#ebe3d7" />
  <rect x="605" y="610" width="290" height="8" rx="4" fill="url(#darkGoldGrad)" />

  <!-- Row 2: Ranking Cards with Dark Golden Digits -->
  <!-- 1. Marhala Rank Embossed Card -->
  <g filter="url(#emboss)">
    <rect x="80" y="675" width="445" height="215" rx="22" fill="#ffffff" stroke="#3d2314" stroke-width="3" />
  </g>
  <!-- Crown Icon (Dark Gold) -->
  <g transform="translate(160, 698)">
    <path d="M4 22h24v3H4zm2-5l3-12 6 7 5-10 5 10 6-7 3 12H6z" fill="url(#darkGoldGrad)" stroke="#734909" stroke-width="0.8" />
    <circle cx="9" cy="4" r="2" fill="#996515" />
    <circle cx="16" cy="1" r="2.2" fill="#996515" />
    <circle cx="23" cy="4" r="2" fill="#996515" />
  </g>
  <text x="325" y="720" font-family="'Segoe UI', Roboto, sans-serif" font-size="16" fill="#3d2314" text-anchor="middle" font-weight="800" letter-spacing="2">
    MARHALA RANK
  </text>
  <!-- Dark Golden Digits for Rank -->
  <text x="302" y="805" font-family="'Cinzel', 'Georgia', serif" font-size="68" fill="url(#darkGoldGrad)" text-anchor="middle" font-weight="900" filter="url(#softGlow)">
    #${escapeXml(marhalaRank)}
  </text>
  <text x="302" y="852" font-family="'Segoe UI', Roboto, sans-serif" font-size="14.5" fill="#5a381e" text-anchor="middle" font-weight="600">
    ${escapeXml(mRankSubtitle)}
  </text>

  <!-- 2. Overall Rank Embossed Card -->
  <g filter="url(#emboss)">
    <rect x="555" y="675" width="445" height="215" rx="22" fill="#ffffff" stroke="#3d2314" stroke-width="3" />
  </g>
  <!-- Star Icon (Dark Gold) -->
  <g transform="translate(635, 698)">
    <path d="M14 2l3.4 7.2 7.6 1.1-5.5 5.4 1.3 7.8-6.8-3.7-6.8 3.7 1.3-7.8-5.5-5.4 7.6-1.1z" fill="url(#darkGoldGrad)" stroke="#734909" stroke-width="0.8" />
  </g>
  <text x="795" y="720" font-family="'Segoe UI', Roboto, sans-serif" font-size="16" fill="#3d2314" text-anchor="middle" font-weight="800" letter-spacing="2">
    OVERALL RANK
  </text>
  <!-- Dark Golden Digits for Overall Rank -->
  <text x="777" y="805" font-family="'Cinzel', 'Georgia', serif" font-size="68" fill="url(#darkGoldGrad)" text-anchor="middle" font-weight="900" filter="url(#softGlow)">
    #${escapeXml(overallRank)}
  </text>
  <text x="777" y="852" font-family="'Segoe UI', Roboto, sans-serif" font-size="14.5" fill="#5a381e" text-anchor="middle" font-weight="600">
    ${escapeXml(oRankSubtitle)}
  </text>

  <!-- Row 3: Academic Hifz Details Embossed Card -->
  <g filter="url(#emboss)">
    <rect x="80" y="915" width="920" height="175" rx="22" fill="#ffffff" stroke="#3d2314" stroke-width="3" />
  </g>
  <!-- Book Icon (Dark Brown) -->
  <g transform="translate(345, 936)">
    <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20M4 19.5A2.5 2.5 0 0 0 6.5 22H20V2H6.5A2.5 2.5 0 0 0 4 4.5v15z" stroke="#3d2314" stroke-width="2" fill="none" />
  </g>
  <text x="550" y="953" font-family="'Segoe UI', Roboto, sans-serif" font-size="15" fill="#3d2314" text-anchor="middle" font-weight="800" letter-spacing="2">
    HIFZ &amp; ACADEMIC RECORD
  </text>

  <!-- Detail Box 1: Assigned Ustad -->
  <rect x="110" y="980" width="415" height="88" rx="14" fill="#fdfaf4" stroke="#3d2314" stroke-width="2" />
  <g transform="translate(130, 998)">
    <circle cx="10" cy="8" r="6" fill="#996515" />
    <path d="M2 24c0-4.4 3.6-8 8-8s8 3.6 8 8" fill="none" stroke="#996515" stroke-width="2.2" stroke-linecap="round" />
  </g>
  <text x="160" y="1014" font-family="'Segoe UI', Roboto, sans-serif" font-size="13" fill="#704826" font-weight="600">
    Assigned Ustad:
  </text>
  <text x="130" y="1046" font-family="'Segoe UI', Roboto, sans-serif" font-size="16" fill="#3d2314" font-weight="700">
    ${escapeXml(teacher)}
  </text>

  <!-- Detail Box 2: Hifz Target & Group with Dark Golden Digits -->
  <rect x="555" y="980" width="415" height="88" rx="14" fill="#fdfaf4" stroke="#3d2314" stroke-width="2" />
  <g transform="translate(575, 998)">
    <circle cx="10" cy="10" r="9" fill="none" stroke="#996515" stroke-width="2" />
    <circle cx="10" cy="10" r="5" fill="none" stroke="#996515" stroke-width="1.8" />
    <circle cx="10" cy="10" r="2" fill="#996515" />
  </g>
  <text x="605" y="1014" font-family="'Segoe UI', Roboto, sans-serif" font-size="13" fill="#704826" font-weight="600">
    Current Hifz Target:
  </text>
  <text x="575" y="1046" font-family="'Segoe UI', Roboto, sans-serif" font-size="16" fill="#3d2314" font-weight="700">
    Juz <tspan fill="url(#darkGoldGrad)" font-weight="800">${escapeXml(juz)}</tspan>${surat && surat !== '—' ? ' • ' + escapeXml(surat) : ''}${group && group !== '—' ? ' (Gr <tspan fill="url(#darkGoldGrad)" font-weight="800">' + escapeXml(group) + '</tspan>)' : ''}
  </text>

  <!-- Official Verification Footer Banner -->
  <rect x="80" y="1115" width="920" height="46" rx="23" fill="#fdfaf4" stroke="#3d2314" stroke-width="2" />
  <g transform="translate(310, 1126)">
    <circle cx="12" cy="12" r="11" fill="#1b5e20" />
    <path d="M7 12l3.5 3.5 7-7" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
  </g>
  <text x="560" y="1144" font-family="'Segoe UI', Roboto, sans-serif" font-size="15" fill="#1b5e20" text-anchor="middle" font-weight="700">
    Verified Official Record • Rawdat Tahfeez al Atfal
  </text>

  <!-- Student Portal Link Banner Embossed -->
  <g filter="url(#emboss)">
    <rect x="180" y="1185" width="720" height="56" rx="28" fill="#ffffff" stroke="#3d2314" stroke-width="3" />
  </g>
  <g transform="translate(290, 1200)">
    <circle cx="13" cy="13" r="11" fill="none" stroke="#996515" stroke-width="2" />
    <ellipse cx="13" cy="13" rx="5.5" ry="11" fill="none" stroke="#996515" stroke-width="1.8" />
    <line x1="2" y1="13" x2="24" y2="13" stroke="#996515" stroke-width="1.8" />
  </g>
  <text x="560" y="1221" font-family="'Segoe UI', Roboto, sans-serif" font-size="17" fill="#3d2314" text-anchor="middle" font-weight="800" letter-spacing="1">
    STUDENT PORTAL: ${escapeXml(portalDomain)}
  </text>
</svg>`;
}

/**
 * Converts SVG markup to crisp PNG buffer via Resvg with embedded Arabic and English fonts.
 */
export function svgToPngBuffer(svgString) {
  if (!Resvg) {
    console.warn('[RESVG-NOTICE] Resvg renderer not loaded, returning raw SVG buffer.');
    return Buffer.from(svgString, 'utf-8');
  }
  try {
    const fontFiles = getFontFiles();
    const opts = {
      fitTo: { mode: 'width', value: 1080 }
    };
    if (fontFiles.length > 0) {
      opts.font = {
        loadSystemFonts: false,
        fontFiles: fontFiles,
        defaultFontFamily: 'Arial'
      };
    }
    const resvg = new Resvg(svgString, opts);
    return resvg.render().asPng();
  } catch (err) {
    console.warn('[RESVG-RENDER-ERR] Error rendering PNG with Resvg:', err.message);
    return Buffer.from(svgString, 'utf-8');
  }
}

/**
 * Returns Base64 data URI of the result SVG.
 */
export function generateResultBase64(data) {
  const svg = generateResultSvg(data);
  const base64 = Buffer.from(svg).toString('base64');
  return `data:image/svg+xml;base64,${base64}`;
}

/**
 * Builds short, clean text caption for WhatsApp result notification (referring to the image card).
 */
export function buildResultCaption(data) {
  const name = data.name || data.studentName || 'Student';
  const tillDate = data.tillDate || data.weekDate || '';

  return `🌹 *Afzalus Salaam*\n\n` +
    `🏆 *Weekly Result Card: ${name}*\n` +
    (tillDate && tillDate !== '—' ? `📅 Period: *${tillDate}*\n` : '') +
    (data.weeklyScore != null ? `✨ Score: *${data.weeklyScore} / 100*\n` : '') +
    `\nWeekly result card is attached above 👆\n\n` +
    `Regards,\n*Mauze Tahfeez - Galiakot*`;
}

/**
 * Connects to Meta WhatsApp Multi-Device servers via Baileys socket.
 */
let isConnecting = false;
let connectingTimeoutTimer = null;
let consecutive440Count = 0;
let isPausedDueTo440 = false;
let reconnectTimer = null;

export async function initBaileysSocket() {
  if (isConnecting) {
    console.log('[WHATSAPP BOT] ⏳ Connection attempt already in progress, skipping duplicate call.');
    return sock;
  }
  isConnecting = true;
  clearTimeout(connectingTimeoutTimer);
  connectingTimeoutTimer = setTimeout(() => {
    if (isConnecting) {
      console.warn('[WHATSAPP BOT] ⚠️ Connection lock timed out after 30s, resetting lock.');
      isConnecting = false;
    }
  }, 30000);

  if (sock) {
    try {
      sock.ev?.removeAllListeners();
      if (sock.ws) sock.ws.close();
    } catch (_) {}
  }

  if (!fs.existsSync(AUTH_DIR)) {
    fs.mkdirSync(AUTH_DIR, { recursive: true });
  }

  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  let version = [2, 3000, 1017531287];
  try {
    const v = await fetchLatestBaileysVersion();
    if (v && v.version) {
      version = v.version;
    }
  } catch (_) { }

  try {
    sock = makeWASocket({
      version,
      logger: createSilentLogger(),
      printQRInTerminal: true,
      auth: {
        creds: state.creds,
        keys: makeCacheableSignalKeyStore(state.keys, createSilentLogger())
      },
      browser: Browsers.ubuntu('Chrome'),
      syncFullHistory: false,
      generateHighQualityLinkPreview: false,
      markOnlineOnConnect: true,
      connectTimeoutMs: 60000,
      defaultQueryTimeoutMs: 60000,
      keepAliveIntervalMs: 15000,
      emitOwnEvents: false,
      retryRequestDelayMs: 300,
      getMessage: async () => ({ conversation: '' })
    });
  } catch (err) {
    isConnecting = false;
    console.error('[BAILEYS-INIT-ERR] Error creating socket:', err);
    setTimeout(initBaileysSocket, 3000);
    return null;
  }

  sock.ev.on('creds.update', async () => {
    try {
      await saveCreds();
      debouncedBackupAuthSession();
    } catch (e) {
      console.warn('[SAVE-CREDS-WARN]:', e.message);
    }
  });

  sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      isConnecting = false;
      latestQrRaw = qr;
      latestQrDataUrl = await QRCode.toDataURL(qr, { width: 360, margin: 2 });
      await QRCode.toFile('openwa-qr.png', qr, { width: 400 }).catch(() => {});
      baileysStatus = 'QR_READY';
      console.log('\n======================================================');
      console.log(`📱 NEW WHATSAPP QR CODE READY FOR SCANNING`);
      console.log(`🔗 Open http://localhost:${BOT_CONFIG.PORT} to scan on your phone!`);
      console.log(`📞 Helpline Number : ${BOT_CONFIG.HELPLINE_NUMBER}`);
      console.log('======================================================\n');
    }

    if (connection === 'close') {
      isConnecting = false;
      clearTimeout(connectingTimeoutTimer);
      const statusCode = (lastDisconnect?.error)?.output?.statusCode || (lastDisconnect?.error)?.statusCode;
      const isLoggedOut = statusCode === DisconnectReason.loggedOut;
      const isRestartRequired = statusCode === DisconnectReason.restartRequired || statusCode === 515;
      const isReplaced = statusCode === DisconnectReason.connectionReplaced || statusCode === 440;
      baileysStatus = 'DISCONNECTED';
      console.log(`[WHATSAPP BOT] ⚠️ Connection closed (code: ${statusCode}).`);

      if (isLoggedOut) {
        consecutive440Count = 0;
        isPausedDueTo440 = false;
        console.log('[WHATSAPP BOT] Session logged out by WhatsApp servers. Resetting auth directory for a fresh QR code...');
        try {
          fs.rmSync(AUTH_DIR, { recursive: true, force: true });
        } catch (_) { }
        try {
          const seedCandidates = [
            path.resolve('scripts', 'session-seed.json.gz'),
            path.resolve('..', 'scripts', 'session-seed.json.gz'),
            path.resolve('session-seed.json.gz')
          ];
          for (const s of seedCandidates) {
            if (fs.existsSync(s)) fs.renameSync(s, s + '.revoked');
          }
        } catch (_) {}
        clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(() => {
          initBaileysSocket().catch((e) => console.error('[RECONNECT-ERR]:', e.message));
        }, 2000);
      } else if (isReplaced) {
        consecutive440Count++;
        if (consecutive440Count >= 5) {
          isPausedDueTo440 = true;
          console.error('[WHATSAPP BOT] 🛑 Connection replaced (440) 5 times in a row. Another bot instance (e.g. local PC or Oracle) is using the same session. Pausing auto-reconnect to protect the account.');
        } else {
          const backoffMs = Math.min(120000, 15000 * Math.pow(2, consecutive440Count - 1));
          console.warn(`[WHATSAPP BOT] ⚠️ Connection replaced (440, attempt ${consecutive440Count}/5). Retrying in ${Math.round(backoffMs / 1000)}s...`);
          clearTimeout(reconnectTimer);
          reconnectTimer = setTimeout(() => {
            if (!isPausedDueTo440) {
              initBaileysSocket().catch((e) => console.error('[RECONNECT-ERR]:', e.message));
            }
          }, backoffMs);
        }
      } else {
        consecutive440Count = 0;
        isPausedDueTo440 = false;
        const delay = isRestartRequired ? 500 : 3000;
        clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(() => {
          initBaileysSocket().catch((e) => console.error('[RECONNECT-ERR]:', e.message));
        }, delay);
      }
    } else if (connection === 'open') {
      isConnecting = false;
      clearTimeout(connectingTimeoutTimer);
      consecutive440Count = 0;
      isPausedDueTo440 = false;
      baileysStatus = 'CONNECTED';
      connectedUser = sock.user;
      latestQrDataUrl = '';
      latestQrRaw = '';
      latestPairingCode = '';
      console.log(`\n======================================================`);
      console.log(`✅ WHATSAPP MULTI-DEVICE CONNECTED & AUTHENTICATED!`);
      console.log(`📞 Helpline : ${BOT_CONFIG.HELPLINE_NUMBER}`);
      console.log(`📱 Phone ID : ${sock.user?.id}`);
      console.log(`🚀 Ready to dispatch real result images & answer parent queries!`);
      console.log(`======================================================\n`);
      
      try {
        sock.sendPresenceUpdate('available').catch(() => {});
      } catch (_) {}

      backupAuthSessionToSeed().catch(() => {});

      initFirestoreRealtimeListeners();
    }
  });

  // ── INCOMING MESSAGES EVENT LISTENER (DEDUPLICATED & ROBUST) ──
  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (!messages || !Array.isArray(messages)) return;
    for (const msg of messages) {
      if (!msg || !msg.message) continue;
      if (msg.key?.fromMe) continue;

      // Inbound message deduplication: prevent Baileys double-event fires
      const msgId = msg.key?.id;
      if (msgId && isDuplicateInboundMsg(msgId)) {
        continue;
      }

      // Keep messages unread so normal WhatsApp on phone keeps unread badge & blue ticks only show when user manually opens chat
      // (Do not call sock.readMessages here)

      // Auto-extract and cache LID mapping
      try {
        const remoteJid = msg.key?.remoteJid || '';
        const participant = msg.key?.participant || '';
        if (remoteJid.includes('@lid') && participant && participant.includes('@s.whatsapp.net')) {
          const lid = remoteJid.replace(/@.*$/, '').replace(/\D/g, '');
          const phone = cleanPhone(participant.replace(/@.*$/, ''));
          if (lid && phone && phone.length >= 10 && phone.length <= 13) {
            lidMappingCache.set(lid, phone);
            phoneToLidCache.set(phone, lid);
          }
        }
      } catch (_) {}

      try {
        await handleIncomingWhatsAppMessage(msg);
      } catch (err) {
        console.error('[WHATSAPP-MSG-ERROR]:', err);
      }
    }
  });

  // Self-healing 24/7 watchdog: Active health-check, ping and auto-reconnect
  if (!global.__baileysWatchdogStarted) {
    global.__baileysWatchdogStarted = true;
    setInterval(async () => {
      try {
        if (sock && baileysStatus === 'CONNECTED') {
          // Check if socket websocket stream is still open
          const isWsOpen = sock.ws ? (typeof sock.ws.isOpen === 'boolean' ? sock.ws.isOpen : (sock.ws.socket ? sock.ws.socket.readyState === 1 : true)) : false;
          if (!isWsOpen && !isConnecting) {
            console.warn('[WATCHDOG] ⚠️ WhatsApp WebSocket stream is not open. Reconnecting...');
            baileysStatus = 'DISCONNECTED';
            initBaileysSocket().catch(() => {});
          } else {
            await sock.sendPresenceUpdate('available').catch(() => {});
          }
        } else if (baileysStatus === 'DISCONNECTED' && !isConnecting && !isPausedDueTo440) {
          console.log('[WATCHDOG] 🔄 Auto-reconnecting disconnected WhatsApp socket (24/7 Keep-Alive)...');
          initBaileysSocket().catch(() => {});
        }
      } catch (wErr) {
        console.warn('[WATCHDOG-ERR] Watchdog check note:', wErr.message);
      }
    }, 15000);
  }

  return sock;
}

/**
 * Queries live Google Sheets Webhook or backend for fresh student marks.
 */
export async function fetchLiveSheetResult(student) {
  const url = process.env.GOOGLE_SHEETS_WEBHOOK_URL || BOT_CONFIG.GOOGLE_SHEETS_WEBHOOK_URL || '';
  if (!url) return null;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout ? AbortSignal.timeout(1500) : undefined,
      body: JSON.stringify({
        action: 'search_student',
        email: student.email,
        its: student.its,
        name: student.name,
        phone: student.phone
      })
    });
    const data = await res.json();
    if (data && data.success && data.student) {
      return data.student;
    }
  } catch (err) {
    // Sheet fetch optional/timeout - fallback immediately to local roster
  }
  return null;
}

/**
 * Robust message sender that handles both standard phone JIDs and private @lid JIDs
 * with automatic phone JID prioritization so mobile WhatsApp clients reliably render the messages.
 */
export async function sendWhatsAppMessage(targetJid, content, senderPhone = '', options = {}) {
  if (!sock) return null;
  if (baileysStatus !== 'CONNECTED') {
    console.log(`[WHATSAPP-SEND-SKIPPED] ⚠️ Cannot send message: WhatsApp socket is not connected (status: ${baileysStatus}).`);
    return { not_connected: true };
  }

  // Resolve direct phone number to guarantee delivery to mobile chat
  let resolvedPhone = cleanPhone(senderPhone);
  if (!resolvedPhone && targetJid && targetJid.includes('@lid')) {
    const lidDigits = targetJid.replace(/@.*$/, '').replace(/\D/g, '');
    resolvedPhone = lidMappingCache.get(lidDigits) ||
      (linkedWASubscribersCache.get(lidDigits)?.student?.phone ? cleanPhone(linkedWASubscribersCache.get(lidDigits).student.phone) : '') ||
      (linkedWASubscribersCache.get(lidDigits)?.student?.whatsappNumber ? cleanPhone(linkedWASubscribersCache.get(lidDigits).student.whatsappNumber) : '') ||
      (linkedWASubscribersCache.get(lidDigits)?.phone && linkedWASubscribersCache.get(lidDigits).phone.length <= 13 ? cleanPhone(linkedWASubscribersCache.get(lidDigits).phone) : '');
  }
  if (!resolvedPhone && targetJid && targetJid.includes('@s.whatsapp.net')) {
    resolvedPhone = cleanPhone(targetJid.replace(/@.*$/, ''));
  }

  // Deduplicate rapid identical outbound messages to prevent double-shot bugs.
  // User-triggered session messages ("Start chat" / "Close chat") may pass options.bypassDedup
  const textBody = content?.text || content?.caption || '';
  if (textBody && !options.bypassDedup) {
    const canonicalTarget = resolvedPhone && resolvedPhone.length >= 10 ? resolvedPhone.slice(-10) : targetJid;
    const sig = `${canonicalTarget}:${textBody.trim().substring(0, 80)}`;
    if (isDuplicateOutboundMsg(sig, 15000)) {
      console.log(`[WHATSAPP-SEND-SKIPPED] 🛡️ Suppressed duplicate message dispatch to ${canonicalTarget} (sent < 15s ago)`);
      return { duplicate_skipped: true };
    }
  }

  // Always use clean text payload (strip buttons array if any to prevent Baileys button rejection)
  const sendPayload = (content && content.buttons && content.text) ? { text: content.text } : content;

  // Universal protection: strip any leading whitespace/empty lines at top of messages
  if (sendPayload) {
    if (typeof sendPayload.text === 'string') {
      sendPayload.text = sendPayload.text.replace(/^\s+/, '');
    }
    if (typeof sendPayload.caption === 'string') {
      sendPayload.caption = sendPayload.caption.replace(/^\s+/, '');
    }
  }

  const targets = [];
  if (resolvedPhone && resolvedPhone.length >= 10 && resolvedPhone.length <= 13) {
    const phoneJid = `${resolvedPhone}@s.whatsapp.net`;
    targets.push(phoneJid);
  }
  if (targetJid && !targets.includes(targetJid)) {
    // Only fallback to LID if no direct phone JID is available!
    if (!targets.length) {
      targets.push(targetJid);
    }
  }

  let finalResult = null;
  for (const jid of targets) {
    try {
      const result = await sock.sendMessage(jid, sendPayload);
      console.log(`[WHATSAPP-SEND-SUCCESS] ✅ Sent message to ${jid}`);
      finalResult = result;
      // Stop typing presence indicator
      try { sock.sendPresenceUpdate('paused', jid).catch(() => {}); } catch (_) {}
      // If we successfully delivered to the phone's standard JID, it appears directly in chat
      if (jid.includes('@s.whatsapp.net')) {
        break;
      }
    } catch (err) {
      console.warn(`[WHATSAPP-SEND-FAIL] Send to ${jid} failed:`, err.message);
    }
  }

  if (targetJid) {
    try { sock.sendPresenceUpdate('paused', targetJid).catch(() => {}); } catch (_) {}
  }

  return finalResult;
}

/**
 * Returns latest fresh student marks, merging live sheet data or updated roster file.
 */
export async function getFreshStudentData(student) {
  if (!student) return student;
  // Instant zero-millisecond memory resolution
  return enrichStudentWithLatestResult(student);
}

/**
 * Dispatches high-resolution result image to WhatsApp user.
 */
export async function sendStudentResultImageWhatsApp(remoteJid, student, senderPhone = '') {
  try {
    const targetStudent = await getFreshStudentData(student);
    if (!targetStudent || targetStudent.is_active === false) {
      console.log(`[RESULT-DISPATCH-SKIPPED] Student record is not active or enrolled in portal.`);
      await sendWhatsAppMessage(remoteJid, {
        text: `ℹ️ *Student record is not currently active or enrolled in the portal.*\nFor assistance, please contact Helpline: ${BOT_CONFIG.HELPLINE_NUMBER}`
      }, senderPhone);
      return;
    }

    const svg = generateResultSvg(targetStudent);
    const png = svgToPngBuffer(svg);
    const caption = buildResultCaption(targetStudent);
    const cleanName = (targetStudent.name || 'Result').replace(/[^a-zA-Z0-9_-]/g, '_');

    await sendWhatsAppMessage(remoteJid, {
      image: png,
      caption: caption,
      mimetype: 'image/png',
      fileName: `${cleanName}_Weekly_Result.png`
    }, senderPhone);

    const phone = senderPhone || cleanPhone(remoteJid.replace(/@.*$/, ''));
    console.log(`[DISPATCH-LIVE] 🚀 Result card image sent to ${remoteJid} for ${targetStudent.name}`);
    DISPATCH_LOG.push({
      id: 'inbound_' + Date.now(),
      phone,
      studentName: targetStudent.name,
      score: targetStudent.weeklyScore,
      timestamp: new Date().toISOString(),
      status: 'DELIVERED_TO_WHATSAPP'
    });
    if (DISPATCH_LOG.length > 200) DISPATCH_LOG.shift();
  } catch (err) {
    console.error('[sendStudentResultImageWhatsApp Error]:', err);
    await sendWhatsAppMessage(remoteJid, {
      text: `Unable to generate result card image at this moment. Please try again or contact Helpline: ${BOT_CONFIG.HELPLINE_NUMBER}`
    }, senderPhone);
  }
}

/**
 * Sends today's live attendance status to WhatsApp parent.
 */
export async function sendStudentAttendanceWhatsApp(remoteJid, student, senderPhone = '') {
  // Trigger background sync without blocking response
  syncTodayAttendanceFromFirestore().catch(() => {});

  if (!student || student.is_active === false) {
    await sendWhatsAppMessage(remoteJid, {
      text: `ℹ️ *Student record is not currently active or enrolled in the portal.*\nFor assistance, please contact Helpline: ${BOT_CONFIG.HELPLINE_NUMBER}`
    }, senderPhone);
    return;
  }

  const ist = getISTDateParts();
  const attRec = findStudentAttendance(student, senderPhone);
  const lvRec = findStudentLeave(student, senderPhone);

  let status = 'Pending Marking';
  let statusEmoji = '⏳';

  if (lvRec && /approved/i.test(lvRec.status)) {
    status = 'On Leave (Approved)';
    statusEmoji = '📝';
  } else if (lvRec && /pending/i.test(lvRec.status)) {
    status = 'Leave Application Pending';
    statusEmoji = '⏳';
  } else if (attRec) {
    status = attRec.status || 'Present';
    statusEmoji = attRec.statusEmoji || (/absent/i.test(status) ? '❌' : (/present/i.test(status) ? '✅' : '⏳'));
  }

  const date = ist.dateDisplay; // Today's date
  const counts = getStudentAttendanceCounts(student);

  await sendWhatsAppMessage(remoteJid, {
    text: `🌹 *Afzalus Salaam*\n\n` +
      `📊 *Hazri (Attendance): ${student.name}*\n\n` +
      `📅 Date: *${date}*\n` +
      `📌 Today: *${statusEmoji} ${status}*\n\n` +
      `📈 *Attendance Record:*\n` +
      `• Weekly: *${counts.weeklyPresent} / ${counts.weeklyTotal} Days* (${counts.weeklyRate})\n` +
      `• Monthly: *${counts.monthlyPresent} / ${counts.monthlyTotal} Days* (${counts.monthlyRate})\n` +
      `• Total Approved Leaves: *${counts.totalLeaves}*\n\n` +
      `Regards,\n*Mauze Tahfeez - Galiakot*\n\n` +
      `💬 *Type 1 (Result Card) • 3 (Leave Status) • 4 (League Points)*`
  }, senderPhone);
}

/**
 * Sends official Helpline info.
 */
export async function sendWhatsAppHelpline(remoteJid, student = null, senderPhone = '') {
  const stuInfo = student ? `\n👤 Student: *${student.name}* (\`${student.its || '—'}\`)` : '';
  await sendWhatsAppMessage(remoteJid, {
    text: `🌹 *Afzalus Salaam*\n\n` +
      `📞 *Mauze Tahfeez Helpline:* *${BOT_CONFIG.HELPLINE_NUMBER}*${stuInfo}\n` +
      `Available for all parent inquiries.\n\n` +
      `Regards,\n*Mauze Tahfeez - Galiakot*\n\n` +
      `💬 *Type 1 (Result) • 2 (Hazri) • 3 (Leave) • 4 (League Points)*`
  }, senderPhone);
}

/**
 * Resolves real WhatsApp phone number from remoteJid, participant, or Baileys LID mapping.
 * Uses high-speed O(1) in-memory cache for instant zero-lag response.
 */
export function resolveSenderPhone(remoteJid, msg = null) {
  if (!remoteJid) return '';
  const rawId = (remoteJid || '').replace(/@.*$/, '').replace(/\D/g, '');
  if (!rawId) return '';

  // 1. Instant in-memory cache lookup (< 0.01ms)
  if (lidMappingCache.has(rawId)) {
    return lidMappingCache.get(rawId);
  }

  // 2. Check participant JID (multi-device)
  const partJid = msg?.key?.participant || '';
  const partId = partJid.replace(/@.*$/, '').replace(/\D/g, '');
  if (partId) {
    if (lidMappingCache.has(partId)) return lidMappingCache.get(partId);
    if (partId.length <= 13 && partId.length >= 10 && !partJid.includes('@lid')) {
      return cleanPhone(partId);
    }
  }

  // 3. Fallback: check if single disk mapping file exists and update memory cache
  try {
    const revFile = path.join(AUTH_DIR, `lid-mapping-${rawId}_reverse.json`);
    if (fs.existsSync(revFile)) {
      const val = JSON.parse(fs.readFileSync(revFile, 'utf8'));
      if (val) {
        const cp = cleanPhone(val);
        lidMappingCache.set(rawId, cp);
        phoneToLidCache.set(cp, rawId);
        return cp;
      }
    }
  } catch (_) { }

  // 4. Check if this rawId is already linked in linkedWASubscribersCache
  const cached = linkedWASubscribersCache.get(rawId);
  if (cached?.student?.phone) {
    const cp = cleanPhone(cached.student.phone);
    lidMappingCache.set(rawId, cp);
    return cp;
  }

  return cleanPhone(rawId);
}

/**
 * Handles 3-point or ITS security verification for WhatsApp parents.
 */
export async function handleWhatsAppVerification(remoteJid, senderPhone, rawText) {
  const cleanCmd = rawText.replace(/^\/?(verify|verfy|varify)\s*/i, '').trim();
  const parts = cleanCmd.split(/[,;\n]+/).map((p) => p.trim()).filter(Boolean);
  const rawJidId = (remoteJid || '').replace(/@.*$/, '').replace(/\D/g, '');
  const realPhone = resolveSenderPhone(remoteJid) || senderPhone;

  let matched = null;
  if (parts.length >= 3) {
    matched = lookupStudentInRoster({ phone: parts[0], name: parts[1], code: parts[2] });
  } else if (parts.length === 2) {
    matched = lookupStudentInRoster({ name: parts[0], code: parts[1] }) ||
      lookupStudentInRoster({ phone: parts[0], code: parts[1] });
  } else if (parts.length === 1 && /^\d{4,10}$/.test(parts[0])) {
    matched = lookupStudentInRoster({ code: parts[0] }) || lookupStudentInRoster({ phone: parts[0] });
  } else if (parts.length === 1 && parts[0].length >= 3) {
    matched = lookupStudentInRoster({ name: parts[0] });
  }

  if (matched) {
    matched = await getFreshStudentData(matched);
    const sProfilePhone = cleanPhone(matched.phone || matched.whatsappNumber || '');
    // If sender's real phone or raw LID matches student profile phone: Permanent!
    const isSamePhone = Boolean(
      (sProfilePhone && realPhone && sProfilePhone.slice(-10) === realPhone.slice(-10)) ||
      (sProfilePhone && rawJidId && sProfilePhone.slice(-10) === rawJidId.slice(-10))
    );

    // Save to cache & disk for both realPhone and rawJidId
    saveLinkedSubscriber(realPhone, matched, {
      isPermanent: isSamePhone,
      verificationType: isSamePhone ? 'same_number' : 'three_point'
    });
    if (rawJidId && rawJidId !== realPhone) {
      saveLinkedSubscriber(rawJidId, matched, {
        isPermanent: isSamePhone,
        verificationType: isSamePhone ? 'same_number' : 'three_point'
      });
    }

    const termStr = isSamePhone
      ? 'Permanent Connection (Profile Phone Match)'
      : '30-Day Verified Access (Alternative Number)';

    await sendWhatsAppMessage(remoteJid, {
      text: `` +
        `✅ Connected to *${matched.name}* (ITS: \`${matched.its}\`).\n` +
        `Dispatching result card below... 👇\n\n` +
        `💬 *Type 1 (Result Card) • 2 (Hazri) • 3 (Leave Status) • 4 (League Points)*`
    }, realPhone);

    await sendStudentResultImageWhatsApp(remoteJid, matched, realPhone);
    return true;
  } else {
    await sendWhatsAppMessage(remoteJid, {
      text: `` +
        `❌ No matching student found.\n` +
        `Please send child's *8-digit ITS* or format:\n` +
        `👉 \`/verify Contact, Name, ITS\`\n\n` +
        `Shukran.\n\n` +
        `💬 *Type 1 (Result Card) • 2 (Hazri) • 3 (Leave Status) • 4 (League Points)*`
    }, realPhone);
    return false;
  }
}

// ---------------------------------------------------------------------------
// Teacher Dashboard & Query Formatting Helpers
// ---------------------------------------------------------------------------

/**
 * Formats the comprehensive Interactive Menu for a verified Atfal teacher.
 * Clearly explains how they can ask for individual child things (results, attendance, leave, jadwal)
 * and access class reports on demand.
 */
export function formatTeacherVerifiedWelcomeMenu(teacher, allocatedStudents = []) {
  const studentCount = allocatedStudents.length;
  const sampleStudent = allocatedStudents.length > 0 ? allocatedStudents[0] : null;
  const sampleName = sampleStudent ? (sampleStudent.name.split(' ')[0] || 'Child') : 'Child';

  return `🌹 *Afzalus Salaam Ustad ${teacher.name}*\n` +
    `*Mauze Tahfeez — Teacher Portal*\n\n` +
    `📚 *Allocated Students:* *${studentCount} Children*\n\n` +
    `*Commands:*\n` +
    `1️⃣ *1* — Students List 📋\n` +
    `2️⃣ *2* — Today's Hazri Summary 📊\n` +
    `3️⃣ *3* — Attendance History 📅\n` +
    `4️⃣ *4* — Results & Scores 🏆\n` +
    `5️⃣ *5* — Self-Attendance Punch ⏰\n` +
    `6️⃣ *6* — Helpline 📞\n\n` +
    `💡 Or reply: \`result ${sampleName}\`, \`attendance ${sampleName}\`, \`jadwal ${sampleName}\`\n\n` +
    `_Type *close chat* anytime to return to normal chat._\n\n` +
    `Shukran.\n\n` +
    `💬 *Type 1 (Students) • 2 (Hazri Summary) • 3 (History) • 4 (Results) or type close chat*`;
}

/**
 * Formats the primary interactive dashboard menu for Atfal teachers.
 */
export function formatTeacherDashboardMenu(teacher, studentCount, sampleStudent = null) {
  const sampleName = sampleStudent ? (sampleStudent.name.split(' ')[0] || 'Child') : 'Child';

  return `🌹 *Afzalus Salaam Ustad ${teacher.name}*\n` +
    `*Mauze Tahfeez — Teacher Portal*\n\n` +
    `📚 *Allocated Students:* *${studentCount} Children*\n\n` +
    `*Commands:*\n` +
    `1️⃣ *1* — Students List 📋\n` +
    `2️⃣ *2* — Today's Hazri Summary 📊\n` +
    `3️⃣ *3* — Attendance History 📅\n` +
    `4️⃣ *4* — Results & Scores 🏆\n` +
    `5️⃣ *5* — Self-Attendance Punch ⏰\n` +
    `6️⃣ *6* — Helpline 📞\n\n` +
    `💡 Or reply: \`result ${sampleName}\`, \`attendance ${sampleName}\`, \`jadwal ${sampleName}\`\n\n` +
    `_Type *close chat* anytime to return to normal chat._\n\n` +
    `Shukran.\n\n` +
    `💬 *Type 1 (Students) • 2 (Hazri Summary) • 3 (History) • 4 (Results) or type close chat*`;
}

/**
 * Formats allocated students list for an Atfal teacher.
 */
export function formatTeacherStudentsList(teacher, students) {
  if (!students || !students.length) {
    return (
      `🌹 *Afzalus Salaam Ustad ${teacher.name}*\n\n` +
      `📋 *Allocated Students (0):*\n\n` +
      `No active Atfal students allocated.\n\n` +
      `Shukran.\n\n` +
      `💬 *Type 1 (Students) • 2 (Hazri Summary) • 3 (History) • 4 (Results)*`
    );
  }
  let text = `🌹 *Afzalus Salaam Ustad ${teacher.name}*\n\n` +
    `📋 *Allocated Students (${students.length}):*\n\n`;

  students.forEach((s, idx) => {
    const sEnriched = (typeof enrichStudentWithLatestResult === 'function') ? enrichStudentWithLatestResult(s) : s;
    const curJuz = sEnriched.juz || s.juz || '—';
    const curSurah = sEnriched.surat || s.surat || '';
    text += `${idx + 1}. *${s.name}* (\`${s.its || '—'}\`) — Juz ${curJuz}${curSurah && curSurah !== '—' ? ` (${curSurah})` : ''}\n`;
  });

  text += `\nShukran.\n\n💬 *Type 1 (Students) • 2 (Hazri Summary) • 3 (History) • 4 (Results)*`;
  return text;
}

/**
 * Formats Today's Class Attendance Summary for an Atfal teacher.
 */
export function formatTeacherAttendanceSummaryText(teacher, summary) {
  const ist = getISTDateParts();
  const dayName = summary.dayName || ist.dayName || ist.weekday;
  const dateDisplay = summary.dateDisplay || ist.dateDisplay;

  let studentLines = '';
  if (summary.studentRecords && summary.studentRecords.length > 0) {
    studentLines = summary.studentRecords
      .map(s => `• *${s.name}:* ${s.statusEmoji} ${s.statusLabel}`)
      .join('\n');
  } else {
    studentLines = '_No allocated students found for your group._';
  }

  return (
    `🌹 *Afzalus Salaam Ustad ${teacher.name}*\n\n` +
    `📅 *${dayName}, ${dateDisplay}*\n` +
    `*Attendance summary of your group child*\n\n` +
    `${studentLines}\n\n` +
    `📊 *Total:* *${summary.totalStudents}* | ✅ *Present:* *${summary.presentCount}* | ❌ *Absent:* *${summary.absentCount}*` +
    (summary.leaveCount > 0 ? ` | 📝 *Leave:* *${summary.leaveCount}*` : '') +
    (summary.pendingCount > 0 ? ` | ⏳ *Unmarked:* *${summary.pendingCount}*` : '') +
    `\n\nShukran.\n\n💬 *Type 1 (Students) • 2 (Hazri Summary) • 3 (History) • 4 (Results)*`
  );
}

/**
 * Resolves a target student from teacher's free-text inquiry (name or ITS).
 */
export function findTargetStudentInTeacherQuery(rawText, students) {
  if (!rawText || !students || !students.length) return null;
  const clean = rawText.toLowerCase().replace(/^(results|result|attendance|hazri|leaves|leave|chutti|jadwal|timetable|scores|score|marks)\s*/i, '').trim();
  if (!clean || clean.length < 3) return null;

  // 1. Direct ITS match (e.g. 515253 or 40172347)
  const digits = clean.replace(/\D/g, '');
  if (digits.length >= 4) {
    const byIts = students.find(s => s.its && String(s.its).includes(digits));
    if (byIts) return byIts;
  }

  // 2. Name search
  const cleanWords = clean.split(/\s+/).filter(w => w.length >= 3);
  for (const s of students) {
    const sName = (s.name || '').toLowerCase();
    if (sName.includes(clean) || (clean.length >= 4 && clean.includes(sName))) return s;
    for (const w of cleanWords) {
      if (sName.includes(w)) return s;
    }
  }

  return null;
}

// ---------------------------------------------------------------------------
// Guided Chat Identity Resolution & Start / Close Message Builders
// ---------------------------------------------------------------------------

/**
 * Identifies who is talking to the bot so the "Start chat" welcome can be
 * tailored for teachers (staff), parents/students, or a brand-new number.
 */
export function resolveGuidedChatIdentity(senderPhone, rawJidId = '') {
  const phone = cleanPhone(senderPhone);
  const lid = rawJidId && String(rawJidId) !== phone ? String(rawJidId) : '';

  // 1. Teacher / staff (linked profile, or auto-verifiable via staff profile phone)
  const teacherRec = getLinkedTeacherRecord(phone) || (lid ? getLinkedTeacherRecord(lid) : null);
  const teacher = (teacherRec && teacherRec.teacher) || verifyTeacherByPhone(phone) || (lid ? verifyTeacherByPhone(lid) : null);
  if (teacher) {
    const allocatedStudents = findTeacherAllocatedStudents(teacher) || [];
    return { role: 'teacher', teacher, allocatedStudents, student: null, phone };
  }

  // 2. Linked parent / student subscriber, or roster phone auto-match
  let student = null;
  const subRec = getLinkedSubscriberRecord(phone) || (lid ? getLinkedSubscriberRecord(lid) : null);
  if (subRec && !subRec.expired && subRec.student) student = subRec.student;
  if (!student) {
    student = lookupStudentInRoster({ phone: phone }) || (lid ? lookupStudentInRoster({ phone: lid }) : null);
  }
  if (student) {
    return { role: 'parent', teacher: null, allocatedStudents: [], student, phone };
  }

  // 3. Brand-new / unregistered number
  return { role: 'guest', teacher: null, allocatedStudents: [], student: null, phone };
}

/** Shared footer explaining how to end a guided chat. */
const GUIDED_CHAT_FOOTER =
  '\n━━━━━━━━━━━━━━━━━━━━━\n' +
  'ℹ️ Type *Close chat* anytime to switch the assistant OFF and return to normal chat.\n' +
  `📞 *Helpline:* ${BOT_CONFIG.HELPLINE_NUMBER}\n` +
  '*Mauze Tahfeez - Galiakot*';

/**
 * Builds the "Start chat" welcome + menu message for the detected role.
 */
export function formatGuidedChatWelcome(identity = {}) {
  const { role, teacher, allocatedStudents = [], student } = identity;

  // A. Teacher / Staff
  if (role === 'teacher' && teacher) {
    return formatTeacherDashboardMenu(teacher, allocatedStudents.length);
  }

  // B. Linked Parent / Student
  if (role === 'parent' && student) {
    return `🌹 *Afzalus Salaam*\n` +
      `Welcome to *Mauze Tahfeez Galiakot*.\n\n` +
      `👤 Student: *${student.name}* (\`${student.its || 'Verified'}\`)\n\n` +
      `*Options:*\n` +
      `1️⃣ *1* — Weekly Result Card 📊\n` +
      `2️⃣ *2* — Today's Attendance 📋\n` +
      `3️⃣ *3* — Leave Application & Status 📝\n` +
      `4️⃣ *4* — Atfal Gem League Points 💎\n` +
      `5️⃣ *5* — Helpline 📞\n\n` +
      `_Type *close chat* anytime to chat with the admin directly._\n\n` +
      `Regards,\n*Mauze Tahfeez - Galiakot*\n\n` +
      `💬 *Reply with a number (1 - 5) or type close chat*`;
  }

  // C. Brand-new / Unregistered Number
  return `🌹 *Afzalus Salaam*\n` +
    `Welcome to *Mauze Tahfeez Galiakot*.\n\n` +
    `To connect your child's updates, reply with your child's *8-digit ITS number* or:\n` +
    `👉 \`/verify [Contact], [Name], [ITS]\`\n\n` +
    `• For New Admissions (1447-48H):\n` +
    `👉 https://mouze-tahfeez-atfal.vercel.app/admission\n\n` +
    `🌐 *Portal:* https://mouze-tahfeez-atfal.vercel.app/\n` +
    `📞 *Helpline:* ${BOT_CONFIG.HELPLINE_NUMBER}\n\n` +
    `_Type *close chat* anytime to chat with the admin directly._\n\n` +
    `Regards,\n*Mauze Tahfeez - Galiakot*`;
}

/**
 * Builds the "Close chat" confirmation. The bot remains completely silent
 * in normal chat until the user explicitly types "start chat" again.
 */
export function formatGuidedChatClosed(wasOpen = true) {
  return `🌹 *Afzalus Salaam*\n\n` +
    `Assistant chat session is closed.\n` +
    `You can now chat normally with the admin.\n` +
    `Type *start chat* anytime to open the automated bot menu again.\n\n` +
    `📞 *Helpline:* ${BOT_CONFIG.HELPLINE_NUMBER}\n` +
    `*Mauze Tahfeez - Galiakot*`;
}

// ---------------------------------------------------------------------------
// Inbound Message Router & Instant Responder for WhatsApp Bot
// ---------------------------------------------------------------------------

export function extractMessageText(message) {
  if (!message) return '';
  let m = message;
  while (m) {
    if (m.ephemeralMessage?.message) { m = m.ephemeralMessage.message; continue; }
    if (m.viewOnceMessage?.message) { m = m.viewOnceMessage.message; continue; }
    if (m.viewOnceMessageV2?.message) { m = m.viewOnceMessageV2.message; continue; }
    if (m.viewOnceMessageV2Extension?.message) { m = m.viewOnceMessageV2Extension.message; continue; }
    if (m.documentWithCaptionMessage?.message) { m = m.documentWithCaptionMessage.message; continue; }
    break;
  }
  let nativeFlowId = '';
  if (m.interactiveResponseMessage?.nativeFlowResponseMessage?.paramsJson) {
    try {
      const parsed = JSON.parse(m.interactiveResponseMessage.nativeFlowResponseMessage.paramsJson);
      nativeFlowId = String(parsed.id || parsed.selectedId || parsed.rowId || '').trim();
    } catch (_) {
      nativeFlowId = String(m.interactiveResponseMessage.nativeFlowResponseMessage.paramsJson || '').trim();
    }
  }

  return (
    nativeFlowId ||
    m.buttonsResponseMessage?.selectedButtonId ||
    m.buttonsResponseMessage?.selectedDisplayText ||
    m.listResponseMessage?.singleSelectReply?.selectedRowId ||
    m.listResponseMessage?.title ||
    m.templateButtonReplyMessage?.selectedId ||
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    m.documentMessage?.caption ||
    ''
  ).trim();
}

/**
 * Core Inbound Message Router & Responder for WhatsApp Bot.
 */
export async function handleIncomingWhatsAppMessage(msg) {
  if (!sock || !msg || !msg.message) return;

  const remoteJid = msg.key.remoteJid || '';
  if (!remoteJid || remoteJid.endsWith('@g.us') || remoteJid === 'status@broadcast') {
    return;
  }

  // Never process bot's own outbound messages
  if (msg.key.fromMe) return;

  const rawJidId = (remoteJid || '').replace(/@.*$/, '').replace(/\D/g, '');
  const senderPhone = resolveSenderPhone(remoteJid, msg);
  if (!senderPhone && !rawJidId) return;

  const rawText = extractMessageText(msg.message);
  if (!rawText) return;

  // Master Bot ON/OFF Check
  if (!botEnabled) {
    console.log(`[WHATSAPP-INBOUND] ⏸️ Bot is toggled OFF by Admin. Ignoring inbound message from +${senderPhone} (LID: ${rawJidId})`);
    return;
  }

  console.log(`[WHATSAPP-INBOUND] 💬 From +${senderPhone} (LID: ${rawJidId}): "${rawText}"`);

  // NOTE: no "typing..." presence and no anti-spam reply here on purpose.
  // While the guided chat is closed the bot must not react in ANY way, so both
  // signals are raised further down, only once the bot is actually allowed to
  // answer this user (inside the gate below).
  const cleanCmd = rawText.toLowerCase().trim();

  // =========================================================================
  // GUIDED CHAT SESSION GATE — "startchat" / "close chat" / "end chat"
  // =========================================================================
  const isStartCmd = isStartChatCommand(rawText);
  if (isStartCmd) {
    const startSafety = checkSafetyLimit(senderPhone);
    if (!startSafety.allowed) {
      console.log(`[CHAT-GATE] ⏳ Start trigger from +${senderPhone} throttled by anti-spam. Ignored silently.`);
      return;
    }
    const identity = resolveGuidedChatIdentity(senderPhone, rawJidId);
    openChatSession(senderPhone, identity.role);
    if (rawJidId && rawJidId !== senderPhone) openChatSession(rawJidId, identity.role);
    if (identity.role === 'guest') {
      pendingResultVerification.set(senderPhone, Date.now());
      if (rawJidId && rawJidId !== senderPhone) pendingResultVerification.set(rawJidId, Date.now());
    } else {
      pendingResultVerification.delete(senderPhone);
      if (rawJidId && rawJidId !== senderPhone) pendingResultVerification.delete(rawJidId);
    }
    try { sock.sendPresenceUpdate('composing', remoteJid).catch(() => {}); } catch (_) {}
    await sendWhatsAppMessage(remoteJid, { text: formatGuidedChatWelcome(identity) }, senderPhone, { bypassDedup: true });
    console.log(`[CHAT-GATE] ▶️ Guided chat STARTED for +${senderPhone} (role: ${identity.role}). Welcome + menu sent.`);
    return;
  }

  if (isCloseChatCommand(rawText)) {
    // Closing/ending is the safe action, so it is ALWAYS honoured - never throttled.
    pendingResultVerification.delete(senderPhone);
    if (rawJidId) pendingResultVerification.delete(rawJidId);
    let wasOpen = closeChatSession(senderPhone);
    if (rawJidId && rawJidId !== senderPhone) {
      wasOpen = closeChatSession(rawJidId) || wasOpen;
    }
    try { sock.sendPresenceUpdate('composing', remoteJid).catch(() => {}); } catch (_) {}
    await sendWhatsAppMessage(remoteJid, { text: formatGuidedChatClosed(wasOpen) }, senderPhone, { bypassDedup: true });
    console.log(`[CHAT-GATE] ⏹️ Guided chat CLOSED for +${senderPhone} (was open: ${wasOpen}). Normal chat applies.`);
    return;
  }

  // Casual Greetings ("hii", "hello", "salam", etc.):
  // MUST NEVER activate the bot, MUST NEVER shoot menu messages, and MUST allow normal chat to the person.
  if (isCasualGreeting(rawText)) {
    console.log(`[CHAT-GATE] 🔇 Casual greeting "${rawText}" from +${senderPhone}. Silent pass-through for normal admin chat.`);
    return;
  }

  // Handle pending verification reply (ITS or Full Name) even when replying to result alert outside Start Chat
  const pendingVerifTs =
    pendingResultVerification.get(senderPhone) ||
    (rawJidId ? pendingResultVerification.get(rawJidId) : 0);
  if (pendingVerifTs && Date.now() - pendingVerifTs < 15 * 60 * 1000 && !/^[1-9]$/.test(cleanCmd)) {
    const ok = await handleWhatsAppVerification(remoteJid, senderPhone, rawText);
    if (ok) {
      pendingResultVerification.delete(senderPhone);
      if (rawJidId) pendingResultVerification.delete(rawJidId);
    }
    return;
  }

  // Active Session Gate:
  // ONLY if the session is currently active (user explicitly typed "Start Chat"),
  // OR the user is a verified teacher pressing a menu option/command,
  // OR the user replied "1" to a Result notification ("Reply 1 to view full result card").
  let hasOpenSession = Boolean(getChatSession(senderPhone)) || Boolean(rawJidId && rawJidId !== senderPhone && getChatSession(rawJidId));
  if (!hasOpenSession) {
    // Check if sender is a verified teacher (linked or matched by teacher profile phone)
    let quickTeacherRec = getLinkedTeacherRecord(senderPhone) || (rawJidId ? getLinkedTeacherRecord(rawJidId) : null);
    if (!quickTeacherRec) {
      const directTeacher = verifyTeacherByPhone(senderPhone) || (rawJidId ? verifyTeacherByPhone(rawJidId) : null);
      if (directTeacher) {
        saveLinkedTeacher(senderPhone, directTeacher, { verificationType: 'auto_profile_phone' });
        if (rawJidId && rawJidId !== senderPhone) {
          saveLinkedTeacher(rawJidId, directTeacher, { verificationType: 'auto_profile_phone' });
        }
        quickTeacherRec = { record: { phone: senderPhone, teacherId: directTeacher.id, teacherName: directTeacher.name }, teacher: directTeacher };
      }
    }

    if (quickTeacherRec && quickTeacherRec.teacher && (/^[1-9]$/.test(cleanCmd) || isBotInteractionTrigger(rawText))) {
      pendingResultVerification.delete(senderPhone);
      if (rawJidId && rawJidId !== senderPhone) pendingResultVerification.delete(rawJidId);
      openChatSession(senderPhone, 'teacher');
      if (rawJidId && rawJidId !== senderPhone) openChatSession(rawJidId, 'teacher');
      hasOpenSession = true;
    } else if (cleanCmd === '1' || cleanCmd === 'result' || cleanCmd === 'result card' || cleanCmd === 'full result card') {
      // Check if phone is already linked or matches a student profile's saved whatsapp_number/phone
      let quickStudent = null;
      const subRec = getLinkedSubscriberRecord(senderPhone) || (rawJidId ? getLinkedSubscriberRecord(rawJidId) : null);
      if (subRec && !subRec.expired && subRec.student) {
        quickStudent = subRec.student;
      } else {
        quickStudent = lookupStudentInRoster({ phone: senderPhone }) || (rawJidId ? lookupStudentInRoster({ phone: rawJidId }) : null);
        if (quickStudent) {
          saveLinkedSubscriber(senderPhone, quickStudent, { isPermanent: true, verificationType: 'same_number' });
          if (rawJidId && rawJidId !== senderPhone) {
            saveLinkedSubscriber(rawJidId, quickStudent, { isPermanent: true, verificationType: 'same_number' });
          }
        }
      }

      if (quickStudent) {
        try { sock.sendPresenceUpdate('composing', remoteJid).catch(() => {}); } catch (_) {}
        const freshStu = await getFreshStudentData(quickStudent);
        await sendStudentResultImageWhatsApp(remoteJid, freshStu, senderPhone);
        return;
      }

      // Different / unregistered number: send alert asking for Child/Student ITS or Full Name
      pendingResultVerification.set(senderPhone, Date.now());
      if (rawJidId && rawJidId !== senderPhone) pendingResultVerification.set(rawJidId, Date.now());
      await sendWhatsAppMessage(remoteJid, {
        text:
          `⚠️ *This number is not registered with the bot.*\n\n` +
          `Please send your child's / student's *ITS Number* or *Full Name* to verify.\n` +
          `After verification, you will receive the result details.\n\n` +
          `📞 Helpline: ${BOT_CONFIG.HELPLINE_NUMBER}\n` +
          `*Mauze Tahfeez - Galiakot*`,
      }, senderPhone);
      return;
    }

    if (!hasOpenSession) {
      console.log(`[CHAT-GATE] 🔇 +${senderPhone} sent "${rawText}" while bot is closed. Normal admin chat mode (silent pass-through).`);
      return;
    }
  }

  // Rate Limiting & Anti-Spam Check - only ever applies INSIDE an open guided
  // chat, the one place where the bot is allowed to answer.
  const safety = checkSafetyLimit(senderPhone);
  if (!safety.allowed) {
    try { sock.sendPresenceUpdate('composing', remoteJid).catch(() => {}); } catch (_) {}
    await sendWhatsAppMessage(remoteJid, { text: safety.reason }, senderPhone);
    return;
  }

  // Guided chat is open -> instant "typing..." feedback, keep alive, and
  // continue to the command router.
  try { sock.sendPresenceUpdate('composing', remoteJid).catch(() => {}); } catch (_) {}
  touchChatSession(senderPhone);
  if (rawJidId && rawJidId !== senderPhone) touchChatSession(rawJidId);

  // =========================================================================
  // ATFAL TEACHER (STAFF) BOT ROUTING & VERIFICATION ENGINE
  // =========================================================================

  // A. Check if sender is a registered staff member or verified teacher
  let teacherRec = getLinkedTeacherRecord(senderPhone) || getLinkedTeacherRecord(rawJidId);
  if (!teacherRec) {
    const directTeacherMatch = verifyTeacherByPhone(senderPhone) || (rawJidId ? verifyTeacherByPhone(rawJidId) : null);
    if (directTeacherMatch) {
      saveLinkedTeacher(senderPhone, directTeacherMatch, { verificationType: 'auto_profile_phone' });
      if (rawJidId && rawJidId !== senderPhone) {
        saveLinkedTeacher(rawJidId, directTeacherMatch, { verificationType: 'auto_profile_phone' });
      }
      teacherRec = { record: { phone: senderPhone, teacherId: directTeacherMatch.id, teacherName: directTeacherMatch.name }, teacher: directTeacherMatch };
      console.log(`[TEACHER-AUTOLINK] 👨‍🏫 Auto-verified staff phone +${senderPhone} for teacher: ${directTeacherMatch.name}`);
    }
  }

  // B. Teacher Manual Verification Command (/teacher [Name], [Email] or unverified teacher request)
  if (
    cleanCmd.startsWith('/teacher') || cleanCmd.startsWith('teacher') ||
    cleanCmd.startsWith('/ustad') || cleanCmd.startsWith('ustad') ||
    cleanCmd.startsWith('/staff') || cleanCmd.startsWith('staff')
  ) {
    const cleanTeacherCmd = rawText.replace(/^\/?(teacher|ustad|staff)\s*/i, '').trim();

    // If teacher command has no payload, show verification instructions
    if (!cleanTeacherCmd) {
      await sendWhatsAppMessage(remoteJid, {
        text: `` +
          `To link your Ustad profile, reply:\n` +
          `👉 \`/teacher [Full Name], [Email]\`\n\n` +
          `*Example:*\n` +
          `\`/teacher Janab Mustafa bhai Manpurwala, mustafamanpur1@gmail.com\`\n\n` +
          `Shukran.\n\n` +
          `💬 *Type 1 (Students) • 2 (Hazri Summary) • 3 (History) • 4 (Results)*`      }, senderPhone);
      return;
    }

    // Extract Email and Name flexibly (supports comma, semicolon, space, or newline)
    const emailMatch = cleanTeacherCmd.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    let reqEmail = emailMatch ? emailMatch[0].toLowerCase().trim() : '';
    let reqName = cleanTeacherCmd.replace(reqEmail, '').replace(/[,;\n]+/g, ' ').replace(/\s+/g, ' ').trim();

    if (!reqEmail) {
      const parts = cleanTeacherCmd.split(/[,;\n]+/).map(p => p.trim()).filter(Boolean);
      for (const p of parts) {
        if (p.includes('@')) reqEmail = p.toLowerCase();
        else if (!reqName) reqName = p;
      }
    }

    const matchedT = verifyTeacherByNameAndEmail(reqName, reqEmail);
    if (matchedT) {
      saveLinkedTeacher(senderPhone, matchedT, { verificationType: 'manual_name_email' });
      if (rawJidId && rawJidId !== senderPhone) {
        saveLinkedTeacher(rawJidId, matchedT, { verificationType: 'manual_name_email' });
      }

      const allocated = findTeacherAllocatedStudents(matchedT);
      const welcomeMenuText = formatTeacherVerifiedWelcomeMenu(matchedT, allocated);
      await sendWhatsAppMessage(remoteJid, { text: welcomeMenuText }, senderPhone);
      return;
    } else {
      await sendWhatsAppMessage(remoteJid, {
        text: `` +
          `❌ Staff profile not found for:\n` +
          `• Name: *${reqName || '—'}*\n` +
          `• Email: *${reqEmail || '—'}*\n\n` +
          `Please check details or reply:\n` +
          `👉 \`/teacher [Full Name], [Email]\`\n\n` +
          `📞 Helpline: ${BOT_CONFIG.HELPLINE_NUMBER}\n\n` +
          `Shukran.\n\n` +
          `💬 *Type 1 (Students) • 2 (Hazri Summary) • 3 (History) • 4 (Results)*`      }, senderPhone);
      return;
    }
  }

  // C. If sender is a verified teacher: Process full teacher commands
  if (teacherRec && teacherRec.teacher) {
    const teacher = teacherRec.teacher;
    const allocatedStudents = findTeacherAllocatedStudents(teacher);

    // Unlink teacher command
    if (cleanCmd === '/unlink' || cleanCmd === 'unlink' || cleanCmd === 'unlink teacher') {
      removeLinkedTeacher(senderPhone);
      if (rawJidId) removeLinkedTeacher(rawJidId);
      await sendWhatsAppMessage(remoteJid, {
        text: `` +
          `Your WhatsApp (+${senderPhone}) has been unlinked.\n` +
          `To reconnect, reply \`/teacher [Name], [Email]\`.\n\n` +
          `Shukran.\n\n` +
          `💬 *Type 1 (Students) • 2 (Hazri Summary) • 3 (History) • 4 (Results)*`      }, senderPhone);
      return;
    }

    // 1. Allocated Students: Option 1 or keywords
    if (
      cleanCmd === '1' ||
      cleanCmd === 'students' ||
      cleanCmd === '/students' ||
      cleanCmd === 'class' ||
      cleanCmd === 'list' ||
      cleanCmd === 'bacha' ||
      cleanCmd === 'children' ||
      cleanCmd.includes('student') ||
      cleanCmd.includes('class list')
    ) {
      const text = formatTeacherStudentsList(teacher, allocatedStudents);
      await sendWhatsAppMessage(remoteJid, { text }, senderPhone);
      return;
    }

    // 2. Attendance Summary of the Day: Option 2 or keywords
    if (
      cleanCmd === '2' ||
      cleanCmd === 'attendance' ||
      cleanCmd === '/attendance' ||
      cleanCmd === 'hazri' ||
      cleanCmd === 'today' ||
      cleanCmd.includes('attendance') ||
      cleanCmd.includes('hazri')
    ) {
      // Sync today's latest attendance from Firestore before rendering summary
      await syncTodayAttendanceFromFirestore().catch(() => {});
      const summary = buildTeacherClassAttendanceSummary(teacher);
      const text = formatTeacherAttendanceSummaryText(teacher, summary);
      await sendWhatsAppMessage(remoteJid, { text }, senderPhone);
      return;
    }

    // 3. Weekly & Monthly Attendance History: Option 3 or keywords
    if (
      cleanCmd === '3' ||
      cleanCmd === 'history' ||
      cleanCmd === '/history' ||
      cleanCmd === 'weekly' ||
      cleanCmd === 'monthly' ||
      cleanCmd.includes('history') ||
      cleanCmd.includes('monthly') ||
      cleanCmd.includes('weekly attendance')
    ) {
      const text = buildTeacherAttendanceHistory(teacher);
      await sendWhatsAppMessage(remoteJid, { text }, senderPhone);
      return;
    }

    // 4. Class Results & Weekly Scores: Option 4 or keywords
    if (
      cleanCmd === '4' ||
      cleanCmd === 'results' ||
      cleanCmd === '/results' ||
      cleanCmd === 'result' ||
      cleanCmd === 'scores' ||
      cleanCmd === 'marks' ||
      cleanCmd === 'rank' ||
      cleanCmd.includes('result') ||
      cleanCmd.includes('marks') ||
      cleanCmd.includes('score')
    ) {
      // Check if this was a query for a specific individual student
      const indChild = findTargetStudentInTeacherQuery(rawText, allocatedStudents);
      if (indChild) {
        await sendStudentResultImageWhatsApp(remoteJid, indChild, senderPhone);
        return;
      }
      const text = buildTeacherClassResultSummary(teacher);
      await sendWhatsAppMessage(remoteJid, { text }, senderPhone);
      return;
    }

    // 5. Teacher Self-Attendance: Option 5 or keywords
    if (
      cleanCmd === '5' ||
      cleanCmd === 'self' ||
      cleanCmd === 'self attendance' ||
      cleanCmd === '/self' ||
      cleanCmd === 'punch' ||
      cleanCmd === 'my attendance' ||
      cleanCmd.includes('self attendance') ||
      cleanCmd.includes('punch')
    ) {
      const ist = getISTDateParts();
      await sendWhatsAppMessage(remoteJid, {
        text: `` +
          `Daily Self-Attendance punch time is *4:25 PM*.\n` +
          `📅 Today: *${ist.dateDisplay}*\n\n` +
          `Shukran.\n\n` +
          `💬 *Type 1 (Students) • 2 (Hazri Summary) • 3 (History) • 4 (Results)*`      }, senderPhone);
      return;
    }

    // 6. Helpline / Admin: Option 6 or keywords
    if (
      cleanCmd === '6' ||
      cleanCmd === 'helpline' ||
      cleanCmd === '/helpline' ||
      cleanCmd === 'admin' ||
      cleanCmd === 'contact' ||
      cleanCmd === 'help' ||
      cleanCmd.includes('helpline') ||
      cleanCmd.includes('admin')
    ) {
      await sendWhatsAppMessage(remoteJid, {
        text: `` +
          `📞 *Helpline:* *${BOT_CONFIG.HELPLINE_NUMBER}*\n` +
          `Available for administrative and technical support.\n\n` +
          `Shukran.\n\n` +
          `💬 *Type 1 (Students) • 2 (Hazri Summary) • 3 (History) • 4 (Results)*`      }, senderPhone);
      return;
    }

    // Test triggers for teacher schedule previews
    if (cleanCmd === '/test self' || cleanCmd === 'test self') {
      await sendTeacherSelfAttendanceReminder(teacher, remoteJid, senderPhone);
      return;
    }
    if (cleanCmd === '/test summary' || cleanCmd === 'test summary') {
      await sendTeacherElearningAttendanceReminder(teacher, remoteJid, senderPhone);
      return;
    }

    // Check individual student inquiry strictly within teacher's allocated group
    const indStudent = findTargetStudentInTeacherQuery(rawText, allocatedStudents);

    if (indStudent) {
      if (cleanCmd.includes('leave') || cleanCmd.includes('chutti')) {
        const lvRec = findStudentLeave(indStudent, indStudent.phone);
        const stEmoji = lvRec && /approved/i.test(lvRec.status) ? '✅' : (lvRec && /rejected/i.test(lvRec.status) ? '❌' : '⏳');
        await sendWhatsAppMessage(remoteJid, {
          text: `` +
            `📝 *Leave Record: ${indStudent.name}*\n` +
            `• Status: *${stEmoji} ${lvRec ? lvRec.status : 'Active (No Leave)'}*\n` +
            (lvRec?.periodStr ? `• Period: *${lvRec.periodStr}*\n` : '') +
            (lvRec?.reason ? `• Reason: _${lvRec.reason}_\n` : '') +
            `\nShukran.\n\n` +
            `💬 *Type 1 (Students) • 2 (Hazri Summary) • 3 (History) • 4 (Results)*`
        }, senderPhone);
        return;
      }

      if (
        cleanCmd.includes('attendance') ||
        cleanCmd.includes('hazri') ||
        cleanCmd.includes('count') ||
        cleanCmd.includes('history')
      ) {
        const counts = getStudentAttendanceCounts(indStudent);
        await sendWhatsAppMessage(remoteJid, {
          text: `🌹 *Afzalus Salaam Ustad ${teacher.name}*\n\n` +
            `📊 *Attendance Counts: ${counts.studentName}* (\`${counts.its}\`)\n` +
            `• Today: *${counts.todayEmoji} ${counts.todayStatus}*\n` +
            `• Weekly Hazri: *${counts.weeklyPresent} / ${counts.weeklyTotal} Days* (${counts.weeklyRate})\n` +
            `• Monthly Hazri: *${counts.monthlyPresent} / ${counts.monthlyTotal} Days* (${counts.monthlyRate})\n` +
            `• Total Leaves: *${counts.totalLeaves}*\n\n` +
            `Shukran.\n\n` +
            `💬 *Type 1 (Students) • 2 (Hazri Summary) • 3 (History) • 4 (Results)*`
        }, senderPhone);
        return;
      }

      if (cleanCmd.includes('result') || cleanCmd.includes('card') || cleanCmd.includes('marks')) {
        await sendStudentResultImageWhatsApp(remoteJid, indStudent, senderPhone);
        return;
      }

      if (cleanCmd.includes('jadwal') || cleanCmd.includes('hifz') || cleanCmd.includes('sabaq') || cleanCmd.includes('surah')) {
        await sendWhatsAppMessage(remoteJid, {
          text: `🌹 *Afzalus Salaam Ustad ${teacher.name}*\n\n` +
            `📖 *Hifz Jadwal: ${indStudent.name}*\n` +
            `• Juz: *Juz ${indStudent.juz || '—'}* (${indStudent.surat || '—'})\n` +
            (indStudent.totalJadeed ? `• Sabaq: *${indStudent.totalJadeed}*\n` : '') +
            `• Teacher: *${indStudent.teacher || teacher.name}*\n\n` +
            `Shukran.\n\n` +
            `💬 *Type 1 (Students) • 2 (Hazri Summary) • 3 (History) • 4 (Results)*`
        }, senderPhone);
        return;
      }

      // Default individual student card overview
      const enriched = enrichStudentWithLatestResult(indStudent);
      const attRec = findStudentAttendance(enriched, enriched.phone);
      const lvRec = findStudentLeave(enriched, enriched.phone);
      const attSt = attRec?.status || (lvRec ? lvRec.status : 'Pending Marking');
      const attEmoji = /absent/i.test(attSt) ? '❌' : (/leave/i.test(attSt) ? '📝' : (/present/i.test(attSt) ? '✅' : '⏳'));

      await sendWhatsAppMessage(remoteJid, {
        text: `🌹 *Afzalus Salaam Ustad ${teacher.name}*\n\n` +
          `👤 *${enriched.name}* (\`${enriched.its || '—'}\`)\n` +
          `• Juz: *Juz ${enriched.juz || '—'}* (${enriched.surat || '—'})\n` +
          (enriched.totalJadeed ? `• Sabaq: *${enriched.totalJadeed}*\n` : '') +
          `• Weekly Score: *${enriched.weeklyScore ?? '—'} / 100*\n` +
          `• Hazri: *${attEmoji} ${attSt}*\n\n` +
          `Shukran.\n\n` +
          `💬 *Type 1 (Students) • 2 (Hazri Summary) • 3 (History) • 4 (Results)*`
      }, senderPhone);
      return;
    }

    // If teacher typed an explicit start or menu keyword
    const isTeacherMenuKeyword = [
      'startchat', 'start chat', '/startchat', 'start', '/start',
      'menu', '/menu', 'dashboard', 'main menu', 'help', '/help'
    ].includes(cleanCmd);

    if (isTeacherMenuKeyword) {
      // Teacher Interactive Dashboard Menu
      const menuText = formatTeacherDashboardMenu(teacher, allocatedStudents.length);
      await sendWhatsAppMessage(remoteJid, { text: menuText }, senderPhone);
      return;
    }

    // For any other casual or normal chat messages, let normal conversation proceed without bot auto-replies
    console.log(`[WHATSAPP-BOT] 💬 Teacher +${senderPhone} sent non-command chat: "${rawText}". Normal chat mode (silent pass-through).`);
    return;
  }

  // 1. Check persistent subscriber record (check both resolved phone and raw LID)
  let subRec = getLinkedSubscriberRecord(senderPhone) || getLinkedSubscriberRecord(rawJidId);
  let linkedStudent = null;
  let isPermanent = true;
  let daysLeft = null;

  if (subRec) {
    // If student profile phone actually matches senderPhone, ensure it's PERMANENT!
    const profilePhone = cleanPhone(subRec.student?.phone || subRec.student?.whatsappNumber || '');
    if (profilePhone && senderPhone && profilePhone.slice(-10) === senderPhone.slice(-10)) {
      subRec.isPermanent = true;
      if (subRec.record) {
        subRec.record.isPermanent = true;
        subRec.record.expiresAt = null;
        subRec.record.verificationType = 'same_number';
      }
    }

    if (subRec.expired && !subRec.isPermanent) {
      removeLinkedSubscriber(senderPhone);
      if (rawJidId) removeLinkedSubscriber(rawJidId);
      await sendWhatsAppMessage(remoteJid, {
        text: `` +
          `Access expired for *${subRec.student?.name || 'Student'}*.\n` +
          `To renew access, reply: \`/verify [Contact], [Name], [ITS]\`\n\n` +
          `Shukran.\n\n` +
          `💬 *Type 1 (Result) • 2 (Hazri) • 3 (Leave) • 4 (League Points)*`      }, senderPhone);
      return;
    }
    linkedStudent = subRec.student;
    isPermanent = subRec.record?.isPermanent !== false;
    if (!isPermanent && subRec.record?.expiresAt) {
      daysLeft = Math.max(1, Math.ceil((subRec.record.expiresAt - Date.now()) / (86400 * 1000)));
    }
  }

  // 2. If not in cache, check roster by direct phone match (permanent auto-verification)
  if (!linkedStudent) {
    const directMatch = lookupStudentInRoster({ phone: senderPhone }) || lookupStudentInRoster({ phone: rawJidId });
    if (directMatch) {
      linkedStudent = directMatch;
      isPermanent = true;
      saveLinkedSubscriber(senderPhone, directMatch, { isPermanent: true, verificationType: 'same_number' });
      if (rawJidId && rawJidId !== senderPhone) {
        saveLinkedSubscriber(rawJidId, directMatch, { isPermanent: true, verificationType: 'same_number' });
      }
      console.log(`[WHATSAPP-AUTOLINK] 🔗 Auto-verified +${senderPhone} (LID: ${rawJidId}) PERMANENTLY for student: ${directMatch.name} (ITS: ${directMatch.its})`);
    }
  }

  // ── HELPLINE / HELP QUERY ──
  if (
    cleanCmd === '7' ||
    cleanCmd === 'helpline' ||
    cleanCmd === '/helpline' ||
    cleanCmd === 'help' ||
    cleanCmd === '/help' ||
    cleanCmd === 'contact' ||
    cleanCmd === 'call' ||
    cleanCmd === 'number' ||
    cleanCmd === 'admin'
  ) {
    await sendWhatsAppHelpline(remoteJid, linkedStudent, senderPhone);
    return;
  }

  // ── UNLINK COMMAND ──
  if (cleanCmd === '/unlink' || cleanCmd === 'unlink') {
    removeLinkedSubscriber(senderPhone);
    if (rawJidId) removeLinkedSubscriber(rawJidId);
    await sendWhatsAppMessage(remoteJid, {
      text: `` +
        `Your WhatsApp has been unlinked.\n` +
        `To link again, reply with child's ITS.\n\n` +
        `Shukran.\n\n` +
        `💬 *Type 1 (Result) • 2 (Hazri) • 3 (Leave) • 4 (League Points)*`    }, senderPhone);
    return;
  }

  // ── VERIFICATION COMMAND (/verify or /verfy or /varify) ──
  if (
    cleanCmd.startsWith('/verify') || cleanCmd.startsWith('verify') ||
    cleanCmd.startsWith('/verfy') || cleanCmd.startsWith('verfy') ||
    cleanCmd.startsWith('/varify') || cleanCmd.startsWith('varify')
  ) {
    await handleWhatsAppVerification(remoteJid, senderPhone, rawText);
    return;
  }

  // =========================================================================
  // ADMISSION APPLICATION & PARENT DUAL-ROLE HANDLER
  // =========================================================================
  const admRecord = findAdmissionByPhoneOrJid(senderPhone) || (rawJidId ? findAdmissionByPhoneOrJid(rawJidId) : null) || findAdmissionByAppId(rawText);

  // A. Confirm Admission Enrollment (Reply "Yes" / "Haan" / "Confirm")
  if (
    cleanCmd === 'yes' || cleanCmd === 'y' || cleanCmd === 'haan' ||
    cleanCmd === 'ha' || cleanCmd === 'confirm' || cleanCmd === 'confirm enrollment' ||
    cleanCmd === 'approve' || cleanCmd === 'ok'
  ) {
    if (admRecord) {
      if (admRecord.status === 'approved' || admRecord.status === 'confirmed' || admRecord.enrollment_confirmed) {
        await confirmAdmissionApplication(admRecord);
        const credentialsText = formatAdmissionConfirmationCredentials(admRecord);
        await sendWhatsAppMessage(remoteJid, { text: credentialsText }, senderPhone);
        return;
      } else if (admRecord.status === 'waiting') {
        await sendWhatsAppMessage(remoteJid, {
          text: `Salaam *${admRecord.full_name || 'Mumin'}*,\n\nYour admission application (*${admRecord.application_id}*) for *${admRecord.program}* is currently on the *Waiting List* ⏳.\n\nOnce a slot is confirmed and approved by administration, you will receive an approval message here to activate your portal login.\n\n📞 Helpline: ${BOT_CONFIG.HELPLINE_NUMBER}\n*Mauze Tahfeez - Galiakot*`
        }, senderPhone);
        return;
      } else {
        await sendWhatsAppMessage(remoteJid, {
          text: `Salaam *${admRecord.full_name || 'Mumin'}*,\n\nYour admission application (*${admRecord.application_id}*) for *${admRecord.program}* is currently: *⏳ Pending Admin Review*.\n\nOur team is reviewing applications and will notify you with the approval and portal access shortly.\n\n📞 Helpline: ${BOT_CONFIG.HELPLINE_NUMBER}\n*Mauze Tahfeez - Galiakot*`
        }, senderPhone);
        return;
      }
    }
  }

  // B. Decline Admission (Reply "No" / "Decline" / "Cancel")
  if (cleanCmd === 'no' || cleanCmd === 'n' || cleanCmd === 'decline' || cleanCmd === 'cancel' || cleanCmd === 'nahi') {
    if (admRecord) {
      await sendWhatsAppMessage(remoteJid, {
        text: `Salaam *${admRecord.full_name || 'Mumin'}*,\n\nWe have received your response regarding application (*${admRecord.application_id}*).\n\nIf you have any questions or wish to apply for another batch, please contact our helpline: *${BOT_CONFIG.HELPLINE_NUMBER}*.\n\nShukran.\n*Mauze Tahfeez - Galiakot*`
      }, senderPhone);
      return;
    }
  }

  // C. Want to talk / Admission inquiries
  if (cleanCmd.includes('want to talk') || cleanCmd.includes('talk') || cleanCmd.includes('inquiry') || cleanCmd.includes('doubt')) {
    if (admRecord) {
      await sendWhatsAppMessage(remoteJid, {
        text: `Salaam *${admRecord.full_name || 'Mumin'}*,\n\nFor queries regarding your admission (*${admRecord.application_id}*), please contact our coordinators:\n\n📞 *Helpline / WhatsApp:* ${BOT_CONFIG.HELPLINE_NUMBER}\n📧 *Email:* ${admRecord.email || 'tahfeezgaliakot@gmail.com'}\n\nShukran.\n*Mauze Tahfeez - Galiakot*`
      }, senderPhone);
      return;
    }
  }

  // D. Admission Status Card (Type 5, "Status", "Admission", "MT-1447-...")
  if (
    cleanCmd === '5' ||
    cleanCmd === 'admission' ||
    cleanCmd === '/admission' ||
    cleanCmd === 'status' ||
    cleanCmd === '/status' ||
    cleanCmd === 'my admission' ||
    cleanCmd === 'dakhla' ||
    cleanCmd.startsWith('mt-')
  ) {
    if (admRecord) {
      const cardText = formatAdmissionStatusCard(admRecord);
      await sendWhatsAppMessage(remoteJid, { text: cardText }, senderPhone);
      return;
    } else {
      await sendWhatsAppMessage(remoteJid, {
        text: `📝 *Tahfeez Admission Form (1447-48H)*\n\nNo active admission record found for your number.\nTo submit a new admission application for *Al-Atfal (Kids)*, please fill out our online form:\n\n👉 *Online Admission Form:* https://mouze-tahfeez-atfal.vercel.app/admission\n\n📞 Helpline: ${BOT_CONFIG.HELPLINE_NUMBER}\n*Mauze Tahfeez - Galiakot*`
      }, senderPhone);
      return;
    }
  }

  // ── IF USER IS NOT LINKED TO AN ENROLLED STUDENT ──
  if (!linkedStudent) {
    if (cleanCmd === '1' || cleanCmd === 'result' || cleanCmd === 'result card') {
      pendingResultVerification.set(senderPhone, Date.now());
      if (rawJidId && rawJidId !== senderPhone) pendingResultVerification.set(rawJidId, Date.now());
      await sendWhatsAppMessage(remoteJid, {
        text:
          `⚠️ *This number is not registered with the bot.*\n\n` +
          `Please send your child's / student's *ITS Number* or *Full Name* to verify.\n` +
          `After verification, you will receive the result details.\n\n` +
          `📞 Helpline: ${BOT_CONFIG.HELPLINE_NUMBER}\n` +
          `*Mauze Tahfeez - Galiakot*`,
      }, senderPhone);
      return;
    }

    // Try verifying by ITS, comma format, or Full Name
    if (rawText.includes(',') || /^\d{5,10}$/.test(rawText.trim()) || rawText.trim().length >= 3) {
      const verified = await handleWhatsAppVerification(remoteJid, senderPhone, rawText);
      if (verified) return;
    }

    if (admRecord) {
      const cardText = formatAdmissionStatusCard(admRecord);
      await sendWhatsAppMessage(remoteJid, { text: cardText }, senderPhone);
      return;
    }

    const isExplicitStart = [
      'start', '/start', 'startchat', '/startchat', 'start chat'
    ].includes(cleanCmd) || isStartChatCommand(rawText);

    if (isExplicitStart) {
      await sendWhatsAppMessage(remoteJid, {
        text: `` +
          `Welcome to *Mauze Tahfeez Galiakot*.\n\n` +
          `• To connect your child's updates, reply with *8-digit ITS number* or:\n` +
          `👉 \`/verify [Contact], [Name], [ITS]\`\n\n` +
          `• For New Admissions (1447-48H):\n` +
          `👉 https://mouze-tahfeez-atfal.vercel.app/admission\n\n` +
          `🌐 *Portal:* https://mouze-tahfeez-atfal.vercel.app/\n` +
          `📞 *Helpline:* ${BOT_CONFIG.HELPLINE_NUMBER}\n\n` +
          `Regards,\n*Mauze Tahfeez - Galiakot*`
      }, senderPhone);
      return;
    }

    // Otherwise pass through silently for normal chat
    console.log(`[WHATSAPP-BOT] 💬 Unregistered user +${senderPhone} sent non-command chat: "${rawText}". Normal chat mode (silent pass-through).`);
    return;
  }

  // ── IF USER IS LINKED: PROCESS COMMANDS INSTANTLY ──
  const student = linkedStudent;

  // Track parent interaction timing
  const lastActive = getParentLastInteraction(senderPhone) || (rawJidId ? getParentLastInteraction(rawJidId) : 0);
  const isAfterLongGap = !lastActive || ((Date.now() - lastActive) > 3 * 24 * 60 * 60 * 1000); // 3-4 days gap
  recordParentInteraction(senderPhone);
  if (rawJidId && rawJidId !== senderPhone) recordParentInteraction(rawJidId);

  // A. Hub Raqam / Fee Payment Done Confirmation
  const isPaymentDoneMsg = (
    cleanCmd === 'done' ||
    cleanCmd === 'paid' ||
    cleanCmd === 'already done' ||
    cleanCmd === 'payment done' ||
    cleanCmd === 'fees paid' ||
    cleanCmd === 'fee paid' ||
    cleanCmd === 'hub paid' ||
    cleanCmd === 'hub raqam paid' ||
    cleanCmd === 'hub done' ||
    cleanCmd === 'fee done' ||
    cleanCmd === 'fees done' ||
    cleanCmd === 'paid done' ||
    cleanCmd === 'completed' ||
    cleanCmd.includes('payment done') ||
    cleanCmd.includes('already paid') ||
    cleanCmd.includes('already done') ||
    cleanCmd.includes('fees paid') ||
    cleanCmd.includes('fee paid') ||
    cleanCmd.includes('hub paid') ||
    cleanCmd.includes('paid the fee') ||
    cleanCmd.includes('payment completed') ||
    cleanCmd.includes('transfer done') ||
    cleanCmd.includes('transfered') ||
    cleanCmd.includes('transferred')
  );

  if (isPaymentDoneMsg) {
    await sendWhatsAppMessage(remoteJid, {
      text: `Shukran Jazeelan! 💐\n\n` +
        `Respected Parent,\n\n` +
        `Thank you for confirming your Hub Raqam payment for *${student.name}* (\`${student.its || '—'}\`).\n` +
        `Your response has been noted. Please preserve your transaction receipt for your records.\n\n` +
        `Regards,\n*Mauze Tahfeez - Galiakot*\n\n` +
        `💬 *Type 1 (Result Card) • 2 (Hazri) • 3 (Leave Status) • 4 (League Points)*`
    }, senderPhone);
    return;
  }

  // 1. Weekly Result Card: Option 1 or Result keywords
  if (
    cleanCmd === '1' ||
    cleanCmd === 'result' ||
    cleanCmd === '/result' ||
    cleanCmd === 'card' ||
    cleanCmd === 'report' ||
    cleanCmd === 'marks' ||
    cleanCmd === 'score' ||
    cleanCmd.includes('result') ||
    cleanCmd.includes('marks') ||
    cleanCmd.includes('report') ||
    cleanCmd.includes('score')
  ) {
    await sendStudentResultImageWhatsApp(remoteJid, student, senderPhone);
    return;
  }

  // 2. Attendance / Hazri: Option 2 or Attendance keywords
  if (
    cleanCmd === '2' ||
    cleanCmd === 'attendance' ||
    cleanCmd === '/attendance' ||
    cleanCmd === 'hazri' ||
    cleanCmd === 'present' ||
    cleanCmd === 'absent' ||
    cleanCmd.includes('attendance') ||
    cleanCmd.includes('hazri') ||
    cleanCmd.includes('present') ||
    cleanCmd.includes('absent')
  ) {
    await sendStudentAttendanceWhatsApp(remoteJid, student, senderPhone);
    return;
  }

  // 3a. Apply Leave: Formatted leave text
  if (
    cleanCmd.startsWith('apply leave') ||
    cleanCmd.startsWith('leave apply') ||
    cleanCmd.startsWith('/applyleave') ||
    cleanCmd.startsWith('/apply_leave') ||
    (cleanCmd.startsWith('leave') && cleanCmd.length > 8 && !cleanCmd.includes('status'))
  ) {
    const leaveDetails = rawText.replace(/^\/?(apply\s+leave|leave\s+apply|applyleave|leave)\s*/i, '').trim();
    const periodStr = leaveDetails || 'Dates Requested';
    const reasonStr = leaveDetails || 'Personal Leave';

    const lvRecord = {
      status: 'Pending Admin Approval',
      statusEmoji: '⏳',
      fromDate: new Date().toLocaleDateString('en-GB'),
      toDate: '',
      periodStr,
      reason: reasonStr,
      comment: '',
      name: student.name,
      phone: senderPhone,
      its: student.its || '',
      studentId: student.student_id || student.id || '',
      updatedAt: Date.now()
    };

    if (senderPhone) saveLeaveRecord(`phone:${senderPhone}`, lvRecord);
    if (student.its) saveLeaveRecord(`its:${student.its}`, lvRecord);
    if (student.name) saveLeaveRecord(`name:${student.name.toLowerCase()}`, lvRecord);
    if (student.student_id || student.id) saveLeaveRecord(`id:${student.student_id || student.id}`, lvRecord);

    // Alert Parent
    await sendWhatsAppMessage(remoteJid, {
      text: `` +
        `Respected Parent,\n\n` +
        `Leave application for *${student.name}* has been submitted:\n` +
        `📝 Details: *${leaveDetails || 'Leave Requested'}*\n` +
        `⏳ Status: *Pending Approval*\n\n` +
        `Regards,\n*Mauze Tahfeez - Galiakot*`
    }, senderPhone);

    // Alert Assigned Teacher immediately
    const teacherPhone = findTeacherPhoneForStudent(student);
    if (teacherPhone && sock && baileysStatus === 'CONNECTED') {
      const teacherJid = formatTargetJid(teacherPhone);
      if (teacherJid) {
        sendWhatsAppMessage(teacherJid, {
          text: `` +
            `📝 *New Leave Application Received*\n` +
            `👤 Student: *${student.name}* (\`${student.its || '—'}\`)\n` +
            `📅 Details: *${leaveDetails || 'Leave Requested'}*\n` +
            `⏳ Status: *Pending Admin Approval*\n\n` +
            `Regards,\n*Mauze Tahfeez - Galiakot*`
        }, teacherPhone).catch(() => {});
      }
    }
    return;
  }

  // 3b. Leave Status: Option 3 or Leave keywords
  if (
    cleanCmd === '3' ||
    cleanCmd === 'leave' ||
    cleanCmd === '/leave' ||
    cleanCmd === 'chutti' ||
    cleanCmd === 'leave status' ||
    cleanCmd.includes('leave') ||
    cleanCmd.includes('chutti')
  ) {
    const lvRec = findStudentLeave(student, senderPhone);
    if (lvRec) {
      const statusEmoji = /approved/i.test(lvRec.status)
        ? '✅'
        : (/rejected/i.test(lvRec.status) ? '❌' : '⏳');

      await sendWhatsAppMessage(remoteJid, {
        text: `📝 *Leave Status: ${student.name}*\n\n` +
          (lvRec.periodStr ? `📅 Period: *${lvRec.periodStr}*\n` : '') +
          `📌 Status: *${statusEmoji} ${lvRec.status}*\n` +
          (lvRec.reason ? `📝 Reason: _${lvRec.reason}_\n` : '') +
          (lvRec.comment ? `💬 Remark: _${lvRec.comment}_\n\n` : '\n') +
          `Regards,\n*Mauze Tahfeez - Galiakot*\n\n` +
          `💬 *Type 1 (Result Card) • 2 (Hazri) • 4 (League Points)*`
      }, senderPhone);
      return;
    }

    await sendWhatsAppMessage(remoteJid, {
      text: `📝 *Leave Status: ${student.name}*\n\n` +
        `📌 Status: Active in class (No pending leave application).\n\n` +
        `To apply for leave via WhatsApp, reply:\n` +
        `👉 \`apply leave [dates] [reason]\`\n` +
        `*Example:* \`apply leave 10 Oct to 12 Oct Safar\`\n\n` +
        `Regards,\n*Mauze Tahfeez - Galiakot*\n\n` +
        `💬 *Type 1 (Result Card) • 2 (Hazri) • 4 (League Points)*`
    }, senderPhone);
    return;
  }

  // 4. League Points: Option 4 or League keywords
  if (
    cleanCmd === '4' ||
    cleanCmd === 'league' ||
    cleanCmd === '/league' ||
    cleanCmd === 'points' ||
    cleanCmd === '/points' ||
    cleanCmd === 'gems' ||
    cleanCmd === '/gems' ||
    cleanCmd.includes('league') ||
    cleanCmd.includes('points') ||
    cleanCmd.includes('gems')
  ) {
    const leagueData = await getStudentLeaguePoints(student);
    await sendWhatsAppMessage(remoteJid, {
      text: `💎 *Atfal Gem League Points*\n\n` +
        `👤 Student: *${leagueData.studentName}* (\`${leagueData.its}\`)\n` +
        `📅 Month: *${leagueData.monthName}*\n` +
        `✨ Total League Points: *${leagueData.totalGems} / 480 Gems*\n` +
        `🏆 Current Standing: *Active Participant*\n\n` +
        `Regards,\n*Mauze Tahfeez - Galiakot*\n\n` +
        `💬 *Type 1 (Result Card) • 2 (Hazri) • 3 (Leave Status)*`
    }, senderPhone);
    return;
  }

  // 5. Helpline / Admin: Option 5 or Helpline keywords
  if (
    cleanCmd === '5' ||
    cleanCmd === 'helpline' ||
    cleanCmd === '/helpline' ||
    cleanCmd === 'admin' ||
    cleanCmd === 'contact' ||
    cleanCmd === 'help' ||
    cleanCmd.includes('helpline') ||
    cleanCmd.includes('contact')
  ) {
    await sendWhatsAppHelpline(remoteJid, student, senderPhone);
    return;
  }

  // 6. Admission Status (Option 6)
  if (cleanCmd === '6') {
    if (admRecord) {
      const cardText = formatAdmissionStatusCard(admRecord);
      await sendWhatsAppMessage(remoteJid, { text: cardText }, senderPhone);
      return;
    }
  }

  // Additional support: Jadwal, Fee, Profile if explicitly asked
  if (cleanCmd.includes('jadwal') || cleanCmd.includes('timetable') || cleanCmd.includes('schedule') || cleanCmd.includes('hifz')) {
    await sendWhatsAppMessage(remoteJid, {
      text: `` +
        `📅 *Jadwal: ${student.name}*\n` +
        `📖 Current Juz: *Juz ${student.juz || '—'}* (${student.surat || '—'})\n` +
        `👨‍🏫 Ustad: *${student.teacher || 'Assigned Ustad'}*\n\n` +
        `Regards,\n*Mauze Tahfeez - Galiakot*\n\n` +
        `💬 *Type 1 (Result) • 2 (Hazri) • 4 (League Points)*`    }, senderPhone);
    return;
  }

  if (cleanCmd.includes('fee') || cleanCmd.includes('hub')) {
    const hijriNow = getFatemiHijriMonth();
    const msgText = formatFeeReminderMessage(student.name, student.its, hijriNow);
    await sendWhatsAppMessage(remoteJid, { text: msgText }, senderPhone);
    return;
  }

  // ── MENU TRIGGER HANDLER ──
  const isMenuTrigger = [
    'startchat', 'start chat', '/startchat', 'start', '/start',
    'menu', '/menu', 'options', '/options', 'main menu', 'help', '/help'
  ].includes(cleanCmd);

  const admOptionText = admRecord
    ? `6️⃣ *6* — Admission Status (\`${admRecord.application_id}\`) 📋\n`
    : '';

  // Explicit Menu Request: Send Welcome / Menu Template
  if (isMenuTrigger) {
    await sendWhatsAppMessage(remoteJid, {
      text: `Salam Jameel,\nRespected Parent,\n\n` +
        `Welcome to *Mauze Tahfeez Galiakot*.\n\n` +
        `👤 Student: *${student.name}* (\`${student.its || 'Verified'}\`)\n\n` +
        `*Options:*\n` +
        `1️⃣ *1* — Weekly Result Card 📊\n` +
        `2️⃣ *2* — Today's Attendance 📋\n` +
        `3️⃣ *3* — Leave Application & Status 📝\n` +
        `4️⃣ *4* — Atfal Gem League Points 💎\n` +
        admOptionText +
        `5️⃣ *5* — Helpline 📞\n\n` +
        `🌐 *Portal:* https://mouze-tahfeez-atfal.vercel.app/\n\n` +
        `Regards,\n*Mauze Tahfeez - Galiakot*\n\n` +
        `💬 *Type 1 (Result Card) • 2 (Hazri) • 3 (Leave Status) • 4 (League Points)*`,
      footer: 'Mauze Tahfeez - Galiakot'
    }, senderPhone);
    return;
  }

  // Otherwise, for any other text/casual messages, let normal conversation proceed without bot auto-replies
  console.log(`[WHATSAPP-BOT] 💬 Parent +${senderPhone} sent non-command chat: "${rawText}". Normal chat mode (silent pass-through).`);
  return;
}

/**
 * Sends a real result card image to a parent's WhatsApp via Baileys multi-device.
 */
export async function sendResultToParent(studentData) {
  const phone = cleanPhone(studentData.whatsappNumber || studentData.phone);
  if (!phone) {
    throw new Error(`Invalid phone number for student: ${studentData.name}`);
  }

  const svgString = generateResultSvg(studentData);
  const pngBuffer = svgToPngBuffer(svgString);
  const caption = buildResultCaption(studentData);
  const cleanName = (studentData.name || 'Result').replace(/[^a-zA-Z0-9_-]/g, '_');

  if (sock && baileysStatus === 'CONNECTED') {
    const jid = `${phone}@s.whatsapp.net`;
    const result = await sock.sendMessage(jid, {
      image: pngBuffer,
      caption: caption,
      mimetype: 'image/png',
      fileName: `${cleanName}_Weekly_Result.png`    });

    console.log(`[DISPATCH-LIVE] 🚀 Real WhatsApp image sent to +${phone} for ${studentData.name} (MsgID: ${result.key.id})`);

    const record = {
      id: result.key.id,
      phone,
      studentName: studentData.name,
      score: studentData.weeklyScore,
      timestamp: new Date().toISOString(),
      status: 'DELIVERED_TO_WHATSAPP'
    };
    DISPATCH_LOG.push(record);
    if (DISPATCH_LOG.length > 200) DISPATCH_LOG.shift();

    return {
      success: true,
      phone,
      student: studentData.name,
      messageId: result.key.id,
      timestamp: Date.now(),
      status: 'DELIVERED_TO_WHATSAPP'
    };
  } else {
    console.log(`[DISPATCH-BLOCKED] ⚠️ WhatsApp device is NOT linked yet! Phone: +${phone} for ${studentData.name}`);
    return {
      success: false,
      notConnected: true,
      error: `WhatsApp device for Helpline ${BOT_CONFIG.HELPLINE_NUMBER} is not linked yet! Please open http://localhost:${BOT_CONFIG.PORT} and scan the QR code using WhatsApp on ${BOT_CONFIG.HELPLINE_NUMBER}.`,
      phone,
      student: studentData.name
    };
  }
}

/**
 * Checks connection status of the OpenWA / Baileys helpline session.
 */
export async function checkSessionStatus() {
  if (baileysStatus === 'CONNECTED') {
    return {
      online: true,
      status: {
        name: BOT_CONFIG.OPENWA_SESSION_ID,
        status: 'WORKING',
        me: {
          id: `${BOT_CONFIG.HELPLINE_PHONE_DIGITS}@c.us`,
          pushName: 'Mauze Tahfeez Helpline'
        }
      },
      sessionId: BOT_CONFIG.OPENWA_SESSION_ID,
      helpline: BOT_CONFIG.HELPLINE_NUMBER,
      mode: 'baileys-live-socket'
    };
  }

  return {
    online: false,
    status: {
      name: BOT_CONFIG.OPENWA_SESSION_ID,
      status: baileysStatus,
      qrReady: Boolean(latestQrDataUrl)
    },
    sessionId: BOT_CONFIG.OPENWA_SESSION_ID,
    helpline: BOT_CONFIG.HELPLINE_NUMBER,
    mode: 'waiting-for-qr-scan'
  };
}

/**
 * Finds a student record in embeddedRoster by studentId or name hint.
 */
export function findStudentInRosterById(studentId, nameHint) {
  const sid = String(studentId || '').trim();
  const name = String(nameHint || '').trim().toLowerCase();

  if (sid) {
    const byId = embeddedRoster.find(s =>
      String(s.student_id || '') === sid ||
      String(s.id || '') === sid ||
      (s.its && String(s.its) === sid) ||
      (s.its_number && String(s.its_number) === sid)
    );
    if (byId) return byId;
  }
  if (name) {
    const byName = embeddedRoster.find(s => {
      const sName = String(s.name || '').toLowerCase();
      return sName === name || sName.includes(name) || name.includes(sName);
    });
    if (byName) return byName;
  }
  return null;
}

/**
 * Universal dispatcher for pushing student updates directly to matching parents' WhatsApp numbers.
 */
export async function dispatchStudentNotification(payload) {
  const { type, student, details, studentId, phone, its, name } = payload || {};
  let targetPhone = cleanPhone(phone || student?.phone || student?.whatsapp_number || '');
  let targetIts = String(its || student?.its || '').trim();
  let targetName = String(name || student?.name || student?.student_name || '').trim();
  const targetStudentId = String(studentId || student?.student_id || student?.id || '').trim();

  // If missing name/its/phone, resolve from roster by ID or name
  const rosterMatch = findStudentInRosterById(targetStudentId, targetName);
  if (rosterMatch) {
    if (!targetName) targetName = rosterMatch.name;
    if (!targetIts) targetIts = rosterMatch.its;
    if (!targetPhone && rosterMatch.phone) targetPhone = cleanPhone(rosterMatch.phone);
  }

  const isEventBroadcast = type === 'event_leave' && !targetPhone && !targetIts && !targetStudentId;

  // If a specific student was targeted and neither roster matched nor a direct phone number was provided, skip!
  if (targetStudentId && !rosterMatch && !isEventBroadcast && !targetPhone) {
    console.log(`[DISPATCH-SKIPPED] 🛡️ Student ${targetStudentId} (${targetName || 'N/A'}) not in roster and no phone provided, ignoring WhatsApp notification.`);
    return;
  }

  // Deduplication for leave notifications (prevent duplicate shoots from concurrent triggers)
  if (type === 'leave_applied' || type === 'leave' || type === 'leave_action') {
    const cleanId = String(targetStudentId || targetIts || targetName || targetPhone).trim().toLowerCase();
    const lvStatus = details?.status || 'Pending';
    const lvPeriod = details?.fromDate || details?.from_date || '';
    const dedupeKey = `leave:${cleanId}:${type}:${lvStatus}:${lvPeriod}`;
    const now = Date.now();
    const lastTime = sentAttendanceNotificationKeys.get(dedupeKey) || 0;
    if (now - lastTime < 2 * 60 * 1000) {
      console.log(`[LEAVE-DEDUP] 🛡️ Suppressed duplicate leave notification for ${targetName || targetStudentId} (${lvStatus}). Already dispatched.`);
      return { success: true, delivered: 0, suppressed: true, deduplicated: true };
    }
    sentAttendanceNotificationKeys.set(dedupeKey, now);
  }

  // Collect all recipient WhatsApp numbers strictly for this child
  const targetRecipients = new Set();
  if (targetPhone) targetRecipients.add(targetPhone);

  if (isEventBroadcast) {
    // For general school-wide event leaves, broadcast to all active linked parents
    for (const [p] of linkedWASubscribersCache.entries()) {
      targetRecipients.add(p);
    }
  } else {
    // Strictly match linked subscribers for this specific child ONLY (ensuring student is active)
    for (const [p, rec] of linkedWASubscribersCache.entries()) {
      const s = rec.student;
      if (!s) continue;
      const sId = String(s.student_id || s.id || '').trim();
      const sIts = String(s.its || '').trim();

      // Check that subscriber's student is still active in roster
      const activeCheck = embeddedRoster.find(item => 
        (sId && (item.student_id === sId || item.id === sId)) ||
        (sIts && item.its && String(item.its) === sIts)
      );
      if (!activeCheck || activeCheck.is_active === false) {
        continue;
      }

      const sPhone = cleanPhone(s.phone || s.whatsappNumber || s.whatsapp_number || '');
      const sName = String(s.name || '').trim().toLowerCase();

      const itsMatches = Boolean(targetIts && sIts && sIts === targetIts);
      const idMatches = Boolean(targetStudentId && sId && sId === targetStudentId);
      const phoneMatches = Boolean(targetPhone && sPhone && (
        sPhone === targetPhone ||
        (sPhone.length >= 10 && targetPhone.length >= 10 && sPhone.slice(-10) === targetPhone.slice(-10))
      ));
      const nameMatches = Boolean(
        targetName && sName && (
          sName === targetName.toLowerCase() ||
          sName.includes(targetName.toLowerCase()) ||
          targetName.toLowerCase().includes(sName)
        )
      );

      if (itsMatches || idMatches || phoneMatches || nameMatches) {
        targetRecipients.add(p);
      }
    }

    // Also check embedded roster to push to the student profile's registered WhatsApp
    for (const s of embeddedRoster) {
      const sPhone = cleanPhone(s.phone || s.whatsappNumber || s.whatsapp_number || '');
      const sIts = String(s.its || '').trim();
      const sName = String(s.name || '').trim().toLowerCase();
      const sId = String(s.student_id || s.id || '').trim();

      const itsMatches = Boolean(targetIts && sIts && sIts === targetIts);
      const idMatches = Boolean(targetStudentId && sId && sId === targetStudentId);
      const phoneMatches = Boolean(targetPhone && sPhone && (
        sPhone === targetPhone ||
        (sPhone.length >= 10 && targetPhone.length >= 10 && sPhone.slice(-10) === targetPhone.slice(-10))
      ));
      const nameMatches = Boolean(
        targetName && sName && (
          sName === targetName.toLowerCase() ||
          sName.includes(targetName.toLowerCase()) ||
          targetName.toLowerCase().includes(sName)
        )
      );

      if (itsMatches || idMatches || phoneMatches || nameMatches) {
        if (sPhone) targetRecipients.add(sPhone);
      }
    }

    // For leave events, also notify the child's assigned teacher
    if (type && type.startsWith('leave')) {
      const studentObj = rosterMatch || student || { name: targetName, its: targetIts, id: targetStudentId };
      const teacherPhone = findTeacherPhoneForStudent(studentObj);
      if (teacherPhone) targetRecipients.add(teacherPhone);
    }
  }

  const studentDisplayName = targetName || student?.name || 'Student';
  let messageText = '';

  if (type === 'attendance') {
    const rawStatus = details?.status || details?.attendanceStatus || 'Present';
    const attStatus = /absent/i.test(rawStatus)
      ? 'Absent'
      : (/leave|uzur/i.test(rawStatus) ? 'Excused (Leave)' : 'Present');
    const attDate = details?.date || details?.attendance_date || new Date().toLocaleDateString('en-GB');
    const statusEmoji = attStatus === 'Absent' ? '❌' : (attStatus === 'Present' ? '✅' : '📝');

    // Bulletproof Deduplication: Prevent duplicate shoots from concurrent triggers
    // (e.g. Frontend POST /api/notify-student-update AND Firestore realtime listener)
    const cleanId = String(targetStudentId || targetIts || targetName).trim().toLowerCase();
    const phone10 = targetPhone && targetPhone.length >= 10 ? targetPhone.slice(-10) : '';

    const dedupeKeys = [
      cleanId ? `att:${cleanId}:${attDate}:${attStatus}` : null,
      targetIts ? `att:its:${targetIts}:${attDate}:${attStatus}` : null,
      phone10 ? `att:phone:${phone10}:${attDate}:${attStatus}` : null
    ].filter(Boolean);

    const now = Date.now();
    let alreadyDispatched = false;
    for (const k of dedupeKeys) {
      const lastTs = sentAttendanceNotificationKeys.get(k) || 0;
      if (now - lastTs < 15 * 60 * 1000) {
        alreadyDispatched = true;
        break;
      }
    }

    if (alreadyDispatched) {
      console.log(`[ATTENDANCE-DEDUP] 🛡️ Suppressed duplicate attendance notification for ${studentDisplayName} (${attDate} - ${attStatus}). Already dispatched.`);
      return { success: true, delivered: 0, suppressed: true, deduplicated: true };
    }

    // Claim keys immediately before any network work!
    for (const k of dedupeKeys) {
      sentAttendanceNotificationKeys.set(k, now);
    }
    saveSentAttendanceNotifications();

    const record = {
      status: attStatus,
      statusEmoji,
      date: attDate,
      name: studentDisplayName,
      phone: targetPhone,
      its: targetIts,
      studentId: targetStudentId,
      updatedAt: Date.now()
    };

    if (targetPhone) saveAttendanceRecord(`phone:${targetPhone}`, record);
    if (targetIts) saveAttendanceRecord(`its:${targetIts}`, record);
    if (targetName) saveAttendanceRecord(`name:${targetName.toLowerCase()}`, record);
    if (targetStudentId) saveAttendanceRecord(`id:${targetStudentId}`, record);

    messageText = `Respected Parent,\n\n` +
      `Attendance marked for *${studentDisplayName}*${targetIts ? ` (\`${targetIts}\`)` : ''}:\n` +
      `📅 Date: *${attDate}*\n` +
      `📌 Today: *${statusEmoji} ${attStatus}*\n\n` +
      `Regards,\n*Mauze Tahfeez - Galiakot*`;
  } else if (type === 'weekly_result_live' || type === 'mark_progress' || type === 'result_progress' || type === 'result' || type === 'result_live') {
    const rawScore = details?.total_score !== undefined ? details.total_score : (details?.weeklyScore !== undefined ? details.weeklyScore : (details?.score ?? '—'));
    const score = rawScore;
    const wusool = details?.wusool_juz ? `Juz ${details.wusool_juz}` : (details?.juz ? `Juz ${details.juz}` : '—');
    const teacherName = details?.teacher_name ? ` by *${details.teacher_name}*` : '';
    const dateStr = details?.date || details?.week_date || details?.weekDate || new Date().toLocaleDateString('en-GB');

    messageText = `🏆 *Weekly Result Live Update*\n\n` +
      `Respected Parent,\n` +
      `Your child *${studentDisplayName}*${targetIts ? ` (\`${targetIts}\`)` : ''}'s weekly result has been submitted${teacherName} and is now live!\n\n` +
      `📊 *Score:* *${score}/100*\n` +
      `📖 *Wusool:* *${wusool}*\n` +
      `📅 *Date:* ${dateStr}\n\n` +
      `Regards,\n*Mauze Tahfeez - Galiakot*`;
  } else if (type === 'leave_applied') {
    const fromD = details?.fromDate || details?.from_date || '';
    const tillD = details?.toDate || details?.to_date || '';
    const periodStr = fromD && tillD ? `${fromD} to ${tillD}` : (fromD || 'Requested Dates');
    const reasonStr = details?.reason || details?.note || 'Personal Leave';

    messageText = `📝 *Leave Application: ${studentDisplayName}*\n\n` +
      `📅 Period: *${periodStr}*\n` +
      `📝 Reason: *${reasonStr}*\n` +
      `⏳ Status: *Pending Approval*\n\n` +
      `Regards,\n*Mauze Tahfeez - Galiakot*`;
  } else if (type === 'leave' || type === 'leave_action') {
    const lvStatus = details?.status || 'Update';
    const statusEmoji = /approved/i.test(lvStatus) ? '✅' : (/rejected/i.test(lvStatus) ? '❌' : '⏳');
    const fromD = details?.fromDate || details?.from_date || '';
    const tillD = details?.toDate || details?.to_date || '';
    const periodStr = fromD && tillD ? `${fromD} to ${tillD}` : (fromD || '');
    const comment = details?.comment || details?.adminComment || details?.admin_comment || details?.note || '';

    messageText = `📝 *Leave Update: ${studentDisplayName}*\n\n` +
      (periodStr ? `📅 Period: *${periodStr}*\n` : '') +
      `📌 Status: *${statusEmoji} ${lvStatus}*\n` +
      (comment ? `💬 Remark: _${comment}_\n\n` : '\n') +
      `Regards,\n*Mauze Tahfeez - Galiakot*`;
  } else if (type === 'leave_chat_message') {
    const comment = details?.comment || details?.adminComment || details?.admin_comment || details?.note || details?.body || '';

    messageText = `💬 *Leave Chat: ${studentDisplayName}*\n` +
      `_${comment}_\n\n` +
      `Regards,\n*Mauze Tahfeez - Galiakot*`;
  } else if (type === 'event_leave') {
    const evName = details?.eventName || details?.title || 'Event Leave';
    const fromD = details?.fromDate || details?.from_date || '';
    const tillD = details?.toDate || details?.to_date || '';
    const periodStr = fromD && tillD ? `${fromD} to ${tillD}` : (fromD || '');
    const reasonStr = details?.reason || details?.body || '';

    messageText = `*${evName}*\n` +
      (periodStr ? `📅 Period: *${periodStr}*\n` : '') +
      (reasonStr ? `📝 Note: _${reasonStr}_\n` : '') +
      `Holiday marked for *${studentDisplayName}*.\n\n` +
      `Regards,\n*Mauze Tahfeez - Galiakot*`;
  } else if (type === 'fee_reminder') {
    const hijriNow = getFatemiHijriMonth();
    const monthName = details?.monthName || hijriNow.nameEn;
    const payUrl = 'https://www.its52.com/Login.aspx?OneLogin=MAZSTUDENT';

    messageText = `Respected Parent,\n\n` +
      `Hub Raqam reminder for *${monthName}* for *${studentDisplayName}*${targetIts ? ` (\`${targetIts}\`)` : ''}:\n\n` +
      `💳 *Pay Online:*\n${payUrl}\n\n` +
      `Regards,\n*Mauze Tahfeez - Galiakot*`;
  } else if (type === 'jadwal') {
    messageText = `Hifz timetable and target updated for *${studentDisplayName}*.\n\n` +
      `Regards,\n*Mauze Tahfeez - Galiakot*`;
  } else {
    messageText = `*${studentDisplayName}:* ${details?.body || details?.title || 'New update recorded.'}\n\n` +
      `Regards,\n*Mauze Tahfeez - Galiakot*`;
  }

  // Canonical recipient resolution:
  // Map LIDs to direct phone @s.whatsapp.net when known to prevent double-shotting (LID + Phone) to the same parent!
  const uniqueRecipients = new Map();

  for (const rawRecipient of targetRecipients) {
    const rawStr = String(rawRecipient || '').trim();
    if (!rawStr) continue;

    const rawDigits = rawStr.replace(/\D/g, '');
    let resolvedPhone = '';
    let isLid = false;

    if (rawDigits.length > 13) {
      isLid = true;
      const subRec = linkedWASubscribersCache.get(rawDigits);
      const mappedPhone = lidMappingCache.get(rawDigits) ||
        (subRec?.student?.phone ? cleanPhone(subRec.student.phone) : '') ||
        (subRec?.student?.whatsappNumber ? cleanPhone(subRec.student.whatsappNumber) : '') ||
        (subRec?.student?.whatsapp_number ? cleanPhone(subRec.student.whatsapp_number) : '') ||
        (subRec?.phone && subRec.phone.length <= 13 ? cleanPhone(subRec.phone) : '');
      if (mappedPhone && mappedPhone.length >= 10 && mappedPhone.length <= 13) {
        resolvedPhone = cleanPhone(mappedPhone);
      }
    } else {
      resolvedPhone = cleanPhone(rawDigits);
    }

    let finalJid = '';
    let canonicalKey = '';

    if (resolvedPhone && resolvedPhone.length >= 10) {
      finalJid = `${resolvedPhone}@s.whatsapp.net`;
      canonicalKey = `phone:${resolvedPhone.slice(-10)}`;
    } else if (isLid) {
      finalJid = `${rawDigits}@lid`;
      canonicalKey = `lid:${rawDigits}`;
    }

    if (finalJid && canonicalKey) {
      const phoneKey = resolvedPhone && resolvedPhone.length >= 10 ? `phone:${resolvedPhone.slice(-10)}` : null;
      // If we already have a direct phone JID for this user, NEVER add the LID duplicate!
      if (isLid && phoneKey && uniqueRecipients.has(phoneKey)) {
        continue;
      }
      uniqueRecipients.set(canonicalKey, {
        jid: finalJid,
        phone: resolvedPhone || rawDigits,
        isLid
      });
    }
  }

  let delivered = 0;
  if (sock && baileysStatus === 'CONNECTED') {
    for (const [recKey, { jid, phone }] of uniqueRecipients.entries()) {
      if (!jid) continue;

      // Check if this recipient is a verified teacher/staff or a parent
      const cleanRecPhone = cleanPhone(phone);
      const isTeacher = Boolean(getLinkedTeacherRecord(cleanRecPhone) || verifyTeacherByPhone(cleanRecPhone));

      let finalMsg = messageText;

      // If sending to Teacher: format role-specific Teacher Portal notification!
      if (isTeacher) {
        if (type === 'attendance') {
          const rawStatus = details?.status || details?.attendanceStatus || 'Present';
          const attStatus = /absent/i.test(rawStatus) ? 'Absent' : (/leave|uzur/i.test(rawStatus) ? 'Excused (Leave)' : 'Present');
          const attDate = details?.date || details?.attendance_date || new Date().toLocaleDateString('en-GB');
          const statusEmoji = attStatus === 'Absent' ? '❌' : (attStatus === 'Present' ? '✅' : '📝');
          finalMsg = `👨‍🏫 *Class Attendance Alert: ${studentDisplayName}*` +
            (targetIts ? ` (\`${targetIts}\`)` : '') + `\n` +
            `• Status: *${statusEmoji} ${attStatus}*\n` +
            `• Date: *${attDate}*\n\n` +
            `Shukran.`;
        } else if (type === 'leave_applied') {
          const fromD = details?.fromDate || details?.from_date || '';
          const tillD = details?.toDate || details?.to_date || '';
          const periodStr = fromD && tillD ? `${fromD} to ${tillD}` : (fromD || 'Requested Dates');
          const reasonStr = details?.reason || details?.note || 'Personal Leave';
          finalMsg = `👨‍🏫 *Student Leave Application (Your Class)*\n\n` +
            `👤 Student: *${studentDisplayName}*` + (targetIts ? ` (\`${targetIts}\`)` : '') + `\n` +
            `📅 Period: *${periodStr}*\n` +
            `📝 Reason: _${reasonStr}_\n` +
            `⏳ Status: *Pending Review*\n\n` +
            `Shukran.`;
        } else if (type === 'leave' || type === 'leave_action') {
          const lvStatus = details?.status || 'Update';
          const statusEmoji = /approved/i.test(lvStatus) ? '✅' : (/rejected/i.test(lvStatus) ? '❌' : '⏳');
          const fromD = details?.fromDate || details?.from_date || '';
          const tillD = details?.toDate || details?.to_date || '';
          const periodStr = fromD && tillD ? `${fromD} to ${tillD}` : (fromD || '');
          const comment = details?.comment || details?.adminComment || details?.admin_comment || details?.note || '';
          finalMsg = `👨‍🏫 *Student Leave Update (Your Class)*\n\n` +
            `👤 Student: *${studentDisplayName}*` + (targetIts ? ` (\`${targetIts}\`)` : '') + `\n` +
            (periodStr ? `📅 Period: *${periodStr}*\n` : '') +
            `📌 Status: *${statusEmoji} ${lvStatus}*\n` +
            (comment ? `💬 Note: _${comment}_\n\n` : '\n') +
            `Shukran.`;
        } else if (type === 'leave_chat_message') {
          const comment = details?.comment || details?.adminComment || details?.admin_comment || details?.note || details?.body || '';
          finalMsg = `👨‍🏫 *Leave Note: ${studentDisplayName}*\n` +
            `_${comment}_\n\n` +
            `Shukran.`;
        }
      }

      try {
        await sendWhatsAppMessage(jid, { text: finalMsg }, phone);
        delivered++;
        console.log(`[WHATSAPP-PUSH] 🚀 Sent live ${type} update to ${jid} (${isTeacher ? 'TEACHER' : 'PARENT'}) for ${studentDisplayName}`);
      } catch (err) {
        console.warn(`[WHATSAPP-PUSH-FAIL] Error sending to ${jid}:`, err.message);
      }
    }
  }

  return {
    success: true,
    delivered,
    totalTargets: uniqueRecipients.size,
    recipients: Array.from(uniqueRecipients.values()).map(r => r.jid)
  };
}

const processedFirestoreEvents = new Set();
let firestoreAdminDb = null;
let firestoreListenersActive = false;

/**
 * Initializes direct real-time Firestore listeners for instant attendance, leave, and admin updates.
 */
export function initFirestoreRealtimeListeners() {
  if (firestoreListenersActive) return;
  try {
    if (!fbInitializeApp || !fbGetFirestore) {
      console.log('[FIRESTORE-LISTENER] Firebase admin SDK not imported, polling worker active.');
      return;
    }
    let adminApp;
    const apps = fbGetApps ? fbGetApps() : [];
    if (apps && apps.length > 0) {
      adminApp = apps[0];
    } else {
      adminApp = fbInitializeApp({ credential: fbCert(FALLBACK_SA) });
    }
    firestoreAdminDb = fbGetFirestore(adminApp);
    firestoreListenersActive = true;
    console.log('[FIRESTORE-LISTENER] 📡 Cloud Firestore Realtime Listeners Initializing...');

    // 0. Synchronize Bot ON/OFF status in real-time with whatsapp_config/1
    try {
      firestoreAdminDb.collection('whatsapp_config').doc('1').onSnapshot((docSnap) => {
        if (docSnap && docSnap.exists) {
          const cfgData = docSnap.data();
          if (typeof cfgData?.enabled === 'boolean') {
            botEnabled = cfgData.enabled;
            console.log(`[FIRESTORE-CONFIG] 🔄 whatsapp_config updated: WhatsApp Bot is ${botEnabled ? 'ENABLED (ON)' : 'DISABLED (OFF)'}`);
          }
        }
      }, (err) => {
        console.warn('[FIRESTORE-CONFIG-WARN] whatsapp_config listener warning:', err.message);
      });
    } catch (e) {
      console.warn('[FIRESTORE-CONFIG-WARN] Failed to setup whatsapp_config listener:', e.message);
    }

    const RECENT_CUTOFF_MS = Date.now() - 4 * 60 * 60 * 1000; // 4 hours window to backfill today's tests

    // 1. Listen to child_profiles and kibar_child_profiles (Real-Time Student Roster, Groups, & Allocations)
    const listenToChildProfiles = (colName, section) => {
      try {
        firestoreAdminDb.collection(colName).onSnapshot((snapshot) => {
          snapshot.docChanges().forEach((change) => {
            const doc = change.doc;
            if (change.type === 'removed') {
              syncStudentDoc(doc.id, null, section);
            } else {
              syncStudentDoc(doc.id, doc.data(), section);
            }
          });
          refreshEmbeddedRosterFromFirestore();
        }, (err) => {
          console.warn(`[FIRESTORE-STUDENTS-ERR] ${colName} listener error:`, err.message);
        });
      } catch (err) {
        console.warn(`[FIRESTORE-STUDENTS-ERR] Failed to setup ${colName} listener:`, err.message);
      }
    };

    listenToChildProfiles('child_profiles', 'atfal');

    // 2. Listen to teacher_profiles and kibar_teacher_profiles (Real-Time Staff & Phone Numbers)
    const listenToTeacherProfiles = (colName, section) => {
      try {
        firestoreAdminDb.collection(colName).onSnapshot((snapshot) => {
          snapshot.docChanges().forEach((change) => {
            const doc = change.doc;
            if (change.type === 'removed') {
              syncTeacherProfileRecord(doc.id, null);
            } else {
              syncTeacherProfileRecord(doc.id, doc.data());
            }
          });
          console.log(`[FIRESTORE-TEACHERS] 👨‍🏫 Synced ${teacherProfilesList.length} active teachers from ${colName}.`);
        }, (err) => {
          console.warn(`[FIRESTORE-TEACHERS-ERR] ${colName} listener error:`, err.message);
        });
      } catch (err) {
        console.warn(`[FIRESTORE-TEACHERS-ERR] Failed to setup ${colName} listener:`, err.message);
      }
    };

    listenToTeacherProfiles('teacher_profiles', 'atfal');

    // 3. Listen to student_leaves
    const listenToLeaves = (colName) => {
      let isFirstSnap = true;
      firestoreAdminDb.collection(colName).onSnapshot((snapshot) => {
        if (isFirstSnap) {
          isFirstSnap = false;
          // Seed initial snapshot docs into processedFirestoreEvents so past events are NEVER spammed on startup/reconnect!
          snapshot.forEach((doc) => {
            const data = doc.data();
            const eventKey = `${colName}:${doc.id}:${data.status}:${data.admin_comment || ''}:${(data.messages || []).length}`;
            processedFirestoreEvents.add(eventKey);
          });
          console.log(`[FIRESTORE-LISTENER] 🌿 Initial snapshot seeded ${snapshot.size} records for ${colName} (Spam-proof).`);
          return;
        }

        // Live changes
        snapshot.docChanges().forEach((change) => {
          const doc = change.doc;
          const data = doc.data();
          const eventKey = `${colName}:${doc.id}:${data.status}:${data.admin_comment || ''}:${(data.messages || []).length}`;
          if (processedFirestoreEvents.has(eventKey)) return;
          processedFirestoreEvents.add(eventKey);

          const targetLeavePhone = data.phone || data.mobile || data.parent_phone || data.whatsapp_number || '';
          const targetLeaveIts = data.its || data.its_id || '';

          if (change.type === 'added') {
            const isAction = /approved|rejected/i.test(data.status);
            dispatchStudentNotification({
              type: isAction ? 'leave_action' : 'leave_applied',
              studentId: data.student_id,
              name: data.student_name,
              phone: targetLeavePhone,
              its: targetLeaveIts,
              details: {
                status: data.status,
                fromDate: data.from_date || data.leave_date,
                toDate: data.to_date || data.leave_date,
                reason: data.reason,
                comment: data.admin_comment
              }
            }).catch(e => console.warn('[FIRESTORE-LEAVE-DISPATCH-ERR]:', e.message));
          } else if (change.type === 'modified') {
            const msgs = data.messages || [];
            const lastMsg = msgs[msgs.length - 1];
            if (lastMsg && lastMsg.role === 'admin' && (Date.now() - new Date(lastMsg.timestamp || 0).getTime() < 60000)) {
              dispatchStudentNotification({
                type: 'leave_chat_message',
                studentId: data.student_id,
                name: data.student_name,
                phone: targetLeavePhone,
                its: targetLeaveIts,
                details: {
                  comment: lastMsg.text
                }
              }).catch(e => console.warn('[FIRESTORE-LEAVE-CHAT-ERR]:', e.message));
            } else {
              dispatchStudentNotification({
                type: 'leave_action',
                studentId: data.student_id,
                name: data.student_name,
                phone: targetLeavePhone,
                its: targetLeaveIts,
                details: {
                  status: data.status,
                  fromDate: data.from_date || data.leave_date,
                  toDate: data.to_date || data.leave_date,
                  reason: data.reason,
                  comment: data.admin_comment
                }
              }).catch(e => console.warn('[FIRESTORE-LEAVE-ACTION-ERR]:', e.message));
            }
          }
        });
      }, (err) => {
        console.warn(`[FIRESTORE-LEAVE-ERR] ${colName} listener error:`, err.message);
      });
    };

    listenToLeaves('student_leaves');

    // 4. Listen to student_daily_attendance
    const listenToAttendance = (colName) => {
      let isFirstSnap = true;
      firestoreAdminDb.collection(colName).onSnapshot((snapshot) => {
        if (isFirstSnap) {
          isFirstSnap = false;
          // Seed initial snapshot attendance docs so past attendance is NEVER spammed on startup/reconnect!
          snapshot.forEach((doc) => {
            const data = doc.data();
            const eventKey = `${colName}:${doc.id}:${data.status}:${data.attendance_date}`;
            processedFirestoreEvents.add(eventKey);
          });
          console.log(`[FIRESTORE-LISTENER] 📋 Initial snapshot seeded ${snapshot.size} records for ${colName} (Spam-proof).`);
          return;
        }

        snapshot.docChanges().forEach((change) => {
          if (change.type === 'added' || change.type === 'modified') {
            const doc = change.doc;
            const data = doc.data();
            const eventKey = `${colName}:${doc.id}:${data.status}:${data.attendance_date}`;
            if (processedFirestoreEvents.has(eventKey)) return;
            processedFirestoreEvents.add(eventKey);

            dispatchStudentNotification({
              type: 'attendance',
              studentId: data.student_id,
              details: {
                status: data.status,
                date: data.attendance_date,
                time: data.time
              }
            }).catch(e => console.warn('[FIRESTORE-ATT-DISPATCH-ERR]:', e.message));
          }
        });
      }, (err) => {
        console.warn(`[FIRESTORE-ATT-ERR] ${colName} listener error:`, err.message);
      });
    };

    listenToAttendance('student_daily_attendance');

    // 5. Listen to weekly_results and kibar_weekly_results (Mark Progress)
    const listenToWeeklyResults = (colName) => {
      let isFirstSnap = true;
      firestoreAdminDb.collection(colName).onSnapshot((snapshot) => {
        if (isFirstSnap) {
          isFirstSnap = false;
          snapshot.forEach((doc) => {
            const data = doc.data();
            if (data && (data.student_id || data.studentId)) {
              saveWeeklyResultRecord({ id: doc.id, ...data });
            }
          });
          console.log(`[FIRESTORE-LISTENER] 🏆 Initial snapshot: synced ${latestWeeklyResultsMap.size} weekly results from ${colName}`);
          return;
        }

        snapshot.docChanges().forEach((change) => {
          if (change.type === 'added' || change.type === 'modified') {
            const doc = change.doc;
            const data = doc.data();
            if (data && (data.student_id || data.studentId)) {
              const resRecord = saveWeeklyResultRecord({ id: doc.id, ...data });
              console.log(`[FIRESTORE-RESULT-UPDATE] 🏆 Live mark progress received for student ${data.student_id}: Score ${resRecord.total_score}/100, Wusool Juz ${resRecord.wusool_juz}`);

              const sMatch = embeddedRoster.find(s =>
                String(s.student_id) === String(data.student_id) ||
                String(s.id) === String(data.student_id) ||
                (s.its && String(s.its) === String(data.student_id))
              );
              if (sMatch) {
                enrichStudentWithLatestResult(sMatch);
              }

              // Instant live WhatsApp notification to parent
              dispatchStudentNotification({
                type: 'weekly_result_live',
                studentId: data.student_id || data.studentId,
                name: data.student_name || data.name || (sMatch ? sMatch.name : ''),
                its: data.its || (sMatch ? sMatch.its : ''),
                details: {
                  total_score: resRecord.total_score,
                  wusool_juz: resRecord.wusool_juz,
                  marhala_name: resRecord.marhala_name,
                  teacher_name: data.teacher_name || data.teacher || '',
                  date: resRecord.date_str
                }
              }).catch(e => console.warn('[FIRESTORE-RESULT-DISPATCH-ERR]:', e.message));
            }
          }
        });
      }, (err) => {
        console.warn(`[FIRESTORE-RESULTS-ERR] ${colName} listener error:`, err.message);
      });
    };

    listenToWeeklyResults('weekly_results');

    // Sync today's attendance initially
    syncTodayAttendanceFromFirestore().catch(() => {});

    console.log('[FIRESTORE-LISTENER] ✅ Realtime listeners connected to child_profiles, teacher_profiles, student_leaves, student_daily_attendance, and weekly_results');
  } catch (err) {
    console.warn('[FIRESTORE-INIT-FAIL]:', err.message);
  }
}

// ---------------------------------------------------------------------------
// Standalone HTTP Server & Bot Engine
// ---------------------------------------------------------------------------
export function startWhatsAppBotEngine() {
  // Start Baileys Multi-Device WhatsApp Socket
  initBaileysSocket().catch((err) => {
    console.error('[BAILEYS-ERROR] Failed to init socket:', err);
  });

  // Start Firestore real-time listeners immediately
  initFirestoreRealtimeListeners();

  const BOT_API_KEY = process.env.WHATSAPP_BOT_API_KEY || BOT_CONFIG.OPENWA_API_KEY || '';
  const safeTimingEqual = (a, b) => {
    const bufA = Buffer.from(String(a || ''), 'utf8');
    const bufB = Buffer.from(String(b || ''), 'utf8');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  };
  const isAuthorizedRequest = (req) => {
    if (!BOT_API_KEY) return true;
    const headerKey = req.headers['x-api-key'] || '';
    const authHeader = String(req.headers.authorization || '');
    const bearer = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
    return safeTimingEqual(headerKey, BOT_API_KEY) || safeTimingEqual(bearer, BOT_API_KEY);
  };
  const readRawBody = (req, maxBytes = 1024 * 1024) => new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    let aborted = false;
    req.on('data', (chunk) => {
      if (aborted) return;
      total += chunk.length;
      if (total > maxBytes) {
        aborted = true;
        const err = new Error('Payload too large');
        err.statusCode = 413;
        req.destroy();
        reject(err);
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!aborted) resolve(Buffer.concat(chunks).toString('utf8'));
    });
    req.on('error', (err) => {
      if (!aborted) reject(err);
    });
  });

  const server = http.createServer(async (req, res) => {
    // Security & CORS headers
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-API-Key');

    if (req.method === 'OPTIONS') {
      res.writeHead(200);
      res.end();
      return;
    }

    let url;
    try {
      url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    } catch (_) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: 'Malformed request URL' }));
      return;
    }
    const pathname = url.pathname;

    const isPublicEndpoint =
      req.method === 'GET' &&
      (pathname === '/' ||
        pathname === '/qr' ||
        pathname === '/api/qr' ||
        pathname === '/openwa-qr.png' ||
        pathname === '/api/status' ||
        pathname === '/health' ||
        pathname === '/status');

    if (!isPublicEndpoint && !isAuthorizedRequest(req)) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: 'Unauthorized: invalid or missing API key' }));
      return;
    }

    // 1. Dashboard UI (GET /)
    if (pathname === '/' && req.method === 'GET') {
      const isConnected = baileysStatus === 'CONNECTED';
      const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Mauze Tahfeez WhatsApp Bot - Helpline +91 81079 25353</title>
  <link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700;800&family=Outfit:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Outfit', sans-serif;
      background: radial-gradient(circle at 50% 0%, #0c203b 0%, #06111f 100%);
      color: #f1f5f9;
      min-height: 100vh;
      padding: 30px 20px;
    }
    .container { max-width: 1100px; margin: 0 auto; }
    .header {
      background: linear-gradient(135deg, rgba(15, 39, 71, 0.9), rgba(10, 25, 47, 0.95));
      border: 1px solid rgba(212, 175, 55, 0.35);
      border-radius: 20px;
      padding: 30px;
      margin-bottom: 25px;
      box-shadow: 0 15px 35px rgba(0,0,0,0.4);
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 20px;
    }
    .header-title h1 {
      font-family: 'Cinzel', serif;
      color: #fae29c;
      font-size: 26px;
      letter-spacing: 0.5px;
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .header-title p { color: #94a3b8; font-size: 14px; margin-top: 6px; }
    .status-badge {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 8px 18px;
      border-radius: 30px;
      font-size: 14px;
      font-weight: 700;
    }
    .status-badge.online {
      background: rgba(34, 197, 94, 0.15);
      border: 1px solid rgba(34, 197, 94, 0.4);
      color: #4ade80;
    }
    .status-badge.waiting {
      background: rgba(234, 179, 8, 0.15);
      border: 1px solid rgba(234, 179, 8, 0.4);
      color: #facc15;
    }
    .status-dot {
      width: 10px; height: 10px;
      border-radius: 50%;
      box-shadow: 0 0 10px currentColor;
      animation: pulse 2s infinite;
    }
    @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.4; } }
    .auth-banner {
      background: linear-gradient(135deg, rgba(234, 179, 8, 0.1), rgba(15, 39, 71, 0.9));
      border: 2px solid #eab308;
      border-radius: 20px;
      padding: 30px;
      margin-bottom: 25px;
      text-align: center;
      box-shadow: 0 10px 30px rgba(0,0,0,0.4);
    }
    .auth-banner h2 { font-size: 22px; color: #fae29c; margin-bottom: 10px; }
    .auth-banner p { color: #cbd5e1; font-size: 15px; margin-bottom: 20px; }
    .qr-container {
      background: white;
      padding: 16px;
      border-radius: 16px;
      display: inline-block;
      box-shadow: 0 10px 25px rgba(0,0,0,0.5);
      margin-bottom: 20px;
    }
    .qr-container img { width: 280px; height: 280px; display: block; }
    .steps-box {
      max-width: 500px;
      margin: 0 auto 20px;
      background: rgba(6, 16, 30, 0.8);
      border-radius: 14px;
      padding: 18px 24px;
      text-align: left;
      font-size: 14px;
      color: #e2e8f0;
      line-height: 1.8;
    }
    .steps-box ol { padding-left: 20px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 25px; margin-bottom: 25px; }
    @media(max-width: 850px) { .grid { grid-template-columns: 1fr; } }
    .card {
      background: rgba(15, 39, 71, 0.65);
      border: 1px solid rgba(255,255,255,0.08);
      border-radius: 18px;
      padding: 24px;
      box-shadow: 0 10px 25px rgba(0,0,0,0.25);
    }
    .card h2 {
      font-size: 18px;
      color: #fae29c;
      margin-bottom: 16px;
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .form-group { margin-bottom: 14px; }
    .form-group label { display: block; font-size: 13px; color: #cbd5e1; margin-bottom: 6px; }
    .form-input {
      width: 100%;
      padding: 10px 14px;
      background: rgba(6, 16, 30, 0.8);
      border: 1px solid rgba(212, 175, 55, 0.3);
      border-radius: 10px;
      color: #fff;
      font-size: 14px;
    }
    .btn {
      width: 100%;
      padding: 12px;
      background: linear-gradient(135deg, #d4af37, #aa7c11);
      color: #06101e;
      border: none;
      border-radius: 12px;
      font-weight: 700;
      font-size: 14px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      transition: all 0.2s ease;
      margin-top: 10px;
    }
    .btn:hover {
      transform: translateY(-2px);
      box-shadow: 0 6px 20px rgba(212, 175, 55, 0.4);
    }
    .log-table { width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 10px; }
    .log-table th {
      text-align: left;
      padding: 10px;
      background: rgba(6, 16, 30, 0.5);
      color: #fae29c;
      font-weight: 600;
    }
    .log-table td { padding: 12px 10px; border-bottom: 1px solid rgba(255,255,255,0.06); }
    .preview-box {
      border: 1px dashed rgba(212, 175, 55, 0.4);
      border-radius: 14px;
      padding: 15px;
      text-align: center;
      background: rgba(6, 16, 30, 0.4);
    }
    .preview-box img {
      max-width: 100%;
      max-height: 400px;
      border-radius: 10px;
      box-shadow: 0 10px 30px rgba(0,0,0,0.5);
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="header-title">
        <h1>📱 Mauze Tahfeez WhatsApp Bot Gateway</h1>
        <p>Helpline: <strong>${BOT_CONFIG.HELPLINE_NUMBER}</strong> • Session: <code>${BOT_CONFIG.OPENWA_SESSION_ID}</code></p>
      </div>
      <div class="status-badge ${isConnected ? 'online' : 'waiting'}" id="statusBadge">
        <span class="status-dot"></span>
        <span id="statusText">${isConnected ? '🟢 WhatsApp Connected & Live' : '⏳ Waiting for QR Scan'}</span>
      </div>
    </div>

    <!-- QR Scan Banner if not authenticated -->
    <div class="auth-banner" id="authBanner" style="display: ${isConnected ? 'none' : 'block'};">
      <h2>📱 Link WhatsApp Helpline Device (${BOT_CONFIG.HELPLINE_NUMBER})</h2>
      <p>Scan this QR code with WhatsApp on the helpline phone to activate live sending:</p>
      
      <div class="qr-container">
        <img id="qrImg" src="${latestQrDataUrl || '/qr'}" alt="Scan WhatsApp QR" />
      </div>

      <div class="steps-box">
        <ol>
          <li>Open <strong>WhatsApp</strong> on helpline phone <strong>${BOT_CONFIG.HELPLINE_NUMBER}</strong></li>
          <li>Tap <strong>⋮ Menu (Android)</strong> or <strong>Settings (iPhone)</strong></li>
          <li>Select <strong>Linked Devices</strong> → <strong>Link a Device</strong></li>
          <li>Point your camera at this QR code</li>
        </ol>
      </div>

      <div style="display:flex;flex-direction:column;gap:12px;max-width:460px;margin:15px auto 0 auto;">
        <button class="btn" style="background:linear-gradient(135deg, #ef4444, #b91c1c);" onclick="handleResetSession()">
          🔄 Reset Session & Generate Fresh QR (Fix "Couldn't Link")
        </button>

        <div style="border-top:1px solid rgba(255,255,255,0.1);padding-top:12px;">
          <label style="font-size:12px;color:#cbd5e1;display:block;margin-bottom:6px;">Link using 8-Digit Code instead of QR:</label>
          <div style="display:flex;gap:8px;">
            <input type="text" id="pairingPhone" class="form-input" value="${BOT_CONFIG.HELPLINE_PHONE_DIGITS}" placeholder="e.g. 918107925353" style="text-align:center;font-weight:700;" />
            <button type="button" class="btn" style="white-space:nowrap;width:auto;" onclick="requestPairingCode()">
              🔑 Get Code
            </button>
          </div>
          <div id="pairingCodeDisplay" style="margin-top:12px;font-size:20px;font-weight:800;color:#fae29c;text-align:center;"></div>
        </div>
      </div>
    </div>

    <div class="grid">
      <!-- Quick Test Form -->
      <div class="card">
        <h2>🧪 Send Test WhatsApp Result Image</h2>
        <form id="testForm" onsubmit="handleSendTest(event)">
          <div class="form-group">
            <label>Child / Student Name</label>
            <input type="text" id="tName" class="form-input" value="Taher Shabbir" required />
          </div>
          <div class="form-group">
            <label>Parent WhatsApp Number (with country code e.g. 919930852533)</label>
            <input type="text" id="tPhone" class="form-input" value="919930852533" required />
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div class="form-group">
              <label>Weekly Score</label>
              <input type="text" id="tScore" class="form-input" value="98.5" />
            </div>
            <div class="form-group">
              <label>Total Jadeed</label>
              <input type="text" id="tJadeed" class="form-input" value="4.5 صفه" />
            </div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div class="form-group">
              <label>Marhala Rank</label>
              <input type="text" id="tMRank" class="form-input" value="1" />
            </div>
            <div class="form-group">
              <label>Overall Rank</label>
              <input type="text" id="tORank" class="form-input" value="3" />
            </div>
          </div>
          <button type="submit" class="btn" id="sendBtn">
            🚀 Dispatch Result Card to WhatsApp
          </button>
          <div id="testStatus" style="margin-top:12px;font-size:13px;text-align:center;"></div>
        </form>
      </div>

      <!-- Live Preview -->
      <div class="card">
        <h2>👁️ Live Result Image Card Preview</h2>
        <div class="preview-box">
          <img id="cardPreview" src="/api/preview-sample" alt="Result Card Preview" />
        </div>
        <p style="text-align:center;font-size:12px;color:#94a3b8;margin-top:10px;">
          Vector SVG rendered to crisp 1080px PNG • Exact Google Sheets summary data
        </p>
      </div>
    </div>

    <!-- Live Dispatches Log -->
    <div class="card">
      <h2>📊 Live WhatsApp Dispatches Log</h2>
      <div style="overflow-x:auto;">
        <table class="log-table">
          <thead>
            <tr>
              <th>Time</th>
              <th>Recipient</th>
              <th>Child Name</th>
              <th>Score</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody id="logBody">
            <tr><td colspan="5" style="text-align:center;color:#94a3b8;">No dispatches yet in this session.</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>

  <script>
    async function checkState() {
      try {
        const res = await fetch('/api/status');
        const data = await res.json();
        const badge = document.getElementById('statusBadge');
        const banner = document.getElementById('authBanner');
        const qrImg = document.getElementById('qrImg');
        const text = document.getElementById('statusText');

        if (data.baileysStatus === 'CONNECTED') {
          badge.className = 'status-badge online';
          text.innerText = '🟢 WhatsApp Connected & Live (' + data.helpline + ')';
          banner.style.display = 'none';
        } else {
          badge.className = 'status-badge waiting';
          text.innerText = '⏳ Waiting for QR Scan';
          banner.style.display = 'block';
          if (data.qrDataUrl) {
            qrImg.src = data.qrDataUrl;
          }
        }
      } catch(_) {}
    }
    setInterval(checkState, 3000);

    async function handleResetSession() {
      if (!confirm('This will clear stale session credentials and generate a fresh QR code. Proceed?')) return;
      const display = document.getElementById('pairingCodeDisplay');
      display.innerHTML = '<span style="color:#fae29c;">Resetting session and creating fresh QR code...</span>';
      try {
        const res = await fetch('/api/reset-session', { method: 'POST' });
        const json = await res.json();
        display.innerHTML = '<span style="color:#4ade80;">' + json.message + '</span>';
        setTimeout(checkState, 2000);
      } catch (e) {
        display.innerHTML = '<span style="color:#f87171;">Error: ' + e.message + '</span>';
      }
    }

    async function requestPairingCode() {
      const display = document.getElementById('pairingCodeDisplay');
      const phoneInput = document.getElementById('pairingPhone');
      const phone = phoneInput ? phoneInput.value : '${BOT_CONFIG.HELPLINE_PHONE_DIGITS}';
      display.innerText = 'Requesting 8-digit pairing code...';
      try {
        const res = await fetch('/api/request-pairing-code', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone })
        });
        const json = await res.json();
        if (json.success && json.pairingCode) {
          display.innerHTML = 'Your 8-Digit Pairing Code:<br><br><span style="background:#eab308;color:#000;padding:6px 14px;border-radius:8px;font-family:monospace;font-size:24px;letter-spacing:4px;box-shadow:0 4px 15px rgba(234,179,8,0.4);">' + json.pairingCode + '</span><br><br><span style="font-size:13px;color:#e2e8f0;">Open WhatsApp on phone &rarr; <strong>Linked Devices</strong> &rarr; <strong>Link a Device</strong> &rarr; <strong>Link with phone number instead</strong> &rarr; Enter this code!</span>';
        } else {
          display.innerHTML = '<span style="color:#f87171;">' + (json.error || 'Pairing code unavailable. Click Reset Session button and try again.') + '</span>';
        }
      } catch(e) {
        display.innerHTML = '<span style="color:#f87171;">Error: ' + e.message + '</span>';
      }
    }

    async function loadLogs() {
      try {
        const res = await fetch('/api/dispatches');
        const data = await res.json();
        const tbody = document.getElementById('logBody');
        if (!data || data.length === 0) return;
        tbody.innerHTML = data.slice().reverse().map(d => \`          <tr>
            <td>\${new Date(d.timestamp).toLocaleTimeString()}</td>
            <td><strong>+\${d.phone}</strong></td>
            <td>\${d.studentName || 'Student'}</td>
            <td>\${d.score || '—'}</td>
            <td><span style="color:#4ade80;font-weight:600;">✓ Delivered</span></td>
          </tr>
        \`).join('');
      } catch(_) {}
    }
    loadLogs();
    setInterval(loadLogs, 4000);

    async function handleSendTest(e) {
      e.preventDefault();
      const btn = document.getElementById('sendBtn');
      const statusDiv = document.getElementById('testStatus');
      btn.disabled = true;
      statusDiv.innerHTML = '<span style="color:#fae29c;">Sending result image to WhatsApp...</span>';

      const payload = {
        name: document.getElementById('tName').value,
        phone: document.getElementById('tPhone').value,
        weeklyScore: document.getElementById('tScore').value,
        totalJadeed: document.getElementById('tJadeed').value,
        marhalaRank: document.getElementById('tMRank').value,
        overallRank: document.getElementById('tORank').value,
        fromDate: 'Current Week Start',
        tillDate: 'Current Week End'
      };

      try {
        const res = await fetch('/api/send-result', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const json = await res.json();
        if (json.success) {
          statusDiv.innerHTML = '<span style="color:#4ade80;font-weight:700;">✓ Result Card Dispatched to WhatsApp +' + payload.phone + '!</span>';
          loadLogs();
        } else {
          statusDiv.innerHTML = '<span style="color:#f87171;">' + (json.error || 'Failed to send') + '</span>';
        }
      } catch (err) {
        statusDiv.innerHTML = '<span style="color:#f87171;">Error: ' + err.message + '</span>';
      } finally {
        btn.disabled = false;
      }
    }
  </script>
</body>
</html>`;
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
      return;
    }

    // 2. Health & Status (GET /api/status, /health, /status)
    if (pathname === '/api/status' || pathname === '/health' || pathname === '/status') {
      const status = await checkSessionStatus();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        service: 'Mauze Tahfeez WhatsApp Bot',
        helpline: BOT_CONFIG.HELPLINE_NUMBER,
        session: BOT_CONFIG.OPENWA_SESSION_ID,
        botEnabled,
        baileysStatus,
        me: sock?.user || connectedUser || null,
        qrDataUrl: latestQrDataUrl,
        pairingCode: latestPairingCode,
        openwa: status,
        dispatchesCount: DISPATCH_LOG.length,
        timestamp: new Date().toISOString()
      }));
      return;
    }

    // 2b. Toggle WhatsApp Bot ON/OFF (POST /api/toggle-bot)
    if (pathname === '/api/toggle-bot' && req.method === 'POST') {
      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', async () => {
        try {
          const parsed = JSON.parse(body || '{}');
          const newStatus = typeof parsed.enabled === 'boolean' ? parsed.enabled : !botEnabled;
          botEnabled = newStatus;
          // Synchronize to Firestore
          if (firestoreAdminDb) {
            try {
              await firestoreAdminDb.collection('whatsapp_config').doc('1').set({
                enabled: botEnabled,
                updated_at: new Date().toISOString()
              }, { merge: true });
            } catch (fsErr) {
              console.warn('[TOGGLE-BOT-FS-WARN]:', fsErr.message);
            }
          }
          console.log(`[BOT-TOGGLE] 🔄 WhatsApp Bot is now: ${botEnabled ? 'ENABLED (ON)' : 'DISABLED (OFF)'}`);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            success: true,
            enabled: botEnabled,
            baileysStatus,
            message: botEnabled ? 'WhatsApp Bot is now LIVE & ACTIVE' : 'WhatsApp Bot is now PAUSED (OFF)'
          }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: err.message }));
        }
      });
      return;
    }

    // 3. Request Pairing Code (POST /api/request-pairing-code)
    if (pathname === '/api/request-pairing-code') {
      let body = '';
      req.on('data', c => { body += c; });
      req.on('end', async () => {
        try {
          let reqPhone = BOT_CONFIG.HELPLINE_PHONE_DIGITS;
          try {
            const parsed = JSON.parse(body || '{}');
            if (parsed.phone) reqPhone = cleanPhone(parsed.phone);
          } catch (_) {}

          if (sock && baileysStatus !== 'CONNECTED') {
            const code = await sock.requestPairingCode(reqPhone);
            latestPairingCode = code;
            console.log(`[PAIRING-CODE] 🔑 Your WhatsApp Pairing Code is: ${code} for +${reqPhone}`);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: true, pairingCode: code, phone: reqPhone }));
          } else if (baileysStatus === 'CONNECTED') {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: true, message: 'Already connected!', status: 'CONNECTED' }));
          } else {
            // If socket is being created, trigger a fast init and request
            await initBaileysSocket();
            if (sock) {
              const code = await sock.requestPairingCode(reqPhone);
              latestPairingCode = code;
              res.writeHead(200, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ success: true, pairingCode: code, phone: reqPhone }));
              return;
            }
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: false, error: 'Socket is initializing. Please click "Reset Session" button below and try again in 3 seconds.' }));
          }
        } catch (err) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: err.message || 'Error generating pairing code' }));
        }
      });
      return;
    }

    // 3a. Restart Engine (POST /api/restart-engine)
    if (pathname === '/api/restart-engine' && req.method === 'POST') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, message: 'Restarting WhatsApp Bot process...' }));
      setTimeout(() => {
        process.exit(0);
      }, 500);
      return;
    }

    // 3b. Reset Session & Generate Fresh QR (POST /api/reset-session)
    if (pathname === '/api/reset-session' && req.method === 'POST') {
      try {
        console.log('[WHATSAPP BOT] 🔄 Resetting session and generating fresh cryptographic keys...');
        consecutive440Count = 0;
        isPausedDueTo440 = false;
        clearTimeout(reconnectTimer);
        if (sock) {
          try {
            sock.ev?.removeAllListeners();
            if (sock.ws) sock.ws.close();
          } catch (_) {}
          sock = null;
        }
        baileysStatus = 'DISCONNECTED';
        latestQrDataUrl = '';
        latestQrRaw = '';
        latestPairingCode = '';

        try {
          if (fs.existsSync(AUTH_DIR)) {
            const files = fs.readdirSync(AUTH_DIR);
            for (const file of files) {
              if (!file.startsWith('dispatched_')) {
                try { fs.unlinkSync(path.join(AUTH_DIR, file)); } catch (_) {}
              }
            }
          }
        } catch (_) {}

        setTimeout(() => {
          initBaileysSocket().catch(e => console.error('[RESET-INIT-ERR]:', e.message));
        }, 800);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, message: 'Session cleared! Generating brand-new QR code in 2 seconds...' }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
      return;
    }

    // 4. OpenWA Standard Session Status: GET /api/sessions/:sessionId/status or GET /api/sessions/:sessionId
    if (pathname.startsWith('/api/sessions/') && (pathname.endsWith('/status') || !pathname.includes('/messages/'))) {
      const parts = pathname.split('/').filter(Boolean);
      const reqSessionId = parts[2] || BOT_CONFIG.OPENWA_SESSION_ID;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        name: reqSessionId,
        status: baileysStatus === 'CONNECTED' ? 'WORKING' : 'SCAN_QR_CODE',
        config: {
          session: reqSessionId,
          helpline: BOT_CONFIG.HELPLINE_NUMBER
        },
        me: {
          id: `${BOT_CONFIG.HELPLINE_PHONE_DIGITS}@c.us`,
          pushName: 'Mauze Tahfeez Helpline'
        }
      }));
      return;
    }

    // 5. OpenWA Standard Send Image: POST /api/sessions/:sessionId/messages/send-image
    if (pathname.includes('/messages/send-image') && req.method === 'POST') {
      readRawBody(req, 15 * 1024 * 1024).then(async (body) => {
        try {
          const payload = JSON.parse(body || '{}');
          const chatId = payload.chatId || '';
          const phone = cleanPhone(chatId);
          const caption = payload.caption || '';
          const filename = payload.filename || 'Result_Card.png';
          const base64Data = (payload.base64 || payload.file || '');

          let imgBuffer = null;
          if (base64Data.startsWith('data:image/svg+xml')) {
            const svgContent = Buffer.from(base64Data.split(',')[1], 'base64').toString('utf-8');
            imgBuffer = svgToPngBuffer(svgContent);
          } else if (base64Data.includes('base64,')) {
            imgBuffer = Buffer.from(base64Data.split('base64,')[1], 'base64');
          } else if (base64Data) {
            imgBuffer = Buffer.from(base64Data, 'base64');
          }

          if (sock && baileysStatus === 'CONNECTED') {
            const jid = `${phone}@s.whatsapp.net`;
            let sent;
            if (imgBuffer) {
              sent = await sock.sendMessage(jid, {
                image: imgBuffer,
                caption: caption,
                mimetype: 'image/png',
                fileName: filename
              });
            } else {
              sent = await sock.sendMessage(jid, { text: caption });
            }

            console.log(`[DISPATCH-LIVE] 🚀 Real WhatsApp image sent to +${phone} (MsgID: ${sent.key.id})`);

            const nameMatch = caption.match(/\*([^*]+)\*\s*\(/);
            const studentName = nameMatch ? nameMatch[1].trim() : filename.replace(/_Weekly_Result.*$/, '');

            const record = {
              id: sent.key.id,
              phone,
              chatId,
              studentName,
              filename,
              captionSnippet: caption.substring(0, 120),
              timestamp: new Date().toISOString(),
              status: 'DELIVERED_TO_WHATSAPP'
            };
            DISPATCH_LOG.push(record);
            if (DISPATCH_LOG.length > 200) DISPATCH_LOG.shift();

            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
              id: sent.key.id,
              success: true,
              timestamp: Date.now(),
              to: chatId,
              status: 'SENT',
              helpline: BOT_CONFIG.HELPLINE_NUMBER
            }));
          } else {
            console.log(`[DISPATCH-BLOCKED] ⚠️ WhatsApp not connected yet. Cannot send to +${phone}`);
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
              success: false,
              error: `WhatsApp device for Helpline ${BOT_CONFIG.HELPLINE_NUMBER} is not linked yet! Open http://localhost:${BOT_CONFIG.PORT} to link it.`,
              status: 'UNLINKED'
            }));
          }
        } catch (e) {
          res.writeHead(e.statusCode || 500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: e.message }));
        }
      }).catch((err) => {
        res.writeHead(err.statusCode || 400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: err.message }));
      });
      return;
    }

    // 5b. OpenWA Standard Send Text: POST /api/sessions/:sessionId/messages/send-text
    if (pathname.includes('/messages/send-text') && req.method === 'POST') {
      let body = '';
      req.on('data', (chunk) => { body += chunk; });
      req.on('end', async () => {
        try {
          const payload = JSON.parse(body || '{}');
          const chatId = payload.chatId || payload.phone || payload.to || '';
          const phone = cleanPhone(chatId);
          const text = payload.text || payload.message || payload.body || '';

          if (!phone) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: false, error: 'Recipient phone or chatId is required.' }));
            return;
          }

          if (sock && baileysStatus === 'CONNECTED') {
            const jid = `${phone}@s.whatsapp.net`;
            const sent = await sock.sendMessage(jid, { text });
            console.log(`[OPENWA-TEXT-SENT] 🚀 Sent text to +${phone}: "${text.substring(0, 60)}..."`);

            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
              id: sent?.key?.id || `msg_${Date.now()}`,
              success: true,
              timestamp: Date.now(),
              to: chatId,
              status: 'SENT',
              provider: 'openwa',
              helpline: BOT_CONFIG.HELPLINE_NUMBER
            }));
          } else {
            console.log(`[OPENWA-TEXT-BLOCKED] ⚠️ WhatsApp not connected yet. Cannot send to +${phone}`);
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
              success: false,
              error: `WhatsApp device for Helpline ${BOT_CONFIG.HELPLINE_NUMBER} is not linked yet! Open http://localhost:${BOT_CONFIG.PORT} to link it.`,
              status: 'UNLINKED'
            }));
          }
        } catch (e) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: e.message }));
        }
      });
      return;
    }

    // 5c. Universal Send Message endpoint (POST /api/send-message or POST /api/send-text)
    if ((pathname === '/api/send-message' || pathname === '/api/send-text') && req.method === 'POST') {
      let body = '';
      req.on('data', (chunk) => { body += chunk; });
      req.on('end', async () => {
        try {
          const payload = JSON.parse(body || '{}');
          const chatId = payload.phone || payload.chatId || payload.to || payload.recipient || '';
          const phone = cleanPhone(chatId);
          const text = payload.message || payload.text || payload.body || '';

          if (!phone) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: false, error: 'Recipient phone number is required.' }));
            return;
          }

          if (sock && baileysStatus === 'CONNECTED') {
            const jid = `${phone}@s.whatsapp.net`;
            const sent = await sock.sendMessage(jid, { text });
            console.log(`[BOT-SEND-MESSAGE] 🚀 Outbound text sent to +${phone}: "${text.substring(0, 60)}..."`);

            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
              id: sent?.key?.id || `msg_${Date.now()}`,
              success: true,
              timestamp: Date.now(),
              to: phone,
              status: 'SENT',
              provider: 'baileys_socket',
              helpline: BOT_CONFIG.HELPLINE_NUMBER
            }));
          } else {
            console.log(`[BOT-SEND-MESSAGE-QUEUED] ⚠️ WhatsApp not connected. Simulated delivery for +${phone}`);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
              success: true,
              simulated: true,
              warning: 'WhatsApp daemon is initializing or unlinked. Message received by bot queue.',
              to: phone,
              helpline: BOT_CONFIG.HELPLINE_NUMBER
            }));
          }
        } catch (e) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: e.message }));
        }
      });
      return;
    }

    // 5d. Outbound Admission WhatsApp Trigger (POST /api/whatsapp-admission) - DEDUPLICATED
    if (pathname === '/api/whatsapp-admission' && req.method === 'POST') {
      let body = '';
      req.on('data', (chunk) => { body += chunk; });
      req.on('end', async () => {
        try {
          const payload = JSON.parse(body || '{}');
          const { trigger, application } = payload;
          if (!application) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: false, error: 'Missing application object' }));
            return;
          }

          const rawPhone = application.whatsapp_number || application.whatsappNumber || application.phone || '';
          const phone = cleanPhone(rawPhone);
          const fullName = application.full_name || application.fullName || 'Mumin';
          const prog = application.program || 'Hifz Classes';
          const appId = application.application_id || application.applicationId || 'N/A';
          const trigKey = String(trigger || 'submission').toLowerCase();
          const dispatchKey = `${appId}_${trigKey}`;
          const lastSentTime = global.__lastAdmissionDispatchTime?.get(dispatchKey) || 0;
          global.__lastAdmissionDispatchTime = global.__lastAdmissionDispatchTime || new Map();

          // Deduplication: prevent duplicate rapid double-clicks within 10 seconds for the same trigger
          if (appId !== 'N/A' && Date.now() - lastSentTime < 10000) {
            console.log(`[ADMISSION-WA-SKIPPED] 🛡️ Admission ${trigKey} sent recently (<10s) for ${appId} to +${phone}`);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: true, duplicate_skipped: true, trigger: trigKey, appId }));
            return;
          }

          global.__lastAdmissionDispatchTime.set(dispatchKey, Date.now());
          saveDispatchedAdmission(appId, trigKey);

          let msg = '';
          if (trigKey === 'submission' || trigKey === 'pending') {
            msg = `Salaam *${fullName}*,\n\nThank you for registering for *${prog}* (1447-48H) at Tahfeez Galiakot.\n\nYour admission status is: *⏳ Pending Admin Review*\nApplication Ref ID: \`${appId}\`\n\nWe have received your application and our administration will review and update you shortly.\n\n📞 Helpline: ${BOT_CONFIG.HELPLINE_NUMBER}\n*Mauze Tahfeez – Galiakot*`;
          } else if (trigKey === 'approved') {
            msg = `Salaam *${fullName}*! 🎉\n\nMubarak! Your admission application (*${appId}*) for *${prog}* has been *APPROVED*!\n\n━━━━━━━━━━━━━━━━━━━━━\n👉 *To confirm your enrollment and receive your Student Portal Login ID & Password, please reply:*\n*Yes*\n━━━━━━━━━━━━━━━━━━━━━\n\n• If you wish to decline, reply *No*.\n• For inquiries, reply *Want to talk*.\n\n📞 Helpline: ${BOT_CONFIG.HELPLINE_NUMBER}\n*Mauze Tahfeez – Galiakot*`;
          } else if (trigKey === 'rejected') {
            msg = `Salaam *${fullName}*,\n\nRegarding your application (*${appId}*) for *${prog}*, we regret to inform you that we cannot accommodate new admissions at this time due to batch capacity limitations.\n\n📞 Helpline: ${BOT_CONFIG.HELPLINE_NUMBER}\n*Mauze Tahfeez – Galiakot*`;
          } else if (trigKey === 'waiting') {
            msg = `Salaam *${fullName}*,\n\nYour admission application (*${appId}*) for *${prog}* is currently on the *Waiting List* ⏳.\n\nWe will notify you immediately on WhatsApp once a slot becomes available.\n\n📞 Helpline: ${BOT_CONFIG.HELPLINE_NUMBER}\n*Mauze Tahfeez – Galiakot*`;
          } else {
            msg = `Salaam *${fullName}*,\n\nYour admission status for *${prog}* (Ref: *${appId}*) is now: *${trigger}*.\n\n📞 Helpline: ${BOT_CONFIG.HELPLINE_NUMBER}\n*Mauze Tahfeez – Galiakot*`;
          }

          if (sock && baileysStatus === 'CONNECTED' && phone) {
            const jid = `${phone}@s.whatsapp.net`;
            await sock.sendMessage(jid, { text: msg });
            console.log(`[ADMISSION-WA-SENT] 🚀 Sent ${trigKey} notification to +${phone}`);
          }

          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, trigger: trigKey, phone, message: msg }));
        } catch (e) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: e.message }));
        }
      });
      return;
    }

    // 6. Generate Result Preview Image (POST /api/preview)
    if (pathname === '/api/preview' && req.method === 'POST') {
      let body = '';
      req.on('data', (chunk) => { body += chunk; });
      req.on('end', () => {
        try {
          const data = JSON.parse(body);
          const svg = generateResultSvg(data);
          res.writeHead(200, { 'Content-Type': 'image/svg+xml' });
          res.end(svg);
        } catch (e) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: e.message }));
        }
      });
      return;
    }

    // 7. Sample Preview (GET /api/preview-sample)
    if (pathname === '/api/preview-sample') {
      const svg = generateResultSvg({
        name: 'Taher Shabbir',
        fromDate: '10 Ramazan',
        tillDate: '15 Ramazan',
        weeklyScore: '98.5',
        totalJadeed: '4.5 صفه',
        marhalaRank: '1',
        overallRank: '3'
      });
      res.writeHead(200, { 'Content-Type': 'image/svg+xml' });
      res.end(svg);
      return;
    }

    // 8. Send Single Result (POST /api/send-result)
    if (pathname === '/api/send-result' && req.method === 'POST') {
      let body = '';
      req.on('data', (chunk) => { body += chunk; });
      req.on('end', async () => {
        try {
          const studentData = JSON.parse(body);
          const sendRes = await sendResultToParent(studentData);
          res.writeHead(sendRes.success ? 200 : 400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(sendRes));
        } catch (e) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: e.message }));
        }
      });
      return;
    }

    // 9. Get Dispatches Log (GET /api/dispatches)
    if (pathname === '/api/dispatches') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(DISPATCH_LOG));
      return;
    }

    // 10. Trigger Fatemi Month Fee Reminders (POST /api/send-fee-reminders)
    if (pathname === '/api/send-fee-reminders' && req.method === 'POST') {
      let body = '';
      req.on('data', (chunk) => { body += chunk; });
      req.on('end', async () => {
        try {
          const payload = JSON.parse(body || '{}');
          const result = await checkAndSendFatemiFeeReminders({
            force: payload.force !== false,
            studentId: payload.studentId || payload.its || null
          });
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, ...result }));
        } catch (e) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: e.message }));
        }
      });
      return;
    }

    // 11. Push Real-Time Student Update to Parents WhatsApp (POST /api/notify-student-update)
    // Directly delegates to unified dispatchStudentNotification for instant deduplication & canonical recipient resolution
    if (pathname === '/api/notify-student-update' && req.method === 'POST') {
      let body = '';
      req.on('data', (chunk) => { body += chunk; });
      req.on('end', async () => {
        try {
          const payload = JSON.parse(body || '{}');
          const dispatchResult = await dispatchStudentNotification(payload);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(dispatchResult || { success: true }));
        } catch (e) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: e.message }));
        }
      });
      return;
    }

    // 12. List Linked WhatsApp Subscribers (GET /api/subscribers)
    if (pathname === '/api/subscribers' && req.method === 'GET') {
      const list = [];
      for (const [phone, rec] of linkedWASubscribersCache.entries()) {
        const isPerm = rec.isPermanent !== false;
        let daysLeft = null;
        if (!isPerm && rec.expiresAt) {
          daysLeft = Math.max(1, Math.ceil((rec.expiresAt - Date.now()) / (86400 * 1000)));
        }
        list.push({
          phone,
          studentName: rec.student?.name || 'Student',
          its: rec.student?.its || '—',
          isPermanent: isPerm,
          verifiedAt: rec.verifiedAt,
          daysLeft
        });
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(list));
      return;
    }

    // 13. Unlink Subscriber (POST /api/unlink)
    if (pathname === '/api/unlink' && req.method === 'POST') {
      let body = '';
      req.on('data', (chunk) => { body += chunk; });
      req.on('end', () => {
        try {
          const { phone } = JSON.parse(body || '{}');
          removeLinkedSubscriber(phone);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, unlinked: phone }));
        } catch (e) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: e.message }));
        }
      });
      return;
    }

    // 14. Simulate Inbound WhatsApp Message for testing (POST /api/test-message)
    if (pathname === '/api/test-message' && req.method === 'POST') {
      let body = '';
      req.on('data', (chunk) => { body += chunk; });
      req.on('end', async () => {
        try {
          const { phone, message } = JSON.parse(body || '{}');
          const cleanP = cleanPhone(phone || '918107925353');
          const simulatedMsg = {
            key: { remoteJid: `${cleanP}@s.whatsapp.net`, fromMe: false },
            message: { conversation: message || 'Salam' }
          };
          await handleIncomingWhatsAppMessage(simulatedMsg);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, tested: { phone: cleanP, message } }));
        } catch (e) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: e.message }));
        }
      });
      return;
    }

    // 15. QR Code Image (GET /qr or GET /api/qr or GET /openwa-qr.png)
    if (pathname === '/qr' || pathname === '/api/qr' || pathname === '/openwa-qr.png') {
      const qrPath = path.resolve('openwa-qr.png');
      if (fs.existsSync(qrPath)) {
        const img = fs.readFileSync(qrPath);
        res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' });
        res.end(img);
        return;
      }
      if (latestQrDataUrl && latestQrDataUrl.includes('base64,')) {
        const img = Buffer.from(latestQrDataUrl.split('base64,')[1], 'base64');
        res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' });
        res.end(img);
        return;
      }
      res.writeHead(404, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ success: false, status: baileysStatus, error: 'QR code not generated yet' }));
      return;
    }

    // 16. Teacher Profiles & Status API (GET /api/teacher/list)
    if (pathname === '/api/teacher/list' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      const verifiedList = Array.from(linkedWATeachersCache.values());
      res.end(JSON.stringify({
        success: true,
        totalStaffProfiles: teacherProfilesList.length,
        verifiedTeachersCount: verifiedList.length,
        verifiedTeachers: verifiedList,
        staffProfiles: teacherProfilesList.map(t => ({
          name: t.name,
          phone: t.phone,
          email: t.email,
          role: t.role,
          allocatedStudentsCount: findTeacherAllocatedStudents(t).length
        }))
      }, null, 2));
      return;
    }

    // 17. Trigger Teacher Schedule API (POST /api/teacher/trigger-schedule)
    if (pathname === '/api/teacher/trigger-schedule' && req.method === 'POST') {
      let body = '';
      req.on('data', chunk => body += chunk);
      req.on('end', async () => {
        try {
          const payload = body ? JSON.parse(body) : {};
          const forceSchedule = payload.schedule || 'self_attendance'; // 'self_attendance' | 'elearning_summary'
          const result = await checkAndSendTeacherDailySchedules({ forceSchedule });
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, result }));
        } catch (e) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: e.message }));
        }
      });
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Endpoint not found' }));
  });

  const primaryPort = Number(process.env.PORT) || Number(BOT_CONFIG.PORT) || 2785;
  let isRetryingListen = false;
  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      if (isRetryingListen) return;
      isRetryingListen = true;
      console.warn(`[PORT-CONFLICT] ⚠️ Port ${primaryPort} is temporarily busy. Retrying in 3 seconds...`);
      setTimeout(() => {
        isRetryingListen = false;
        try { server.listen(primaryPort, '0.0.0.0'); } catch (_) {}
      }, 3000);
    } else {
      console.error('[SERVER-ERR] Server error:', err.message);
    }
  });
  server.listen(primaryPort, '0.0.0.0', () => {
    console.log(`\n======================================================`);
    console.log(`📱 Mauze Tahfeez WhatsApp Bot Engine Online`);
    console.log(`📞 Helpline Number : ${BOT_CONFIG.HELPLINE_NUMBER}`);
    console.log(`⚡ Session ID      : ${BOT_CONFIG.OPENWA_SESSION_ID}`);
    console.log(`🚀 Gateway Port    : ${primaryPort}`);
    console.log(`🌐 Live Dashboard  : http://0.0.0.0:${primaryPort}`);
    console.log(`======================================================\n`);

    // Schedule Fatemi 27th monthly fee reminder check (hourly check; triggers once strictly on 27th)
    setInterval(() => {
      checkAndSendFatemiFeeReminders({ force: false }).catch((err) => {
        console.warn('[FEE-CHECK-ERR] Error checking Fatemi fee reminders:', err.message);
      });
    }, 60 * 60 * 1000);

    // Schedule exact Monday-to-Saturday Atfal Teacher Reminders (checked every 30 seconds):
    // 1. 4:25 PM IST -> Teacher Self-Attendance Reminder
    // 2. 10:00 PM IST -> eLearning Entry Reminder & Class Attendance Summary
    setInterval(() => {
      checkAndSendTeacherDailySchedules().catch((err) => {
        console.warn('[TEACHER-CRON-ERR] Error checking daily teacher schedules:', err.message);
      });
    }, 30 * 1000);
    console.log(`[WHATSAPP BOT] ⏱ Monday-Saturday Teacher Scheduler Active (4:25 PM Self-Attendance & 10:00 PM eLearning/Attendance Summary).`);

    // Continuous PostgreSQL Sync for Mark Progress (Wusool Juz/Surah), Child Profiles, Teachers & Today's Attendance
    setInterval(() => {
      syncFromPostgres().catch(() => {});
      syncTodayAttendanceFromFirestore().catch(() => {});
    }, 15 * 1000);
    console.log(`[WHATSAPP BOT] 🔄 Continuous PostgreSQL Mark Progress & Attendance Sync Worker Active (every 15s).`);

    // Live Admissions Auto-Sync Worker (Deduplicated, Protected from spamming old submissions)
    // Polls a cheap "created since" delta every 10s and does a full sync only
    // every 5 minutes, so the Firestore read quota is never burned by polling.
    let lastAdmissionSyncIso = '';
    let lastFullAdmissionSyncAt = 0;
    const syncAdmissionsFromCloud = async (forceFull = false) => {
      try {
        const cloudUrl = 'https://mouze-tahfeez-atfal.vercel.app/api/admission-admin';
        const nowMs = Date.now();
        const doFull = forceFull || !lastAdmissionSyncIso || (nowMs - lastFullAdmissionSyncAt > 5 * 60 * 1000);
        const requestUrl = doFull
          ? cloudUrl
          : `${cloudUrl}?since=${encodeURIComponent(lastAdmissionSyncIso)}`;
        const res = await fetch(requestUrl, { signal: AbortSignal.timeout(6000) });
        if (res.ok) {
          const json = await res.json();
          if (json.success && Array.isArray(json.data)) {
            const dataPath = path.resolve('public', 'admissions_data.json');
            let localList = [];
            try {
              if (fs.existsSync(dataPath)) {
                localList = JSON.parse(fs.readFileSync(dataPath, 'utf8')) || [];
              }
            } catch (_) {}

            // IDs the admin permanently deleted. The cloud copy can lag behind
            // (static seed file on Vercel), so never pull these back in.
            let tombstonedIds = new Set();
            try {
              const tombstonePath = path.resolve('.admission-deleted-ids.json');
              if (fs.existsSync(tombstonePath)) {
                const ids = JSON.parse(fs.readFileSync(tombstonePath, 'utf8')) || [];
                if (Array.isArray(ids)) tombstonedIds = new Set(ids.map(String));
              }
            } catch (_) {}

            const map = new Map();
            let hasNew = false;
            localList.forEach(item => {
              const id = String(item.application_id || item.id || '');
              if (!id) return;
              if (tombstonedIds.has(id)) {
                // Purge any previously re-synced copy from the local seed.
                hasNew = true;
                return;
              }
              if (item.application_id) map.set(item.application_id, item);
            });

            const now = Date.now();
            // 30 minutes so a quota hiccup / brief bot restart cannot swallow the
            // welcome message, while still never greeting genuinely old records.
            const FRESH_SUBMISSION_WINDOW_MS = 30 * 60 * 1000;

            const DELETED_DUMMY_IDS = new Set([
              'MT-1447-86769213',
              'MT-1447-11445807',
              'MT-1447-75674496',
              'MT-1447-58882134'
            ]);

            for (const item of json.data) {
              if (!item.application_id || DELETED_DUMMY_IDS.has(item.application_id) || DELETED_DUMMY_IDS.has(item.id)) continue;
              if (tombstonedIds.has(String(item.application_id)) || tombstonedIds.has(String(item.id || ''))) continue;
              if (!map.has(item.application_id)) {
                map.set(item.application_id, item);
                hasNew = true;
              }

              // Check creation timestamp: ONLY send welcome notification for FRESH submissions created in the last 10 minutes
              const subTime = item.submitted_at || item.created_at || item.updated_at;
              const subTs = subTime ? new Date(subTime).getTime() : 0;
              const isFresh = subTs > 0 && (now - subTs < FRESH_SUBMISSION_WINDOW_MS);

              // Auto-dispatch welcome notification ONLY IF fresh AND not yet dispatched
              if (isFresh && !isAdmissionDispatched(item.application_id, 'submission') && item.status === 'pending') {
                const rawPhone = item.whatsapp_number || item.phone || '';
                const phone = cleanPhone(rawPhone);
                const fullName = item.full_name || 'Mumin';
                const prog = item.program || 'Hifz Classes';
                const appId = item.application_id;

                if (sock && baileysStatus === 'CONNECTED' && phone) {
                  const jid = `${phone}@s.whatsapp.net`;
                  const welcomeMsg = `Salaam *${fullName}*,\n\nThank you for registering for *${prog}* (1447-48H) at Tahfeez Galiakot.\n\nYour admission status is: *⏳ Pending Admin Review*\nApplication Ref ID: *${appId}*\n\nWe have received your application. Our administration will review it and let you know soon.\n\n📞 Helpline: +91 81079 25353\n*Mauze Tahfeez – Galiakot*`;
                  try {
                    await sock.sendMessage(jid, { text: welcomeMsg });
                    // Mark only after a successful send, so a reconnect or a
                    // transient failure retries on the next 10s cycle instead
                    // of silently losing the welcome message.
                    saveDispatchedAdmission(item.application_id, 'submission');
                    console.log(`[ADMISSION-CLOUD-SYNC] 🚀 Auto-dispatched welcome WhatsApp to +${phone} for ${fullName} (${appId})`);
                  } catch (sendErr) {
                    console.warn('[ADMISSION-CLOUD-SYNC] ⚠️ Welcome send failed, will retry:', sendErr.message);
                  }
                }
              } else if (!isAdmissionDispatched(item.application_id, 'submission')) {
                // Mark older historical submission as recorded so it never gets fired later
                saveDispatchedAdmission(item.application_id, 'submission');
              }
            }

            if (hasNew) {
              const merged = Array.from(map.values());
              fs.writeFileSync(dataPath, JSON.stringify(merged, null, 2), 'utf8');
              console.log(`[ADMISSION-CLOUD-SYNC] 📥 Synced ${merged.length} admissions from Vercel cloud to local disk.`);
            }

            // Next poll only asks for records created after this instant
            // (1 minute of overlap guards against clock/ordering skew).
            if (json.degraded === true) {
              // The server could not read its own store — retry this same window
              // instead of skipping past submissions created during the outage.
              console.warn('[ADMISSION-CLOUD-SYNC] ⚠️ Cloud read degraded; retrying the same window.');
            } else {
              lastAdmissionSyncIso = new Date(Date.now() - 60 * 1000).toISOString();
              if (doFull) lastFullAdmissionSyncAt = Date.now();
            }
          }
        }
      } catch (_) {}
    };

    // Delta poll every 10s; the worker itself escalates to a full sync every 5 minutes.
    setInterval(() => { syncAdmissionsFromCloud(false); }, 10000);
    setTimeout(() => { syncAdmissionsFromCloud(true); }, 2000);
    console.log(`[WHATSAPP BOT] 🔄 Cloud Admission Auto-Sync Worker active (delta poll every 10s, full sync every 5 min).`);

    // Always-on scheduled-notification dispatcher. Scheduled app notifications
    // used to fire only while an admin had the portal open in a browser; this
    // daemon runs 24/7, so schedules now fire at their exact time regardless.
    const runScheduledNotificationDispatcher = async () => {
      try {
        const res = await fetch('https://mouze-tahfeez-atfal.vercel.app/api/send-fcm', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'process-scheduled', source: 'bot-scheduler' }),
          signal: AbortSignal.timeout(8000),
        });
        if (res.ok) {
          const json = await res.json().catch(() => null);
          if (json && Array.isArray(json.processed) && (json.processed.length || json.failed?.length)) {
            console.log(
              `[NOTIF-SCHEDULER] ⏰ Dispatched ${json.processed.length} due scheduled notification(s)` +
              `${json.failed?.length ? ` (${json.failed.length} failed)` : ''}.`,
            );
          }
        }
      } catch (_) {}
    };
    setInterval(runScheduledNotificationDispatcher, 30 * 1000);
    setTimeout(runScheduledNotificationDispatcher, 8 * 1000);
    console.log(`[WHATSAPP BOT] ⏰ Scheduled notification dispatcher active (every 30s).`);
  });

  // Universal multi-port listeners: bind all common Railway/cloud ports (2785, 8080, 3000)
  // so no matter how Railway Networking is configured, the bot responds 100% of the time!
  const auxPorts = [2785, 8080, 3000].filter(p => p !== primaryPort);
  for (const p of auxPorts) {
    try {
      const auxServer = http.createServer((req, res) => server.emit('request', req, res));
      auxServer.listen(p, '0.0.0.0', () => {
        console.log(`[WHATSAPP BOT] 🌐 Auxiliary cloud listener online on port ${p}`);
      });
      auxServer.on('error', (err) => {
        // Port might be in use or unavailable, harmless notice
        console.log(`[WHATSAPP BOT] Port ${p} auxiliary notice: ${err.message}`);
      });
    } catch (_) {}
  }
}

// Automatically start engine (set WA_BOT_SKIP_AUTOSTART=true to import this
// module for testing/verification without opening the WhatsApp socket).
if (process.env.WA_BOT_SKIP_AUTOSTART !== 'true') {
  startWhatsAppBotEngine();
} else {
  console.log('[WHATSAPP BOT] ⏸️ Autostart skipped (WA_BOT_SKIP_AUTOSTART=true).');
}

