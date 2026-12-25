import crypto from "crypto";
import { getPrisma } from "../lib/prisma.js";
import { requireAuthenticatedRequest } from "../lib/firebaseAuthVerify.js";
import { isAllowedOrigin, setSecurityAndCorsHeaders } from "../lib/corsSecurity.js";
import { isPrismaAtfalTable } from "../lib/atfalTables.js";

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
  weekly_results: (d) => [d.student_id, d.week_date].join("_"),
  weekly_results_archive: (d) => [d.student_id, d.week_date].join("_"),
  teacher_attendance: (d) => [d.teacher_id, d.attendance_date].join("_"),
  jadwal_settings: (d) => String(d.id ?? 1),
  report_settings: (d) => String(d.id ?? 1),
  teacher_attendance_settings: (d) => String(d.id ?? 1),
  marhala_settings: (d) => String(d.id ?? 1),
  app_lock_settings: (d) => d.user_id || d.id,
  users: (d) => d.id || d.user_id,
  admission_applications: (d) => d.application_id || d.id,
  admission_cms_settings: (d) => String(d.id ?? 1),
};

function genId() {
  return crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(12).toString("hex");
}

function deriveDocId(tableName, data, conflictCols = []) {
  if (!data || typeof data !== "object") return genId();
  const derive = DOC_ID_BY[tableName];
  if (derive) {
    const id = derive(data);
    if (id !== undefined && id !== null && String(id).trim() !== "" && String(id) !== "_") {
      return String(id).trim();
    }
  }
  if (conflictCols.length) {
    const parts = conflictCols.map((k) => data[k]);
    if (parts.every((p) => p !== undefined && p !== null && String(p).trim() !== "")) {
      return parts.map((p) => String(p).trim()).join("_");
    }
  }
  if (data.id !== undefined && data.id !== null && String(data.id).trim() !== "") {
    return String(data.id).trim();
  }
  return genId();
}

function extractIndexedFields(row) {
  const student_id =
    row?.student_id !== undefined && row?.student_id !== null
      ? String(row.student_id).trim()
      : "";
  const teacher_id =
    row?.teacher_id !== undefined && row?.teacher_id !== null
      ? String(row.teacher_id).trim()
      : "";
  const user_id =
    row?.user_id !== undefined && row?.user_id !== null
      ? String(row.user_id).trim()
      : "";
  const date_key = String(row?.week_date || row?.attendance_date || "").trim();
  return { student_id, teacher_id, user_id, date_key };
}

function sanitizeJson(val) {
  if (val === undefined) return null;
  if (val === null || typeof val !== "object") return val;
  if (val instanceof Date) return val.toISOString();
  if (Array.isArray(val)) return val.map(sanitizeJson);
  const out = {};
  for (const [k, v] of Object.entries(val)) {
    if (v !== undefined) out[k] = sanitizeJson(v);
  }
  return out;
}

function rowFromDb(rec) {
  const base = rec?.data && typeof rec.data === "object" ? { ...rec.data } : {};
  if (base.id === undefined || base.id === null || base.id === "") {
    base.id = rec.doc_id;
  }
  if (!base.user_id && rec.user_id) base.user_id = rec.user_id;
  if (!base.student_id && rec.student_id) base.student_id = rec.student_id;
  if (!base.teacher_id && rec.teacher_id) base.teacher_id = rec.teacher_id;
  if (!base.doc_id && rec.doc_id) base.doc_id = rec.doc_id;
  return base;
}

function buildIndexedWhere(tableName, filters = []) {
  const where = { table_name: tableName };
  if (!Array.isArray(filters) || !filters.length) return where;

  const colMap = {
    id: "doc_id",
    student_id: "student_id",
    teacher_id: "teacher_id",
    user_id: "user_id",
  };

  for (const f of filters) {
    if (!f || f.negated) continue;
    const col = f.col || f.column;
    if (!col) continue;

    if (tableName === "self_jadwal" && (col === "user_id" || col === "student_id")) {
      const vals = f.op === "in" && Array.isArray(f.val) ? f.val.map(String) : (f.val ? [String(f.val)] : []);
      if (vals.length) {
        where.OR = [
          { user_id: { in: vals } },
          { student_id: { in: vals } },
          { doc_id: { in: vals } }
        ];
        continue;
      }
    }

    const mapped = colMap[col];
    if (mapped) {
      if (f.op === "eq" && f.val !== undefined && f.val !== null && String(f.val) !== "") {
        // Only apply indexed pre-filter when doc_id or exact match; skip if previous clause set
        if (where[mapped] === undefined) where[mapped] = String(f.val);
      } else if (f.op === "in" && Array.isArray(f.val) && f.val.length > 0 && f.val.length <= 500) {
        if (where[mapped] === undefined) where[mapped] = { in: f.val.map((v) => String(v)) };
      }
    } else if (col === "week_date" || col === "attendance_date") {
      if (f.op === "eq" && f.val) {
        where.date_key = String(f.val);
      } else if (f.op === "gte" && f.val) {
        where.date_key = { ...(typeof where.date_key === "object" ? where.date_key : {}), gte: String(f.val) };
      } else if (f.op === "lte" && f.val) {
        where.date_key = { ...(typeof where.date_key === "object" ? where.date_key : {}), lte: String(f.val) };
      }
    }
  }
  return where;
}

