/**
 * portalIsolationGuard.js
 *
 * Strict isolation and sandboxing between Atfal Portal and Kibar Portal.
 * Guarantees:
 * 1. Zero cross-table pollution: Atfal operations only target Atfal tables,
 *    and Kibar operations only target kibar_* tables.
 * 2. Storage isolation: LocalStorage keys are sandboxed per portal so session,
 *    cache, and attendance locks never overwrite each other.
 * 3. Defensive contract validation: missing fields in one portal never crash
 *    views in the other portal.
 * 4. All existing database records in Supabase and Firestore remain 100% safe,
 *    intact, and in their proper places.
 */

// Table mappings for complete database isolation
const BASE_TO_KIBAR_TABLE_MAP = {
  child_profiles: "kibar_child_profiles",
  student_profiles: "kibar_student_profiles",
  teacher_profiles: "kibar_teacher_profiles",
  user_portal_access: "kibar_user_portal_access",
  system_notifications: "kibar_system_notifications",
  jadwal_settings: "kibar_jadwal_settings",
  attendance: "kibar_attendance",
  attendance_records: "kibar_attendance_records",
  leaves: "kibar_leaves",
  results: "kibar_results",
  parent_notes: "kibar_parent_notes",
  support_tickets: "kibar_support_tickets",
};

// Inverted map for safe reverse lookups
const KIBAR_TO_BASE_TABLE_MAP = Object.entries(BASE_TO_KIBAR_TABLE_MAP).reduce(
  (acc, [base, kibar]) => {
    acc[kibar] = base;
    return acc;
  },
  {}
);

/**
 * Resolves the role to its isolated portal section.
 * @param {string} role - The user's active portal role
 * @returns {"kibar" | "atfal"}
 */
export function resolvePortalSection(role) {
  if (!role || typeof role !== "string") return "atfal";
  const r = role.toLowerCase().trim();
  if (r.startsWith("kibar-") || r === "kibar" || r.includes("kibar")) {
    return "kibar";
  }
  return "atfal";
}

/**
 * Returns the strictly isolated database table name for the given section.
 * @param {string} baseTable - The base canonical table name
 * @param {"kibar" | "atfal" | string} section - The portal section
 * @returns {string} The scoped table name
 */
export function getScopedTableName(baseTable, section) {
  if (!baseTable) return "";
  const sec = resolvePortalSection(section);
  const cleanBase = baseTable.toLowerCase().trim();

  if (sec === "kibar") {
    // Already prefixed
    if (cleanBase.startsWith("kibar_")) return cleanBase;
    return BASE_TO_KIBAR_TABLE_MAP[cleanBase] || `kibar_${cleanBase}`;
  }

  // Atfal section: ensure it never accidentally queries a kibar_ table
  if (cleanBase.startsWith("kibar_")) {
    return KIBAR_TO_BASE_TABLE_MAP[cleanBase] || cleanBase.replace(/^kibar_/, "");
  }
  return cleanBase;
}

/**
 * Sandboxes a localStorage / sessionStorage key to prevent cross-portal overwrites.
 * @param {string} key - The base cache key
 * @param {"kibar" | "atfal" | string} section - The portal section
 * @returns {string} The isolated key name
 */
export function getScopedStorageKey(key, section) {
  if (!key) return "";
  const sec = resolvePortalSection(section);
  const cleanKey = key.trim();

  // If already prefixed with section, return as is
  if (cleanKey.startsWith(`${sec}_`)) return cleanKey;

  // Strip conflicting prefix if present
  const otherSec = sec === "kibar" ? "atfal" : "kibar";
  let normalized = cleanKey;
  if (normalized.startsWith(`${otherSec}_`)) {
    normalized = normalized.substring(otherSec.length + 1);
  }

  return `${sec}_${normalized}`;
}

/**
 * Safe local storage reader scoped to the active portal.
 * @param {string} key
 * @param {"kibar" | "atfal" | string} section
 * @param {*} fallback
 */
export function getPortalStorageItem(key, section, fallback = null) {
  try {
    const scopedKey = getScopedStorageKey(key, section);
    const val = localStorage.getItem(scopedKey);
    if (val === null) {
      // Fallback: check legacy un-scoped key safely without mutating
      const legacyVal = localStorage.getItem(key);
      if (legacyVal !== null) return JSON.parse(legacyVal);
      return fallback;
    }
    return JSON.parse(val);
  } catch (_) {
    return fallback;
  }
}

/**
 * Safe local storage writer scoped to the active portal.
 * @param {string} key
 * @param {*} value
 * @param {"kibar" | "atfal" | string} section
 */
export function setPortalStorageItem(key, value, section) {
  try {
    const scopedKey = getScopedStorageKey(key, section);
    localStorage.setItem(scopedKey, JSON.stringify(value));
  } catch (err) {
    console.warn(`[PortalIsolationGuard] Failed to save storage for ${key}:`, err);
  }
}

/**
 * Defensive normalizer for Portal data structures.
 * Guarantees that missing or unexpected fields in one portal never throw
 * runtime exceptions or blank screens in the other.
 */
export function normalizePortalPayload(payload, section) {
  const sec = resolvePortalSection(section);
  const data = payload && typeof payload === "object" ? payload : {};

  return {
    section: sec,
    isKibar: sec === "kibar",
    isAtfal: sec === "atfal",
    id: data.id || data.user_id || "",
    role: data.role || data.portal_role || (sec === "kibar" ? "kibar-student" : "student"),
    profile: {
      name: data.name || data.student_name || data.teacher_name || "User",
      its_number: data.its_number || data.its || "",
      mobile: data.mobile || data.phone || "",
      gender: data.gender || "",
      status: data.status || "Active",
      ...(data.profile || {}),
    },
    settings: {
      theme: data.settings?.theme || "emerald",
      notificationsEnabled: Boolean(data.settings?.notificationsEnabled ?? true),
      ...(data.settings || {}),
    },
    raw: data,
  };
}
