import { useState, useEffect, useMemo } from "react";
import { supabase, getSectionScope } from "./supabaseClient";
import {
  CheckCircle2,
  XCircle,
  Clock,
  AlertCircle,
  Calendar,
  User,
  Search,
  RefreshCw,
  MessageSquare,
  Users,
  Check,
  X,
  Sparkles,
  Phone,
  CalendarDays,
  CheckCheck,
  Tag
} from "lucide-react";

/**
 * Normalizes phone numbers for WhatsApp bot dispatch.
 * Automatically adds the default 91 country code for 10-digit Indian numbers,
 * removes leading zeroes, and preserves international country codes (e.g. +965, +92).
 */
export const normalizePhoneNumber = (phone) => {
  if (!phone) return "";
  let cleaned = String(phone).replace(/[^\d+]/g, "").replace(/^\+/, "");
  if (cleaned.length === 10) {
    cleaned = "91" + cleaned;
  } else if (cleaned.length === 11 && cleaned.startsWith("0")) {
    cleaned = "91" + cleaned.substring(1);
  } else if (cleaned.startsWith("00")) {
    cleaned = cleaned.substring(2);
  }
  return cleaned;
};

/**
 * Fast direct WhatsApp dispatch via the Mauze Tahfeez WhatsApp Bot engine.
 * Connects directly to the active Baileys socket on port 2785 with fallbacks.
 */
export async function sendDirectWhatsAppMessage(rawPhone, messageText) {
  const phone = normalizePhoneNumber(rawPhone);
  if (!phone || phone.length < 10) {
    return { success: false, error: "Invalid phone number" };
  }

  const endpoints = [
    "http://localhost:2785/api/send-message",
    "http://127.0.0.1:2785/api/send-message",
    "/api/whatsapp-bot?action=send-message",
    "https://mouze-tahfeez-atfal.vercel.app/api/whatsapp-bot?action=send-message"
  ];

  for (const url of endpoints) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, message: messageText }),
        signal: AbortSignal.timeout(3500)
      });
      if (res.ok) {
        const json = await res.json().catch(() => ({}));
        return { success: true, url, data: json };
      }
    } catch (_) { }
  }
  return { success: false, simulated: true };
}

/**
 * Dispatches a formatted WhatsApp notification to a teacher regarding their leave status update.
 * Adheres strictly to the template format with no leading blank space at the top.
 */
export async function dispatchTeacherLeaveWhatsApp({
  phone,
  teacherName,
  status, // "approved" | "rejected" | "subject_to_approve"
  fromDate,
  toDate,
  days,
  category,
  reason,
  adminComment,
  badalSummary
}) {
  if (!phone) return false;

  let header = "";
  let statusBadge = "";
  let statusExplanation = "";

  if (status === "approved") {
    header = "Mauze Tahfeez – Leave Application Approved ✅";
    statusBadge = "✅ Approved";
    statusExplanation = "Your leave application has been *APPROVED* by the administration.";
  } else if (status === "rejected") {
    header = "Mauze Tahfeez – Leave Application Update ❌";
    statusBadge = "❌ Rejected";
    statusExplanation = "Regarding your leave request: The administration has *REJECTED* this application.";
  } else {
    header = "Mauze Tahfeez – Leave Application Update 📋";
    statusBadge = "📋 Subject to Approval";
    statusExplanation = "Your leave request has been marked *SUBJECT TO APPROVAL* ⏳.";
  }

  const lines = [
    header,
    `Afdal us salam *${teacherName || "Teacher"}*,`,
    statusExplanation,
    "📋 *Leave Details:*",
    `• Duration: *${fromDate}* → *${toDate}* (${days} day${days > 1 ? "s" : ""})`,
  ];

  if (category) lines.push(`• Category: ${category}`);
  if (badalSummary) lines.push(`• Substitute (Badal): ${badalSummary}`);
  lines.push(`• Status: *${statusBadge}*`);
  if (adminComment) lines.push(`• Admin Remark: ${adminComment}`);

  const fullMessage = lines.join("\n");
  const result = await sendDirectWhatsAppMessage(phone, fullMessage);
  return result.success;
}

/**
 * Multichannel broadcast helper for in-app notifications and FCM push.
 */
const broadcastNotification = async (
  title,
  body,
  targetRole = "all",
  targetUser = null,
  redirectPage = "Inbox",
  skipInbox = false,
  fileUrl = null
) => {
  const dbPayload = {
    title,
    body,
    target_role: targetRole,
    target_user: targetUser,
    redirect_page: redirectPage,
    file_url: fileUrl
  };

  let createdInboxId = null;
  if (!skipInbox) {
    const notificationsTable =
      getSectionScope() === "kibar"
        ? "kibar_system_notifications"
        : "system_notifications";
    const { data: insertedRows } = await supabase
      .from(notificationsTable)
      .insert([dbPayload])
      .select();
    if (insertedRows && insertedRows[0]?.id) {
      createdInboxId = String(insertedRows[0].id);
    }
  }

  // Send FCM notification via Cloud Function
  try {
    await supabase.functions.invoke("fcm-notification", {
      body: {
        title,
        body,
        targetRole: targetRole === "user" ? null : targetRole,
        targetUser: targetUser,
        section: getSectionScope() === "kibar" ? "kibar" : "atfal",
        data: {
          inbox_item_id: createdInboxId || "",
          id: createdInboxId || "",
          notification_id: createdInboxId || "",
          redirectPage,
          fileUrl: fileUrl || "",
          timestamp: new Date().toISOString()
        }
      }
    });
  } catch (_) { }
};

// In-memory cache for fast instant rendering without flashing
const cachedTeacherLeaves = { kibar: null, atfal: null };

