import React, { useState, useEffect } from "react";
import {
  Smartphone,
  CheckCircle2,
  MapPin,
  Users,
  PlusCircle,
  HelpCircle,
  Sparkles,
  Zap,
  Info,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";
import {
  requestPinSelfAttendanceWidget,
  requestPinStudentAttendanceWidget,
  isWidgetBridgeAvailable,
  syncDataToNativeWidgets,
} from "../utils/widgetSync";
import "./TeacherHomeScreenWidgetsCard.css";

export default function TeacherHomeScreenWidgetsCard({
  onShowAction,
  overviewStudents = [],
  studentAttendance = {},
  currentDate = "",
  selectedGroup = "",
  teacherIdentity = "",
  user = null,
  isKibarTeacher = false,
}) {
  const [showHelp, setShowHelp] = useState(false);
  const [feedback, setFeedback] = useState(null); // { type: 'success' | 'info' | 'warning', text: string }
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState(() => {
    try {
      const raw = localStorage.getItem("mauze_last_widget_sync_time");
      return raw ? new Date(raw).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : null;
    } catch (_) {
      return null;
    }
  });

  const isNative = isWidgetBridgeAvailable();
  const todayKey = currentDate || new Date().toISOString().split("T")[0];

  // Build clean roster with all robust fallback fields
  const rosterForWidgets = (overviewStudents || []).map((s) => {
    const sid = String(s.student_id || s.id || "").trim().toLowerCase();
    const rawSid = String(s.student_id || s.id || "").trim();
    const st =
      studentAttendance[sid]?.[todayKey] ||
      studentAttendance[rawSid]?.[todayKey] ||
      (s.id && studentAttendance[String(s.id).toLowerCase()]?.[todayKey]) ||
      (s.id && studentAttendance[String(s.id)]?.[todayKey]) ||
      s.todayStatus ||
      s.status ||
      s.attendance_status ||
      "";
    const savedTime =
      (typeof window !== "undefined" &&
        (localStorage.getItem(`mauze_att_time_${s.student_id}_${todayKey}`) ||
         localStorage.getItem(`mauze_att_time_${sid}_${todayKey}`) ||
         localStorage.getItem(`mauze_att_time_${rawSid}_${todayKey}`))) || "";
    return {
      id: s.student_id || s.id,
      name: s.name || s.student_name || s.full_name || "Student",
      its: s.its || s.roll_no || s.its_number || "",
      group: selectedGroup || s.group || s.groupName || "",
      status: st,
      time: savedTime,
      photo_url: s.photo_url || s.avatar_url || s.photo || "",
    };
  });

  const totalStudents = rosterForWidgets.length;
  const markedStudents = rosterForWidgets.filter(
    (s) => s.status && ["present", "p", "absent", "a", "uzur", "u", "excused", "leave"].includes(String(s.status).toLowerCase())
  ).length;

  // Manual or automatic sync handler
  const handleSyncToWidget = (showNotification = true) => {
    setIsSyncing(true);
    const success = syncDataToNativeWidgets({
      teacher: {
        id: user?.id || teacherIdentity,
        name: teacherIdentity || user?.name || "Teacher",
        section: isKibarTeacher ? "kibar" : "atfal",
        its: user?.its || "",
      },
      groupName: selectedGroup || "Class Roster",
      students: rosterForWidgets,
    });

    const nowStr = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    setLastSyncTime(nowStr);

    setTimeout(() => {
      setIsSyncing(false);
    }, 600);

    if (showNotification) {
      if (success) {
        setFeedback({
          type: "success",
          title: "Widget Synced Successfully!",
          text: `Transferred ${totalStudents} students (${markedStudents} marked for today) to your Android widget. Look at your phone's home screen!`,
        });
        if (onShowAction) {
          onShowAction("success", `Widget Synced: ${totalStudents} students (${markedStudents} marked) sent to Android widget!`);
        }
      } else {
        setFeedback({
          type: "info",
          title: "Roster Saved & Queued",
          text: `${totalStudents} students prepared. They will automatically display on your Android home screen widget!`,
        });
        if (onShowAction) {
          onShowAction("info", `Roster cached (${totalStudents} students). Reflecting on Android widget.`);
        }
      }
    }
    return success;
  };

  // Automatically trigger sync when total or marked counts change
  useEffect(() => {
    if (totalStudents > 0) {
      handleSyncToWidget(false);
    }
  }, [totalStudents, markedStudents, todayKey]);

  const handlePinSelf = () => {
    if (!isNative) {
      const msg =
        "To enable Android Home Screen widgets, please install the updated Mauze Tahfeez app on your Android phone! Once installed, long-press your home screen -> Widgets -> Mauze Tahfeez.";
      setFeedback({
        type: "warning",
        title: "Home Screen Widgets Available on Android",
        text: msg,
      });
      setShowHelp(true);
      if (onShowAction) {
        onShowAction("info", msg);
      }
      return;
    }

    try {
      const sent = requestPinSelfAttendanceWidget();
      if (sent) {
        setFeedback({
          type: "success",
          title: "Widget Pin Requested!",
          text: "Look at your screen and tap 'Add' to place the Teacher Self Attendance widget, or drag it to your desired screen.",
        });
        if (onShowAction) {
          onShowAction("success", "Widget pin request sent! Confirm on your home screen to add.");
        }
      } else {
        setFeedback({
          type: "info",
          title: "Manual Placement Required by Your Phone Launcher",
          text: "Your phone's launcher does not support direct 1-tap pinning. Simply long-press any empty space on your phone's Home Screen -> tap 'Widgets' -> select 'Mauze Tahfeez'.",
        });
        setShowHelp(true);
        if (onShowAction) {
          onShowAction("info", "Long-press your home screen -> Widgets -> Mauze Tahfeez -> Teacher Attendance");
        }
      }
    } catch (e) {
      setShowHelp(true);
      setFeedback({
        type: "info",
        title: "How to Add to Home Screen",
        text: "Long-press any empty space on your Android Home Screen -> tap 'Widgets' -> select 'Mauze Tahfeez'.",
      });
    }
  };

  const handlePinStudent = () => {
    // 1. First guarantee latest students and attendance are synced to native storage
    handleSyncToWidget(false);

    if (!isNative) {
      const msg =
        "To enable Android Home Screen widgets, please install the updated Mauze Tahfeez app on your Android phone! Once installed, long-press your home screen -> Widgets -> Mauze Tahfeez.";
      setFeedback({
        type: "warning",
        title: "Home Screen Widgets Available on Android",
        text: msg,
      });
      setShowHelp(true);
      if (onShowAction) {
        onShowAction("info", msg);
      }
      return;
    }

    try {
      const sent = requestPinStudentAttendanceWidget();
      if (sent) {
        setFeedback({
          type: "success",
          title: "Widget Pin Requested!",
          text: "Look at your screen and tap 'Add' to place the Student Attendance widget, or drag it to your desired screen.",
        });
        if (onShowAction) {
          onShowAction("success", "Widget pin request sent! Confirm on your home screen to add.");
        }
      } else {
        setFeedback({
          type: "info",
          title: "Manual Placement Required by Your Phone Launcher",
          text: "Your phone's launcher does not support direct 1-tap pinning. Simply long-press any empty space on your phone's Home Screen -> tap 'Widgets' -> select 'Mauze Tahfeez'.",
        });
        setShowHelp(true);
        if (onShowAction) {
          onShowAction("info", "Long-press your home screen -> Widgets -> Mauze Tahfeez -> Student Attendance");
        }
      }
    } catch (e) {
      setShowHelp(true);
      setFeedback({
        type: "info",
        title: "How to Add to Home Screen",
        text: "Long-press any empty space on your Android Home Screen -> tap 'Widgets' -> select 'Mauze Tahfeez'.",
      });
    }
  };

  return (
    <div className="widgets-card-root">
      <div className="widgets-card-header">
        <div className="widgets-header-left">
          <div className="widgets-icon-badge">
            <Smartphone size={20} />
          </div>
          <div>
            <h3 className="widgets-header-title">
              Android Home Screen Widgets
              <span className="widgets-gold-tag">2 Options</span>
            </h3>
            <p className="widgets-header-sub">
              Mark student &amp; self attendance directly from your Android home screen
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowHelp((prev) => !prev)}
          className="widgets-instruction-text"
          style={{ background: "none", border: "none", cursor: "pointer", color: "#d4af37", display: "flex", alignItems: "center", gap: "4px" }}
          title="How to add manually"
        >
          <HelpCircle size={18} />
          <span style={{ fontSize: "11px", fontWeight: 600 }}>Help</span>
        </button>
      </div>

      <div className="widgets-card-body">
        {/* Sync Status Banner */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "10px",
            background: "rgba(197, 160, 89, 0.1)",
            border: "1px solid rgba(197, 160, 89, 0.35)",
            borderRadius: "10px",
            padding: "10px 14px",
            marginBottom: "16px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div
              style={{
                width: "8px",
                height: "8px",
                borderRadius: "50%",
                background: totalStudents > 0 ? "#10b981" : "#f59e0b",
                boxShadow: totalStudents > 0 ? "0 0 8px #10b981" : "none",
              }}
            />
            <div>
              <div style={{ fontSize: "13px", fontWeight: 700, color: "#f8fafc" }}>
                {totalStudents > 0
                  ? `${totalStudents} Students Ready • ${markedStudents}/${totalStudents} Marked Today`
                  : "Loading Students Roster..."}
              </div>
              <div style={{ fontSize: "11px", color: "#94a3b8" }}>
                {lastSyncTime ? `Last synced to Android widget at ${lastSyncTime}` : "Tap Sync to push latest attendance to your widget"}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleSyncToWidget(true)}
            disabled={isSyncing || totalStudents === 0}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              background: "linear-gradient(135deg, #c5a059, #9b7829)",
              border: "none",
              borderRadius: "8px",
              padding: "7px 14px",
              color: "#0b1120",
              fontSize: "12px",
              fontWeight: 700,
              cursor: totalStudents === 0 ? "not-allowed" : "pointer",
              opacity: totalStudents === 0 ? 0.6 : 1,
              boxShadow: "0 2px 8px rgba(197, 160, 89, 0.3)",
              transition: "all 0.2s ease",
            }}
          >
            <RefreshCw size={13} className={isSyncing ? "widgets-spinning" : ""} />
            <span>{isSyncing ? "Syncing..." : "Sync Widget Now"}</span>
          </button>
        </div>

        {/* Feedback Alert */}
        {feedback && (
          <div
            className={`widgets-feedback-banner ${feedback.type}`}
            style={{
              padding: "12px 14px",
              borderRadius: "10px",
              marginBottom: "16px",
              display: "flex",
              alignItems: "flex-start",
              gap: "10px",
              background:
                feedback.type === "success"
                  ? "rgba(16, 185, 129, 0.15)"
                  : feedback.type === "warning"
                  ? "rgba(245, 158, 11, 0.15)"
                  : "rgba(59, 130, 246, 0.15)",
              border: `1px solid ${
                feedback.type === "success"
                  ? "#10b981"
                  : feedback.type === "warning"
                  ? "#f59e0b"
                  : "#3b82f6"
              }`,
            }}
          >
            {feedback.type === "success" && (
              <CheckCircle2 size={18} color="#10b981" style={{ flexShrink: 0, marginTop: "2px" }} />
            )}
            {feedback.type === "warning" && (
              <AlertTriangle size={18} color="#f59e0b" style={{ flexShrink: 0, marginTop: "2px" }} />
            )}
            {feedback.type === "info" && (
              <Info size={18} color="#3b82f6" style={{ flexShrink: 0, marginTop: "2px" }} />
            )}
            <div style={{ flex: 1 }}>
              <strong style={{ display: "block", fontSize: "13px", color: "#f8fafc", marginBottom: "2px" }}>
                {feedback.title}
              </strong>
              <p style={{ margin: 0, fontSize: "12px", color: "#cbd5e1", lineHeight: 1.4 }}>
                {feedback.text}
              </p>
            </div>
          </div>
        )}

        <div className="widgets-grid">
          {/* Option 1: Student Quick-Mark Widget */}
          <div className="widget-item-box">
            <div>
              <div className="widget-item-top">
                <div className="widget-item-icon student">
                  <Users size={20} />
                </div>
                <div className="widget-item-info">
                  <h4>Student Attendance Widget</h4>
                  <p>
                    Scroll your student roster directly on your home screen. Tap [✓] Present or [✕] Absent for instant marking without opening the app!
                  </p>
                </div>
              </div>

              <div className="widget-features-list">
                <div className="widget-feat">
                  <Zap size={13} />
                  <span>Interactive list with 1-tap Present &amp; Absent buttons</span>
                </div>
                <div className="widget-feat">
                  <Sparkles size={13} />
                  <span>&quot;Mark All Present&quot; quick batch button</span>
                </div>
                <div className="widget-feat">
                  <CheckCircle2 size={13} />
                  <span>Real-time counter ({markedStudents}/{totalStudents} Marked)</span>
                </div>
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "12px" }}>
              <button
                type="button"
                className="widget-pin-btn emerald"
                onClick={handlePinStudent}
              >
                <PlusCircle size={15} />
                <span>Add Student Widget to Home Screen</span>
              </button>

              <button
                type="button"
                onClick={() => handleSyncToWidget(true)}
                disabled={isSyncing || totalStudents === 0}
                style={{
                  background: "rgba(16, 185, 129, 0.15)",
                  border: "1px solid rgba(16, 185, 129, 0.4)",
                  borderRadius: "8px",
                  padding: "8px 12px",
                  color: "#34d399",
                  fontSize: "12px",
                  fontWeight: 600,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "6px",
                  cursor: totalStudents === 0 ? "not-allowed" : "pointer",
                  transition: "all 0.2s ease",
                }}
              >
                <RefreshCw size={13} className={isSyncing ? "widgets-spinning" : ""} />
                <span>Sync {totalStudents} Students &amp; Today&apos;s Status</span>
              </button>
            </div>
          </div>

          {/* Option 2: Teacher Self-Attendance Widget */}
          <div className="widget-item-box">
            <div>
              <div className="widget-item-top">
                <div className="widget-item-icon self">
                  <MapPin size={20} />
                </div>
                <div className="widget-item-info">
                  <h4>Teacher Self Attendance Widget</h4>
                  <p>
                    1-Tap GPS geofence verified attendance. Confirms your location at Burhani Masjid and locks in your attendance time immediately.
                  </p>
                </div>
              </div>

              <div className="widget-features-list">
                <div className="widget-feat">
                  <Zap size={13} />
                  <span>Fast 1-tap attendance marking right from home screen</span>
                </div>
                <div className="widget-feat">
                  <MapPin size={13} />
                  <span>Automatic GPS distance check to Burhani Masjid</span>
                </div>
                <div className="widget-feat">
                  <CheckCircle2 size={13} />
                  <span>Live status pill (Present, Late, or Not Marked)</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              className="widget-pin-btn primary"
              onClick={handlePinSelf}
            >
              <PlusCircle size={15} />
              <span>Add Self Attendance Widget to Home Screen</span>
            </button>
          </div>
        </div>

        {/* Manual Setup Instructions / Help */}
        {(showHelp || !isNative) && (
          <div className="widgets-instruction-row" style={{ flexDirection: "column", alignItems: "flex-start", gap: "8px", marginTop: "16px" }}>
            <div className="widgets-instruction-text" style={{ fontSize: "12px", color: "#e2e8f0" }}>
              <strong>📋 How to add Mauze Tahfeez Widgets to your Android Home Screen:</strong>
            </div>
            <ol style={{ margin: "4px 0 0 16px", padding: 0, fontSize: "11px", color: "#94a3b8", lineHeight: 1.6 }}>
              <li style={{ color: "#f59e0b" }}>
                ⚠️ Important: Install the latest Mauze Tahfeez APK on your Android device so native widgets are active!
              </li>
              <li>Go to your phone&apos;s <strong>Home Screen</strong>.</li>
              <li>Touch and <strong>hold (long-press)</strong> any empty space on your home screen.</li>
              <li>Tap <strong>Widgets</strong> from the menu that appears.</li>
              <li>Scroll down to find <strong>Mauze Tahfeez</strong>.</li>
              <li>Choose <strong>Student Attendance</strong> or <strong>Teacher Self Attendance</strong>, then drag it onto your home screen!</li>
              <li>Tap the <strong>🔄 refresh icon</strong> on the widget at any time to sync the latest attendance instantly.</li>
            </ol>
          </div>
        )}
      </div>
    </div>
  );
}
