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
} from "lucide-react";
import {
  requestPinSelfAttendanceWidget,
  requestPinStudentAttendanceWidget,
  isWidgetBridgeAvailable,
} from "../utils/widgetSync";
import "./TeacherHomeScreenWidgetsCard.css";

export default function TeacherHomeScreenWidgetsCard({ onShowAction }) {
  const [showHelp, setShowHelp] = useState(false);
  const isNative = isWidgetBridgeAvailable();

  const handlePinSelf = () => {
    if (!isNative) {
      if (onShowAction) {
        onShowAction(
          "info",
          "Touch & hold an empty space on your Android home screen, tap 'Widgets', and select 'Teacher Attendance'."
        );
      }
      return;
    }
    const sent = requestPinSelfAttendanceWidget();
    if (sent) {
      if (onShowAction) {
        onShowAction(
          "success",
          "Widget pin request sent! Confirm on your home screen to add."
        );
      }
    } else {
      if (onShowAction) {
        onShowAction(
          "info",
          "Long-press your home screen -> Widgets -> Mauze Tahfeez -> Teacher Attendance"
        );
      }
    }
  };

  const handlePinStudent = () => {
    if (!isNative) {
      if (onShowAction) {
        onShowAction(
          "info",
          "Touch & hold an empty space on your Android home screen, tap 'Widgets', and select 'Student Attendance'."
        );
      }
      return;
    }
    const sent = requestPinStudentAttendanceWidget();
    if (sent) {
      if (onShowAction) {
        onShowAction(
          "success",
          "Widget pin request sent! Confirm on your home screen to add."
        );
      }
    } else {
      if (onShowAction) {
        onShowAction(
          "info",
          "Long-press your home screen -> Widgets -> Mauze Tahfeez -> Student Attendance"
        );
      }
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
          style={{ background: "none", border: "none", cursor: "pointer", color: "#d4af37" }}
          title="How to add manually"
        >
          <HelpCircle size={17} />
        </button>
      </div>

      <div className="widgets-card-body">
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
          <div className="widgets-instruction-row" style={{ flexDirection: "column", alignItems: "flex-start", gap: "6px" }}>
            <div className="widgets-instruction-text">
              <strong>How to add manually on any Android device:</strong>
            </div>
            <ol style={{ margin: "4px 0 0 18px", padding: 0, lineHeight: "1.6" }}>
              <li>Go to your phone&apos;s Home Screen.</li>
              <li>Touch and hold (long-press) any empty area until the home menu appears.</li>
              <li>Tap <strong>Widgets</strong>.</li>
              <li>Scroll down or search for <strong>Mauze Tahfeez</strong>.</li>
              <li>Drag <strong>Student Attendance</strong> or <strong>Teacher Attendance</strong> to your preferred spot!</li>
            </ol>
          </div>
        )}
      </div>
    </div>
  );
}
