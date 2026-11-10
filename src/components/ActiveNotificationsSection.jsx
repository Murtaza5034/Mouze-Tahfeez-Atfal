import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  Bell,
  Paperclip,
  ChevronRight,
  X,
  ExternalLink,
  Download,
  AlertCircle,
  CheckCircle,
  Eye,
  FileArchive,
  Clock,
  Sparkles,
} from "lucide-react";
import "./ActiveNotificationsSection.css";

function isImageFile(url) {
  if (!url) return false;
  const cleanUrl = url.split("?")[0];
  return /\.(jpg|jpeg|png|gif|webp|svg)$/i.test(cleanUrl);
}

function getFileNameFromUrl(url) {
  if (!url) return "Attachment";
  try {
    const decoded = decodeURIComponent(url);
    const parts = decoded.split("/");
    const lastPart = parts[parts.length - 1];
    return lastPart.split("?")[0] || "Attachment";
  } catch {
    return "Attachment";
  }
}

function formatRelativeTime(dateInput) {
  if (!dateInput) return "Recently";
  const date = new Date(dateInput);
  if (isNaN(date.getTime())) return "Recently";

  const diffMs = Date.now() - date.getTime();
  const mins = Math.floor(diffMs / 60000);
  const hrs = Math.floor(mins / 60);
  const days = Math.floor(hrs / 24);

  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  if (hrs < 24) return `${hrs}h ago`;
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function NotificationDetailModal({
  notification,
  onClose,
  onRedirect,
}) {
  if (!notification) return null;

  const isUrgent = notification.type === "urgent";
  const isSuccess = notification.type === "success";
  const typeLabel = notification.type || "Update";

  const fullDate = (() => {
    try {
      const d = new Date(notification.created_at);
      if (isNaN(d.getTime())) return "Recently";
      return d.toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      });
    } catch {
      return "Recently";
    }
  })();

  const rawRedirect =
    notification.redirect_page ||
    notification.redirectPage ||
    notification.data?.redirectPage ||
    notification.url ||
    "";

  const modalContent = (
    <div
      className="mauze-notif-modal-backdrop"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="mauze-notif-modal-dialog"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="mauze-modal-top-bar"
          style={{
            background: isUrgent
              ? "linear-gradient(90deg, #e74c3c 0%, #ff7675 100%)"
              : isSuccess
              ? "linear-gradient(90deg, #27ae60 0%, #2ecc71 100%)"
              : "linear-gradient(90deg, #d4af37 0%, #f4e295 50%, #b8860b 100%)",
          }}
        />

        {/* Modal Header */}
        <div className="mauze-modal-header">
          <div className="mauze-modal-header-meta">
            <span
              className={`mauze-modal-type-pill ${
                isUrgent ? "urgent" : isSuccess ? "success" : ""
              }`}
            >
              {isUrgent ? (
                <AlertCircle size={12} />
              ) : isSuccess ? (
                <CheckCircle size={12} />
              ) : (
                <Sparkles size={12} />
              )}
              {typeLabel}
            </span>
            <span className="mauze-modal-date">{fullDate}</span>
          </div>

          <h2 className="mauze-modal-title">{notification.title || "Notification"}</h2>

          <button
            type="button"
            className="mauze-modal-close-btn"
            onClick={onClose}
            aria-label="Close dialog"
            title="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Modal Body */}
        <div className="mauze-modal-body">
          <p className="mauze-modal-text">{notification.body || "No additional text provided."}</p>

          {notification.file_url && (
            <div className="mauze-modal-attachment-card">
              <h4 className="mauze-modal-attachment-heading">
                <Paperclip size={14} /> Attached Document / Media
              </h4>

              {isImageFile(notification.file_url) ? (
                <div style={{ textAlign: "center" }}>
                  <img
                    src={notification.file_url}
                    alt="Attachment Preview"
                    className="mauze-modal-image-preview"
                  />
                  <button
                    type="button"
                    className="mauze-modal-download-btn"
                    style={{ marginTop: "12px", width: "100%", justifyContent: "center" }}
                    onClick={async () => {
                      const { downloadFile } = await import("../downloadUtils.js");
                      downloadFile(
                        notification.file_url,
                        getFileNameFromUrl(notification.file_url)
                      );
                    }}
                  >
                    <Download size={15} /> Download Full Image
                  </button>
                </div>
              ) : (
                <div className="mauze-modal-file-row">
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
                    <FileArchive size={22} style={{ color: "var(--primary-gold)", flexShrink: 0 }} />
                    <span className="mauze-modal-file-name" title={getFileNameFromUrl(notification.file_url)}>
                      {getFileNameFromUrl(notification.file_url)}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="mauze-modal-download-btn"
                    onClick={async () => {
                      const { downloadFile } = await import("../downloadUtils.js");
                      downloadFile(
                        notification.file_url,
                        getFileNameFromUrl(notification.file_url)
                      );
                    }}
                  >
                    <Download size={14} /> Download
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="mauze-modal-footer">
          <span className="mauze-modal-watermark">Mauze Tahfeez • Galiakot</span>

          <div className="mauze-modal-footer-btns">
            {rawRedirect && (
              <button
                type="button"
                className="mauze-modal-goto-btn"
                onClick={() => {
                  onClose();
                  if (onRedirect) onRedirect(notification);
                }}
              >
                <span>Go to Page</span>
                <ChevronRight size={15} />
              </button>
            )}

            <button
              type="button"
              className="mauze-modal-close-action-btn"
              onClick={onClose}
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined"
    ? createPortal(modalContent, document.body)
    : modalContent;
}

export default function ActiveNotificationsSection({
  notifications = [],
  dismissedNotifs = [],
  dismissedHomeNotifs = [],
  onDismissHomeNotif,
  onOpenInbox,
  onRedirect,
}) {
  const [modalNotif, setModalNotif] = useState(null);

  // Track viewed notifications in local state + localStorage so viewed status persists
  const [viewedNotifIds, setViewedNotifIds] = useState(() => {
    try {
      return JSON.parse(
        localStorage.getItem("mauze-viewed-home-notifs") || "[]"
      );
    } catch (_) {
      return [];
    }
  });

  const markAsViewed = (id) => {
    if (!id) return;
    setViewedNotifIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      try {
        localStorage.setItem(
          "mauze-viewed-home-notifs",
          JSON.stringify(next)
        );
      } catch (_) {}
      return next;
    });
  };

  const handleOpenNotification = (notif) => {
    if (!notif) return;
    markAsViewed(notif.id);
    setModalNotif(notif);
  };

  // Active / undismissed notifications (newest first)
  const activeNotifs = React.useMemo(() => {
    return notifications
      .filter(
        (n) =>
          n &&
          n.id &&
          !dismissedNotifs.includes(n.id) &&
          !dismissedHomeNotifs.includes(n.id)
      )
      .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
  }, [notifications, dismissedNotifs, dismissedHomeNotifs]);

  // Show ONLY ONE last current notification. When dismissed by user, the next one appears one by one.
  const displayNotifs = React.useMemo(() => {
    if (activeNotifs.length > 0) {
      return activeNotifs.slice(0, 1);
    }
    return [];
  }, [activeNotifs]);

  const hasUnread = activeNotifs.length > 0;
  const currentNotif = displayNotifs[0] || null;
  const isCurrentViewed = Boolean(
    currentNotif?.id && viewedNotifIds.includes(currentNotif.id)
  );

  return (
    <>
      <div className="mauze-active-notifs-card">
        {/* Header Row */}
        <div className="mauze-notifs-header">
          <div className="mauze-notifs-header-left">
            <div className="mauze-notifs-bell-icon">
              <Bell size={19} />
              {hasUnread && (
                <span
                  className={`mauze-notifs-bell-pulse ${
                    isCurrentViewed ? "pulse-red" : "pulse-green"
                  }`}
                />
              )}
            </div>
            <div>
              <h3 className="mauze-notifs-title">
                Active Notifications
                <span
                  className={`mauze-notifs-badge-count ${
                    hasUnread
                      ? isCurrentViewed
                        ? "viewed"
                        : "unread"
                      : ""
                  }`}
                >
                  {hasUnread
                    ? activeNotifs.length > 1
                      ? `${activeNotifs.length} in queue`
                      : isCurrentViewed
                      ? "1 viewed"
                      : "1 unread"
                    : "All caught up"}
                </span>
              </h3>
              <p className="mauze-notifs-sub">
                {hasUnread
                  ? activeNotifs.length > 1
                    ? `Showing latest update (${activeNotifs.length - 1} more in queue • dismiss to see next)`
                    : isCurrentViewed
                    ? "Notification viewed • click Open for details"
                    : "New live update for you"
                  : "No pending unread alerts"}
              </p>
            </div>
          </div>

          <button
            type="button"
            className="mauze-notifs-open-page-btn"
            onClick={onOpenInbox}
            title="Open Full Inbox Page"
          >
            <Bell size={13} />
            <span>Open Page</span>
          </button>
        </div>

        {/* Notifications Feed - Shows only 1 current notification */}
        {displayNotifs.length > 0 ? (
          <div className="mauze-notifs-feed">
            {displayNotifs.map((notif, idx) => {
              const isUrgent = notif.type === "urgent";
              const isSuccess = notif.type === "success";
              const typeColor = isUrgent
                ? "#e74c3c"
                : isSuccess
                ? "#27ae60"
                : "#b8860b";
              const typeBg = isUrgent
                ? "rgba(231,76,60,0.1)"
                : isSuccess
                ? "rgba(39,174,96,0.1)"
                : "rgba(212,175,55,0.12)";
              const typeBorder = isUrgent
                ? "rgba(231,76,60,0.3)"
                : isSuccess
                ? "rgba(39,174,96,0.3)"
                : "rgba(212,175,55,0.3)";

              const isViewed = Boolean(
                notif.id && viewedNotifIds.includes(notif.id)
              );

              const rawRedirect =
                notif.redirect_page ||
                notif.redirectPage ||
                notif.data?.redirectPage ||
                notif.url ||
                "";

              return (
                <div
                  key={notif.id || idx}
                  className={`mauze-notif-item ${isViewed ? "item-viewed" : "item-new"}`}
                  onClick={() => handleOpenNotification(notif)}
                  style={{ cursor: "pointer" }}
                >
                  {/* Urgency Color Accent Line */}
                  <div
                    className="mauze-notif-item-topbar"
                    style={{ background: isViewed ? "#b8860b" : typeColor }}
                  />

                  <div className="mauze-notif-item-main">
                    <div
                      className="mauze-notif-item-icon"
                      style={{
                        background: typeBg,
                        border: `1px solid ${typeBorder}`,
                        color: typeColor,
                        position: "relative",
                      }}
                    >
                      <Bell size={16} />
                      {/* Corner dot: Green blinking when unviewed, Red when viewed */}
                      <span
                        className={`mauze-notif-corner-pulse ${
                          isViewed ? "corner-red" : "corner-green"
                        }`}
                        title={isViewed ? "Viewed" : "New / Unviewed"}
                      />
                    </div>

                    <div className="mauze-notif-item-content">
                      <div className="mauze-notif-item-meta">
                        <div className="mauze-notif-item-title-row">
                          {/* Green light blinking glowing (unviewed) -> turns to Red (viewed) */}
                          <span
                            className={`mauze-notif-status-light ${
                              isViewed ? "light-viewed-red" : "light-unviewed-green"
                            }`}
                            title={isViewed ? "Viewed notification" : "New unviewed alert (tap to view)"}
                          />
                          <h4 className="mauze-notif-item-title">
                            {notif.title || "Announcement"}
                          </h4>
                          <span
                            className={`mauze-notif-status-badge ${
                              isViewed ? "badge-viewed" : "badge-live"
                            }`}
                          >
                            {isViewed ? "Viewed" : "Live"}
                          </span>
                        </div>
                        <span className="mauze-notif-item-time">
                          {formatRelativeTime(notif.created_at)}
                        </span>
                      </div>

                      <p className="mauze-notif-item-body">
                        {notif.body || "Tap to view full details."}
                      </p>

                      {notif.file_url && (
                        <div className="mauze-notif-attachment-pill">
                          <Paperclip size={11} /> Attachment Included
                        </div>
                      )}

                      {/* Action Row */}
                      <div
                        className="mauze-notif-actions-row"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {/* Open Button with Eye icon */}
                        <button
                          type="button"
                          className="mauze-notif-open-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenNotification(notif);
                          }}
                        >
                          <Eye size={12} />
                          <span>Open</span>
                        </button>

                        {/* Go to Page Button (if target link exists) */}
                        {rawRedirect && (
                          <button
                            type="button"
                            className="mauze-notif-redirect-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              markAsViewed(notif.id);
                              if (onRedirect) onRedirect(notif);
                            }}
                          >
                            <span>Go to Page</span>
                            <ChevronRight size={13} />
                          </button>
                        )}

                        {/* Remaining in queue badge */}
                        {activeNotifs.length > 1 && (
                          <span
                            className="mauze-notif-queue-badge"
                            title={`${activeNotifs.length - 1} more notification(s) waiting in queue`}
                          >
                            +{activeNotifs.length - 1} next in queue
                          </span>
                        )}

                        {/* Quick Dismiss Button (removes this one, shows next one by one) */}
                        {onDismissHomeNotif && (
                          <button
                            type="button"
                            className="mauze-notif-dismiss-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDismissHomeNotif(notif.id);
                            }}
                            title="Dismiss (shows next notification)"
                          >
                            <X size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="mauze-notifs-empty">
            <div className="mauze-notifs-empty-bell">
              <Bell size={24} />
            </div>
            <h4 className="mauze-notifs-empty-title">No Active Notifications</h4>
            <p className="mauze-notifs-empty-desc">
              You are completely caught up! New announcements and alerts will appear here.
            </p>
            <button
              type="button"
              className="mauze-notifs-open-page-btn"
              onClick={onOpenInbox}
            >
              <Bell size={13} />
              <span>Browse All Notifications</span>
            </button>
          </div>
        )}
      </div>

      {/* Centered Dynamic Details Popup Modal */}
      {modalNotif && (
        <NotificationDetailModal
          notification={modalNotif}
          onClose={() => setModalNotif(null)}
          onRedirect={onRedirect}
        />
      )}
    </>
  );
}

export function MauzeHomeCopyrightFooter() {
  return null;
}