function matchFilterRaw(row, f) {
  const col = f?.col || f?.column;
  if (!col) return true;
  let v = row?.[col];
  if (v === undefined && (col === "user_id" || col === "student_id")) {
    v = row?.user_id || row?.student_id || row?.id || row?.doc_id;
  }
  if ((col === "user_id" || col === "student_id") && (f.op === "eq" || f.op === "in")) {
    const rowIds = [row?.user_id, row?.student_id, row?.id, row?.doc_id].filter(Boolean).map(String);
    if (f.op === "eq") {
      return rowIds.includes(String(f.val));
    }
    if (f.op === "in" && Array.isArray(f.val)) {
      const targetVals = f.val.map(String);
      return rowIds.some(id => targetVals.includes(id));
    }
  }
  switch (f.op) {
    case "eq":
      if (f.val === null || f.val === undefined) return v === null || v === undefined;
      return String(v ?? "") === String(f.val) || v === f.val;
    case "neq":
      if (f.val === null || f.val === undefined) return v !== null && v !== undefined;
      return String(v ?? "") !== String(f.val) && v !== f.val;
    case "gt":
      return v !== undefined && v !== null && v > f.val;
    case "gte":
      return v !== undefined && v !== null && v >= f.val;
    case "lt":
      return v !== undefined && v !== null && v < f.val;
    case "lte":
      return v !== undefined && v !== null && v <= f.val;
    case "in":
      return Array.isArray(f.val) && f.val.some((x) => String(x) === String(v) || x === v);
    case "is":
      if (f.val === null) return v === null || v === undefined;
      return v === f.val;
    case "not_is":
      if (f.val === null) return v !== null && v !== undefined;
      return v !== f.val;
    case "like":
    case "ilike": {
      if (v === undefined || v === null) return false;
      const rawPattern = String(f.val || "").slice(0, 200);
      const escaped = rawPattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const pattern = escaped.replace(/%/g, ".*").replace(/_/g, ".");
      const re = new RegExp(`^${pattern}$`, f.op === "ilike" ? "i" : "");
      return re.test(String(v));
    }
    case "contains":
      if (Array.isArray(v)) {
        return Array.isArray(f.val)
          ? f.val.every((x) => v.includes(x))
          : v.includes(f.val);
      }
      return String(v || "").includes(String(f.val || ""));
    default:
      return true;
  }
}

function matchFilter(row, f) {
  const res = matchFilterRaw(row, f);
  return f?.negated ? !res : res;
}

