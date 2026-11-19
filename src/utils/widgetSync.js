/**
 * Mauze Tahfeez Android Home Screen Widget Sync Utility
 * 
 * Synchronizes teacher profile, venue geofence, and class student roster
 * between the React Web app / Capacitor WebView and native Android AppWidgets.
 */

export function isWidgetBridgeAvailable() {
  return typeof window !== "undefined" && Boolean(window.MauzeWidgetBridge);
}

/**
 * Push latest teacher context, venue, and students roster to Android widgets.
 */
export function syncDataToNativeWidgets({
  teacher = null,
  venue = null,
  groupName = "Class Roster",
  students = [],
  selfAttendance = null,
} = {}) {
  if (!isWidgetBridgeAvailable()) return false;

  try {
    const payload = {
      teacher: teacher
        ? {
            id: String(teacher.id || teacher.teacher_id || ""),
            name: String(teacher.name || teacher.teacher_name || "Teacher"),
            section: String(teacher.section || "atfal"),
            its: String(teacher.its || teacher.its_number || ""),
          }
        : null,
      venue: venue
        ? {
            name: String(venue.name || venue.venue_name || "Burhani Masjid, Galiakot"),
            lat: Number(venue.lat ?? venue.venue_lat ?? 23.535805),
            lng: Number(venue.lng ?? venue.venue_lng ?? 74.008432),
            radius: Number(venue.radius ?? venue.venue_radius ?? 250),
          }
        : null,
      groupName: String(groupName || "Class Roster"),
      students: Array.isArray(students)
        ? students.map((s) => ({
            id: String(s.student_id || s.id || ""),
            name: String(s.name || s.student_name || "Student"),
            its: String(s.its || s.roll_no || ""),
            group: String(s.group || s.group_name || ""),
            status: String(s.status || s.todayStatus || "").toLowerCase(),
            time: String(s.time || s.attendance_time || ""),
          }))
        : [],
      selfAttendance: selfAttendance
        ? {
            date: String(selfAttendance.date || selfAttendance.attendance_date || ""),
            status: String(selfAttendance.status || ""),
            time: String(selfAttendance.time || selfAttendance.attendance_time || ""),
            note: String(selfAttendance.note || ""),
          }
        : null,
    };

    window.MauzeWidgetBridge.syncWidgetData(JSON.stringify(payload));
    return true;
  } catch (err) {
    console.warn("[WidgetSync] Error syncing data to native widgets:", err);
    return false;
  }
}

/**
 * Pull any attendance actions that were performed directly on the home screen widgets
 * while the app was closed or backgrounded.
 */
export function pullPendingWidgetActions() {
  if (!isWidgetBridgeAvailable()) return [];

  try {
    const raw = window.MauzeWidgetBridge.getPendingWidgetActions();
    if (!raw) return [];
    const list = JSON.parse(raw);
    if (Array.isArray(list) && list.length > 0) {
      window.MauzeWidgetBridge.clearPendingWidgetActions();
      return list;
    }
  } catch (err) {
    console.warn("[WidgetSync] Error pulling pending widget actions:", err);
  }
  return [];
}

/**
 * Request Android OS to pin Teacher Self Attendance Widget to Home Screen.
 * Supported on Android 8.0+ (API 26+).
 */
export function requestPinSelfAttendanceWidget() {
  if (!isWidgetBridgeAvailable()) return false;
  try {
    if (typeof window.MauzeWidgetBridge.requestPinSelfWidget === "function") {
      return window.MauzeWidgetBridge.requestPinSelfWidget();
    }
  } catch (err) {
    console.warn("[WidgetSync] Pin self widget error:", err);
  }
  return false;
}

/**
 * Request Android OS to pin Student Quick-Mark Attendance Widget to Home Screen.
 * Supported on Android 8.0+ (API 26+).
 */
export function requestPinStudentAttendanceWidget() {
  if (!isWidgetBridgeAvailable()) return false;
  try {
    if (typeof window.MauzeWidgetBridge.requestPinStudentWidget === "function") {
      return window.MauzeWidgetBridge.requestPinStudentWidget();
    }
  } catch (err) {
    console.warn("[WidgetSync] Pin student widget error:", err);
  }
  return false;
}
