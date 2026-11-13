import { getPrisma } from "../lib/prisma.js";
import { requireAuthenticatedRequest } from "../lib/firebaseAuthVerify.js";
import { isAllowedOrigin, setSecurityAndCorsHeaders } from "../lib/corsSecurity.js";

function validationError(message) {
  const err = new Error(message);
  err.statusCode = 400;
  err.code = "VALIDATION_ERROR";
  return err;
}

const ALLOWED_STATUSES = new Set([
  "present",
  "absent",
  "leave",
  "uzur",
  "holiday",
  "late",
  "half_day",
]);

function assertValidDate(value, fieldName) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw validationError(`Invalid ${fieldName}: expected YYYY-MM-DD`);
  }
}

function getDelegate(prisma, section) {
  const raw = String(section || "atfal").toLowerCase().trim();
  if (raw !== "atfal" && raw !== "kibar") {
    throw validationError("Invalid section: expected 'atfal' or 'kibar'");
  }
  const isKibar = raw === "kibar";
  return {
    isKibar,
    section: isKibar ? "kibar" : "atfal",
    model: isKibar ? prisma.kibarStudentDailyAttendance : prisma.studentDailyAttendance,
  };
}

function expandStudentIds(list) {
  const out = new Set();
  for (const item of list) {
    const raw = String(item || "").trim();
    if (!raw) continue;
    out.add(raw);
    out.add(raw.toLowerCase());
  }
  return Array.from(out);
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string" && req.body.trim()) {
    return JSON.parse(req.body);
  }
  return await new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    req.on("end", () => {
      const text = Buffer.concat(chunks).toString("utf8").trim();
      if (!text) return resolve({});
      try {
        resolve(JSON.parse(text));
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

function parseQueryParams(req) {
  const url = new URL(req.url || "/", "http://localhost");
  const sp = url.searchParams;
  const studentIdsRaw = sp.get("student_ids") || "";
  const studentIds = studentIdsRaw
    ? studentIdsRaw.split(",").map((s) => s.trim()).filter(Boolean)
    : [];

  return {
    section: sp.get("section") || req.headers["x-section"] || "atfal",
    student_id: sp.get("student_id") || "",
    student_ids: studentIds,
    attendance_date: sp.get("attendance_date") || "",
    start_date: sp.get("start_date") || "",
    end_date: sp.get("end_date") || "",
    order: sp.get("order") === "asc" ? "asc" : "desc",
    health: sp.get("health") === "1",
  };
}

function buildWhereClause(params) {
  const where = {};

  const ids = [];
  if (params.student_id) ids.push(params.student_id);
  if (Array.isArray(params.student_ids)) ids.push(...params.student_ids);
  if (ids.length > 500) {
    throw validationError("Too many student_ids (max 500)");
  }
  const expandedIds = expandStudentIds(ids);

  if (expandedIds.length === 1) {
    where.student_id = expandedIds[0];
  } else if (expandedIds.length > 1) {
    where.student_id = { in: expandedIds };
  }

  if (params.attendance_date) {
    const d = String(params.attendance_date).trim();
    assertValidDate(d, "attendance_date");
    where.attendance_date = d;
  } else if (params.start_date || params.end_date) {
    where.attendance_date = {};
    if (params.start_date) {
      const sd = String(params.start_date).trim();
      assertValidDate(sd, "start_date");
      where.attendance_date.gte = sd;
    }
    if (params.end_date) {
      const ed = String(params.end_date).trim();
      assertValidDate(ed, "end_date");
      where.attendance_date.lte = ed;
    }
  }

  return where;
}

function normalizeRecordInput(raw) {
  const student_id = String(raw?.student_id || "").trim();
  const attendance_date = String(raw?.attendance_date || "").trim();
  const status = String(raw?.status || "").trim().toLowerCase();
  if (!student_id || !attendance_date || !status) {
    throw validationError("Missing required fields: student_id, attendance_date, status");
  }
  if (student_id.length > 128) {
    throw validationError("Invalid student_id");
  }
  assertValidDate(attendance_date, "attendance_date");
  if (!ALLOWED_STATUSES.has(status)) {
    throw validationError(`Invalid status '${status}'`);
  }

  const teacher_id = raw?.teacher_id !== undefined && raw?.teacher_id !== null
    ? String(raw.teacher_id).trim().slice(0, 128)
    : "";
  const time = raw?.time !== undefined && raw?.time !== null ? String(raw.time).trim().slice(0, 64) : null;

  let marked_at = new Date();
  if (raw?.marked_at) {
    const parsed = new Date(raw.marked_at);
    if (!Number.isNaN(parsed.getTime())) marked_at = parsed;
  }

  return { student_id, teacher_id, attendance_date, status, time, marked_at };
}

async function upsertAttendanceBatch(model, prisma, records) {
  const normalized = records.map(normalizeRecordInput);
  const CHUNK_SIZE = 50;
  const saved = [];

  for (let i = 0; i < normalized.length; i += CHUNK_SIZE) {
    const chunk = normalized.slice(i, i + CHUNK_SIZE);
    const results = await prisma.$transaction(
      chunk.map((item) =>
        model.upsert({
          where: {
            student_id_attendance_date: {
              student_id: item.student_id,
              attendance_date: item.attendance_date,
            },
          },
          create: {
            student_id: item.student_id,
            teacher_id: item.teacher_id,
            attendance_date: item.attendance_date,
            status: item.status,
            time: item.time,
            marked_at: item.marked_at,
          },
          update: {
            teacher_id: item.teacher_id || undefined,
            status: item.status,
            time: item.time,
            marked_at: item.marked_at,
          },
        })
      )
    );
    saved.push(...results);
  }

  return saved;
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
      const params = parseQueryParams(req);
      if (params.health) {
        await prisma.$queryRaw`SELECT 1`;
        return res.status(200).json({ ok: true, backend: "prisma-postgresql" });
      }

      await requireAuthenticatedRequest(req);

      const { model, section } = getDelegate(prisma, params.section);
      const where = buildWhereClause(params);
      const rows = await model.findMany({
        where,
        orderBy: [{ attendance_date: params.order }, { updated_at: "desc" }],
      });

      return res.status(200).json({
        success: true,
        backend: "prisma-postgresql",
        section,
        count: rows.length,
        data: rows,
      });
    }

    await requireAuthenticatedRequest(req);

    if (method === "POST") {
      const body = await readJsonBody(req);
      const { model, section } = getDelegate(prisma, body.section || req.headers["x-section"] || "atfal");

      // Large-list query via POST to avoid URL length limits
      if (body.action === "query") {
        const where = buildWhereClause(body);
        const order = body.order === "asc" ? "asc" : "desc";
        const rows = await model.findMany({
          where,
          orderBy: [{ attendance_date: order }, { updated_at: "desc" }],
        });
        return res.status(200).json({
          success: true,
          backend: "prisma-postgresql",
          section,
          count: rows.length,
          data: rows,
        });
      }

      const records = Array.isArray(body.records)
        ? body.records
        : Array.isArray(body)
        ? body
        : [body];

      if (records.length === 0) {
        return res.status(400).json({
          success: false,
          error: "No attendance records provided.",
        });
      }
      if (records.length > 500) {
        return res.status(400).json({
          success: false,
          error: "Too many attendance records in one batch (max 500).",
        });
      }

      const saved = await upsertAttendanceBatch(model, prisma, records);
      return res.status(200).json({
        success: true,
        backend: "prisma-postgresql",
        section,
        count: saved.length,
        data: saved.length === 1 ? saved[0] : saved,
      });
    }

    if (method === "PATCH" || method === "PUT") {
      const body = await readJsonBody(req);
      const { model, section } = getDelegate(prisma, body.section || req.headers["x-section"] || "atfal");
      const item = normalizeRecordInput(body);

      const saved = await model.upsert({
        where: {
          student_id_attendance_date: {
            student_id: item.student_id,
            attendance_date: item.attendance_date,
          },
        },
        create: {
          student_id: item.student_id,
          teacher_id: item.teacher_id,
          attendance_date: item.attendance_date,
          status: item.status,
          time: item.time,
          marked_at: item.marked_at,
        },
        update: {
          teacher_id: item.teacher_id || undefined,
          status: item.status,
          time: item.time,
          marked_at: item.marked_at,
        },
      });

      return res.status(200).json({
        success: true,
        backend: "prisma-postgresql",
        section,
        data: saved,
      });
    }

    if (method === "DELETE") {
      const body = await readJsonBody(req).catch(() => ({}));
      const queryParams = parseQueryParams(req);
      const { model, section } = getDelegate(
        prisma,
        body.section || queryParams.section || req.headers["x-section"] || "atfal"
      );

      const id = body.id;
      const student_id = String(body.student_id || queryParams.student_id || "").trim();
      const attendance_date = String(body.attendance_date || queryParams.attendance_date || "").trim();

      if (id) {
        await model.delete({ where: { id: String(id) } });
      } else if (student_id && attendance_date) {
        await model.delete({
          where: {
            student_id_attendance_date: { student_id, attendance_date },
          },
        });
      } else {
        return res.status(400).json({
          success: false,
          error: "Provide id or (student_id and attendance_date) to delete.",
        });
      }

      return res.status(200).json({
        success: true,
        backend: "prisma-postgresql",
        section,
      });
    }

    return res.status(405).json({ success: false, error: "Method not allowed" });
  } catch (err) {
    console.error("[api/student-attendance] Error:", err);
    const status =
      err.statusCode ||
      (err.code === "DATABASE_URL_MISSING" ? 503 : 500);
    const safeMessage =
      status === 401
        ? err.message || "Unauthorized"
        : status === 400
        ? err.message || "Invalid request"
        : status === 503
        ? "Attendance database is temporarily unavailable"
        : "Student attendance database operation failed";
    return res.status(status).json({
      success: false,
      error: safeMessage,
      code: err.code || "INTERNAL_ERROR",
    });
  }
}

