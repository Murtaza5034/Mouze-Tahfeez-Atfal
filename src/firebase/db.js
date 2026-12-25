import {
  initializeFirestore,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  persistentSingleTabManager,
  collection,
  doc,
  getDocs,
  getDoc,
  getDocsFromCache,
  getDocsFromServer,
  getDocFromCache,
  getDocFromServer,
  query,
  where,
  documentId,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  Timestamp,
} from "firebase/firestore";
import { firebaseApp } from "./config.js";
import { auth, waitForAuthReady } from "./auth.js";
import { isPrismaAtfalTable } from "../../lib/atfalTables.js";
import { callAtfalDb } from "../services/atfalDbApi.js";

// ---------------------------------------------------------------------------
// Firestore data engine exposing a supabase-compatible query surface.
//
// Every Supabase table is mirrored 1:1 as a Firestore collection with the same
// name and the same field names. Document ids follow a deterministic scheme:
//
//   tables with an `id` PK          -> doc id = String(id)
//   child_profiles                  -> doc id = student_id
//   self_jadwal / self_jadawal      -> doc id = user_id
//   user_portal_access              -> doc id = user_id
//   parent_report_views             -> doc id = student_id
//   page_visibility                 -> doc id = `${page_key}__${role}`
//   user_fcm_tokens                 -> doc id = fcm_token
//   weekly_results(_archive)        -> doc id = `${student_id}_${week_date}`
//   singletons (jadwal_settings ..) -> doc id = String(id ?? 1)
//
// migrate.ts writes docs using exactly this scheme.
// ---------------------------------------------------------------------------

// Enable IndexedDB offline persistence.
// Falls back to single-tab or plain in-memory Firestore if multi-tab or IndexedDB
// is unavailable or restricted so the app never breaks.
let db;
try {
  // Purge any stale firestore zombie entries from localStorage to free quota
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      for (let i = window.localStorage.length - 1; i >= 0; i--) {
        const k = window.localStorage.key(i);
        if (k && (k.startsWith("firestore_zombie_") || k.startsWith("firestore_targets_"))) {
          window.localStorage.removeItem(k);
        }
      }
    }
  } catch (_) {}

  db = initializeFirestore(firebaseApp, {
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager(),
    }),
  });
} catch (_e) {
  try {
    db = initializeFirestore(firebaseApp, {
      localCache: persistentLocalCache({
        tabManager: persistentSingleTabManager(),
      }),
    });
  } catch (_e2) {
    db = getFirestore(firebaseApp);
  }
}

export { db };

// ---------------------------------------------------------------------------
// Portal section scoping.
//
// The app now hosts two independent institutes:
//   - "atfal"  -> the original Rawdat Tahfeez al Atfal (default; no prefix)
//   - "kibar"  -> the new adult/Kibar portal (reads/writes kibar_* collections)
//
// Every collection queried through `from()` is resolved through
// resolveCollectionName(). When the active section is "kibar", data tables are
// redirected to their kibar_* counterpart so the two institutes never share a
// single record. A small set of collections (auth users, device lock, FCM
// tokens, presence, releases, email logs) stays shared across both sections.
// ---------------------------------------------------------------------------

let activeSection = "atfal";

export function setSectionScope(section) {
  const next = section === "kibar" ? "kibar" : "atfal";
  if (activeSection !== next) {
    activeSection = next;
    console.log(`[Database] Switched active section scope to: ${next}`);
  }
  return activeSection;
}

export function getSectionScope() {
  return activeSection;
}

const SHARED_COLLECTIONS = new Set([
  "users",
  "app_lock_settings",
  "user_fcm_tokens",
  "_presence",
  "app_releases",
  "email_logs",
  "tahfeez_signals",
  "online_tahfeez_sessions",
  "online_tahfeez_logs",
  "tahfeez_recordings",
  "help_tutorials",
  "admission_applications",
  "admission_cms_settings",
  "admission_audit_logs",
  "admission_venue_photos",
  "parent_portal_logs",
]);

export function resolveCollectionName(name) {
  if (!name) return name;
  let str = String(name);
  if (str === "portal_access") str = "user_portal_access";
  if (str === "kibar_portal_access") str = "kibar_user_portal_access";
  if (str === "atfal_gem_league" || str === "gem_league") {
    return "atfal_gem_league";
  }
  if (str.startsWith("atfal_")) {
    return str.slice(6);
  }
  if (str.startsWith("raw:")) {
    return str.slice(4);
  }
  if (
    activeSection === "kibar" &&
    !SHARED_COLLECTIONS.has(str) &&
    !str.startsWith("kibar_")
  ) {
    return `kibar_${str}`;
  }
  return str;
}

