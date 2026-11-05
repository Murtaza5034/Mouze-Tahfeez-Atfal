import { supabase } from "../supabaseClient";
import { getSectionScope } from "../firebase/db";

/**
 * Premium Logging & Telemetry Service for Parents Portal
 * Tracks:
 * - Logins & sessions
 * - Navigation & page visits
 * - Result card viewing & status (live, hidden, marks loaded, missing data)
 * - Database health & data fetch integrity for parents
 * - Application errors, bugs, render crashes & unhandled rejections
 *
 * Designed to be 100% resilient, non-blocking, asynchronous and fail-safe.
 */

// Device & Browser Telemetry Detector
export function getClientDeviceTelemetry() {
  if (typeof window === "undefined" || !window.navigator) {
    return {
      browser: "Unknown",
      os: "Unknown",
      device_type: "Unknown",
      screen_resolution: "Unknown",
      user_agent: "",
      online: true,
    };
  }

  const ua = window.navigator.userAgent || "";
  let browser = "Browser";
  if (/Edg\//i.test(ua)) browser = "Microsoft Edge";
  else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) browser = "Google Chrome";
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = "Apple Safari";
  else if (/Firefox\//i.test(ua)) browser = "Mozilla Firefox";
  else if (/SamsungBrowser\//i.test(ua)) browser = "Samsung Internet";
  else if (/Opera|OPR\//i.test(ua)) browser = "Opera";

  let os = "OS";
  if (/iPhone|iPad|iPod/i.test(ua)) os = "iOS";
  else if (/Android/i.test(ua)) os = "Android";
  else if (/Windows NT/i.test(ua)) os = "Windows";
  else if (/Macintosh|Mac OS X/i.test(ua)) os = "macOS";
  else if (/Linux/i.test(ua)) os = "Linux";

  let device_type = "desktop";
  const isTouch = "ontouchstart" in window || navigator.maxTouchPoints > 0;
  const width = window.innerWidth || window.screen?.width || 0;
  if (/Mobile|Android.*Mobile|iPhone|iPod/i.test(ua) || (isTouch && width < 768)) {
    device_type = "mobile";
  } else if (/iPad|Android(?!.*Mobile)|Tablet/i.test(ua) || (isTouch && width >= 768 && width <= 1024)) {
    device_type = "tablet";
  }

  const screen_resolution = `${window.screen?.width || window.innerWidth || 0}x${window.screen?.height || window.innerHeight || 0}`;

  return {
    browser,
    os,
    device_type,
    screen_resolution,
    online: typeof navigator.onLine === "boolean" ? navigator.onLine : true,
    connection_type: navigator.connection?.effectiveType || "standard",
    user_agent: ua.slice(0, 300),
  };
}

// In-memory throttling map to prevent duplicate burst logs (e.g. rapid page clicks)
const throttleMap = new Map();
function isThrottled(key, cooldownMs = 8000) {
  const now = Date.now();
  const last = throttleMap.get(key) || 0;
  if (now - last < cooldownMs) return true;
  throttleMap.set(key, now);
  return false;
}

// Helper: Broadcast log entry locally to any listening components/tabs
function broadcastLocalLog(logEntry) {
  if (typeof window === "undefined" || !logEntry) return;

  // 1. Same-window custom event (immediate 0ms delivery to ParentPortalLogsPage)
  try {
    window.dispatchEvent(
      new CustomEvent("parent_portal_log_event", { detail: logEntry })
    );
  } catch (_) {}

  // 2. Cross-tab BroadcastChannel
  try {
    if (typeof BroadcastChannel !== "undefined") {
      const bc = new BroadcastChannel("parent_portal_logs_channel");
      bc.postMessage(logEntry);
      setTimeout(() => {
        try {
          bc.close();
        } catch (_) {}
      }, 500);
    }
  } catch (_) {}

  // 3. LocalStorage persistence (keeps last 150 items)
  try {
    const raw = window.localStorage.getItem("parent_portal_cached_logs");
    let list = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list)) list = [];
    list = [logEntry, ...list.filter((x) => x && x.id !== logEntry.id)].slice(
      0,
      150
    );
    window.localStorage.setItem(
      "parent_portal_cached_logs",
      JSON.stringify(list)
    );
  } catch (_) {}
}

// Helper: Post log entry to /api/parent-logs endpoint
async function sendLogToApi(logEntry) {
  if (typeof window === "undefined" || !window.fetch || !logEntry) return;

  const endpoints = ["/api/parent-logs"];
  if (window.location && window.location.origin) {
    const orig = window.location.origin;
    if (
      !orig.includes("localhost") &&
      !orig.startsWith("capacitor://") &&
      !orig.startsWith("file://")
    ) {
      endpoints.unshift(`${orig}/api/parent-logs`);
    }
  }
  // Fallback production Vercel URL
  endpoints.push("https://mouze-tahfeez-atfal.vercel.app/api/parent-logs");

  for (const ep of endpoints) {
    try {
      const res = await fetch(ep, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(logEntry),
        signal: AbortSignal.timeout ? AbortSignal.timeout(4000) : undefined,
      });
      if (res && res.ok) {
        return true;
      }
    } catch (_) {}
  }
  return false;
}

