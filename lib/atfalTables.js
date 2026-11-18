export const FIREBASE_ONLY_TABLES = new Set([
  "user_fcm_tokens",
  "system_notifications",
  "scheduled_notifications",
  "self_jadwal_notifications",
  "notification_files",
  "email_settings",
  "whatsapp_config",
  "_presence",
  "student_leaves",
  "kibar_student_leaves",
  "event_leaves",
  "kibar_event_leaves",
]);

export const ATTENDANCE_TABLES = new Set([
  "student_daily_attendance",
  "kibar_student_daily_attendance",
]);

export function isPrismaAtfalTable(tableName) {
  const name = String(tableName || "").trim();
  if (!name) return false;
  if (name.startsWith("kibar_")) return false;
  if (FIREBASE_ONLY_TABLES.has(name)) return false;
  if (ATTENDANCE_TABLES.has(name)) return false;
  return true;
}