const DOC_ID_BY = {
  child_profiles: (d) => d.student_id || d.id,
  atfal_gem_league: (d) => d.student_id || d.id,
  gem_league: (d) => d.student_id || d.id,
  student_profiles: (d) => d.student_id || d.id || d.user_id,
  teacher_profiles: (d) => d.id || d.teacher_id || d.email,
  jadawal: (d) => d.student_id || d.id,
  self_jadwal: (d) => d.user_id || d.id,
  self_jadawal: (d) => d.user_id || d.id,
  user_portal_access: (d) => d.user_id || d.id,
  parent_report_views: (d) => d.student_id || d.id,
  parent_portal_logs: (d) => d.id || null,
  page_visibility: (d) => [d.page_key, d.role].join("__"),
  user_fcm_tokens: (d) => d.fcm_token || d.token,
  weekly_results: (d) => [d.student_id, d.week_date].join("_"),
  weekly_results_archive: (d) => [d.student_id, d.week_date].join("_"),
  teacher_attendance: (d) => [d.teacher_id, d.attendance_date].join("_"),
  jadwal_settings: (d) => String(d.id ?? 1),
  report_settings: (d) => String(d.id ?? 1),
  teacher_attendance_settings: (d) => String(d.id ?? 1),
  marhala_settings: (d) => String(d.id ?? 1),
  email_settings: (d) => String(d.id ?? 1),
  whatsapp_config: (d) => String(d.id ?? 1),
  app_lock_settings: (d) => d.user_id || d.id,
  users: (d) => d.id || d.user_id,
  admission_applications: (d) => d.application_id || d.id,
  admission_cms_settings: (d) => String(d.id ?? 1),
};

function deriveDocId(collectionName, data) {
  if (!data || typeof data !== "object") return null;
  const baseName = String(collectionName).replace(/^kibar_/, "");
  const derive = DOC_ID_BY[baseName];
  if (derive) {
    const id = derive(data);
    if (id !== undefined && id !== null && String(id) !== "") return String(id);
  }
  if (data.id !== undefined && data.id !== null && String(data.id) !== "") {
    return String(data.id);
  }
  return null;
}

export function docIdFor(collectionName, data) {
  return deriveDocId(collectionName, data);
}

