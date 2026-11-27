import React, { useState } from "react";
import {
  Smartphone,
  CheckCircle2,
  BookOpen,
  Award,
  PlusCircle,
  HelpCircle,
  Sparkles,
  Zap,
  Info,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";
import {
  requestPinParentJadwalWidget,
  requestPinParentResultWidget,
  isWidgetBridgeAvailable,
  syncParentDataToNativeWidgets,
} from "../utils/widgetSync";
import "./TeacherHomeScreenWidgetsCard.css";

export default function ParentHomeScreenWidgetsCard({
  onShowAction,
  studentProfile = null,
  user = null,
  parentWidgetSummary = null,
}) {
  const [showHelp, setShowHelp] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState(() => {
    try {
      const raw = localStorage.getItem("mauze_last_parent_widget_sync_time");
      return raw ? new Date(raw).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : null;
    } catch (_) {
      return null;
    }
  });

  const isNative = isWidgetBridgeAvailable();
  const studentName =
    parentWidgetSummary?.studentName ||
    studentProfile?.name ||
    studentProfile?.full_name ||
    studentProfile?.student_name ||
    "Student";
  const sid = parentWidgetSummary?.studentId || studentProfile?.student_id || studentProfile?.id || "";
  const uid = parentWidgetSummary?.userId || user?.id || studentProfile?.user_id || studentProfile?.parent_user_id || "";

  const todayJadwal = parentWidgetSummary?.todayJadwal || { filled: false };
  const resultSummary = parentWidgetSummary?.resultSummary || { hasResult: false };

  const handleSyncToWidget = (showNotification = true) => {
    setIsSyncing(true);
    const success = syncParentDataToNativeWidgets({
      studentId: String(sid),
      userId: String(uid),
      studentName,
      section: parentWidgetSummary?.section || (studentProfile?.is_kibar || studentProfile?.section === "kibar" ? "kibar" : "atfal"),
      todayJadwal,
      resultSummary,
    });

    const nowStr = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    try {
      localStorage.setItem("mauze_last_parent_widget_sync_time", new Date().toISOString());
    } catch (_) {}
    setLastSyncTime(nowStr);

    setTimeout(() => {
      setIsSyncing(false);
    }, 550);

    if (showNotification) {
      if (success) {
        const text = `Synced ${studentName}'s Today's Jadwal & Result Summary to your Android home screen widgets.`;
        setFeedback({ type: "success", title: "Parent Widgets Synced!", text });
        if (onShowAction) onShowAction("success", text);
      } else {
        const text = `${studentName}'s latest Jadwal & Result Summary cached and ready for Android widgets.`;
        setFeedback({ type: "info", title: "Widget Data Prepared", text });
        if (onShowAction) onShowAction("info", text);
      }
    }
    return success;
  };

  const handlePinWidget = (pinFn, widgetLabel) => {
    handleSyncToWidget(false);

    if (!isNative) {
      const msg =
        "To add Android Home Screen widgets, please install the updated Mauze Tahfeez APK on your Android phone! Then long-press your home screen -> Widgets -> Mauze Tahfeez.";
      setFeedback({
        type: "warning",
        title: "Home Screen Widgets Available on Android",
        text: msg,
      });
      setShowHelp(true);
      if (onShowAction) onShowAction("info", msg);
      return;
    }

    try {
      const sent = pinFn();
      if (sent) {
        setFeedback({
          type: "success",
          title: "Widget Pin Requested!",
          text: `Look at your screen and tap 'Add' to place the ${widgetLabel} widget on your home screen.`,
        });
        if (onShowAction) {
          onShowAction("success", `Pin request sent for ${widgetLabel}!`);
        }
      } else {
        setFeedback({
          type: "info",
          title: "Manual Placement Required by Your Launcher",
          text: `Your phone launcher requires manual placement. Long-press any empty space on your Home Screen -> tap 'Widgets' -> Mauze Tahfeez -> ${widgetLabel}.`,
        });
        setShowHelp(true);
        if (onShowAction) {
          onShowAction("info", `Long-press home screen -> Widgets -> Mauze Tahfeez -> ${widgetLabel}`);
        }
      }
    } catch (_) {
      setShowHelp(true);
      setFeedback({
        type: "info",
        title: "How to Add to Home Screen",
        text: `Long-press any empty space on your Android Home Screen -> tap 'Widgets' -> select 'Mauze Tahfeez' -> ${widgetLabel}.`,
      });
    }
  };

  const jadwalStatusText = todayJadwal?.filled
    ? `Jadwal filled (${todayJadwal.dayKey || "Today"})`
    : "No jadwal filled by your teacher";

  const scoreText = resultSummary?.hasResult
    ? `${resultSummary.weeklyScore ?? 0}/100`
    : "—";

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
              Track Today&apos;s Jadwal &amp; Weekly Result Summary directly from your Android home screen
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
                background: sid ? "#10b981" : "#f59e0b",
                boxShadow: sid ? "0 0 8px #10b981" : "none",
              }}
            />
            <div>
              <div style={{ fontSize: "13px", fontWeight: 700, color: "#f8fafc" }}>
                {sid
                  ? `${studentName} • ${jadwalStatusText}`
                  : "Loading Child Profile..."}
              </div>
              <div style={{ fontSize: "11px", color: "#94a3b8" }}>
                {lastSyncTime
                  ? `Last synced to Android widget at ${lastSyncTime}`
                  : "Tap Sync to push latest Jadwal & Result Summary to your widgets"}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleSyncToWidget(true)}
            disabled={isSyncing || !sid}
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
              cursor: !sid ? "not-allowed" : "pointer",
              opacity: !sid ? 0.6 : 1,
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
          {/* Option 1: Today's Jadwal Widget */}
          <div className="widget-item-box">
            <div>
              <div className="widget-item-top">
                <div className="widget-item-icon student">
                  <BookOpen size={20} />
                </div>
                <div className="widget-item-info">
                  <h4>Today&apos;s Jadwal Widget</h4>
                  <p>
                    Shows today&apos;s Murajah, Jadeed &amp; Juz Hali filled by your teacher — or displays &quot;No jadwal filled by your teacher&quot; if pending.
                  </p>
                </div>
              </div>

              <div className="widget-features-list">
                <div className="widget-feat">
                  <Zap size={13} />
                  <span>Instant refresh icon fetches teacher&apos;s latest Jadwal</span>
                </div>
                <div className="widget-feat">
                  <Sparkles size={13} />
                  <span>Resizable for compact or expanded home screens</span>
                </div>
                <div className="widget-feat">
                  <CheckCircle2 size={13} />
                  <span>Today: {jadwalStatusText}</span>
                </div>
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "12px" }}>
              <button
                type="button"
                className="widget-pin-btn emerald"
                onClick={() => handlePinWidget(requestPinParentJadwalWidget, "Today's Jadwal")}
              >
                <PlusCircle size={15} />
                <span>Add Today&apos;s Jadwal Widget</span>
              </button>

              <button
                type="button"
                onClick={() => handleSyncToWidget(true)}
                disabled={isSyncing || !sid}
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
                  cursor: !sid ? "not-allowed" : "pointer",
                  transition: "all 0.2s ease",
                }}
              >
                <RefreshCw size={13} className={isSyncing ? "widgets-spinning" : ""} />
                <span>Sync Today&apos;s Jadwal</span>
              </button>
            </div>
          </div>

          {/* Option 2: Result Summary Widget */}
          <div className="widget-item-box">
            <div>
              <div className="widget-item-top">
                <div className="widget-item-icon self">
                  <Award size={20} />
                </div>
                <div className="widget-item-info">
                  <h4>Result Summary Widget</h4>
                  <p>
                    Premium Weekly Score infographic ring with Total Jadeed, Marhal Rank &amp; Overall Rank from your teacher&apos;s weekly Mark Progress.
                  </p>
                </div>
              </div>

              <div className="widget-features-list">
                <div className="widget-feat">
                  <Zap size={13} />
                  <span>Weekly Score: {scoreText} • Total Jadeed: {resultSummary?.totalJadeedDisplay || "—"}</span>
                </div>
                <div className="widget-feat">
                  <Award size={13} />
                  <span>
                    Marhal Rank: {resultSummary?.marhalaRank ? `#${resultSummary.marhalaRank}` : "—"} • Overall Rank: {resultSummary?.overallRank ? `#${resultSummary.overallRank}` : "—"}
                  </span>
                </div>
                <div className="widget-feat">
                  <Sparkles size={13} />
                  <span>Dynamic size &amp; fast 1-tap refresh from home screen</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              className="widget-pin-btn primary"
              onClick={() => handlePinWidget(requestPinParentResultWidget, "Result Summary")}
            >
              <PlusCircle size={15} />
              <span>Add Result Summary Widget</span>
            </button>
          </div>
        </div>

        {/* Manual Setup Instructions / Help */}
        {(showHelp || !isNative) && (
          <div className="widgets-instruction-row" style={{ flexDirection: "column", alignItems: "flex-start", gap: "8px", marginTop: "16px" }}>
            <div className="widgets-instruction-text" style={{ fontSize: "12px", color: "#e2e8f0" }}>
              <strong>How to add Parent Widgets to your Android Home Screen:</strong>
            </div>
            <ol style={{ margin: "4px 0 0 16px", padding: 0, fontSize: "11px", color: "#94a3b8", lineHeight: 1.6 }}>
              <li style={{ color: "#f59e0b" }}>
                Install the latest Mauze Tahfeez APK on your Android device so native widgets are active.
              </li>
              <li>Go to your phone&apos;s <strong>Home Screen</strong>.</li>
              <li>Touch and <strong>hold (long-press)</strong> any empty space on your home screen.</li>
              <li>Tap <strong>Widgets</strong> and scroll down to <strong>Mauze Tahfeez</strong>.</li>
              <li>Choose <strong>Today&apos;s Jadwal</strong> or <strong>Result Summary</strong>, then drag it onto your home screen and resize as you like!</li>
              <li>Tap the <strong>refresh icon</strong> on either widget anytime to fetch the latest Jadwal &amp; Mark Progress instantly.</li>
            </ol>
          </div>
        )}
      </div>
    </div>
  );
}
