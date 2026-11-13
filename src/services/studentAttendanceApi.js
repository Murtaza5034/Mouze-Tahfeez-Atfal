import { getIdToken } from "firebase/auth";
import { auth, waitForAuthReady } from "../firebase/auth.js";

const PROD_ATTENDANCE_API =
  "https://mouze-tahfeez-atfal.vercel.app/api/student-attendance";

async function getAuthBearerToken(forceRefresh = false) {
  try {
    await waitForAuthReady();
    const user = auth?.currentUser;
    if (!user) return null;
    return await getIdToken(user, forceRefresh);
  } catch (_) {
    return null;
  }
}

function isCapacitorNative() {
  if (typeof window === "undefined") return false;
  try {
    if (window.Capacitor?.isNativePlatform?.()) return true;
    const proto = window.location?.protocol || "";
    if (proto === "capacitor:" || proto === "ionic:" || proto === "file:") return true;
    // Capacitor Android uses https://localhost as WebView origin
    if (
      window.location?.origin === "https://localhost" &&
      window.Capacitor
    ) {
      return true;
    }
  } catch (_) {}
  return false;
}

function getAttendanceApiEndpoints() {
  const custom = import.meta.env.VITE_ATTENDANCE_API_URL;
  if (custom) return [custom];

  if (typeof window === "undefined") {
    return [PROD_ATTENDANCE_API];
  }

  if (isCapacitorNative()) {
    return [PROD_ATTENDANCE_API];
  }

  const origin = window.location?.origin || "";
  if (origin && !origin.includes("localhost") && !origin.includes("127.0.0.1")) {
    const sameOrigin = `${origin}/api/student-attendance`;
    return sameOrigin === PROD_ATTENDANCE_API
      ? [sameOrigin]
      : [sameOrigin, PROD_ATTENDANCE_API];
  }

  // Local Vite dev server proxies /api/student-attendance directly to api/student-attendance.js
  return ["/api/student-attendance", PROD_ATTENDANCE_API];
}

async function requestAttendanceApi(method, pathSuffix = "", body = null) {
  const endpoints = getAttendanceApiEndpoints();
  let lastError = null;
  let token = await getAuthBearerToken(false);

  if (!token) {
    const authErr = new Error("Authentication required for student attendance");
    authErr.status = 401;
    authErr.code = "UNAUTHORIZED";
    return { data: null, error: authErr };
  }

  for (let i = 0; i < endpoints.length; i++) {
    const base = endpoints[i];
    const url = pathSuffix ? `${base}${pathSuffix}` : base;
    try {
      const headers = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      };
      let res = await fetch(url, {
        method,
        headers,
        ...(body !== null ? { body: JSON.stringify(body) } : {}),
      });

      if (res.status === 401) {
        const refreshed = await getAuthBearerToken(true);
        if (refreshed && refreshed !== token) {
          token = refreshed;
          res = await fetch(url, {
            method,
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            ...(body !== null ? { body: JSON.stringify(body) } : {}),
          });
        }
      }

      const contentType = res.headers.get("content-type") || "";
      const payload = contentType.includes("application/json")
        ? await res.json()
        : { success: false, error: await res.text() };

      if (!res.ok || payload?.success === false) {
        const err = new Error(
          payload?.error || `Student attendance API failed (${res.status})`
        );
        err.status = res.status;
        err.code = payload?.code;
        // If local dev returns 404 (no middleware), try next fallback; otherwise return real backend error immediately
        if (res.status === 404 && i < endpoints.length - 1) {
          lastError = err;
          continue;
        }
        return { data: null, error: err };
      }

      return { data: payload?.data ?? [], error: null };
    } catch (networkErr) {
      lastError = networkErr;
    }
  }

  return {
    data: null,
    error: lastError || new Error("Unable to reach student attendance API"),
  };
}

/**
 * Fetch student daily attendance rows from Prisma / PostgreSQL.
 */
export async function fetchStudentAttendance({
  section = "atfal",
  student_id = "",
  student_ids = null,
  attendance_date = "",
  start_date = "",
  end_date = "",
  order = "desc",
} = {}) {
  const hasManyIds = Array.isArray(student_ids) && student_ids.length > 0;

  if (hasManyIds && student_ids.length > 12) {
    return await requestAttendanceApi("POST", "", {
      action: "query",
      section,
      student_id,
      student_ids,
      attendance_date,
      start_date,
      end_date,
      order,
    });
  }

  const sp = new URLSearchParams();
  sp.set("section", section === "kibar" ? "kibar" : "atfal");
  if (student_id) sp.set("student_id", String(student_id));
  if (hasManyIds) sp.set("student_ids", student_ids.map(String).join(","));
  if (attendance_date) sp.set("attendance_date", String(attendance_date));
  if (start_date) sp.set("start_date", String(start_date));
  if (end_date) sp.set("end_date", String(end_date));
  if (order) sp.set("order", order);

  return await requestAttendanceApi("GET", `?${sp.toString()}`);
}

/**
 * Mark / upsert a single student's daily attendance in PostgreSQL via Prisma.
 */
export async function upsertStudentAttendance({
  section = "atfal",
  student_id,
  teacher_id = "",
  attendance_date,
  status,
  time = null,
  marked_at = null,
}) {
  return await requestAttendanceApi("POST", "", {
    section: section === "kibar" ? "kibar" : "atfal",
    student_id: String(student_id),
    teacher_id: String(teacher_id || ""),
    attendance_date: String(attendance_date),
    status: String(status),
    time,
    marked_at: marked_at || new Date().toISOString(),
  });
}

/**
 * Update an existing student's daily attendance record in PostgreSQL via Prisma.
 */
export async function updateStudentAttendance({
  section = "atfal",
  student_id,
  teacher_id = "",
  attendance_date,
  status,
  time = null,
  marked_at = null,
}) {
  return await requestAttendanceApi("PATCH", "", {
    section: section === "kibar" ? "kibar" : "atfal",
    student_id: String(student_id),
    teacher_id: String(teacher_id || ""),
    attendance_date: String(attendance_date),
    status: String(status),
    time,
    marked_at: marked_at || new Date().toISOString(),
  });
}

/**
 * Bulk upsert multiple student daily attendance records in a PostgreSQL Prisma transaction.
 */
export async function upsertBulkStudentAttendance({
  section = "atfal",
  records = [],
}) {
  return await requestAttendanceApi("POST", "", {
    section: section === "kibar" ? "kibar" : "atfal",
    records,
  });
}