function parseOrExpr(orStr) {
  const parts = [];
  let cur = "";
  let inParens = 0;
  for (const ch of String(orStr || "")) {
    if (ch === "(") inParens++;
    else if (ch === ")" && inParens > 0) inParens--;
    if (ch === "," && inParens === 0) {
      if (cur.trim()) parts.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) parts.push(cur.trim());

  return parts
    .map((part) => {
      const m = part.match(/^([a-zA-Z0-9_]+)\.(eq|neq|gt|gte|lt|lte|like|ilike|is|in)\.(.*)$/);
      if (!m) return null;
      const [, col, op, rawVal] = m;
      let val = rawVal;
      if (op === "in") {
        val = rawVal
          .replace(/^\(|\)$/g, "")
          .split(",")
          .map((s) => s.trim().replace(/^"|"$/g, ""));
      } else if (rawVal === "null") {
        val = null;
      } else if (rawVal === "true") {
        val = true;
      } else if (rawVal === "false") {
        val = false;
      }
      return { col, op, val };
    })
    .filter(Boolean);
}

function matchesAll(rows, filters = [], orFilters = []) {
  return rows.filter((row) => {
    for (const f of filters) {
      if (!matchFilter(row, f)) return false;
    }
    if (Array.isArray(orFilters) && orFilters.length > 0) {
      if (Array.isArray(orFilters[0])) {
        // Array of OR-groups from db.js parseOrFilter: [[{ column, op, val, negated }], ...]
        const ok = orFilters.some((group) =>
          Array.isArray(group) && group.every((f) => matchFilter(row, f))
        );
        if (!ok) return false;
      } else {
        for (const orExpr of orFilters) {
          if (typeof orExpr === "string") {
            const clauses = parseOrExpr(orExpr);
            if (clauses.length && !clauses.some((c) => matchFilter(row, c))) {
              return false;
            }
          } else if (orExpr && typeof orExpr === "object") {
            if (!matchFilter(row, orExpr)) return false;
          }
        }
      }
    }
    return true;
  });
}

function sortRows(rows, orderByClauses = []) {
  if (!Array.isArray(orderByClauses) || !orderByClauses.length) return rows;
  const copy = [...rows];
  copy.sort((a, b) => {
    for (const { col, ascending } of orderByClauses) {
      const av = a?.[col];
      const bv = b?.[col];
      if (av === bv) continue;
      if (av === null || av === undefined) return ascending ? 1 : -1;
      if (bv === null || bv === undefined) return ascending ? -1 : 1;
      if (av < bv) return ascending ? -1 : 1;
      if (av > bv) return ascending ? 1 : -1;
    }
    return 0;
  });
  return copy;
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string" && req.body.trim()) return JSON.parse(req.body);
  return await new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
    req.on("end", () => {
      const text = Buffer.concat(chunks).toString("utf8").trim();
      if (!text) return resolve({});
      try {
        resolve(JSON.parse(text));
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

function validationError(msg) {
  const err = new Error(msg);
  err.statusCode = 400;
  err.code = "VALIDATION_ERROR";
  return err;
}

const PW_MARHALA_ORDER = [
  "Marhala Ula",
  "Marhala Saniyah",
  "Marhala Salesah",
  "Marhala Rabeah",
  "Marhala Khamesah",
  "Marhala Sadesah",
  "Marhala Sabeah",
  "Marhala Saminah",
];

const PW_MARHALA_JUZ_BUCKETS = [
  { marhala: "Marhala Ula", juz: [30] },
  { marhala: "Marhala Saniyah", juz: [28, 29, 30] },
  { marhala: "Marhala Salesah", juz: [26, 27, 28, 29, 30] },
  { marhala: "Marhala Rabeah", juz: [1, 2, 3, 4, 5, 26, 27, 28, 29, 30] },
  { marhala: "Marhala Khamesah", juz: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 26, 27, 28, 29, 30] },
  { marhala: "Marhala Sadesah", juz: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 26, 27, 28, 29, 30] },
  { marhala: "Marhala Sabeah", juz: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 26, 27, 28, 29, 30] },
  { marhala: "Marhala Saminah", juz: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30] },
];

function pwEffectiveScore(r) {
  if (!r) return 0;
  if (r.total_score !== undefined && r.total_score !== null && r.total_score !== "") {
    const n = Number(r.total_score);
    if (!Number.isNaN(n)) return n;
  }
  return (Number(r.murajazah) || 0) + (Number(r.juz_hali) || 0) + (Number(r.takhteet) || 0) + (Number(r.jadeed) || 0);
}

function pwJadeedPages(r) {
  return Number(String(r?.total_jadeed_pages ?? "").replace(/[^0-9.]/g, "")) || 0;
}

function pwGetStudentMarhala(student, weeklyResult) {
  const explicit = String(student?.marhala || weeklyResult?.marhala || "").trim();
  if (explicit) {
    const hit = PW_MARHALA_ORDER.find((m) => m.toLowerCase() === explicit.toLowerCase());
    return hit || explicit;
  }
  const juz = Number(String(weeklyResult?.wusool_juz ?? student?.hifz?.juz ?? student?.juz ?? "").trim());
  if (juz && !Number.isNaN(juz)) {
    const b = PW_MARHALA_JUZ_BUCKETS.find((x) => x.juz.includes(juz));
    if (b) return b.marhala;
  }
  return "General";
}

function pwComputeRank(sortedList, targetStudentId) {
  let prevRank = 1;
  for (let i = 0; i < sortedList.length; i++) {
    const item = sortedList[i];
    let rank = i + 1;
    if (i > 0) {
      const prev = sortedList[i - 1];
      if (
        pwEffectiveScore(item) === pwEffectiveScore(prev) &&
        (Number(item.jadeed) || 0) === (Number(prev.jadeed) || 0) &&
        pwJadeedPages(item) === pwJadeedPages(prev)
      ) {
        rank = prevRank;
      }
    }
    prevRank = rank;
    if (String(item.student_id) === String(targetStudentId)) return rank;
  }
  return null;
}

async function handleParentWidgetGet(req, res, url, prisma) {
  const studentId = String(url.searchParams.get("student_id") || "").trim();
  const userId = String(url.searchParams.get("user_id") || "").trim();
  const dayParam = String(url.searchParams.get("day") || "").trim().toUpperCase();
  const validDays = new Set(["SATURDAY", "SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY"]);
  const days = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];
  const ist = new Date(Date.now() + 5.5 * 3600 * 1000);
  const dayKey = validDays.has(dayParam) ? dayParam : (days[ist.getUTCDay()] || "MONDAY");

  if (!studentId || !userId) {
    return res.status(400).json({ error: "Missing student_id or user_id" });
  }

  const [profileRows, resultRows, archiveRows, jadwalRows] = await Promise.all([
    prisma.atfalRecord.findMany({ where: { table_name: "child_profiles" } }),
    prisma.atfalRecord.findMany({ where: { table_name: "weekly_results" } }),
    prisma.atfalRecord.findMany({ where: { table_name: "weekly_results_archive" } }),
    prisma.atfalRecord.findMany({ where: { table_name: "self_jadwal" } }),
  ]);

  const profiles = profileRows.map(rowFromDb);
  const student = profiles.find((p) => String(p.student_id || p.id || "").trim() === studentId);
  if (!student) {
    return res.status(404).json({ error: "Student not found" });
  }

  const allowedOwnerIds = [student.user_id, student.parent_user_id, student.student_id, student.id]
    .filter(Boolean)
    .map((v) => String(v).trim().toLowerCase());
  if (!allowedOwnerIds.includes(userId.toLowerCase())) {
    return res.status(403).json({ error: "Unauthorized student access" });
  }

  const cleanField = (v) => String(v ?? "").trim();

  // 1. Today's Jadwal
  const candidateIds = new Set(
    [student.user_id, student.id, student.student_id, student.parent_user_id, userId]
      .filter(Boolean)
      .map((v) => String(v).trim())
  );
  const latestJadwal =
    jadwalRows
      .map(rowFromDb)
      .filter(
        (j) =>
          candidateIds.has(String(j.user_id || "").trim()) ||
          candidateIds.has(String(j.student_id || "").trim()) ||
          candidateIds.has(String(j.id || "").trim())
      )
      .sort((a, b) => new Date(b.updated_at || 0) - new Date(a.updated_at || 0))[0] || null;

  const scheduleData = latestJadwal?.schedule_data || null;
  const dayRow = scheduleData?.[dayKey] || null;
  const juz1 = cleanField(dayRow?.juz1);
  const juz2 = cleanField(dayRow?.juz2);
  const juz3 = cleanField(dayRow?.juz3);
  const juz4 = cleanField(dayRow?.juz4);
  const murajah = cleanField(dayRow?.murajah);
  const jadeed = cleanField(dayRow?.jadeed);
  const juzhali = cleanField(dayRow?.juzhali);
  const star = cleanField(dayRow?.star);

  const todayJadwal = {
    dayKey,
    mode: scheduleData?._mode || "juz-wise",
    filled: Boolean(juz1 || juz2 || juz3 || juz4 || murajah || jadeed || juzhali || star),
    juz1,
    juz2,
    juz3,
    juz4,
    murajah,
    jadeed,
    juzhali,
    star,
    updatedAt: latestJadwal?.updated_at || "",
  };

  // 2. Weekly Result Summary
  const seenResultIds = new Set();
  const weeklyResults = [];
  [...resultRows.map(rowFromDb), ...archiveRows.map(rowFromDb)].forEach((r) => {
    const key = String(r.id || `${r.student_id}_${r.week_date}`);
    if (!seenResultIds.has(key)) {
      seenResultIds.add(key);
      weeklyResults.push(r);
    }
  });

  const latestResult =
    weeklyResults
      .filter((r) => String(r.student_id || "").trim() === studentId)
      .sort((a, b) => new Date(b.week_date || 0) - new Date(a.week_date || 0))[0] || null;

  const marhalaName = pwGetStudentMarhala(student, latestResult);
  let overallRank = null;
  let marhalaRank = null;

  if (latestResult?.week_date) {
    const targetWeek = String(latestResult.week_date).trim();
    const activeProfileMap = new Map();
    profiles.forEach((p) => {
      const sid = String(p.student_id || p.id || "").trim();
      const nm = String(p.full_name || p.name || "").toLowerCase();
      if (sid && !nm.includes("demo student")) activeProfileMap.set(sid, p);
    });

    const weekByStudent = new Map();
    weeklyResults.forEach((r) => {
      const sid = String(r.student_id || "").trim();
      if (sid && activeProfileMap.has(sid) && String(r.week_date || "").trim() === targetWeek) {
        weekByStudent.set(sid, r);
      }
    });

    const weekList = Array.from(weekByStudent.values()).sort((a, b) => {
      const sd = pwEffectiveScore(b) - pwEffectiveScore(a);
      if (sd !== 0) return sd;
      const jd = (Number(b.jadeed) || 0) - (Number(a.jadeed) || 0);
      if (jd !== 0) return jd;
      return pwJadeedPages(b) - pwJadeedPages(a);
    });

    overallRank = pwComputeRank(weekList, studentId);
    const marhalaList = weekList.filter((r) => {
      const prof = activeProfileMap.get(String(r.student_id || "").trim());
      return pwGetStudentMarhala(prof, r).toLowerCase() === marhalaName.toLowerCase();
    });
    marhalaRank = pwComputeRank(marhalaList, studentId);
  }

  const totalJadeedPages = cleanField(latestResult?.total_jadeed_pages);
  const unitRaw = cleanField(latestResult?.total_jadeed_unit);
  const totalJadeedUnit = unitRaw.startsWith("سطر") || /satar/i.test(unitRaw) ? "Satar" : "Safah";

  return res.status(200).json({
    ok: true,
    student: {
      id: studentId,
      name: student.full_name || student.name || student.student_name || "Student",
      marhala: marhalaName,
      section: "atfal",
    },
    todayJadwal,
    resultSummary: {
      hasResult: Boolean(latestResult),
      weekDate: cleanField(latestResult?.week_date),
      weeklyScore: latestResult ? pwEffectiveScore(latestResult) : 0,
      maxScore: 100,
      murajazah: Number(latestResult?.murajazah) || 0,
      juzHali: Number(latestResult?.juz_hali) || 0,
      takhteet: Number(latestResult?.takhteet) || 0,
      jadeed: Number(latestResult?.jadeed) || 0,
      totalJadeedPages,
      totalJadeedUnit,
      totalJadeedDisplay: totalJadeedPages ? `${totalJadeedPages} ${totalJadeedUnit}` : "—",
      marhalaRank: marhalaRank ?? null,
      marhalaName,
      overallRank: overallRank ?? null,
    },
  });
}

