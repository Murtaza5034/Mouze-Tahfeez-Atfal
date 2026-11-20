import React, { useState } from "react";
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
} from "lucide-react";
import {
  requestPinSelfAttendanceWidget,
  requestPinStudentAttendanceWidget,
  isWidgetBridgeAvailable,
} from "../utils/widgetSync";
import "./TeacherHomeScreenWidgetsCard.css";

export default function TeacherHomeScreenWidgetsCard({ onShowAction }) {
  const [showHelp, setShowHelp] = useState(false);
  const [feedback, setFeedback] = useState(null); // { type: 'success' | 'info' | 'warning', text: string }
  const isNative = isWidgetBridgeAvailable();

  const handlePinSelf = () => {
    if (!isNative) {
      const msg =
        "To enable Android Home Screen widgets, please install the latest Mauze Tahfeez APK update on your Android phone! Once installed, long-press your home screen -> Widgets -> Mauze Tahfeez.";
      setFeedback({
        type: "warning",
        title: "APK Update Required for Home Screen Widgets",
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
    if (!isNative) {
      const msg =
        "To enable Android Home Screen widgets, please install the latest Mauze Tahfeez APK update on your Android phone! Once installed, long-press your home screen -> Widgets -> Mauze Tahfeez.";
      setFeedback({
        type: "warning",
        title: "APK Update Required for Home Screen Widgets",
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
        {/* Visual Feedback Banner if user interacted */}
        {feedback && (
          <div
            style={{
              padding: "12px 14px",
              borderRadius: "10px",
              marginBottom: "14px",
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
            {feedback.type === "success" ? (
              <CheckCircle2 size={18} style={{ color: "#10b981", flexShrink: 0, marginTop: "2px" }} />
            ) : feedback.type === "warning" ? (
              <AlertTriangle size={18} style={{ color: "#f59e0b", flexShrink: 0, marginTop: "2px" }} />
            ) : (
              <Info size={18} style={{ color: "#60a5fa", flexShrink: 0, marginTop: "2px" }} />
            )}
            <div style={{ flex: 1 }}>
              <strong style={{ fontSize: "13px", color: "#f8fafc", display: "block" }}>
                {feedback.title}
              </strong>
              <p style={{ margin: "3px 0 0 0", fontSize: "12px", color: "#cbd5e1", lineHeight: 1.45 }}>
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
                  <span>Real-time counter (e.g. 18/20 Marked)</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              className="widget-pin-btn emerald"
              onClick={handlePinStudent}
            >
              <PlusCircle size={15} />
              <span>Add Student Widget to Home Screen</span>
            </button>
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
        {showHelp && (
          <div className="widgets-instruction-row" style={{ flexDirection: "column", alignItems: "flex-start", gap: "8px", marginTop: "16px" }}>
            <div className="widgets-instruction-text" style={{ fontSize: "12px", color: "#e2e8f0" }}>
              <strong>📋 How to add Mauze Tahfeez Widgets to your Android Home Screen:</strong>
            </div>
            <div style={{ background: "rgba(15, 23, 42, 0.6)", padding: "12px 14px", borderRadius: "8px", border: "1px solid rgba(197, 160, 89, 0.25)", width: "100%" }}>
              <p style={{ margin: "0 0 6px 0", fontSize: "11.5px", color: "#f59e0b", fontWeight: 600 }}>
                ⚠️ Important: Native widgets are part of the Android operating system. Make sure you have installed the newly updated Mauze Tahfeez APK on your device!
              </p>
              <ol style={{ margin: "6px 0 0 16px", padding: 0, fontSize: "11.5px", lineHeight: "1.7", color: "#cbd5e1" }}>
                <li>Go to your phone&apos;s Home Screen.</li>
                <li>Touch and hold (long-press) any empty area of the screen.</li>
                <li>Tap <strong>Widgets</strong> from the menu that appears.</li>
                <li>Scroll down or search for <strong>Mauze Tahfeez</strong> in the list.</li>
                <li>Drag <strong>Student Attendance</strong> or <strong>Teacher Attendance</strong> onto your home screen!</li>
              </ol>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
