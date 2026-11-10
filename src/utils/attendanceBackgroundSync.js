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
  return false;
}

export function hasZeroOpenBackgroundPermission() {
  return false;
}

export function isZeroOpenServiceRunning() {
  return false;
}

export function syncZeroOpenAttendance() {
  return false;
}

export function requestZeroOpenBackgroundPermission() {
  return false;
}

export function stopZeroOpenAttendance() {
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

