/**
 * Zero-open attendance sync — Android app only, safe no-op on web/iOS.
 *
 * The native AttendanceAutoMarkService marks teacher attendance via a
 * location foreground service even when the app is fully closed. It needs:
 *   1. teacher context (id/name/section) — only the web app knows who is
 *      logged in, so we push it to native on every card mount.
 *   2. venue + time-window snapshot — pushed too; the service also refreshes
 *      live settings itself via Firestore REST (public read).
 *   3. location permission — foreground ("While using the app") is enough
 *      for the foreground service to work closed-app; background
 *      ("Allow all the time") makes it survive reboots + battery savers.
 */

function bridge() {
  if (typeof window !== "undefined" && window.MauzeLocationBridge) {
    return window.MauzeLocationBridge;
  }
  return null;
}

export function isZeroOpenBridgeAvailable() {
  const b = bridge();
  return Boolean(b && typeof b.saveTeacherAttendanceContext === "function");
}

export function hasZeroOpenBackgroundPermission() {
  try {
    const b = bridge();
    if (b && typeof b.hasBackgroundLocationPermission === "function") {
      return Boolean(b.hasBackgroundLocationPermission());
    }
  } catch (_) {}
  return false;
}

export function isZeroOpenServiceRunning() {
  try {
    const b = bridge();
    if (b && typeof b.isAttendanceAutoMarkRunning === "function") {
      return Boolean(b.isAttendanceAutoMarkRunning());
    }
  } catch (_) {}
  return false;
}

/**
 * Push teacher + venue context to native and (re)start the zero-open service.
 * No-op anywhere the native bridge is absent.
 */
export function syncZeroOpenAttendance({
  teacherId,
  teacherName,
  isKibar,
  settings,
}) {
  try {
    const b = bridge();
    if (!b || typeof b.saveTeacherAttendanceContext !== "function") return false;
    const tid = String(teacherId || "").trim();
    if (!tid) return false;
    const payload = {
      teacher_id: tid,
      teacher_name: teacherName || "Teacher",
      is_kibar: Boolean(isKibar),
      venue_lat: settings?.venue_lat,
      venue_lng: settings?.venue_lng,
      radius: settings?.radius,
      venue_name: settings?.venue_name,
      start_time: settings?.start_time,
      end_time: settings?.end_time,
      active_days: settings?.active_days,
    };
    b.saveTeacherAttendanceContext(JSON.stringify(payload));
    return true;
  } catch (_) {
    return false;
  }
}

/**
 * Ask Android for background ("Allow all the time") location.
 * Android 10 shows a system dialog; Android 11+ opens app settings —
 * the native side toasts guidance. Resolves via 'mauze-bg-location-result'.
 */
export function requestZeroOpenBackgroundPermission() {
  try {
    const b = bridge();
    if (b && typeof b.requestBackgroundLocationPermission === "function") {
      b.requestBackgroundLocationPermission();
      return true;
    }
  } catch (_) {}
  return false;
}

export function stopZeroOpenAttendance() {
  try {
    const b = bridge();
    if (b && typeof b.stopAttendanceAutoMark === "function") {
      b.stopAttendanceAutoMark();
      return true;
    }
  } catch (_) {}
  return false;
}

export function notifyNativeAttendanceMarked(dateKey) {
  try {
    const b = bridge();
    if (b && typeof b.onAttendanceMarked === "function") {
      b.onAttendanceMarked(dateKey);
      return true;
    }
  } catch (_) {}
  return false;
}

