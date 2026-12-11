/**
 * Mauze Tahfeez Android Home Screen Widget Sync Utility
 * 
 * Synchronizes teacher profile, venue geofence, and class student roster
 * between the React Web app / Capacitor WebView and native Android AppWidgets.
 */

import { cleanPhotoUrl } from "./imageUtils";

export function isWidgetBridgeAvailable() {
  return typeof window !== "undefined" && Boolean(window.MauzeWidgetBridge);
}

/**
 * Flush any cached payload to the native Android widget bridge.
 */
export function flushCachedWidgetSync() {
  if (!isWidgetBridgeAvailable()) return false;
  let flushed = false;
  try {
    const raw = typeof window !== "undefined" && localStorage.getItem("mauze_cached_widget_payload");
    if (raw) {
      window.MauzeWidgetBridge.syncWidgetData(raw);
      flushed = true;
    }
  } catch (_) {}
  try {
    const rawParent = typeof window !== "undefined" && localStorage.getItem("mauze_cached_parent_widget_payload");
    if (rawParent && typeof window.MauzeWidgetBridge.syncParentWidgetData === "function") {
      window.MauzeWidgetBridge.syncParentWidgetData(rawParent);
      flushed = true;
    }
  } catch (_) {}
  return flushed;
}

// Auto-flush cached widget data whenever the app window gains focus or resumes
if (typeof window !== "undefined") {
  window.addEventListener("focus", () => {
    flushCachedWidgetSync();
  });
  window.addEventListener("mauze-app-resumed", () => {
    flushCachedWidgetSync();
  });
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
      venue: {
        name: String(venue?.name || venue?.venue_name || "Burhani Masjid, Galiakot"),
        lat: Number(venue?.lat ?? venue?.venue_lat ?? 23.535805),
        lng: Number(venue?.lng ?? venue?.venue_lng ?? 74.008432),
        radius: Number(venue?.radius ?? venue?.venue_radius ?? 250),
      },
      groupName: String(groupName || "Class Roster"),
      students: Array.isArray(students)
        ? students.map((s) => {
            const rawStatus = String(s.status || s.todayStatus || s.attendance_status || "").trim().toLowerCase();
            const rawPhoto =
              s.photo_url ||
              s.avatar_url ||
              s.photo ||
              s.profile_pic ||
              s.profile_picture ||
              s.image_url ||
              s.student_photo ||
              "";
            const photoUrl = cleanPhotoUrl(rawPhoto);
            return {
              id: String(s.student_id || s.id || ""),
              name: String(s.name || s.student_name || s.full_name || "Student"),
              its: String(s.its || s.roll_no || s.its_number || ""),
              group: String(s.group || s.group_name || s.groupName || ""),
              status: rawStatus,
              time: String(s.time || s.attendance_time || ""),
              photo_url: photoUrl || "",
            };
          })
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

    const jsonString = JSON.stringify(payload);

    // Save in local storage so it persists and can be re-synced if needed
    try {
      if (typeof window !== "undefined") {
        localStorage.setItem("mauze_cached_widget_payload", jsonString);
        localStorage.setItem("mauze_last_widget_sync_time", new Date().toISOString());
        localStorage.setItem("mauze_last_widget_students_count", String(payload.students.length));
      }
    } catch (_) {}

    if (!isWidgetBridgeAvailable()) {
      // If bridge is still initializing in WebView, retry after brief delays
      if (typeof window !== "undefined") {
        setTimeout(() => {
          if (isWidgetBridgeAvailable()) {
            try {
              window.MauzeWidgetBridge.syncWidgetData(jsonString);
            } catch (_) {}
          }
        }, 500);
        setTimeout(() => {
          if (isWidgetBridgeAvailable()) {
            try {
              window.MauzeWidgetBridge.syncWidgetData(jsonString);
            } catch (_) {}
          }
        }, 1500);
      }
      return false;
    }

    window.MauzeWidgetBridge.syncWidgetData(jsonString);
    return true;
  } catch (err) {
    console.warn("[WidgetSync] Error syncing data to native widgets:", err);
    return false;
  }
}

/**
 * Read any pending widget actions without clearing the queue.
 */
export function peekPendingWidgetActions() {
  if (!isWidgetBridgeAvailable()) return [];
  try {
    const raw = window.MauzeWidgetBridge.getPendingWidgetActions();
    if (!raw) return [];
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch (_) {
    return [];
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

/**
 * Push latest parent child context, today's jadwal, and weekly result summary
 * to Android Parent Home Screen Widgets.
 */
export function syncParentDataToNativeWidgets({
  studentId = "",
  userId = "",
  studentName = "Student",
  section = "atfal",
  todayJadwal = null,
  resultSummary = null,
  apiBase = "https://mouze-tahfeez-atfal.vercel.app",
} = {}) {
  try {
    if (!studentId || !userId) return false;

    const payload = {
      studentId: String(studentId),
      userId: String(userId),
      studentName: String(studentName || "Student"),
      section: String(section || "atfal"),
      apiBase: String(apiBase || "https://mouze-tahfeez-atfal.vercel.app"),
      todayJadwal: todayJadwal || { filled: false },
      resultSummary: resultSummary || { hasResult: false },
    };

    const jsonString = JSON.stringify(payload);
    try {
      if (typeof window !== "undefined") {
        localStorage.setItem("mauze_cached_parent_widget_payload", jsonString);
      }
    } catch (_) {}

    if (!isWidgetBridgeAvailable()) {
      if (typeof window !== "undefined") {
        setTimeout(() => {
          if (isWidgetBridgeAvailable() && typeof window.MauzeWidgetBridge.syncParentWidgetData === "function") {
            try {
              window.MauzeWidgetBridge.syncParentWidgetData(jsonString);
            } catch (_) {}
          }
        }, 600);
      }
      return false;
    }

    if (typeof window.MauzeWidgetBridge.syncParentWidgetData === "function") {
      window.MauzeWidgetBridge.syncParentWidgetData(jsonString);
      return true;
    }
    return false;
  } catch (err) {
    console.warn("[WidgetSync] Error syncing parent data to native widgets:", err);
    return false;
  }
}

export function requestPinParentJadwalWidget() {
  if (!isWidgetBridgeAvailable()) return false;
  try {
    if (typeof window.MauzeWidgetBridge.requestPinParentJadwalWidget === "function") {
      return window.MauzeWidgetBridge.requestPinParentJadwalWidget();
    }
  } catch (err) {
    console.warn("[WidgetSync] Pin parent jadwal widget error:", err);
  }
  return false;
}

export function requestPinParentResultWidget() {
  if (!isWidgetBridgeAvailable()) return false;
  try {
    if (typeof window.MauzeWidgetBridge.requestPinParentResultWidget === "function") {
      return window.MauzeWidgetBridge.requestPinParentResultWidget();
    }
  } catch (err) {
    console.warn("[WidgetSync] Pin parent result widget error:", err);
  }
  return false;
}