export default async function handler(req, res) {
  setSecurityAndCorsHeaders(req, res);

  const origin = req.headers?.origin || "";
  if (origin && !isAllowedOrigin(origin)) {
    return res.status(403).json({ success: false, error: "Forbidden origin" });
  }

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  try {
    const prisma = getPrisma();
    const method = (req.method || "GET").toUpperCase();

    if (method === "GET") {
      const url = new URL(req.url || "/", "http://localhost");
      if (url.searchParams.get("health") === "1") {
        await prisma.$queryRaw`SELECT 1`;
        return res.status(200).json({ ok: true, backend: "prisma-postgresql" });
      }
      if (url.searchParams.get("parentWidget") === "1") {
        return await handleParentWidgetGet(req, res, url, prisma);
      }
      if (url.searchParams.get("imageProxy") === "1") {
        const targetUrl = String(req.query?.url || url.searchParams.get("url") || "").trim();
        if (!targetUrl) {
          return res.status(400).json({ error: "Missing url query parameter" });
        }
        let parsedTarget;
        try {
          parsedTarget = new URL(targetUrl);
        } catch (_) {
          return res.status(400).json({ error: "Invalid url query parameter" });
        }
        if (parsedTarget.protocol !== "https:" && parsedTarget.protocol !== "http:") {
          return res.status(400).json({ error: "Unsupported URL protocol" });
        }
        const host = parsedTarget.hostname.toLowerCase();
        const isPrivateHost =
          host === "localhost" ||
          host === "0.0.0.0" ||
          host === "::1" ||
          host === "[::1]" ||
          host.endsWith(".local") ||
          host.endsWith(".internal") ||
          /^127\./.test(host) ||
          /^10\./.test(host) ||
          /^192\.168\./.test(host) ||
          /^169\.254\./.test(host) ||
          /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
          /^(fc|fd|fe80)/i.test(host);
        if (isPrivateHost) {
          return res.status(403).json({ error: "Forbidden target host" });
        }

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 10000);
        let upstream;
        try {
          upstream = await fetch(parsedTarget.toString(), {
            signal: controller.signal,
            redirect: "error",
          });
        } finally {
          clearTimeout(timer);
        }
        if (!upstream.ok) {
          return res.status(upstream.status).json({ error: `Upstream HTTP ${upstream.status}` });
        }
        const contentType = String(upstream.headers.get("content-type") || "").toLowerCase();
        if (!contentType.startsWith("image/")) {
          return res.status(415).json({ error: "Target URL did not return an image" });
        }
        const contentLen = Number(upstream.headers.get("content-length") || 0);
        if (contentLen > 10 * 1024 * 1024) {
          return res.status(413).json({ error: "Image too large" });
        }
        const arrayBuffer = await upstream.arrayBuffer();
        if (arrayBuffer.byteLength > 10 * 1024 * 1024) {
          return res.status(413).json({ error: "Image too large" });
        }
        const dataUrl = `data:${contentType};base64,${Buffer.from(arrayBuffer).toString("base64")}`;
        res.setHeader("Cache-Control", "public, max-age=86400");
        return res.status(200).json({ dataUrl });
      }
    }

    let body = null;
    if (method === "POST") {
      body = await readJsonBody(req);
    }

    const action = String(body?.action || "").toLowerCase();
    let table = String(body?.table || "").trim();
    if (table === "gem_league") table = "atfal_gem_league";

    // Public ranking read (e.g. Hifz League leaderboard) allows instant loading on app launch
    const isPublicRankingRead = action === "select" && table === "atfal_gem_league";
    const isMediaRead = (method === "GET" || method === "HEAD") && (req.url?.includes("media=") || req.url?.includes("mediaId="));
    const isMediaUpload = action === "upload_media" || action === "uploadMedia";

    if (table && !/^[a-zA-Z0-9_]{1,64}$/.test(table)) {
      return res.status(400).json({ success: false, error: "Invalid table identifier" });
    }

    if (!isPublicRankingRead && !isMediaRead && !isMediaUpload) {
      await requireAuthenticatedRequest(req);
    } else {
      try {
        await requireAuthenticatedRequest(req);
      } catch (_) {}
    }

    if (method === "GET" || method === "HEAD") {
      const url = new URL(req.url || "/", "http://localhost");
      const mediaId = url.searchParams.get("id") || url.searchParams.get("mediaId") || "";
      const mediaPath = url.searchParams.get("path") || "";
      const isMedia = url.searchParams.has("media") || Boolean(mediaId || mediaPath);

      if (isMedia) {
        const cacheKey = mediaId ? `id:${mediaId}` : `path:${mediaPath}`;
        const memCache = (globalThis.__mauzeMediaCache ||= new Map());
        const cached = url.searchParams.get("json") !== "1" ? memCache.get(cacheKey) : null;
        if (cached) {
          res.setHeader("Content-Type", cached.contentType);
          res.setHeader("Accept-Ranges", "bytes");
          res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
          res.setHeader("Access-Control-Allow-Origin", "*");
          res.setHeader("Content-Length", cached.buffer.length);
          if (method === "HEAD") return res.status(200).end();
          return res.status(200).send(cached.buffer);
        }

        let record = null;
        if (mediaId) {
          record = await prisma.atfalRecord.findUnique({
            where: {
              table_name_doc_id: {
                table_name: "uploaded_media",
                doc_id: mediaId,
              },
            },
          });
        }
        if (!record && mediaPath) {
          const cleanPath = decodeURIComponent(mediaPath).replace(/^\/+/, "");
          const withoutBucket = cleanPath.replace(/^teacher_photos\//, "");
          record = await prisma.atfalRecord.findFirst({
            where: {
              table_name: "uploaded_media",
              OR: [
                { date_key: mediaPath },
                { date_key: cleanPath },
                { date_key: `/${cleanPath}` },
                { date_key: withoutBucket },
                { date_key: `/${withoutBucket}` },
                { doc_id: cleanPath },
                { doc_id: mediaPath },
                { doc_id: withoutBucket },
              ],
            },
          });
        }
        if (!record || !record.data) {
          return res.status(404).json({ success: false, error: "Media not found" });
        }

        const mediaData = record.data;
        const rawDataUrl = mediaData.data_url || mediaData.dataUrl || "";
        const contentType = mediaData.content_type || "image/jpeg";

        if (url.searchParams.get("json") === "1") {
          return res.status(200).json({ success: true, data: mediaData });
        }

        if (rawDataUrl && rawDataUrl.startsWith("data:")) {
          const commaIdx = rawDataUrl.indexOf(",");
          const base64Str = commaIdx !== -1 ? rawDataUrl.slice(commaIdx + 1) : rawDataUrl;
          const buffer = Buffer.from(base64Str, "base64");
          const totalLength = buffer.length;

          res.setHeader("Content-Type", contentType);
          res.setHeader("Accept-Ranges", "bytes");
          res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
          res.setHeader("Access-Control-Allow-Origin", "*");

          const rangeHeader = req.headers?.range;
          if (rangeHeader && typeof rangeHeader === "string" && rangeHeader.startsWith("bytes=")) {
            const parts = rangeHeader.replace(/bytes=/, "").split("-");
            const start = parseInt(parts[0], 10);
            const end = parts[1] ? Math.min(parseInt(parts[1], 10), totalLength - 1) : totalLength - 1;

            if (isNaN(start) || isNaN(end) || start > end || start >= totalLength) {
              res.setHeader("Content-Range", `bytes */${totalLength}`);
              return res.status(416).end();
            }

            const chunkSize = end - start + 1;
            const chunk = buffer.subarray(start, end + 1);
            res.setHeader("Content-Range", `bytes ${start}-${end}/${totalLength}`);
            res.setHeader("Content-Length", chunkSize);
            return res.status(206).send(chunk);
          }

          if (!req.headers?.range) {
            if (memCache.size >= 200) {
              const oldestKey = memCache.keys().next().value;
              if (oldestKey) memCache.delete(oldestKey);
            }
            memCache.set(cacheKey, { buffer, contentType });
          }

          res.setHeader("Content-Length", totalLength);
          if (method === "HEAD") return res.status(200).end();
          return res.status(200).send(buffer);
        }

        return res.status(200).json({ success: true, data: mediaData });
      }

      if (url.searchParams.get("action") === "stats") {
        const grouped = await prisma.atfalRecord.groupBy({
          by: ["table_name"],
          _count: { _all: true },
        });
        const counts = {};
        for (const g of grouped) counts[g.table_name] = g._count._all;
        return res.status(200).json({ success: true, counts });
      }
      throw validationError("Use POST /api/atfal-db for queries");
    }

    if (method !== "POST") {
      return res.status(405).json({ success: false, error: "Method not allowed" });
    }

    // Direct Oracle PostgreSQL media upload action
    if (action === "upload_media" || action === "uploadMedia") {
      const dataUrl = body.dataUrl || body.data_url || body.base64 || "";
      const fileName = body.fileName || body.path || "";
      const bucket = body.bucket || "teacher_photos";
      let contentType = body.contentType || body.content_type || "image/jpeg";

      if (!dataUrl) {
        return res.status(400).json({ success: false, error: "Missing dataUrl or base64" });
      }

      let formattedDataUrl = dataUrl;
      if (!formattedDataUrl.startsWith("data:")) {
        formattedDataUrl = `data:${contentType};base64,${dataUrl}`;
      } else {
        const mimeMatch = formattedDataUrl.match(/^data:([^;]+);base64,/);
        if (mimeMatch && mimeMatch[1]) {
          contentType = mimeMatch[1];
        }
      }

      const fileExt = (fileName.split(".").pop() || "jpg").replace(/[^a-z0-9]/gi, "").toLowerCase();
      const mediaId = body.mediaId || `media_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
      const storedPath = fileName || `${bucket}/${mediaId}.${fileExt}`;

      await prisma.atfalRecord.upsert({
        where: {
          table_name_doc_id: {
            table_name: "uploaded_media",
            doc_id: mediaId,
          },
        },
        create: {
          table_name: "uploaded_media",
          doc_id: mediaId,
          date_key: storedPath,
          data: {
            id: mediaId,
            bucket,
            path: storedPath,
            content_type: contentType,
            data_url: formattedDataUrl,
            public_url: `/api/atfal-db?media=1&id=${mediaId}`,
            created_at: new Date().toISOString(),
          },
        },
        update: {
          date_key: storedPath,
          data: {
            id: mediaId,
            bucket,
            path: storedPath,
            content_type: contentType,
            data_url: formattedDataUrl,
            public_url: `/api/atfal-db?media=1&id=${mediaId}`,
            updated_at: new Date().toISOString(),
          },
        },
      });

      const publicUrl = `/api/atfal-db?media=1&id=${mediaId}`;
      return res.status(200).json({
        success: true,
        mediaId,
        path: storedPath,
        publicUrl,
        dataUrl: formattedDataUrl,
      });
    }

    // Direct Oracle PostgreSQL media delete action
    if (action === "delete_media" || action === "deleteMedia") {
      const id = body.id || body.mediaId || "";
      const pathKey = body.path || body.fileName || "";
      if (id) {
        await prisma.atfalRecord.deleteMany({
          where: {
            table_name: "uploaded_media",
            doc_id: id,
          },
        });
      } else if (pathKey) {
        await prisma.atfalRecord.deleteMany({
          where: {
            table_name: "uploaded_media",
            date_key: pathKey,
          },
        });
      }
      return res.status(200).json({ success: true, deleted: true });
    }

    if (action === "stats") {
      const grouped = await prisma.atfalRecord.groupBy({
        by: ["table_name"],
        _count: { _all: true },
      });
      const counts = {};
      for (const g of grouped) counts[g.table_name] = g._count._all;
      return res.status(200).json({ success: true, counts });
    }

    if (!isPrismaAtfalTable(table)) {
      throw validationError(`Table '${table}' is not managed by /api/atfal-db`);
    }

    if (action === "select") {
      const filters = Array.isArray(body.filters) ? body.filters : [];
      const orFilters = Array.isArray(body.orFilters) ? body.orFilters : [];
      const orderByClauses = Array.isArray(body.orderByClauses) ? body.orderByClauses : [];
      const limit = body.limit ? Number(body.limit) : undefined;
      const single = body.single || null;
      const countOnly = Boolean(body.countOnly);

      const where = buildIndexedWhere(table, filters);
      const dbRows = await prisma.atfalRecord.findMany({
        where,
        orderBy: orderByClauses.length ? undefined : { updated_at: "desc" },
      });
      let rows = dbRows.map(rowFromDb);
      rows = matchesAll(rows, filters, orFilters);
      if (orderByClauses.length) {
        rows = sortRows(rows, orderByClauses);
      } else if (single === "single" || single === "maybeSingle") {
        // Always prefer the newest saved record when picking a single row with no explicit order
        rows.sort((a, b) => {
          const ta = new Date(a?.schedule_data?._updatedAt || a?.updated_at || 0).getTime() || 0;
          const tb = new Date(b?.schedule_data?._updatedAt || b?.updated_at || 0).getTime() || 0;
          return tb - ta;
        });
      }
      if (limit && Number.isFinite(limit) && limit > 0) rows = rows.slice(0, limit);

      if (countOnly) {
        return res.status(200).json({ success: true, count: rows.length, data: null });
      }
      if (single === "single") {
        if (!rows.length) {
          return res.status(200).json({
            success: true,
            data: null,
            error: {
              message: "JSON object requested, multiple (or no) rows returned",
              code: "PGRST116",
            },
          });
        }
        return res.status(200).json({ success: true, data: rows[0], error: null });
      }
      if (single === "maybeSingle") {
        return res.status(200).json({ success: true, data: rows[0] || null, error: null });
      }
      return res.status(200).json({ success: true, data: rows, error: null });
    }

    if (action === "insert" || action === "upsert" || action === "migrate") {
      const valuesRaw = Array.isArray(body.values) ? body.values : [body.values];
      const values = valuesRaw.filter((v) => v && typeof v === "object");
      if (!values.length) {
        return res.status(200).json({ success: true, data: [], count: 0 });
      }
      if (values.length > 2000) {
        throw validationError("Batch size too large (max 2000)");
      }

      const conflictCols = String(body.onConflict || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const prepared = values.map((v) => {
        const clean = sanitizeJson(v);
        const docId = deriveDocId(table, clean, conflictCols);
        if (clean.id === undefined || clean.id === null || clean.id === "") {
          clean.id = docId;
        }
        return { docId, clean };
      });

      const docIds = prepared.map((p) => p.docId);
      const existingRows =
        action === "upsert" || action === "migrate"
          ? await prisma.atfalRecord.findMany({
              where:
                table === "jadawal"
                  ? { table_name: table, OR: [{ doc_id: { in: docIds } }, { student_id: { in: docIds } }] }
                  : { table_name: table, doc_id: { in: docIds } },
            })
          : [];
      const existingMap = new Map();
      const staleDupDocIds = [];
      for (const r of existingRows) {
        const key = table === "jadawal" ? String(r.student_id || r.doc_id).trim() : r.doc_id;
        const prev = existingMap.get(key);
        const rTs = new Date(r.data?.schedule_data?._updatedAt || r.data?.updated_at || r.updated_at || 0).getTime() || 0;
        const pTs = prev ? new Date(prev.schedule_data?._updatedAt || prev.updated_at || 0).getTime() || 0 : -1;
        if (!prev || rTs >= pTs) {
          existingMap.set(key, r.data || {});
        }
        if (table === "jadawal" && docIds.includes(key) && r.doc_id !== key) {
          staleDupDocIds.push(r.doc_id);
        }
      }

      const CHUNK = 50;
      const savedOut = [];
      for (let i = 0; i < prepared.length; i += CHUNK) {
        const slice = prepared.slice(i, i + CHUNK);
        const ops = slice.map(({ docId, clean }) => {
          const prev = existingMap.get(docId);
          const merged =
            (action === "upsert" || action === "migrate") && prev && typeof prev === "object"
              ? { ...prev, ...clean }
              : clean;
          const idx = extractIndexedFields(merged);
          return prisma.atfalRecord.upsert({
            where: { table_name_doc_id: { table_name: table, doc_id: docId } },
            create: {
              table_name: table,
              doc_id: docId,
              ...idx,
              data: merged,
            },
            update: {
              ...idx,
              data: merged,
            },
          });
        });
        const resChunk = await prisma.$transaction(ops);
        savedOut.push(...resChunk.map(rowFromDb));
      }

      if (table === "jadawal" && staleDupDocIds.length > 0) {
        try {
          await prisma.atfalRecord.deleteMany({
            where: { table_name: "jadawal", doc_id: { in: staleDupDocIds } },
          });
        } catch (_) {}
      }

      return res.status(200).json({
        success: true,
        count: savedOut.length,
        data: savedOut,
        error: null,
      });
    }

    if (action === "update") {
      const filters = Array.isArray(body.filters) ? body.filters : [];
      const orFilters = Array.isArray(body.orFilters) ? body.orFilters : [];
      const patch = sanitizeJson(body.patch || {});

      const where = buildIndexedWhere(table, filters);
      const dbRows = await prisma.atfalRecord.findMany({ where });
      const matched = dbRows.filter((rec) => {
        const r = rowFromDb(rec);
        return matchesAll([r], filters, orFilters).length > 0;
      });

      if (!matched.length) {
        return res.status(200).json({ success: true, count: 0, data: [], error: null });
      }

      const CHUNK = 50;
      const updatedOut = [];
      for (let i = 0; i < matched.length; i += CHUNK) {
        const slice = matched.slice(i, i + CHUNK);
        const ops = slice.map((rec) => {
          const prev = rowFromDb(rec);
          const merged = { ...prev, ...patch };
          const idx = extractIndexedFields(merged);
          return prisma.atfalRecord.update({
            where: { table_name_doc_id: { table_name: table, doc_id: rec.doc_id } },
            data: { ...idx, data: merged },
          });
        });
        const resChunk = await prisma.$transaction(ops);
        updatedOut.push(...resChunk.map(rowFromDb));
      }

      return res.status(200).json({
        success: true,
        count: updatedOut.length,
        data: updatedOut,
        error: null,
      });
    }

    if (action === "delete") {
      const filters = Array.isArray(body.filters) ? body.filters : [];
      const orFilters = Array.isArray(body.orFilters) ? body.orFilters : [];
      const where = buildIndexedWhere(table, filters);
      const dbRows = await prisma.atfalRecord.findMany({ where });
      const matchedIds = dbRows
        .filter((rec) => matchesAll([rowFromDb(rec)], filters, orFilters).length > 0)
        .map((rec) => rec.doc_id);

      if (matchedIds.length) {
        await prisma.atfalRecord.deleteMany({
          where: { table_name: table, doc_id: { in: matchedIds } },
        });
      }

      return res.status(200).json({
        success: true,
        count: matchedIds.length,
        data: null,
        error: null,
      });
    }

    throw validationError(`Unsupported action '${action}'`);
  } catch (err) {
    console.error("[api/atfal-db] Error:", err);
    const status = err.statusCode || (err.code === "DATABASE_URL_MISSING" ? 503 : 500);
    const safeMessage =
      status === 401
        ? err.message || "Unauthorized"
        : status === 400
        ? err.message || "Invalid request"
        : status === 503
        ? "Database is temporarily unavailable"
        : "Atfal database operation failed";
    return res.status(status).json({
      success: false,
      error: safeMessage,
      code: err.code || "INTERNAL_ERROR",
    });
  }
}