function genId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `row_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

// ---------------------------------------------------------------------------
// Conversions
// ---------------------------------------------------------------------------

function sanitizeValue(value) {
  if (value === undefined || value === null) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "bigint") return Number(value);
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(sanitizeValue);
  if (typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      const sv = sanitizeValue(v);
      if (sv !== undefined) out[k] = sv;
    }
    return out;
  }
  return value;
}

function sanitizeWrite(data) {
  const s = sanitizeValue(data);
  if (s && typeof s === "object" && !Array.isArray(s)) {
    // Preserve numeric id (such as singleton id: 1) so it persists in Firestore
    if (typeof data.id !== "number") {
      delete s.id;
    }
  }
  return s;
}

function isoFromValue(v) {
  if (v instanceof Timestamp) return v.toDate().toISOString();
  if (v instanceof Date) return v.toISOString();
  if (v && typeof v === "object" && "seconds" in v && "nanoseconds" in v) {
    return new Date(v.seconds * 1000).toISOString();
  }
  return v;
}

function convertRow(snap) {
  const raw = snap.data() || {};
  const row = {};
  for (const [k, v] of Object.entries(raw)) {
    row[k] = isoFromValue(v);
  }
  if (row.id === undefined || row.id === null) {
    const numId = Number(snap.id);
    row.id = (!Number.isNaN(numId) && String(numId) === snap.id) ? numId : snap.id;
  }
  return row;
}

function normValue(v) {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v.toISOString();
  if (v instanceof Timestamp) return v.toDate().toISOString();
  return v;
}

// ---------------------------------------------------------------------------
// Filters
// ---------------------------------------------------------------------------

function normalizeFilter(column, rawOp, value, negated = false) {
  const op = String(rawOp).toLowerCase();
  if (op === "is") return { column, op: "is", val: value, negated };
  if (op === "not" && Array.isArray(value)) {
    return {
      column,
      op: String(value[0]).toLowerCase(),
      val: value.length > 1 ? value[1] : null,
      negated: true,
    };
  }
  if ((op === "eq" || op === "neq") && (value === null || value === undefined)) {
    return { column, op: op === "eq" ? "is" : "isnot", val: null, negated };
  }
  return { column, op, val: value, negated };
}

function isSimpleFilter(f) {
  if (f.negated) return false;
  if (f.column === "id") return true;
  return ["eq", "gt", "gte", "lt", "lte", "in"].includes(f.op);
}

function looseEq(a, b) {
  if (a === b) return true;
  if (a === null || a === undefined) return b === null || b === undefined;
  if (typeof a === "number") {
    const bn = Number(b);
    if (!Number.isNaN(bn)) return a === bn;
    return String(a) === String(b);
  }
  if (typeof b === "number") {
    const an = Number(a);
    if (!Number.isNaN(an)) return an === b;
    return String(a) === String(b);
  }
  if (typeof a === "boolean" || typeof b === "boolean") return !!a === !!b;
  return String(a) === String(b);
}

const DATE_LIKE_RE = /^\d{4}-\d{2}-\d{2}/;

function compareLoose(a, b) {
  if (a === null || a === undefined) a = "";
  if (b === null || b === undefined) b = "";
  const sa = String(a).trim();
  const sb = String(b).trim();
  // ISO date keys ("YYYY-MM-DD...") must compare lexicographically — never
  // through parseFloat (which collapses every date in the same year to equal).
  if (DATE_LIKE_RE.test(sa) && DATE_LIKE_RE.test(sb)) {
    const da = sa.slice(0, 10);
    const db = sb.slice(0, 10);
    return da === db ? 0 : da < db ? -1 : 1;
  }
  const na = parseFloat(sa);
  const nb = parseFloat(sb);
  if (!Number.isNaN(na) && !Number.isNaN(nb) && sa !== "" && sb !== "") {
    return na - nb;
  }
  return sa.localeCompare(sb);
}

function likeMatch(raw, pattern, caseInsensitive) {
  let s = String(raw === null || raw === undefined ? "" : raw);
  let p = String(pattern);
  if (caseInsensitive) {
    s = s.toLowerCase();
    p = p.toLowerCase();
  }
  if (p.includes("%")) {
    const re = new RegExp(
      "^" +
        p
          .split("%")
          .map((seg) => seg.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
          .join(".*") +
        "$"
    );
    return re.test(s);
  }
  return s.includes(p);
}

function matchesFilter(f, row) {
  if (f.negated) return !matchesFilter({ ...f, negated: false }, row);
  const raw = row[f.column];
  const target = f.val;
  switch (f.op) {
    case "is":
      if (target === null || target === undefined) {
        return raw === null || raw === undefined;
      }
      return raw === target;
    case "isnot":
      return raw !== null && raw !== undefined;
    case "isnull":
      return raw === null || raw === undefined;
    case "notnull":
      return raw !== null && raw !== undefined;
    case "neq":
      return !looseEq(raw, target);
    case "eq":
      return looseEq(raw, target);
    case "gt":
      return compareLoose(raw, target) > 0;
    case "gte":
      return compareLoose(raw, target) >= 0;
    case "lt":
      return compareLoose(raw, target) < 0;
    case "lte":
      return compareLoose(raw, target) <= 0;
    case "in":
      return Array.isArray(target) && target.some((x) => looseEq(raw, x));
    case "notin":
      return !(Array.isArray(target) && target.some((x) => looseEq(raw, x)));
    case "like":
      return likeMatch(raw, target, false);
    case "ilike":
      return likeMatch(raw, target, true);
    case "contains":
      return Array.isArray(raw) && raw.some((x) => looseEq(x, target));
    default:
      return looseEq(raw, target);
  }
}

function splitTopLevel(str) {
  const parts = [];
  let depth = 0;
  let cur = "";
  for (const ch of String(str)) {
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
    else if (ch === "," && depth === 0) {
      parts.push(cur);
      cur = "";
      continue;
    }
    cur += ch;
  }
  if (cur.trim()) parts.push(cur);
  return parts;
}

function parseSingle(s) {
  const m = String(s).match(
    /^([a-zA-Z0-9_]+)\.(eq|neq|gt|gte|lt|lte|is|in|like|ilike)?\.(.+)$/i
  );
  if (!m) return null;
  const op = (m[2] || "eq").toLowerCase();
  let val = m[3];
  if (val === "null") val = null;
  return { column: m[1], op, val };
}

function parseOrFilter(orStr) {
  const groups = [];
  for (const token of splitTopLevel(orStr)) {
    const trimmed = token.trim();
    if (trimmed.startsWith("(") && trimmed.endsWith(")")) {
      const group = splitTopLevel(trimmed.slice(1, -1))
        .map((t) => parseSingle(t))
        .filter(Boolean);
      if (group.length) groups.push(group);
    } else {
      const single = parseSingle(trimmed);
      if (single) groups.push([single]);
    }
  }
  return groups;
}

function matchesAll(rows, state) {
  const filters = state.filters || [];
  const orGroups = state.orFilters || [];
  return rows.filter((row) => {
    const fOk = filters.every((f) => matchesFilter(f, row));
    if (!fOk) return false;
    if (orGroups.length) {
      return orGroups.some((group) =>
        group.every((f) => matchesFilter(f, row))
      );
    }
    return true;
  });
}

function sortRows(rows, clauses) {
  if (!clauses || clauses.length === 0) return rows;
  const arr = rows.slice();
  arr.sort((a, b) => {
    for (const c of clauses) {
      const cmp = compareLoose(a[c.column], b[c.column]);
      if (cmp !== 0) return c.ascending === false ? -cmp : cmp;
    }
    return 0;
  });
  return arr;
}

// ---------------------------------------------------------------------------
// Loading
// ---------------------------------------------------------------------------

function isIndexError(e) {
  if (!e) return false;
  const code = String(e.code || "").toLowerCase();
  const msg = String(e.message || "");
  return (
    code === "failed_precondition" ||
    code === "failed-precondition" ||
    /failed-precondition|failed_precondition|failed-prede|index|cannot be used|requires an index/i.test(msg)
  );
}

function nativeConstraints(filters) {
  const constraints = [];
  const OP_MAP = { eq: "==", gt: ">", gte: ">=", lt: "<", lte: "<=" };
  for (const f of filters) {
    if (!isSimpleFilter(f)) continue;
    if (f.op === "in") {
      if (Array.isArray(f.val) && f.val.length <= 10) {
        constraints.push(
          f.column === "id"
            ? where(documentId(), "in", f.val.map(String))
            : where(f.column, "in", f.val.map(normValue))
        );
      }
    } else {
      const op = OP_MAP[f.op] || "==";
      constraints.push(
        f.column === "id"
          ? where(documentId(), op, String(f.val))
          : where(f.column, op, normValue(f.val))
      );
    }
  }
  return constraints;
}

async function loadCandidates(state, ref) {
  const filters = state.filters || [];

  // Wait for Firebase Auth initialization if auth is currently settling
  if (!auth.currentUser) {
    try {
      await waitForAuthReady();
    } catch (_) {}
  }

  // Intercept empty 'in' filters to avoid Firestore crashes and return [] immediately
  const hasEmptyInFilter = filters.some(f => f.op === "in" && Array.isArray(f.val) && f.val.length === 0);
  if (hasEmptyInFilter) {
    return [];
  }

  // Fast path: single eq(id) -> getDoc
  if (
    filters.length === 1 &&
    filters[0].column === "id" &&
    filters[0].op === "eq" &&
    !filters[0].negated
  ) {
    const docRef = doc(db, state.collection, String(filters[0].val));
    try {
      const snap = await getDocFromCache(docRef);
      if (snap.exists()) {
        getDocFromServer(docRef).catch(() => {});
        return [convertRow(snap)];
      }
    } catch (_) {}

    try {
      const snap = await getDoc(docRef);
      return snap.exists() ? [convertRow(snap)] : [];
    } catch (_) {
      try {
        const snap = await getDocFromServer(docRef);
        return snap.exists() ? [convertRow(snap)] : [];
      } catch (docErr) {
        // Fallback to cache or empty
        try {
          const snap = await getDocFromCache(docRef);
          return snap.exists() ? [convertRow(snap)] : [];
        } catch (_) {}
        return [];
      }
    }
  }

  const constraints = nativeConstraints(filters);
  const q = constraints.length ? query(ref, ...constraints) : ref;

  try {
    const snap = await getDocsFromCache(q);
    if (snap && snap.docs.length > 0) {
      getDocsFromServer(q).catch(() => {});
      return snap.docs.map(convertRow);
    }
  } catch (_) {}

  try {
    const snap = await getDocs(q);
    return snap.docs.map(convertRow);
  } catch (e) {
    // 1. Try local cache fallback before failing
    try {
      const snapCache = await getDocsFromCache(q);
      if (snapCache && snapCache.docs.length > 0) {
        return snapCache.docs.map(convertRow);
      }
    } catch (_) {}

    const errCode = String(e?.code || "").toLowerCase();
    const errMsg = String(e?.message || "");

    // 2. Auth / permission-denied recovery: wait for auth and retry
    if (errCode.includes("permission-denied") || errMsg.includes("permission") || errMsg.includes("permissions")) {
      try {
        await waitForAuthReady();
        const snapRetry = await getDocs(q);
        return snapRetry.docs.map(convertRow);
      } catch (_) {}
      try {
        const snapCache = await getDocsFromCache(q);
        if (snapCache && snapCache.docs.length > 0) {
          return snapCache.docs.map(convertRow);
        }
      } catch (_) {}
      console.warn(`[Firestore Permission/Auth Note] Safe fallback for "${state.collection}":`, errMsg || errCode);
      return [];
    }

    if (isIndexError(e)) {
      const first = filters.find(isSimpleFilter);
      let indexQ = ref;
      if (first) {
        if (first.column === "id") {
          indexQ = query(ref, where(documentId(), "==", String(first.val)));
        } else if (first.op === "eq") {
          indexQ = query(ref, where(first.column, "==", normValue(first.val)));
        } else if (
          first.op === "in" &&
          Array.isArray(first.val) &&
          first.val.length <= 10
        ) {
          indexQ = query(ref, where(first.column, "in", first.val.map(normValue)));
        }
      }
      try {
        const snap = await getDocsFromCache(indexQ);
        if (snap && snap.docs.length > 0) {
          getDocsFromServer(indexQ).catch(() => {});
          return snap.docs.map(convertRow);
        }
      } catch (_) {}

      try {
        const snap = await getDocs(indexQ);
        return snap.docs.map(convertRow);
      } catch (idxErr) {
        console.warn(`Firestore index fallback error on "${state.collection}":`, idxErr?.message);
        return [];
      }
    }

    if (
      errCode.includes("resource-exhausted") ||
      errCode.includes("quota") ||
      errMsg.includes("Quota exceeded") ||
      errMsg.includes("RESOURCE_EXHAUSTED") ||
      errCode.includes("unavailable") ||
      errCode.includes("network") ||
      errMsg.includes("network") ||
      errMsg.includes("offline")
    ) {
      console.warn(`[Firestore Offline/Quota Fallback] Safe return for "${state.collection}":`, errMsg || errCode);
      return [];
    }

    // Rather than crashing caller, check cache one more time before returning empty
    try {
      const snapCache = await getDocsFromCache(q);
      if (snapCache && snapCache.docs.length > 0) {
        return snapCache.docs.map(convertRow);
      }
    } catch (_) {}

    console.warn(`[Firestore Safe Return for "${state.collection}"]:`, errMsg || errCode);
    return [];
  }
}

// ---------------------------------------------------------------------------
// High-Speed In-Memory L1 Cache & Cross-Tab Broadcast Engine
// ---------------------------------------------------------------------------
const memoryQueryCache = new Map();
const MEMORY_CACHE_TTL_MS = 25000; // 25s warm cache (writes invalidate immediately)

const syncChannel =
  typeof window !== "undefined" && typeof BroadcastChannel !== "undefined"
    ? new BroadcastChannel("mauze-firestore-sync")
    : null;

export function notifyDataChange(collectionName, details = {}) {
  const baseCol = String(collectionName).replace(/^kibar_/, "");
  // Invalidate memory query cache for this collection and kibar counterpart
  for (const key of memoryQueryCache.keys()) {
    if (
      key.startsWith(`${collectionName}::`) ||
      key.startsWith(`${baseCol}::`) ||
      key.startsWith(`kibar_${baseCol}::`)
    ) {
      memoryQueryCache.delete(key);
    }
  }

  // Local window real-time event for zero-refresh UI updates
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent("firestore-data-updated", {
        detail: { collection: collectionName, baseCollection: baseCol, ...details },
      })
    );
  }

  // Broadcast to all open tabs
  if (syncChannel) {
    try {
      syncChannel.postMessage({ collection: collectionName, baseCollection: baseCol, ...details });
    } catch (_) {}
  }
}

export function onDataChange(collectionName, callback) {
  if (typeof window === "undefined" || typeof callback !== "function") {
    return () => {};
  }
  const baseCol = String(collectionName).replace(/^kibar_/, "");
  const matches = (detail) => {
    const col = detail?.collection;
    const base = detail?.baseCollection;
    return col === collectionName || base === baseCol;
  };
  const onWindowEvent = (e) => {
    if (matches(e?.detail)) callback(e.detail);
  };
  const onBroadcast = (e) => {
    if (matches(e?.data)) callback(e.data);
  };
  window.addEventListener("firestore-data-updated", onWindowEvent);
  if (syncChannel) syncChannel.addEventListener("message", onBroadcast);
  return () => {
    window.removeEventListener("firestore-data-updated", onWindowEvent);
    if (syncChannel) syncChannel.removeEventListener("message", onBroadcast);
  };
}

if (syncChannel) {
  syncChannel.onmessage = (event) => {
    const col = event.data?.collection;
    const baseCol = event.data?.baseCollection;
    if (col) {
      for (const key of memoryQueryCache.keys()) {
        if (
          key.startsWith(`${col}::`) ||
          (baseCol &&
            (key.startsWith(`${baseCol}::`) || key.startsWith(`kibar_${baseCol}::`)))
        ) {
          memoryQueryCache.delete(key);
        }
      }
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("firestore-data-updated", { detail: event.data })
        );
      }
    }
  };
}

async function executePrismaSelect(state) {
  const res = await callAtfalDb({
    action: "select",
    table: state.collection,
    filters: state.filters || [],
    orFilters: state.orFilters || [],
    orderByClauses: state.orderByClauses || [],
    limit: state.limit,
    single: state.single,
    countOnly: state.countOnly,
  });
  if (res?.error) {
    if (state.single === "maybeSingle" && !res.error?.code) {
      return { data: null, error: null };
    }
    return {
      count: state.countOnly ? 0 : undefined,
      data: state.single || state.countOnly ? null : [],
      error: res.error,
    };
  }
  if (state.countOnly) {
    return { count: res.count ?? 0, data: null, error: null };
  }
  return { data: res.data ?? (state.single ? null : []), error: null };
}

const NO_STALE_CACHE_TABLES = new Set([
  "jadawal",
  "jadwal_settings",
  "jadwal_daily_progress",
]);

async function executeSelect(state) {
  const isPrisma = isPrismaAtfalTable(state.collection);
  const bypassStaleCache = NO_STALE_CACHE_TABLES.has(String(state.collection || "").replace(/^kibar_/, ""));
  const queryKey = `${state.collection}::${JSON.stringify(state.filters || [])}::${JSON.stringify(state.orFilters || [])}::${JSON.stringify(state.orderByClauses || [])}::${state.limit}::${state.single}::${state.countOnly}`;

  // 1. Check ultra-fast warm L1 cache (< 0.05ms) — bypassed for live Jadwal tables so stale rows never reappear!
  const cached = !bypassStaleCache ? memoryQueryCache.get(queryKey) : null;
  const now = Date.now();
  if (cached && now - cached.timestamp < MEMORY_CACHE_TTL_MS) {
    // SWR: Refresh asynchronously in background if cached > 1.5s ago
    if (now - cached.timestamp > 1500) {
      setTimeout(async () => {
        try {
          let result;
          if (isPrisma) {
            result = await executePrismaSelect(state);
          } else {
            const fresh = await loadCandidates(state, collection(db, state.collection));
            let freshRows = matchesAll(fresh, state);
            freshRows = sortRows(freshRows, state.orderByClauses || []);
            if (state.limit) freshRows = freshRows.slice(0, state.limit);
            if (state.countOnly) {
              result = { count: freshRows.length, data: null, error: null };
            } else if (state.single === "single") {
              result = freshRows.length
                ? { data: freshRows[0], error: null }
                : { data: null, error: { message: "Not found", code: "PGRST116" } };
            } else if (state.single === "maybeSingle") {
              result = { data: freshRows[0] || null, error: null };
            } else {
              result = { data: freshRows, error: null };
            }
          }
          memoryQueryCache.set(queryKey, { result, timestamp: Date.now() });
        } catch (_) {}
      }, 0);
    }
    return cached.result;
  }

  if (isPrisma) {
    try {
      const finalOutput = await executePrismaSelect(state);
      if (!finalOutput?.error) {
        if (!bypassStaleCache) {
          memoryQueryCache.set(queryKey, { result: finalOutput, timestamp: Date.now() });
        }
        return finalOutput;
      }
      if (bypassStaleCache) {
        // NEVER fall back to stale old Firestore for Jadwal tables!
        return finalOutput;
      }
      console.warn(`[Atfal DB] Prisma select error on "${state.collection}", attempting Firestore fallback:`, finalOutput.error);
    } catch (err) {
      if (bypassStaleCache) {
        return {
          count: state.countOnly ? 0 : undefined,
          data: state.single || state.countOnly ? null : [],
          error: { message: err?.message || String(err), code: "PRISMA_ERROR" },
        };
      }
      console.warn(`[Atfal DB] Prisma select exception on "${state.collection}", attempting Firestore fallback:`, err);
    }
  }

  const ref = collection(db, state.collection);
  let rows;
  try {
    rows = await loadCandidates(state, ref);
  } catch (err) {
    console.warn(`Firestore select warning on collection "${state.collection}":`, err?.message || err);
    if (state.single === "single") {
      return { data: null, error: { message: err.message || String(err) } };
    }
    if (state.single === "maybeSingle") {
      return { data: null, error: null };
    }
    return { data: [], error: { message: err.message || String(err) } };
  }

  rows = matchesAll(rows, state);
  rows = sortRows(rows, state.orderByClauses || []);
  if (state.limit) rows = rows.slice(0, state.limit);

  let finalOutput;
  if (state.countOnly) {
    finalOutput = { count: rows.length, data: null, error: null };
  } else if (state.single === "single") {
    if (rows.length === 0) {
      finalOutput = {
        data: null,
        error: {
          message: "JSON object requested, multiple (or no) rows returned",
          code: "PGRST116",
        },
      };
    } else {
      finalOutput = { data: rows[0], error: null };
    }
  } else if (state.single === "maybeSingle") {
    finalOutput = { data: rows[0] || null, error: null };
  } else {
    finalOutput = { data: rows, error: null };
  }

  // Save to warm L1 memory cache
  memoryQueryCache.set(queryKey, { result: finalOutput, timestamp: Date.now() });
  return finalOutput;
}

// ---------------------------------------------------------------------------
// Writes
// ---------------------------------------------------------------------------

async function findRows(state) {
  return executeSelect({ ...state, limit: undefined, countOnly: false });
}

async function executeInsert(state) {
  const values = Array.isArray(state.pendingInsert)
    ? state.pendingInsert
    : [state.pendingInsert];
  if (isPrismaAtfalTable(state.collection)) {
    const res = await callAtfalDb({
      action: "insert",
      table: state.collection,
      values: (values || []).map((v) => sanitizeValue(v)),
    });
    if (res?.error) return { data: null, error: res.error };
    const rows = res?.data || [];
    notifyDataChange(state.collection, { action: "insert", count: rows.length });
    if (!state.markSelectAfterWrite) return { data: null, error: null };
    return filterAfterRows(rows, state);
  }
  const rows = [];
  try {
    for (const value of values || []) {
      const clean = sanitizeWrite(value);
      let id = docIdFor(state.collection, value);
      let docId;
      if (id) {
        await setDoc(doc(db, state.collection, id), clean);
        docId = id;
      } else {
        docId = (await addDoc(collection(db, state.collection), clean)).id;
      }
      rows.push({ ...sanitizeValue(value), id: docId });
    }
    notifyDataChange(state.collection, { action: "insert", count: rows.length });
  } catch (e) {
    if (state.collection !== "parent_portal_logs") {
      console.error(`Firestore insert error on collection "${state.collection}":`, e);
    }
    return { data: null, error: { message: e.message || String(e) } };
  }
  if (!state.markSelectAfterWrite) return { data: null, error: null };
  return filterAfterRows(rows, state);
}

async function executeUpsert(state) {
  const values = Array.isArray(state.pendingUpsert)
    ? state.pendingUpsert
    : [state.pendingUpsert];
  if (isPrismaAtfalTable(state.collection)) {
    const res = await callAtfalDb({
      action: "upsert",
      table: state.collection,
      values: (values || []).map((v) => sanitizeValue(v)),
      onConflict: state.upsertOnConflict || "",
    });
    if (res?.error) return { data: null, error: res.error };
    const rows = res?.data || [];
    notifyDataChange(state.collection, { action: "upsert", count: rows.length, row: rows[0] || null });
    if (!state.markSelectAfterWrite) return { data: null, error: null };
    return filterAfterRows(rows, state);
  }
  const rows = [];
  const conflicts = (state.upsertOnConflict || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  for (const value of values || []) {
    let id = docIdFor(state.collection, value);
    if (!id && conflicts.length) {
      id = conflicts.map((k) => value[k]).join("_");
    }
    if (!id || id === "null_undefined") id = genId();
    const clean = sanitizeWrite(value);
    try {
      await setDoc(doc(db, state.collection, id), clean, { merge: true });
    } catch (e) {
      console.error(`Firestore upsert error on collection "${state.collection}":`, e);
      return {
        data: null,
        error: { message: e.message || String(e), code: e.code || "write-failed" },
      };
    }
    rows.push({ ...sanitizeValue(value), id });
  }
  notifyDataChange(state.collection, { action: "upsert", count: rows.length });
  if (!state.markSelectAfterWrite) return { data: null, error: null };
  return filterAfterRows(rows, state);
}

async function executePatch(state) {
  if (isPrismaAtfalTable(state.collection)) {
    const res = await callAtfalDb({
      action: "update",
      table: state.collection,
      filters: state.filters || [],
      orFilters: state.orFilters || [],
      patch: sanitizeValue(state.patch || {}),
    });
    if (res?.error) return { data: null, error: res.error };
    const rows = res?.data || [];
    notifyDataChange(state.collection, { action: "update", count: rows.length, row: rows[0] || null });
    if (!state.markSelectAfterWrite) return { data: null, error: null };
    return filterAfterRows(rows, state);
  }
  const { data: found, error } = await findRows(state);
  if (error) return { data: null, error };
  const patch = sanitizeWrite(state.patch || {});
  for (const row of found || []) {
    try {
      await updateDoc(doc(db, state.collection, String(row.id)), patch);
    } catch (e) {
      return { data: null, error: { message: e.message || String(e) } };
    }
  }
  notifyDataChange(state.collection, { action: "update", count: (found || []).length });
  if (!state.markSelectAfterWrite) return { data: null, error: null };
  const rows = (found || []).map((r) => ({ ...r, ...sanitizeValue(state.patch) }));
  return filterAfterRows(rows, state);
}

async function executeDelete(state) {
  if (isPrismaAtfalTable(state.collection)) {
    const res = await callAtfalDb({
      action: "delete",
      table: state.collection,
      filters: state.filters || [],
      orFilters: state.orFilters || [],
    });
    if (res?.error) return { data: null, error: res.error };
    notifyDataChange(state.collection, { action: "delete", count: res?.count || 0 });
    return { data: null, error: null };
  }
  const { data: found, error } = await findRows(state);
  if (error) return { data: null, error };
  for (const row of found || []) {
    try {
      await deleteDoc(doc(db, state.collection, String(row.id)));
    } catch (_e) {}
  }
  notifyDataChange(state.collection, { action: "delete", count: (found || []).length });
  return { data: null, error: null };
}

function filterAfterRows(rows, state) {
  let out = matchesAll(rows, state);
  out = sortRows(out, state.orderByClauses || []);
  if (state.limit) out = out.slice(0, state.limit);
  if (state.single === "single") {
    if (!out.length)
      return {
        data: null,
        error: {
          message: "JSON object requested, multiple (or no) rows returned",
          code: "PGRST116",
        },
      };
    return { data: out[0], error: null };
  }
  if (state.single === "maybeSingle") return { data: out[0] || null, error: null };
  return { data: out, error: null };
}

// ---------------------------------------------------------------------------
// Builder
// ---------------------------------------------------------------------------

function createBuilder(collectionName) {
  const state = {
    collection: collectionName,
    filters: [],
    orFilters: [],
    orderByClauses: [],
    limit: null,
    single: null,
    countOnly: false,
    pendingInsert: null,
    pendingUpsert: null,
    upsertOnConflict: null,
    patch: null,
    markSelectAfterWrite: false,
    pendingDelete: false,
  };

  const builder = {
    select() {
      state.markSelectAfterWrite = true;
      return builder;
    },
    eq(column, value) {
      state.filters.push(normalizeFilter(column, "eq", value));
      return builder;
    },
    neq(column, value) {
      state.filters.push(normalizeFilter(column, "neq", value));
      return builder;
    },
    gt(column, value) {
      state.filters.push({ column, op: "gt", val: value, negated: false });
      return builder;
    },
    gte(column, value) {
      state.filters.push({ column, op: "gte", val: value, negated: false });
      return builder;
    },
    lt(column, value) {
      state.filters.push({ column, op: "lt", val: value, negated: false });
      return builder;
    },
    lte(column, value) {
      state.filters.push({ column, op: "lte", val: value, negated: false });
      return builder;
    },
    in(column, values) {
      state.filters.push({ column, op: "in", val: values, negated: false });
      return builder;
    },
    contains(column, value) {
      state.filters.push({ column, op: "contains", val: value, negated: false });
      return builder;
    },
    like(column, pattern) {
      state.filters.push({ column, op: "like", val: pattern, negated: false });
      return builder;
    },
    ilike(column, pattern) {
      state.filters.push({ column, op: "ilike", val: pattern, negated: false });
      return builder;
    },
    is(column, value) {
      state.filters.push({ column, op: "is", val: value, negated: false });
      return builder;
    },
    not(column, op, value) {
      const f = normalizeFilter(column, op, value);
      state.filters.push({ ...f, negated: true });
      return builder;
    },
    or(str) {
      state.orFilters = parseOrFilter(str);
      return builder;
    },
    order(column, opts) {
      state.orderByClauses.push({ column, ascending: opts && opts.ascending });
      return builder;
    },
    limit(n) {
      state.limit = n;
      return builder;
    },
    single() {
      state.single = "single";
      return builder;
    },
    maybeSingle() {
      state.single = "maybeSingle";
      return builder;
    },
    insert(values) {
      state.pendingInsert = values;
      state.markSelectAfterWrite = state.markSelectAfterWrite || false;
      return builder;
    },
    upsert(values, opts) {
      state.pendingUpsert = values;
      state.upsertOnConflict = opts && opts.onConflict;
      return builder;
    },
    update(patch) {
      state.patch = patch;
      return builder;
    },
    delete() {
      state.pendingDelete = true;
      return builder;
    },
    async execute() {
      if (state.pendingDelete) return executeDelete(state);
      if (state.pendingUpsert) return executeUpsert(state);
      if (state.pendingInsert) return executeInsert(state);
      if (state.patch) return executePatch(state);
      return executeSelect(state);
    },
  };

  builder.select = function (columns, opts) {
    if (opts && opts.head) state.countOnly = true;
    state.markSelectAfterWrite = true;
    return builder;
  };

  builder.then = function (onFulfilled, onRejected) {
    return this.execute().then(onFulfilled, onRejected);
  };

  builder.catch = function (onRejected) {
    return this.execute().catch(onRejected);
  };

  builder.finally = function (onFinally) {
    return this.execute().finally(onFinally);
  };

  return builder;
}

export function from(collectionName) {
  const resolved = resolveCollectionName(collectionName);
  if (
    resolved === "student_daily_attendance" ||
    resolved === "kibar_student_daily_attendance"
  ) {
    throw new Error(
      `[Database] ${resolved} is migrated to Prisma/PostgreSQL (/api/student-attendance) and cannot use Firestore.`,
    );
  }
  return createBuilder(resolved);
}

export default { from };