/**
 * Core write method to send log to Firestore `parent_portal_logs` and /api/parent-logs
 */
export async function recordParentPortalLog(rawLog = {}) {
  try {
    const timestamp = new Date().toISOString();
    const section = rawLog.section || getSectionScope() || "atfal";
    const device = rawLog.device_info || getClientDeviceTelemetry();

    const logEntry = {
      id: rawLog.id || `log_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
      timestamp,
      created_at: timestamp,
      section,
      log_type: rawLog.log_type || "PAGE_VIEW", // LOGIN, PAGE_VIEW, RESULT_CARD, DATA_HEALTH, CHILD_SWITCH, ERROR, ACTION
      category: rawLog.category || "General",
      status: rawLog.status || "success", // 'success' | 'warning' | 'error'
      
      // User / Parent identity
      user_id: rawLog.user_id || "",
      parent_email: rawLog.parent_email || "",
      parent_name: rawLog.parent_name || "",
      
      // Student identity
      student_id: rawLog.student_id ? String(rawLog.student_id) : "",
      student_name: rawLog.student_name || "",
      student_arabic_name: rawLog.student_arabic_name || "",
      its_number: rawLog.its_number ? String(rawLog.its_number) : "",
      group_name: rawLog.group_name || "",
      teacher_name: rawLog.teacher_name || "",

      // Action & Navigation context
      page: rawLog.page || "Home",
      action: rawLog.action || "Activity",
      message: rawLog.message || "",
      duration_seconds: typeof rawLog.duration_seconds === "number" ? rawLog.duration_seconds : null,

      // Telemetry
      device_info: device,

      // Data health payload (optional)
      data_health: rawLog.data_health || null,

      // Error / Bug payload (optional)
      error_details: rawLog.error_details || null,
    };

    // 1. Instant 0ms local broadcast (same window + cross-tab + localStorage)
    broadcastLocalLog(logEntry);

    // 2. Dispatch non-blocking API post to /api/parent-logs (persists to Firestore & disk with admin credentials)
    sendLogToApi(logEntry).catch(() => {});

    return logEntry;
  } catch (err) {
    console.warn("[ParentPortalLogger] Internal logging error:", err);
    return null;
  }
}

/**
 * Helper to log parent login event
 */
export function logParentLogin({
  user,
  portalRole,
  activeChild,
  children = [],
}) {
  const student = activeChild || (children && children[0]) || {};
  const throttleKey = `login_${user?.email || user?.id}_${student.student_id || ""}`;
  if (isThrottled(throttleKey, 4000)) return;

  const studentName = student.name || student.full_name || "Unknown Child";
  const studentId = student.student_id || student.id || "";
  const its = student.its || student.its_number || "";

  return recordParentPortalLog({
    log_type: "LOGIN",
    category: "Authentication",
    status: "success",
    user_id: user?.id || "",
    parent_email: user?.email || "",
    parent_name: user?.user_metadata?.full_name || user?.email?.split("@")[0] || "",
    student_id: studentId,
    student_name: studentName,
    student_arabic_name: student.arabic_name || "",
    its_number: its,
    group_name: student.groupName || student.group_name || "",
    teacher_name: student.teacherName || student.teacher || "",
    page: "Home",
    action: "Parent Logged In",
    message: `Parent successfully signed in to portal for student ${studentName}${children.length > 1 ? ` (${children.length} registered children)` : ""}.`,
    data_health: {
      children_count: Array.isArray(children) ? children.length : 1,
      portal_role: portalRole || "parents",
      has_student_profile: Boolean(studentId),
    },
  });
}

/**
 * Helper to log page navigation
 */
export function logParentPageView({
  user,
  activeChild,
  pageName,
  durationSeconds = null,
}) {
  if (!pageName) return;
  const student = activeChild || {};
  const studentId = student.student_id || student.id || "";
  const throttleKey = `page_${studentId}_${pageName}`;
  if (isThrottled(throttleKey, 3000)) return;

  return recordParentPortalLog({
    log_type: "PAGE_VIEW",
    category: "Navigation",
    status: "success",
    user_id: user?.id || "",
    parent_email: user?.email || "",
    parent_name: user?.user_metadata?.full_name || "",
    student_id: studentId,
    student_name: student.name || student.full_name || "",
    student_arabic_name: student.arabic_name || "",
    its_number: student.its || student.its_number || "",
    group_name: student.groupName || student.group_name || "",
    teacher_name: student.teacherName || student.teacher || "",
    page: pageName,
    action: `Navigated to ${pageName}`,
    message: `Parent viewed ${pageName} page${durationSeconds ? ` (spent ${durationSeconds}s)` : ""}.`,
    duration_seconds: durationSeconds,
  });
}

/**
 * Helper to log Result Card inspection & health status
 * Tracks whether the weekly report loaded properly or encountered problems
 */
export function logParentResultCard({
  user,
  student = {},
  weeklyResult = null,
  reportSettings = {},
  isLive = true,
  error = null,
}) {
  const studentId = student.student_id || student.id || "";
  const throttleKey = `result_card_${studentId}`;
  if (isThrottled(throttleKey, 12000)) return;

  const hasResult = Boolean(weeklyResult && (weeklyResult.week_date || weeklyResult.id));
  const studentName = student.name || student.full_name || "Child";

  let status = "success";
  let message = `Parent viewed weekly result card for ${studentName}.`;
  let resultStatus = "live";

  if (error) {
    status = "error";
    message = `Error encountered while loading result card for ${studentName}: ${error.message || String(error)}`;
    resultStatus = "error";
  } else if (!isLive) {
    status = "warning";
    message = `Result card is currently hidden / unpublished by admin schedule.`;
    resultStatus = "hidden";
  } else if (!hasResult) {
    status = "warning";
    message = `No active weekly result found in database for ${studentName}. Empty card state displayed.`;
    resultStatus = "empty";
  } else {
    message = `Result card successfully rendered with live marks for week ${weeklyResult.week_date || "Current"}.`;
  }

  return recordParentPortalLog({
    log_type: "RESULT_CARD",
    category: "Progress Card",
    status,
    user_id: user?.id || "",
    parent_email: user?.email || "",
    parent_name: user?.user_metadata?.full_name || "",
    student_id: studentId,
    student_name: studentName,
    student_arabic_name: student.arabic_name || "",
    its_number: student.its || student.its_number || "",
    group_name: student.groupName || student.group_name || "",
    teacher_name: student.teacherName || student.teacher || "",
    page: "Child Summary",
    action: hasResult ? "Viewed Weekly Result Card" : "Checked Results (No Data)",
    message,
    data_health: {
      has_result_data: hasResult,
      result_status: resultStatus,
      week_date: weeklyResult?.week_date || null,
      marks_summary: weeklyResult
        ? {
            juz: weeklyResult.current_juz || weeklyResult.juz,
            marks: weeklyResult.total_marks || weeklyResult.marks,
            grade: weeklyResult.grade || weeklyResult.final_grade,
            attendance: weeklyResult.attendance_status || weeklyResult.attendance,
          }
        : null,
      reports_live: reportSettings?.reports_live !== false,
    },
    error_details: error
      ? {
          error_message: error.message || String(error),
          stack_trace: error.stack || "",
          component_name: "WeeklyResultCard",
        }
      : null,
  });
}

/**
 * Helper to log database data fetch health for parents
 */
export function logParentDataHealth({
  user,
  student = {},
  dataType = "General",
  status = "success",
  itemsCount = 0,
  details = "",
  error = null,
}) {
  const studentId = student.student_id || student.id || "";
  const throttleKey = `health_${studentId}_${dataType}`;
  if (isThrottled(throttleKey, 20000)) return;

  return recordParentPortalLog({
    log_type: "DATA_HEALTH",
    category: "Database Sync",
    status,
    user_id: user?.id || "",
    parent_email: user?.email || "",
    parent_name: user?.user_metadata?.full_name || "",
    student_id: studentId,
    student_name: student.name || student.full_name || "",
    student_arabic_name: student.arabic_name || "",
    its_number: student.its || student.its_number || "",
    group_name: student.groupName || student.group_name || "",
    teacher_name: student.teacherName || student.teacher || "",
    page: "Database",
    action: `Data Sync: ${dataType}`,
    message: details || `Data for ${dataType} synced with ${itemsCount} records loaded.`,
    data_health: {
      data_type: dataType,
      items_count: itemsCount,
      healthy: status === "success",
    },
    error_details: error
      ? {
          error_message: error.message || String(error),
          stack_trace: error.stack || "",
          component_name: `DataFetch_${dataType}`,
        }
      : null,
  });
}

/**
 * Helper to log child switch event (when a parent has multiple children)
 */
export function logParentChildSwitch({
  user,
  fromChild = {},
  toChild = {},
}) {
  const studentName = toChild.name || toChild.full_name || "Child";
  const studentId = toChild.student_id || toChild.id || "";

  return recordParentPortalLog({
    log_type: "CHILD_SWITCH",
    category: "Profile Switch",
    status: "success",
    user_id: user?.id || "",
    parent_email: user?.email || "",
    parent_name: user?.user_metadata?.full_name || "",
    student_id: studentId,
    student_name: studentName,
    student_arabic_name: toChild.arabic_name || "",
    its_number: toChild.its || toChild.its_number || "",
    group_name: toChild.groupName || toChild.group_name || "",
    teacher_name: toChild.teacherName || toChild.teacher || "",
    page: "Child Summary",
    action: `Switched Child Profile to ${studentName}`,
    message: `Parent switched active student view from "${fromChild?.name || fromChild?.full_name || "previous"}" to "${studentName}".`,
  });
}

/**
 * Helper to log any error / bug encountered in Parents Portal
 */
export function logParentError({
  user,
  student = {},
  page = "Portal",
  action = "Error Detected",
  error,
  componentStack = "",
  extra = {},
}) {
  const errMessage = error?.message || (typeof error === "string" ? error : "An unexpected error occurred");
  const throttleKey = `err_${page}_${errMessage.slice(0, 40)}`;
  if (isThrottled(throttleKey, 10000)) return;

  const studentName = student.name || student.full_name || "";
  const studentId = student.student_id || student.id || "";

  return recordParentPortalLog({
    log_type: "ERROR",
    category: "Bug / Crash",
    status: "error",
    user_id: user?.id || "",
    parent_email: user?.email || "",
    parent_name: user?.user_metadata?.full_name || "",
    student_id: studentId,
    student_name: studentName,
    student_arabic_name: student.arabic_name || "",
    its_number: student.its || student.its_number || "",
    group_name: student.groupName || student.group_name || "",
    teacher_name: student.teacherName || student.teacher || "",
    page: page || "Portal",
    action,
    message: `[BUG DETECTED] On page "${page}": ${errMessage}`,
    error_details: {
      error_message: errMessage,
      stack_trace: error?.stack || componentStack || "",
      component_stack: componentStack || "",
      ...extra,
    },
  });
}

/**
 * Attaches global error catchers scoped to parent portal sessions
 * Automatically reports any unhandled promise or runtime script error to admin logs!
 */
export function attachParentPortalGlobalErrorCatchers(getContext) {
  if (typeof window === "undefined") return () => {};

  const handleGlobalError = (event) => {
    try {
      const ctx = typeof getContext === "function" ? getContext() : {};
      logParentError({
        user: ctx.user,
        student: ctx.student,
        page: ctx.activePage || "Global Window",
        action: "Window Script Error",
        error: event.error || { message: event.message || "Unknown Window Error" },
        componentStack: `at ${event.filename || ""}:${event.lineno || ""}:${event.colno || ""}`,
      });
    } catch (_) {}
  };

  const handleRejection = (event) => {
    try {
      const ctx = typeof getContext === "function" ? getContext() : {};
      const reason = event.reason || {};
      logParentError({
        user: ctx.user,
        student: ctx.student,
        page: ctx.activePage || "Global Promise",
        action: "Unhandled Promise Rejection",
        error: reason instanceof Error ? reason : { message: String(reason || "Unhandled Promise") },
        componentStack: reason?.stack || "",
      });
    } catch (_) {}
  };

  window.addEventListener("error", handleGlobalError);
  window.addEventListener("unhandledrejection", handleRejection);

  return () => {
    window.removeEventListener("error", handleGlobalError);
    window.removeEventListener("unhandledrejection", handleRejection);
  };
}
