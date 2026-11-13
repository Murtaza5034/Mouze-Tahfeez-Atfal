import { collection, getDocs } from "firebase/firestore";
import { db, notifyDataChange } from "../firebase/db.js";
import { callAtfalDb } from "./atfalDbApi.js";
import { upsertBulkStudentAttendance } from "./studentAttendanceApi.js";

export const ATFAL_MIGRATION_TABLES = [
  "child_profiles",
  "teacher_profiles",
  "users",
  "user_portal_access",
  "weekly_results",
  "weekly_results_archive",
  "teacher_attendance",
  "student_leaves",
  "teacher_leaves",
  "teacher_leave_badals",
  "badal_assignments",
  "badal_progress",
  "teacher_unlock_logs",
  "jadawal",
  "self_jadwal",
  "jadwal_settings",
  "report_settings",
  "marhala_settings",
  "teacher_attendance_settings",
  "page_visibility",
  "app_lock_settings",
  "custom_groups",
  "teacher_student_assignments",
  "events",
  "event_leaves",
  "miqaat_calendar",
  "parent_notes",
  "parent_report_views",
  "parent_portal_logs",
  "atfal_gem_league",
  "quran_ikhtebar",
  "ikhtebar_recordings",
  "elearning_tracking",
  "online_tahfeez_sessions",
  "online_tahfeez_logs",
  "tahfeez_recordings",
  "portal_issues",
  "support_tickets",
  "help_tutorials",
  "help_videos",
  "teacher_photos",
  "app_releases",
  "admission_applications",
  "admission_cms_settings",
  "admission_audit_logs",
  "admission_venue_photos",
  "student_profiles",
];

function sanitizeDocData(raw, docId) {
  const out = {};
  for (const [k, v] of Object.entries(raw || {})) {
    if (v && typeof v === "object" && "seconds" in v && "nanoseconds" in v) {
      out[k] = new Date(v.seconds * 1000).toISOString();
    } else if (v && typeof v === "object" && typeof v.toDate === "function") {
      out[k] = v.toDate().toISOString();
    } else if (v !== undefined) {
      out[k] = v;
    }
  }
  if (out.id === undefined || out.id === null || out.id === "") {
    out.id = docId;
  }
  return out;
}

let activeMigrationPromise = null;

export async function migrateAllAtfalFromFirestoreToPostgres({ onProgress } = {}) {
  if (activeMigrationPromise) return activeMigrationPromise;

  activeMigrationPromise = (async () => {
    const summary = { tablesSynced: 0, totalRows: 0, errors: [] };
    const totalSteps = ATFAL_MIGRATION_TABLES.length + 1;

    for (let idx = 0; idx < ATFAL_MIGRATION_TABLES.length; idx++) {
      const table = ATFAL_MIGRATION_TABLES[idx];
      try {
        const snap = await getDocs(collection(db, table));
        if (!snap.empty) {
          const rows = snap.docs.map((d) => sanitizeDocData(d.data(), d.id));
          const BATCH = 400;
          for (let i = 0; i < rows.length; i += BATCH) {
            const res = await callAtfalDb({
              action: "migrate",
              table,
              values: rows.slice(i, i + BATCH),
            });
            if (res?.error) {
              throw new Error(res.error.message || `Migrate failed for ${table}`);
            }
          }
          notifyDataChange(table, { action: "migrate", count: rows.length });
          summary.tablesSynced++;
          summary.totalRows += rows.length;
        }
      } catch (err) {
        summary.errors.push({ table, message: err?.message || String(err) });
      }
      if (onProgress) {
        onProgress({ step: idx + 1, total: totalSteps, table, ...summary });
      }
    }

    // Best-effort migration of any remaining student_daily_attendance docs in Firestore
    try {
      const attSnap = await getDocs(collection(db, "student_daily_attendance"));
      if (!attSnap.empty) {
        const attRows = attSnap.docs
          .map((d) => sanitizeDocData(d.data(), d.id))
          .filter((r) => r.student_id && r.attendance_date && r.status);
        const BATCH = 300;
        for (let i = 0; i < attRows.length; i += BATCH) {
          await upsertBulkStudentAttendance({
            section: "atfal",
            records: attRows.slice(i, i + BATCH),
          });
        }
        summary.totalRows += attRows.length;
      }
    } catch (_) {
      // Ignore if Firestore rules already disabled student_daily_attendance
    }

    try {
      localStorage.setItem("atfal_pg_migrated_v1", new Date().toISOString());
    } catch (_) {}

    if (onProgress) {
      onProgress({ step: totalSteps, total: totalSteps, done: true, ...summary });
    }
    return summary;
  })();

  try {
    return await activeMigrationPromise;
  } finally {
    activeMigrationPromise = null;
  }
}

export async function ensureAtfalMigratedIfEmpty() {
  try {
    if (localStorage.getItem("atfal_pg_migrated_v1")) {
      return { skipped: true };
    }
  } catch (_) {}

  try {
    const stats = await callAtfalDb({ action: "stats" });
    const childCount = Number(stats?.counts?.child_profiles || 0);
    if (childCount > 0) {
      try {
        localStorage.setItem("atfal_pg_migrated_v1", new Date().toISOString());
      } catch (_) {}
      return { skipped: true, childCount };
    }
    const result = await migrateAllAtfalFromFirestoreToPostgres();
    return { migrated: true, ...result };
  } catch (err) {
    return { error: err?.message || String(err) };
  }
}

if (typeof window !== "undefined") {
  window.__syncAtfalToPostgres = migrateAllAtfalFromFirestoreToPostgres;
}