export default function TeacherLeaveApprovalPanel({
  students = [],
  teacherProfiles = [],
  onShowAction,
  loadPortalData,
  portalRole,
  user
}) {
  const sectionKibar = getSectionScope() === "kibar";
  const TEACHER_LEAVES_TABLE = sectionKibar ? "kibar_teacher_leaves" : "teacher_leaves";
  const TEACHER_LEAVE_BADALS_TABLE = sectionKibar ? "kibar_teacher_leave_badals" : "teacher_leave_badals";
  const CHILD_PROFILES_TABLE = sectionKibar ? "kibar_child_profiles" : "child_profiles";
  const BADAL_ASSIGNMENTS_TABLE = sectionKibar ? "kibar_badal_assignments" : "badal_assignments";
  const TEACHER_PROFILES_TABLE = sectionKibar ? "kibar_teacher_profiles" : "teacher_profiles";

  const initialLeaves = (sectionKibar ? cachedTeacherLeaves.kibar : cachedTeacherLeaves.atfal) || [];
  const [tlLeaves, setTlLeaves] = useState(initialLeaves);
  const [tlLoading, setTlLoading] = useState(initialLeaves.length === 0);
  const [tlFilter, setTlFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [tlBadalModal, setTlBadalModal] = useState(null);
  const [tlAssignments, setTlAssignments] = useState({});
  const [tlSubmittingId, setTlSubmittingId] = useState(null);
  const [tlCardComments, setTlCardComments] = useState({});

  const fetchTlLeaves = (silent = false) => {
    if (!silent && tlLeaves.length === 0) {
      setTlLoading(true);
    }
    supabase
      .from(TEACHER_LEAVES_TABLE)
      .select("*")
      .then(({ data, error }) => {
        if (!error && data) {
          const rows = [...data];
          rows.sort(
            (a, b) =>
              new Date(b.created_at || b.createdAt || b.from_date || 0) -
              new Date(a.created_at || a.createdAt || a.from_date || 0)
          );
          if (sectionKibar) cachedTeacherLeaves.kibar = rows;
          else cachedTeacherLeaves.atfal = rows;
          setTlLeaves(rows);
        }
        setTlLoading(false);
      });
  };

  useEffect(() => {
    fetchTlLeaves(initialLeaves.length > 0);
  }, [sectionKibar]);

  // Find teacher profile & contact info helper
  const findTeacherInfo = (lv) => {
    const list = teacherProfiles || [];
    const direct = list.find(
      (t) =>
        String(t.user_id) === String(lv.teacher_id) ||
        String(t.id) === String(lv.teacher_id) ||
        (lv.teacher_email && String(t.email || "").toLowerCase() === String(lv.teacher_email).toLowerCase()) ||
        (lv.teacher_name &&
          String(t.full_name || t.name || "").trim().toLowerCase() === String(lv.teacher_name).trim().toLowerCase())
    );

    const name = lv.teacher_name || direct?.full_name || direct?.name || lv.teacher_id || "Teacher";
    const phone =
      lv.whatsapp_number ||
      lv.phone ||
      lv.whatsapp ||
      direct?.whatsapp_number ||
      direct?.phone ||
      "";

    return { profile: direct, name, phone };
  };

  // Find all students for a teacher across different field mappings
  const findTeacherStudents = (lv, teacherProfile) => {
    const teacherIds = new Set(
      [
        String(lv.teacher_id || ""),
        String(teacherProfile?.user_id || ""),
        String(teacherProfile?.id || "")
      ].filter(Boolean)
    );

    const teacherNames = new Set(
      [
        String(lv.teacher_name || "").trim().toLowerCase(),
        String(teacherProfile?.full_name || "").trim().toLowerCase(),
        String(teacherProfile?.name || "").trim().toLowerCase()
      ].filter(Boolean)
    );

    return (students || []).filter((s) => {
      if (s.muhaffiz_id && teacherIds.has(String(s.muhaffiz_id))) return true;
      if (s.teacher_id && teacherIds.has(String(s.teacher_id))) return true;
      if (s.user_id && teacherIds.has(String(s.user_id))) return true;
      if (s.muhaffiz_name && teacherNames.has(String(s.muhaffiz_name).trim().toLowerCase())) return true;
      if (s.teacherName && teacherNames.has(String(s.teacherName).trim().toLowerCase())) return true;
      return false;
    });
  };

  // Resolve teacher phone number async from database if not present in memory
  const resolveTeacherPhone = async (lv, knownPhone) => {
    if (knownPhone) return knownPhone;
    if (!lv.teacher_id) return "";
    try {
      const { data } = await supabase
        .from(TEACHER_PROFILES_TABLE)
        .select("whatsapp_number, phone")
        .or(`user_id.eq.${lv.teacher_id},id.eq.${lv.teacher_id}`)
        .limit(1);
      if (data && data[0]) {
        return data[0].whatsapp_number || data[0].phone || "";
      }
    } catch (_) { }
    return "";
  };

  /**
   * DIRECT APPROVAL EXECUTION
   * Updates database, sends instant WhatsApp bot notification, and dispatches FCM.
   */
  const executeDirectApproval = async (lv, comment) => {
    setTlSubmittingId(lv.id);
    const { name: teacherName, phone: initialPhone, profile } = findTeacherInfo(lv);
    const finalPhone = await resolveTeacherPhone(lv, initialPhone);

    const fromD = new Date(lv.from_date);
    const toD = new Date(lv.to_date);
    const days = Math.max(1, Math.floor((toD - fromD) / 86400000) + 1);

    try {
      const { error } = await supabase
        .from(TEACHER_LEAVES_TABLE)
        .update({
          status: "approved",
          admin_comment: comment,
          updated_at: new Date().toISOString()
        })
        .eq("id", lv.id);

      if (error) {
        if (onShowAction) onShowAction("error", `Failed to approve leave: ${error.message}`);
        setTlSubmittingId(null);
        return;
      }

      // 1. Dispatch Instant WhatsApp Notification
      let waSent = false;
      if (finalPhone) {
        waSent = await dispatchTeacherLeaveWhatsApp({
          phone: finalPhone,
          teacherName,
          status: "approved",
          fromDate: lv.from_date,
          toDate: lv.to_date,
          days,
          category: lv.category,
          reason: lv.reason,
          adminComment: comment
        });
      }

      // 2. Broadcast in-app & FCM notification (role-targeted to teacher)
      broadcastNotification(
        "Leave Approved",
        `Your leave application (${lv.from_date} → ${lv.to_date}) has been approved. Admin remark: ${comment}`,
        getSectionScope() === "kibar" ? "kibar-teacher" : "teacher",
        String(lv.teacher_id),
        "Apply Leave"
      );

      // 3. Update local state immediately
      setTlLeaves((prev) =>
        prev.map((item) =>
          item.id === lv.id
            ? { ...item, status: "approved", admin_comment: comment }
            : item
        )
      );

      if (loadPortalData) loadPortalData(portalRole, user, null, { silent: true });

      const notifMsg = waSent
        ? `Leave approved! WhatsApp notification sent to ${teacherName}.`
        : `Leave approved successfully for ${teacherName}!`;
      if (onShowAction) onShowAction("success", notifMsg);
    } catch (err) {
      if (onShowAction) onShowAction("error", `Error: ${err.message}`);
    } finally {
      setTlSubmittingId(null);
      setTlBadalModal(null);
    }
  };

  /**
   * Action handler: APPROVE
   * If teacher has assigned students, presents the substitution modal with option to assign or approve directly.
   * If teacher has no assigned students, directly approves immediately without blocking.
   */
  const handleTlApprove = async (lv) => {
    const rawComment = tlCardComments[lv.id];
    const comment = rawComment && rawComment.trim() ? rawComment.trim() : "Approved by Administration";

    const { profile } = findTeacherInfo(lv);
    const myStudents = findTeacherStudents(lv, profile);

    if (myStudents.length === 0) {
      // Direct approval: no student substitution needed
      await executeDirectApproval(lv, comment);
    } else {
      // Teacher has assigned students: offer substitution modal
      const initialAssign = {};
      myStudents.forEach((s) => {
        initialAssign[String(s.student_id)] = "";
      });
      setTlAssignments(initialAssign);
      setTlBadalModal({ leave: lv, students: myStudents, comment });
    }
  };

  /**
   * Action handler: CONFIRM BADAL ASSIGNMENTS
   */
  const handleTlConfirmBadal = async () => {
    const modal = tlBadalModal;
    if (!modal) return;
    setTlSubmittingId(modal.leave.id);

    const lv = modal.leave;
    const comment = modal.comment || "Approved with substitute teacher assignment";
    const myStudents = modal.students;
    const assigned = myStudents.filter((s) => tlAssignments[String(s.student_id)]);

    const fromD = new Date(lv.from_date);
    const toD = new Date(lv.to_date);
    const days = Math.max(1, Math.floor((toD - fromD) / 86400000) + 1);

    try {
      // 1. Update leave record
      await supabase
        .from(TEACHER_LEAVES_TABLE)
        .update({
          status: "approved",
          admin_comment: comment,
          updated_at: new Date().toISOString()
        })
        .eq("id", lv.id);

      // 2. Assign badal substitutions
      const badalSummaryParts = [];
      for (const s of assigned) {
        const badalId = tlAssignments[String(s.student_id)];
        const sid = String(s.student_id);
        const sidNum = Number(s.student_id);
        const sidVal = isNaN(sidNum) ? sid : sidNum;
        const badalTeacher = teacherProfiles.find(
          (p) => String(p.user_id) === String(badalId) || String(p.id) === String(badalId)
        );
        const studentName = s.name || s.full_name || `Student #${sid}`;
        const badalTeacherName = badalTeacher?.full_name || badalTeacher?.name || badalId;

        badalSummaryParts.push(`${studentName} → ${badalTeacherName}`);

        await supabase
          .from(CHILD_PROFILES_TABLE)
          .update({ badal_teacher_id: badalId })
          .eq("student_id", sidVal);

        await supabase.from(TEACHER_LEAVE_BADALS_TABLE).insert({
          leave_id: lv.id,
          student_id: sidVal,
          student_name: studentName,
          original_teacher_id: String(lv.teacher_id),
          badal_teacher_id: badalId,
          badal_teacher_name: badalTeacherName,
          from_date: lv.from_date,
          to_date: lv.to_date,
          active: true
        });

        await supabase.from(BADAL_ASSIGNMENTS_TABLE).upsert(
          {
            student_id: sidVal,
            teacher_id: badalId,
            original_teacher_id: String(lv.teacher_id),
            status: "active"
          },
          { onConflict: "student_id" }
        );

        // Notify the badal substitute teacher
        try {
          await supabase.functions.invoke("fcm-notification", {
            body: {
              title: "New Substitute Assignment",
              body: `You have been assigned as substitute teacher for ${studentName} during ${lv.teacher_name || "teacher"}'s leave (${lv.from_date} → ${lv.to_date}).`,
              targetUser: badalId,
              data: { type: "badal_assignment_leave", studentName }
            }
          });
        } catch (_) { }
      }

      const { name: teacherName, phone: initialPhone } = findTeacherInfo(lv);
      const finalPhone = await resolveTeacherPhone(lv, initialPhone);

      // 3. Dispatch Instant WhatsApp Notification with substitute details
      let waSent = false;
      if (finalPhone) {
        waSent = await dispatchTeacherLeaveWhatsApp({
          phone: finalPhone,
          teacherName,
          status: "approved",
          fromDate: lv.from_date,
          toDate: lv.to_date,
          days,
          category: lv.category,
          reason: lv.reason,
          adminComment: comment,
          badalSummary: badalSummaryParts.length > 0 ? badalSummaryParts.join(", ") : undefined
        });
      }

      // 4. In-app & FCM notification (role-targeted to teacher)
      broadcastNotification(
        "Leave Approved",
        `Your leave application (${lv.from_date} → ${lv.to_date}) has been approved with ${assigned.length} substitute assignment(s).`,
        getSectionScope() === "kibar" ? "kibar-teacher" : "teacher",
        String(lv.teacher_id),
        "Apply Leave"
      );

      // 5. Update local state
      setTlLeaves((prev) =>
        prev.map((item) =>
          item.id === lv.id
            ? { ...item, status: "approved", admin_comment: comment }
            : item
        )
      );

      if (loadPortalData) loadPortalData(portalRole, user, null, { silent: true });

      const notifMsg = waSent
        ? `Leave approved & ${assigned.length} substitute(s) assigned! WhatsApp notification sent.`
        : `Leave approved! ${assigned.length} substitute teacher(s) assigned.`;
      if (onShowAction) onShowAction("success", notifMsg);
    } catch (err) {
      if (onShowAction) onShowAction("error", `Error: ${err.message}`);
    } finally {
      setTlBadalModal(null);
      setTlAssignments({});
      setTlSubmittingId(null);
    }
  };

  /**
   * Action handler: REJECT
   */
  const handleTlReject = async (lv) => {
    setTlSubmittingId(lv.id);
    const rawComment = tlCardComments[lv.id];
    const comment = rawComment && rawComment.trim() ? rawComment.trim() : "Leave request rejected by Administration";

    const { name: teacherName, phone: initialPhone } = findTeacherInfo(lv);
    const finalPhone = await resolveTeacherPhone(lv, initialPhone);

    const fromD = new Date(lv.from_date);
    const toD = new Date(lv.to_date);
    const days = Math.max(1, Math.floor((toD - fromD) / 86400000) + 1);

    try {
      const { error } = await supabase
        .from(TEACHER_LEAVES_TABLE)
        .update({
          status: "rejected",
          admin_comment: comment,
          updated_at: new Date().toISOString()
        })
        .eq("id", lv.id);

      if (error) {
        if (onShowAction) onShowAction("error", `Failed to reject leave: ${error.message}`);
        setTlSubmittingId(null);
        return;
      }

      // Instant WhatsApp notification
      let waSent = false;
      if (finalPhone) {
        waSent = await dispatchTeacherLeaveWhatsApp({
          phone: finalPhone,
          teacherName,
          status: "rejected",
          fromDate: lv.from_date,
          toDate: lv.to_date,
          days,
          category: lv.category,
          reason: lv.reason,
          adminComment: comment
        });
      }

      // Multichannel in-app & FCM notification (role-targeted to teacher)
      broadcastNotification(
        "Leave Application Update",
        `Your leave application (${lv.from_date} → ${lv.to_date}) has been rejected. Remark: ${comment}`,
        getSectionScope() === "kibar" ? "kibar-teacher" : "teacher",
        String(lv.teacher_id),
        "Apply Leave"
      );

      // Local state update
      setTlLeaves((prev) =>
        prev.map((item) =>
          item.id === lv.id
            ? { ...item, status: "rejected", admin_comment: comment }
            : item
        )
      );

      if (loadPortalData) loadPortalData(portalRole, user, null, { silent: true });

      const notifMsg = waSent
        ? `Leave rejected. WhatsApp notification sent to ${teacherName}.`
        : `Leave application rejected for ${teacherName}.`;
      if (onShowAction) onShowAction("success", notifMsg);
    } catch (err) {
      if (onShowAction) onShowAction("error", `Error: ${err.message}`);
    } finally {
      setTlSubmittingId(null);
    }
  };

  /**
   * Action handler: SUBJECT TO APPROVE
   */
  const handleTlSubjectToApprove = async (lv) => {
    setTlSubmittingId(lv.id);
    const rawComment = tlCardComments[lv.id];
    const comment = rawComment && rawComment.trim() ? rawComment.trim() : "Leave marked subject to approval";

    const { name: teacherName, phone: initialPhone } = findTeacherInfo(lv);
    const finalPhone = await resolveTeacherPhone(lv, initialPhone);

    const fromD = new Date(lv.from_date);
    const toD = new Date(lv.to_date);
    const days = Math.max(1, Math.floor((toD - fromD) / 86400000) + 1);

    try {
      const { error } = await supabase
        .from(TEACHER_LEAVES_TABLE)
        .update({
          status: "subject_to_approve",
          admin_comment: comment,
          updated_at: new Date().toISOString()
        })
        .eq("id", lv.id);

      if (error) {
        if (onShowAction) onShowAction("error", `Failed to update status: ${error.message}`);
        setTlSubmittingId(null);
        return;
      }

      // Instant WhatsApp notification
      let waSent = false;
      if (finalPhone) {
        waSent = await dispatchTeacherLeaveWhatsApp({
          phone: finalPhone,
          teacherName,
          status: "subject_to_approve",
          fromDate: lv.from_date,
          toDate: lv.to_date,
          days,
          category: lv.category,
          reason: lv.reason,
          adminComment: comment
        });
      }

      // Multichannel in-app & FCM notification (role-targeted to teacher)
      broadcastNotification(
        "Leave Subject To Approve",
        `Your leave application (${lv.from_date} → ${lv.to_date}) has been marked subject to approval. Remark: ${comment}`,
        getSectionScope() === "kibar" ? "kibar-teacher" : "teacher",
        String(lv.teacher_id),
        "Apply Leave"
      );

      // Local state update
      setTlLeaves((prev) =>
        prev.map((item) =>
          item.id === lv.id
            ? { ...item, status: "subject_to_approve", admin_comment: comment }
            : item
        )
      );

      if (loadPortalData) loadPortalData(portalRole, user, null, { silent: true });

      const notifMsg = waSent
        ? `Marked as Subject to Approve! WhatsApp notification sent to ${teacherName}.`
        : `Leave application marked as Subject to Approve for ${teacherName}.`;
      if (onShowAction) onShowAction("success", notifMsg);
    } catch (err) {
      if (onShowAction) onShowAction("error", `Error: ${err.message}`);
    } finally {
      setTlSubmittingId(null);
    }
  };

  // Status counts for badge tabs
  const counts = useMemo(() => {
    const res = { all: tlLeaves.length, pending: 0, subject_to_approve: 0, approved: 0, rejected: 0 };
    tlLeaves.forEach((l) => {
      if (l.status === "pending") res.pending++;
      else if (l.status === "subject_to_approve") res.subject_to_approve++;
      else if (l.status === "approved") res.approved++;
      else if (l.status === "rejected") res.rejected++;
    });
    return res;
  }, [tlLeaves]);

  // Filtered & searched leaves
  const displayedLeaves = useMemo(() => {
    return tlLeaves.filter((l) => {
      if (tlFilter !== "all" && l.status !== tlFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const teacherMatch = String(l.teacher_name || l.teacher_id || "").toLowerCase().includes(q);
        const reasonMatch = String(l.reason || "").toLowerCase().includes(q);
        const catMatch = String(l.category || "").toLowerCase().includes(q);
        const eventMatch = String(l.event_name || "").toLowerCase().includes(q);
        return teacherMatch || reasonMatch || catMatch || eventMatch;
      }
      return true;
    });
  }, [tlLeaves, tlFilter, searchQuery]);

  const teacherProfilesList = useMemo(() => {
    return [...(teacherProfiles || [])].sort((a, b) =>
      String(a.full_name || a.name || "")
        .trim()
        .localeCompare(String(b.full_name || b.name || "").trim(), undefined, { sensitivity: "base" })
    );
  }, [teacherProfiles]);

  const getStatusBadge = (status) => {
    switch (status) {
      case "approved":
        return (
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "5px",
              padding: "4px 12px",
              borderRadius: "20px",
              fontSize: "0.76rem",
              fontWeight: 700,
              background: "linear-gradient(135deg, #e8f5e9, #c8e6c9)",
              color: "#1b5e20",
              border: "1px solid #a5d6a7"
            }}
          >
            <CheckCircle2 size={13} /> Approved
          </span>
        );
      case "rejected":
        return (
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "5px",
              padding: "4px 12px",
              borderRadius: "20px",
              fontSize: "0.76rem",
              fontWeight: 700,
              background: "linear-gradient(135deg, #ffebee, #ffcdd2)",
              color: "#b71c1c",
              border: "1px solid #ef9a9a"
            }}
          >
            <XCircle size={13} /> Rejected
          </span>
        );
      case "subject_to_approve":
        return (
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "5px",
              padding: "4px 12px",
              borderRadius: "20px",
              fontSize: "0.76rem",
              fontWeight: 700,
              background: "linear-gradient(135deg, #e3f2fd, #bbdefb)",
              color: "#0d47a1",
              border: "1px solid #90caf9"
            }}
          >
            <Clock size={13} /> Subject To Approve
          </span>
        );
      default:
        return (
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "5px",
              padding: "4px 12px",
              borderRadius: "20px",
              fontSize: "0.76rem",
              fontWeight: 700,
              background: "linear-gradient(135deg, #fff8e1, #ffecb3)",
              color: "#e65100",
              border: "1px solid #ffe082"
            }}
          >
            <Clock size={13} /> Pending Review
          </span>
        );
    }
  };

  const getInitials = (name) => {
    if (!name) return "T";
    const parts = String(name).trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return parts[0].slice(0, 2).toUpperCase();
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      {/* Top Header Card with Stats & Filtering */}
      <div
        style={{
          background: "linear-gradient(135deg, rgba(255,255,255,0.95), rgba(253,250,245,0.98))",
          borderRadius: "16px",
          padding: "18px 22px",
          border: "1px solid rgba(212, 175, 55, 0.25)",
          boxShadow: "0 4px 20px rgba(44, 24, 16, 0.05)",
          backdropFilter: "blur(10px)"
        }}
      >
        {/* Controls Row: Search + Refresh */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "14px",
            flexWrap: "wrap",
            marginBottom: "16px"
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              background: "#fff",
              border: "1px solid #e0d5c1",
              borderRadius: "12px",
              padding: "8px 14px",
              flex: "1",
              minWidth: "240px",
              maxWidth: "450px",
              boxShadow: "inset 0 1px 3px rgba(0,0,0,0.03)"
            }}
          >
            <Search size={16} style={{ color: "#a08d72" }} />
            <input
              type="text"
              placeholder="Search by teacher name, reason, category..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                border: "none",
                outline: "none",
                width: "100%",
                fontSize: "0.86rem",
                color: "var(--deep-brown, #2c1810)",
                background: "transparent"
              }}
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                style={{
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  color: "#999",
                  padding: 0
                }}
              >
                <X size={15} />
              </button>
            )}
          </div>

          <button
            onClick={() => fetchTlLeaves()}
            disabled={tlLoading}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              padding: "8px 16px",
              borderRadius: "10px",
              border: "1px solid #d4af37",
              background: "#fffdf7",
              color: "#8a6d1d",
              fontWeight: 700,
              fontSize: "0.82rem",
              cursor: "pointer",
              transition: "all 0.2s ease"
            }}
          >
            <RefreshCw size={14} className={tlLoading ? "rotating" : ""} />
            Refresh
          </button>
        </div>

        {/* Filter Pills with Badge Counters */}
        <div
          style={{
            display: "flex",
            gap: "10px",
            overflowX: "auto",
            paddingBottom: "4px",
            scrollbarWidth: "none"
          }}
        >
          {[
            { id: "all", label: "All Leaves", count: counts.all },
            { id: "pending", label: "Pending", count: counts.pending, highlight: true },
            { id: "subject_to_approve", label: "Subject to Approve", count: counts.subject_to_approve },
            { id: "approved", label: "Approved", count: counts.approved },
            { id: "rejected", label: "Rejected", count: counts.rejected }
          ].map((tab) => {
            const isActive = tlFilter === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setTlFilter(tab.id)}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "8px 16px",
                  borderRadius: "24px",
                  border: isActive ? "2px solid #b8860b" : "1px solid #e2d7c5",
                  background: isActive
                    ? "linear-gradient(135deg, #d4af37 0%, #b8860b 100%)"
                    : "#ffffff",
                  color: isActive ? "#ffffff" : "#5d4037",
                  fontWeight: 700,
                  fontSize: "0.82rem",
                  cursor: "pointer",
                  transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
                  boxShadow: isActive ? "0 4px 12px rgba(184, 134, 11, 0.25)" : "none",
                  whiteSpace: "nowrap"
                }}
              >
                <span>{tab.label}</span>
                <span
                  style={{
                    padding: "2px 7px",
                    borderRadius: "12px",
                    fontSize: "0.72rem",
                    fontWeight: 800,
                    background: isActive ? "rgba(255,255,255,0.25)" : "#f0eae1",
                    color: isActive ? "#ffffff" : "#6d4c41"
                  }}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Leaves List */}
      {tlLoading ? (
        <div
          style={{
            textAlign: "center",
            padding: "60px 20px",
            background: "#fff",
            borderRadius: "16px",
            border: "1px dashed #d4af37"
          }}
        >
          <RefreshCw size={32} className="rotating" style={{ color: "#d4af37", marginBottom: "12px" }} />
          <div style={{ color: "#8a6d1d", fontWeight: 600, fontSize: "0.95rem" }}>
            Loading teacher leave applications...
          </div>
        </div>
      ) : displayedLeaves.length === 0 ? (
        <div
          style={{
            textAlign: "center",
            padding: "60px 20px",
            background: "#fff",
            borderRadius: "16px",
            border: "1px solid #ede7db",
            boxShadow: "0 2px 10px rgba(0,0,0,0.02)"
          }}
        >
          <CalendarDays size={42} style={{ color: "#d1c2a5", marginBottom: "12px" }} />
          <div style={{ fontSize: "1.05rem", fontWeight: 700, color: "var(--deep-brown, #2c1810)" }}>
            No leave applications found
          </div>
          <div style={{ fontSize: "0.85rem", color: "#8d7b68", marginTop: "6px" }}>
            {searchQuery
              ? `No records match "${searchQuery}". Try a different keyword.`
              : tlFilter === "all"
                ? "No teacher leaves have been submitted yet."
                : `There are currently no leaves with status "${tlFilter.replace(/_/g, " ")}".`}
          </div>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          {displayedLeaves.map((lv) => {
            const { name: teacherName, phone: teacherPhone } = findTeacherInfo(lv);
            const fromD = new Date(lv.from_date);
            const toD = new Date(lv.to_date);
            const days = Math.max(1, Math.floor((toD - fromD) / 86400000) + 1);
            const isSubmitting = tlSubmittingId === lv.id;
            const isActionable = lv.status === "pending" || lv.status === "subject_to_approve";

            return (
              <div
                key={lv.id}
                style={{
                  background: "#ffffff",
                  borderRadius: "16px",
                  border: isActionable ? "1.5px solid #dfc79b" : "1px solid #e8e0d4",
                  padding: "20px",
                  boxShadow: isActionable
                    ? "0 4px 18px rgba(212, 175, 55, 0.1)"
                    : "0 2px 8px rgba(0,0,0,0.03)",
                  position: "relative",
                  transition: "all 0.2s ease"
                }}
              >
                {/* Header: Teacher Avatar + Name + Badges */}
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    gap: "14px",
                    flexWrap: "wrap",
                    marginBottom: "14px",
                    borderBottom: "1px solid #f3ece1",
                    paddingBottom: "14px"
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "12px", minWidth: "220px" }}>
                    <div
                      style={{
                        width: "44px",
                        height: "44px",
                        borderRadius: "12px",
                        background: "linear-gradient(135deg, #f5ebd7 0%, #ecd8b5 100%)",
                        color: "#8a6d1d",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontWeight: 800,
                        fontSize: "1rem",
                        boxShadow: "0 2px 6px rgba(184, 134, 11, 0.15)",
                        border: "1px solid #dfcfb2"
                      }}
                    >
                      {getInitials(teacherName)}
                    </div>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                        <span
                          style={{
                            fontWeight: 800,
                            color: "var(--deep-brown, #2c1810)",
                            fontSize: "1.05rem",
                            letterSpacing: "-0.2px"
                          }}
                        >
                          {teacherName}
                        </span>
                        <span
                          style={{
                            fontSize: "0.7rem",
                            fontWeight: 700,
                            padding: "2px 8px",
                            borderRadius: "10px",
                            background: "#f4ede2",
                            color: "#795548"
                          }}
                        >
                          Teacher
                        </span>
                      </div>
                      {teacherPhone && (
                        <div
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "5px",
                            fontSize: "0.78rem",
                            color: "#2e7d32",
                            fontWeight: 600,
                            marginTop: "3px"
                          }}
                        >
                          <Phone size={12} />
                          <span>+{normalizePhoneNumber(teacherPhone)}</span>
                          <span
                            style={{
                              fontSize: "0.68rem",
                              background: "#e8f5e9",
                              color: "#2e7d32",
                              padding: "1px 6px",
                              borderRadius: "6px"
                            }}
                          >
                            WhatsApp Bot Ready
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    {getStatusBadge(lv.status)}
                  </div>
                </div>

                {/* Details Grid: Dates, Duration, Category, Reason */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                    gap: "12px",
                    background: "#fdfbf7",
                    borderRadius: "12px",
                    padding: "14px 16px",
                    border: "1px solid #f0e6d6",
                    marginBottom: "16px"
                  }}
                >
                  <div>
                    <div style={{ fontSize: "0.75rem", color: "#8d7b68", fontWeight: 600, textTransform: "uppercase" }}>
                      Leave Period
                    </div>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "6px",
                        fontWeight: 700,
                        color: "var(--deep-brown, #2c1810)",
                        fontSize: "0.92rem",
                        marginTop: "4px"
                      }}
                    >
                      <Calendar size={15} style={{ color: "#d4af37" }} />
                      <span>{lv.from_date}</span>
                      <span style={{ color: "#999" }}>→</span>
                      <span>{lv.to_date}</span>
                      <span
                        style={{
                          marginLeft: "4px",
                          fontSize: "0.75rem",
                          fontWeight: 800,
                          background: "#f7eedd",
                          color: "#8a6d1d",
                          padding: "2px 8px",
                          borderRadius: "10px",
                          border: "1px solid #e4d1b3"
                        }}
                      >
                        {days} day{days > 1 ? "s" : ""}
                      </span>
                    </div>
                  </div>

                  {lv.category && (
                    <div>
                      <div style={{ fontSize: "0.75rem", color: "#8d7b68", fontWeight: 600, textTransform: "uppercase" }}>
                        Category
                      </div>
                      <div
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "5px",
                          fontWeight: 700,
                          color: "#8a6d1d",
                          fontSize: "0.85rem",
                          marginTop: "4px"
                        }}
                      >
                        <Tag size={13} />
                        <span>{lv.category}</span>
                      </div>
                    </div>
                  )}

                  {lv.event_name && (
                    <div>
                      <div style={{ fontSize: "0.75rem", color: "#8d7b68", fontWeight: 600, textTransform: "uppercase" }}>
                        Special Event
                      </div>
                      <div
                        style={{
                          fontWeight: 700,
                          color: "#2e7d32",
                          fontSize: "0.85rem",
                          marginTop: "4px"
                        }}
                      >
                        🕌 {lv.event_name}
                      </div>
                    </div>
                  )}
                </div>

                {/* Reason description */}
                {lv.reason && (
                  <div
                    style={{
                      background: "#faf7f2",
                      borderLeft: "3px solid #d4af37",
                      padding: "10px 14px",
                      borderRadius: "0 8px 8px 0",
                      marginBottom: "14px",
                      fontSize: "0.86rem",
                      color: "#4a3c31",
                      fontStyle: "italic"
                    }}
                  >
                    "{lv.reason}"
                  </div>
                )}

                {/* Existing Admin Comment / Note */}
                {lv.admin_comment && (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                      fontSize: "0.8rem",
                      color: "#6d4c41",
                      background: "#f5eee6",
                      padding: "6px 12px",
                      borderRadius: "8px",
                      marginBottom: "14px",
                      fontWeight: 600
                    }}
                  >
                    <MessageSquare size={13} style={{ color: "#8a6d1d" }} />
                    <span>Admin Remark: {lv.admin_comment}</span>
                  </div>
                )}

                {/* Action Area: Inline Comment + 3 Action Buttons */}
                {isActionable ? (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "12px",
                      flexWrap: "wrap",
                      paddingTop: "12px",
                      borderTop: "1px dashed #e8decb"
                    }}
                  >
                    {/* Per-card comment input */}
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        flex: "1",
                        minWidth: "200px",
                        background: "#fcfaf7",
                        border: "1px solid #d9cdbd",
                        borderRadius: "8px",
                        padding: "6px 12px"
                      }}
                    >
                      <MessageSquare size={14} style={{ color: "#a89782" }} />
                      <input
                        type="text"
                        placeholder="Admin remark (optional)..."
                        value={tlCardComments[lv.id] || ""}
                        onChange={(e) =>
                          setTlCardComments((prev) => ({ ...prev, [lv.id]: e.target.value }))
                        }
                        disabled={isSubmitting}
                        style={{
                          border: "none",
                          outline: "none",
                          width: "100%",
                          fontSize: "0.82rem",
                          background: "transparent",
                          color: "var(--deep-brown, #2c1810)"
                        }}
                      />
                    </div>

                    {/* Action Buttons: Subject to Approve, Approve, Reject */}
                    <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                      <button
                        onClick={() => handleTlSubjectToApprove(lv)}
                        disabled={isSubmitting}
                        title="Mark as Subject to Approval and notify teacher via WhatsApp"
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "6px",
                          padding: "8px 14px",
                          borderRadius: "8px",
                          border: "1px solid #b8860b",
                          background: "#fffaf0",
                          color: "#8a6d1d",
                          fontWeight: 700,
                          fontSize: "0.8rem",
                          cursor: isSubmitting ? "not-allowed" : "pointer",
                          transition: "all 0.15s ease"
                        }}
                      >
                        <Clock size={13} />
                        <span>Subject To Approve</span>
                      </button>

                      <button
                        onClick={() => handleTlApprove(lv)}
                        disabled={isSubmitting}
                        title="Approve leave, assign substitute badal if needed, and notify teacher via WhatsApp"
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "6px",
                          padding: "8px 18px",
                          borderRadius: "8px",
                          border: "none",
                          background: "linear-gradient(135deg, #d4af37 0%, #b8860b 100%)",
                          color: "#ffffff",
                          fontWeight: 700,
                          fontSize: "0.8rem",
                          cursor: isSubmitting ? "not-allowed" : "pointer",
                          boxShadow: "0 2px 8px rgba(184, 134, 11, 0.25)",
                          transition: "all 0.15s ease"
                        }}
                      >
                        {isSubmitting ? (
                          <RefreshCw size={13} className="rotating" />
                        ) : (
                          <Check size={14} strokeWidth={2.5} />
                        )}
                        <span>Approve</span>
                      </button>

                      <button
                        onClick={() => handleTlReject(lv)}
                        disabled={isSubmitting}
                        title="Reject leave and notify teacher via WhatsApp"
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "6px",
                          padding: "8px 14px",
                          borderRadius: "8px",
                          border: "1px solid #ef9a9a",
                          background: "#fff5f5",
                          color: "#c62828",
                          fontWeight: 700,
                          fontSize: "0.8rem",
                          cursor: isSubmitting ? "not-allowed" : "pointer",
                          transition: "all 0.15s ease"
                        }}
                      >
                        <X size={13} strokeWidth={2.5} />
                        <span>Reject</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      paddingTop: "10px",
                      borderTop: "1px solid #f3ece1",
                      fontSize: "0.78rem",
                      color: "#8d7b68"
                    }}
                  >
                    <span>
                      Decision recorded:{" "}
                      <strong style={{ color: lv.status === "approved" ? "#2e7d32" : "#c62828" }}>
                        {lv.status.toUpperCase()}
                      </strong>
                    </span>
                    <button
                      onClick={() => handleTlSubjectToApprove(lv)}
                      style={{
                        background: "transparent",
                        border: "none",
                        color: "#8a6d1d",
                        fontSize: "0.75rem",
                        cursor: "pointer",
                        textDecoration: "underline",
                        fontWeight: 600
                      }}
                    >
                      Re-evaluate
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Badal Substitution Modal */}
      {tlBadalModal && (
        <div
          className="celebration-overlay"
          onClick={() => setTlBadalModal(null)}
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(30, 20, 15, 0.65)",
            backdropFilter: "blur(6px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
            padding: "16px"
          }}
        >
          <div
            className="celebration-modal"
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "#ffffff",
              borderRadius: "18px",
              padding: "24px 26px",
              maxWidth: "540px",
              width: "100%",
              maxHeight: "90vh",
              overflowY: "auto",
              boxShadow: "0 20px 40px rgba(0,0,0,0.2)",
              border: "1.5px solid #dfc79b"
            }}
          >
            {/* Modal Header */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "14px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <div
                  style={{
                    width: "36px",
                    height: "36px",
                    borderRadius: "10px",
                    background: "#fdf5e6",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "#b8860b"
                  }}
                >
                  <Users size={20} />
                </div>
                <div>
                  <h3
                    style={{
                      margin: 0,
                      color: "var(--deep-brown, #2c1810)",
                      fontSize: "1.15rem",
                      fontWeight: 800
                    }}
                  >
                    Assign Substitute (Badal) Teachers
                  </h3>
                  <div style={{ fontSize: "0.82rem", color: "#8a6d1d", fontWeight: 600, marginTop: "2px" }}>
                    {tlBadalModal.leave.teacher_name}'s Leave: {tlBadalModal.leave.from_date} → {tlBadalModal.leave.to_date}
                  </div>
                </div>
              </div>
              <button
                onClick={() => setTlBadalModal(null)}
                style={{
                  background: "#f5efe6",
                  border: "none",
                  borderRadius: "50%",
                  width: "28px",
                  height: "28px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                  color: "#6d4c41"
                }}
              >
                <X size={16} />
              </button>
            </div>

            <p style={{ fontSize: "0.84rem", color: "#6d5b4b", lineHeight: "1.45", marginBottom: "18px" }}>
              This teacher has <strong>{tlBadalModal.students.length} assigned child(ren)</strong>. You can choose substitute teachers for each child, or click <strong>Approve Without Substitute</strong> if badal is not required.
            </p>

            {/* Students List for Badal */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "10px",
                marginBottom: "22px",
                maxHeight: "320px",
                overflowY: "auto",
                paddingRight: "4px"
              }}
            >
              {tlBadalModal.students.map((s) => (
                <div
                  key={s.student_id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "12px",
                    padding: "10px 14px",
                    borderRadius: "10px",
                    background: "#fbf8f2",
                    border: "1px solid #ebdcc5",
                    flexWrap: "wrap"
                  }}
                >
                  <div style={{ flex: "1", minWidth: "140px" }}>
                    <div style={{ fontWeight: 700, color: "var(--deep-brown, #2c1810)", fontSize: "0.88rem" }}>
                      {s.name || s.full_name}
                    </div>
                    {s.its_id && (
                      <div style={{ fontSize: "0.72rem", color: "#8d7b68" }}>ITS: {s.its_id}</div>
                    )}
                  </div>

                  <select
                    value={tlAssignments[String(s.student_id)] || ""}
                    onChange={(e) =>
                      setTlAssignments((prev) => ({
                        ...prev,
                        [String(s.student_id)]: e.target.value
                      }))
                    }
                    style={{
                      flex: "1.2",
                      minWidth: "160px",
                      padding: "8px 12px",
                      borderRadius: "8px",
                      border: "1px solid #c9b493",
                      background: "#ffffff",
                      fontSize: "0.82rem",
                      color: "var(--deep-brown, #2c1810)",
                      fontWeight: 600,
                      outline: "none"
                    }}
                  >
                    <option value="">Select substitute teacher (optional)...</option>
                    {teacherProfilesList
                      .filter(
                        (p) =>
                          String(p.user_id) !== String(tlBadalModal.leave.teacher_id) &&
                          String(p.id) !== String(tlBadalModal.leave.teacher_id)
                      )
                      .map((p) => (
                        <option key={p.user_id || p.id} value={p.user_id || p.id}>
                          {p.full_name || p.name}
                        </option>
                      ))}
                  </select>
                </div>
              ))}
            </div>

            {/* Modal Actions */}
            <div
              style={{
                display: "flex",
                gap: "10px",
                justifyContent: "flex-end",
                alignItems: "center",
                flexWrap: "wrap",
                borderTop: "1px solid #f0e6d6",
                paddingTop: "16px"
              }}
            >
              <button
                onClick={() => setTlBadalModal(null)}
                style={{
                  padding: "9px 16px",
                  borderRadius: "8px",
                  border: "1px solid #d4c9b8",
                  background: "#ffffff",
                  color: "#6d5b4b",
                  fontWeight: 600,
                  fontSize: "0.82rem",
                  cursor: "pointer"
                }}
              >
                Cancel
              </button>

              <button
                onClick={() =>
                  executeDirectApproval(
                    tlBadalModal.leave,
                    tlBadalModal.comment || "Approved without substitute badal"
                  )
                }
                disabled={tlSubmittingId === tlBadalModal.leave.id}
                title="Approve directly without assigning badal substitute teachers"
                style={{
                  padding: "9px 16px",
                  borderRadius: "8px",
                  border: "1px solid #b8860b",
                  background: "#fffaf0",
                  color: "#8a6d1d",
                  fontWeight: 700,
                  fontSize: "0.82rem",
                  cursor: "pointer"
                }}
              >
                Approve Without Substitute
              </button>

              <button
                onClick={handleTlConfirmBadal}
                disabled={tlSubmittingId === tlBadalModal.leave.id}
                style={{
                  padding: "9px 20px",
                  borderRadius: "8px",
                  border: "none",
                  background: "linear-gradient(135deg, #d4af37 0%, #b8860b 100%)",
                  color: "#ffffff",
                  fontWeight: 700,
                  fontSize: "0.82rem",
                  cursor: "pointer",
                  boxShadow: "0 2px 10px rgba(184, 134, 11, 0.3)"
                }}
              >
                {tlSubmittingId === tlBadalModal.leave.id ? (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                    <RefreshCw size={13} className="rotating" /> Assigning...
                  </span>
                ) : (
                  "Confirm & Assign Badal"
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
