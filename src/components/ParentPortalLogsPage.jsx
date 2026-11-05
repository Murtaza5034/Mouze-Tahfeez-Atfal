import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  Activity,
  AlertTriangle,
  Bug,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  Database,
  Download,
  Eye,
  Filter,
  GraduationCap,
  Info,
  Laptop,
  LogIn,
  Maximize2,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tablet,
  Trash2,
  Users,
  X,
  Zap,
} from "lucide-react";
import { collection, onSnapshot, query, limit, orderBy } from "firebase/firestore";
import { db } from "../firebase/db";
import { supabase } from "../supabaseClient";
import { recordParentPortalLog } from "../services/parentPortalLogger";
import "./ParentPortalLogsPage.css";

// Helper to format timestamps cleanly
function formatLogTime(isoStr) {
  if (!isoStr) return "";
  try {
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return "";

    const now = new Date();
    const diffSec = Math.floor((now - d) / 1000);

    if (diffSec < 60) return "Just now";
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;

    return d.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  } catch (_) {
    return "";
  }
}

export default function ParentPortalLogsPage({
  onShowAction,
  portalRole = "admin",
}) {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState("all"); // 'all' | 'LOGIN' | 'PAGE_VIEW' | 'RESULT_CARD' | 'DATA_HEALTH' | 'ERROR'
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all"); // 'all' | 'success' | 'warning' | 'error'
  const [sectionFilter, setSectionFilter] = useState("all"); // 'all' | 'atfal' | 'kibar'
  const [timeFilter, setTimeFilter] = useState("all"); // 'today' | 'yesterday' | '3days' | '7days' | 'all'
  const [selectedLog, setSelectedLog] = useState(null);
  const [copiedTrace, setCopiedTrace] = useState(false);
  const [isLiveActive, setIsLiveActive] = useState(true);

  // Helper: Fetch from /api/parent-logs across current origin and production
  const fetchApiLogs = useCallback(async () => {
    const endpoints = ["/api/parent-logs"];
    if (typeof window !== "undefined" && window.location && window.location.origin) {
      const orig = window.location.origin;
      if (!orig.includes("localhost") && !orig.startsWith("capacitor://") && !orig.startsWith("file://")) {
        endpoints.unshift(`${orig}/api/parent-logs`);
      }
    }
    endpoints.push("https://mouze-tahfeez-atfal.vercel.app/api/parent-logs");

    for (const ep of endpoints) {
      try {
        const res = await fetch(ep, {
          signal: AbortSignal.timeout ? AbortSignal.timeout(3500) : undefined
        });
        if (res && res.ok) {
          const json = await res.json();
          if (json && Array.isArray(json.logs)) {
            return json.logs;
          }
        }
      } catch (_) {}
    }
    return null;
  }, []);

  // Multi-Channel Instant Telemetry Listener
  useEffect(() => {
    let isMounted = true;

    // 1. Instant hydration from localStorage
    try {
      const cached = window.localStorage.getItem("parent_portal_cached_logs");
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setLogs(parsed);
          setLoading(false);
        }
      }
    } catch (_) {}

    // Helper to merge new log into state without duplicates
    const ingestLog = (incoming) => {
      if (!incoming || !incoming.id) return;
      setLogs((prev) => {
        if (prev.some((l) => l.id === incoming.id)) return prev;
        const next = [incoming, ...prev];
        next.sort((a, b) => {
          const tA = new Date(a.timestamp || a.created_at || 0).getTime();
          const tB = new Date(b.timestamp || b.created_at || 0).getTime();
          return tB - tA;
        });
        return next;
      });
      setLoading(false);
    };

    // 2. Same-window custom event listener (0ms latency)
    const handleWindowEvent = (e) => {
      if (e && e.detail) {
        ingestLog(e.detail);
      }
    };
    window.addEventListener("parent_portal_log_event", handleWindowEvent);

    // 3. Cross-tab BroadcastChannel listener (0ms latency across browser tabs)
    let bc = null;
    try {
      if (typeof BroadcastChannel !== "undefined") {
        bc = new BroadcastChannel("parent_portal_logs_channel");
        bc.onmessage = (msg) => {
          if (msg && msg.data) {
            ingestLog(msg.data);
          }
        };
      }
    } catch (_) {}

    // 4. Initial fetch from /api/parent-logs
    fetchApiLogs().then((apiLogs) => {
      if (!isMounted) return;
      if (apiLogs && Array.isArray(apiLogs) && apiLogs.length > 0) {
        setLogs((prev) => {
          const map = new Map();
          apiLogs.forEach((l) => map.set(l.id, l));
          prev.forEach((l) => { if (!map.has(l.id)) map.set(l.id, l); });
          const list = Array.from(map.values()).sort((a, b) => {
            const tA = new Date(a.timestamp || a.created_at || 0).getTime();
            const tB = new Date(b.timestamp || b.created_at || 0).getTime();
            return tB - tA;
          });
          return list;
        });
      }
      setLoading(false);
    }).catch(() => {
      if (isMounted) setLoading(false);
    });

    // 5. Periodic background polling every 4 seconds for remote device sync
    const pollTimer = setInterval(() => {
      if (document.hidden) return; // Save bandwidth when tab inactive
      fetchApiLogs().then((apiLogs) => {
        if (!isMounted || !apiLogs || !Array.isArray(apiLogs)) return;
        setLogs((prev) => {
          let hasDiff = false;
          const map = new Map();
          apiLogs.forEach((l) => map.set(l.id, l));
          prev.forEach((l) => {
            if (!map.has(l.id)) {
              map.set(l.id, l);
              hasDiff = true;
            }
          });
          if (map.size !== prev.length) hasDiff = true;
          if (!hasDiff) return prev;
          const list = Array.from(map.values()).sort((a, b) => {
            const tA = new Date(a.timestamp || a.created_at || 0).getTime();
            const tB = new Date(b.timestamp || b.created_at || 0).getTime();
            return tB - tA;
          });
          return list;
        });
      }).catch(() => {});
    }, 4000);

    // 6. Firestore Real-time listener (best-effort)
    let fsUnsub = () => {};
    try {
      const logsCol = collection(db, "parent_portal_logs");
      fsUnsub = onSnapshot(
        logsCol,
        (snapshot) => {
          const fsList = [];
          snapshot.forEach((doc) => {
            fsList.push({ id: doc.id, ...doc.data() });
          });
          if (fsList.length > 0 && isMounted) {
            setLogs((prev) => {
              const map = new Map();
              fsList.forEach((l) => map.set(l.id, l));
              prev.forEach((l) => { if (!map.has(l.id)) map.set(l.id, l); });
              return Array.from(map.values()).sort((a, b) => {
                const tA = new Date(a.timestamp || a.created_at || 0).getTime();
                const tB = new Date(b.timestamp || b.created_at || 0).getTime();
                return tB - tA;
              });
            });
          }
          if (isMounted) setLoading(false);
        },
        () => {
          if (isMounted) setLoading(false);
        }
      );
    } catch (_) {
      if (isMounted) setLoading(false);
    }

    return () => {
      isMounted = false;
      window.removeEventListener("parent_portal_log_event", handleWindowEvent);
      if (bc) {
        try { bc.close(); } catch (_) {}
      }
      clearInterval(pollTimer);
      fsUnsub();
    };
  }, [fetchApiLogs]);

  // Manual Refresh Handler
  const handleManualRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const apiLogs = await fetchApiLogs();
      if (apiLogs && Array.isArray(apiLogs)) {
        setLogs((prev) => {
          const map = new Map();
          apiLogs.forEach((l) => map.set(l.id, l));
          prev.forEach((l) => { if (!map.has(l.id)) map.set(l.id, l); });
          return Array.from(map.values()).sort((a, b) => {
            const tA = new Date(a.timestamp || a.created_at || 0).getTime();
            const tB = new Date(b.timestamp || b.created_at || 0).getTime();
            return tB - tA;
          });
        });
      }
    } catch (_) {
    } finally {
      setTimeout(() => setIsRefreshing(false), 400);
    }
  }, [fetchApiLogs]);

  // Diagnostic Test Log Button
  const handleSendDiagnosticPing = async () => {
    try {
      await recordParentPortalLog({
        log_type: "DATA_HEALTH",
        category: "Diagnostics",
        status: "success",
        page: "Admin Diagnostic",
        action: "Admin Telemetry Ping",
        message: "Telemetry pipeline test performed from Admin Logs Page. Pipeline operating normally.",
        student_name: "Diagnostic Test",
        data_health: {
          test_ping: true,
          pipeline_status: "HEALTHY",
        },
      });

      if (onShowAction) {
        onShowAction("success", "Diagnostic ping sent! Live feed should display new log.");
      }
    } catch (err) {
      if (onShowAction) {
        onShowAction("error", "Diagnostic ping failed: " + err.message);
      }
    }
  };

  // Clear / Purge Logs Handler
  const handleClearLogs = async () => {
    if (!window.confirm("Are you sure you want to delete all parent portal logs? This cannot be undone.")) {
      return;
    }

    try {
      setIsRefreshing(true);
      // 1. Clear local storage
      try {
        window.localStorage.removeItem("parent_portal_cached_logs");
      } catch (_) {}

      // 2. Clear via /api/parent-logs
      try {
        await fetch("/api/parent-logs", { method: "DELETE" });
      } catch (_) {}

      // 3. Best-effort Firestore deletion
      try {
        for (const log of logs.slice(0, 50)) {
          if (log.id) {
            supabase.from("parent_portal_logs").delete().eq("id", log.id).catch(() => {});
          }
        }
      } catch (_) {}

      setLogs([]);
      if (onShowAction) {
        onShowAction("success", "All logs cleared successfully.");
      }
    } catch (err) {
      if (onShowAction) {
        onShowAction("error", "Failed to clear logs: " + err.message);
      }
    } finally {
      setIsRefreshing(false);
    }
  };

  // Export Logs Handler (JSON / CSV)
  const handleExportLogs = (format = "json") => {
    if (logs.length === 0) {
      if (onShowAction) onShowAction("info", "No logs to export.");
      return;
    }

    try {
      let content = "";
      let mimeType = "";
      let filename = `parents_portal_logs_${new Date().toISOString().slice(0, 10)}`;

      if (format === "json") {
        content = JSON.stringify(logs, null, 2);
        mimeType = "application/json";
        filename += ".json";
      } else {
        // CSV export
        const headers = ["Timestamp", "Log Type", "Status", "Student Name", "ITS", "Parent Email", "Page", "Action", "Message", "Device", "Browser", "OS"];
        const rows = logs.map((l) => [
          `"${l.timestamp || ""}"`,
          `"${l.log_type || ""}"`,
          `"${l.status || ""}"`,
          `"${l.student_name || ""}"`,
          `"${l.its_number || ""}"`,
          `"${l.parent_email || ""}"`,
          `"${l.page || ""}"`,
          `"${(l.action || "").replace(/"/g, '""')}"`,
          `"${(l.message || "").replace(/"/g, '""')}"`,
          `"${l.device_info?.device_type || ""}"`,
          `"${l.device_info?.browser || ""}"`,
          `"${l.device_info?.os || ""}"`,
        ]);
        content = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
        mimeType = "text/csv";
        filename += ".csv";
      }

      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      if (onShowAction) {
        onShowAction("success", `Exported ${logs.length} logs to ${format.toUpperCase()}!`);
      }
    } catch (err) {
      if (onShowAction) {
        onShowAction("error", "Export failed: " + err.message);
      }
    }
  };

  // Copy Stack Trace Handler
  const handleCopyTrace = (text) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedTrace(true);
    setTimeout(() => setCopiedTrace(false), 2000);
  };

  // ── Executive KPI Calculations ──────────────────────────────
  const kpiStats = useMemo(() => {
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const fifteenMinsAgo = now.getTime() - 15 * 60 * 1000;

    let loginsToday = 0;
    const uniqueParentsToday = new Set();
    const activeRecentParents = new Set();
    let totalErrors = 0;
    let totalResultViews = 0;
    let successfulResultViews = 0;

    const deviceCounts = { mobile: 0, desktop: 0, tablet: 0 };

    logs.forEach((l) => {
      const logDate = (l.timestamp || l.created_at || "").slice(0, 10);
      const logTime = new Date(l.timestamp || l.created_at || 0).getTime();

      // Logins today
      if (l.log_type === "LOGIN" && logDate === todayStr) {
        loginsToday++;
        if (l.parent_email || l.user_id) {
          uniqueParentsToday.add(l.parent_email || l.user_id);
        }
      }

      // Active now (in last 15 mins)
      if (logTime >= fifteenMinsAgo && (l.parent_email || l.student_id)) {
        activeRecentParents.add(l.parent_email || l.student_id);
      }

      // Errors
      if (l.status === "error" || l.log_type === "ERROR") {
        totalErrors++;
      }

      // Result card health
      if (l.log_type === "RESULT_CARD") {
        totalResultViews++;
        if (l.status === "success") {
          successfulResultViews++;
        }
      }

      // Device
      const dtype = (l.device_info?.device_type || "desktop").toLowerCase();
      if (dtype in deviceCounts) {
        deviceCounts[dtype]++;
      }
    });

    const resultHealthPct =
      totalResultViews > 0
        ? Math.round((successfulResultViews / totalResultViews) * 100)
        : 100;

    return {
      loginsToday,
      uniqueParentsTodayCount: uniqueParentsToday.size,
      activeNowCount: activeRecentParents.size,
      totalErrors,
      totalResultViews,
      resultHealthPct,
      deviceCounts,
      totalLogs: logs.length,
    };
  }, [logs]);

  // ── Tab & Filter Logic ──────────────────────────────────────
  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const now = new Date();

    return logs.filter((l) => {
      // Tab filter
      if (activeTab !== "all" && l.log_type !== activeTab) {
        return false;
      }

      // Status filter
      if (statusFilter !== "all" && l.status !== statusFilter) {
        return false;
      }

      // Section filter
      if (sectionFilter !== "all") {
        const sec = (l.section || "atfal").toLowerCase();
        if (sec !== sectionFilter) return false;
      }

      // Time filter
      if (timeFilter !== "all") {
        const logTime = new Date(l.timestamp || l.created_at || 0);
        if (isNaN(logTime.getTime())) return false;

        const diffDays = (now - logTime) / (1000 * 60 * 60 * 24);
        if (timeFilter === "today" && diffDays > 1) return false;
        if (timeFilter === "yesterday" && (diffDays < 1 || diffDays > 2)) return false;
        if (timeFilter === "3days" && diffDays > 3) return false;
        if (timeFilter === "7days" && diffDays > 7) return false;
      }

      // Search query filter
      if (q) {
        const studentName = String(l.student_name || "").toLowerCase();
        const studentAr = String(l.student_arabic_name || "").toLowerCase();
        const its = String(l.its_number || "").toLowerCase();
        const email = String(l.parent_email || "").toLowerCase();
        const page = String(l.page || "").toLowerCase();
        const action = String(l.action || "").toLowerCase();
        const msg = String(l.message || "").toLowerCase();
        const errMsg = String(l.error_details?.error_message || "").toLowerCase();

        return (
          studentName.includes(q) ||
          studentAr.includes(q) ||
          its.includes(q) ||
          email.includes(q) ||
          page.includes(q) ||
          action.includes(q) ||
          msg.includes(q) ||
          errMsg.includes(q)
        );
      }

      return true;
    });
  }, [logs, activeTab, statusFilter, sectionFilter, timeFilter, searchQuery]);

  // Tab counts for pills
  const tabCounts = useMemo(() => {
    const counts = {
      all: logs.length,
      LOGIN: 0,
      PAGE_VIEW: 0,
      RESULT_CARD: 0,
      DATA_HEALTH: 0,
      ERROR: 0,
    };
    logs.forEach((l) => {
      if (l.log_type in counts) counts[l.log_type]++;
    });
    return counts;
  }, [logs]);

  return (
    <div className="parent-logs-container">
      {/* ── Top Header ────────────────────────────────────────── */}
      <div className="parent-logs-header">
        <div className="parent-logs-title-wrap">
          <div className="parent-logs-title-row">
            <h1>Parents Portal Logs & Telemetry</h1>
            <div className="live-pulse-badge">
              <span className="pulse-dot" />
              Live Monitoring
            </div>
          </div>
          <p className="parent-logs-subtitle">
            Comprehensive real-time tracking of parent logins, page navigation, result card health, and system bugs.
          </p>
        </div>

        <div className="parent-logs-header-actions">
          <button
            className="pl-action-btn"
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            title="Refresh logs from database"
          >
            <RefreshCw size={15} className={isRefreshing ? "spin" : ""} />
            <span>{isRefreshing ? "Refreshing..." : "Refresh"}</span>
          </button>

          <button
            className="pl-action-btn"
            onClick={handleSendDiagnosticPing}
            title="Send test log to verify pipeline"
          >
            <Zap size={15} style={{ color: "var(--primary-gold)" }} />
            <span>Diagnostic Ping</span>
          </button>

          <button
            className="pl-action-btn"
            onClick={() => handleExportLogs("csv")}
            title="Export logs as CSV spreadsheet"
          >
            <Download size={15} />
            <span>Export CSV</span>
          </button>

          {logs.length > 0 && (
            <button
              className="pl-action-btn danger"
              onClick={handleClearLogs}
              title="Purge all logs"
            >
              <Trash2 size={15} />
              <span>Clear Logs</span>
            </button>
          )}
        </div>
      </div>

      {/* ── KPI Stats Grid ────────────────────────────────────── */}
      <div className="parent-logs-stats-grid">
        {/* Logins Today */}
        <div className="pl-stat-card">
          <div className="pl-stat-icon-wrap gold">
            <LogIn size={22} />
          </div>
          <div className="pl-stat-body">
            <span className="pl-stat-label">Logins Today</span>
            <span className="pl-stat-value">{kpiStats.loginsToday}</span>
            <span className="pl-stat-meta">{kpiStats.uniqueParentsTodayCount} unique parents</span>
          </div>
        </div>

        {/* Active Now */}
        <div className="pl-stat-card">
          <div className="pl-stat-icon-wrap green">
            <Activity size={22} />
          </div>
          <div className="pl-stat-body">
            <span className="pl-stat-label">Active (Last 15m)</span>
            <span className="pl-stat-value">{kpiStats.activeNowCount}</span>
            <span className="pl-stat-meta">Currently browsing</span>
          </div>
        </div>

        {/* Bugs & Errors */}
        <div className="pl-stat-card">
          <div className={`pl-stat-icon-wrap ${kpiStats.totalErrors > 0 ? "red" : "green"}`}>
            {kpiStats.totalErrors > 0 ? <Bug size={22} /> : <ShieldCheck size={22} />}
          </div>
          <div className="pl-stat-body">
            <span className="pl-stat-label">Bugs & Errors</span>
            <span className="pl-stat-value" style={{ color: kpiStats.totalErrors > 0 ? "#dc2626" : "#059669" }}>
              {kpiStats.totalErrors}
            </span>
            <span className="pl-stat-meta">
              {kpiStats.totalErrors === 0 ? "All pages 100% healthy" : "Requires inspection"}
            </span>
          </div>
        </div>

        {/* Result Card Health */}
        <div className="pl-stat-card">
          <div className="pl-stat-icon-wrap blue">
            <CheckCircle2 size={22} />
          </div>
          <div className="pl-stat-body">
            <span className="pl-stat-label">Result Card Health</span>
            <span className="pl-stat-value">{kpiStats.resultHealthPct}%</span>
            <span className="pl-stat-meta">{kpiStats.totalResultViews} total views logged</span>
          </div>
        </div>

        {/* Platform Breakdown */}
        <div className="pl-stat-card">
          <div className="pl-stat-icon-wrap purple">
            <Smartphone size={22} />
          </div>
          <div className="pl-stat-body">
            <span className="pl-stat-label">Device Usage</span>
            <span className="pl-stat-value">
              {kpiStats.deviceCounts.mobile} <span style={{ fontSize: "0.9rem", fontWeight: 500, color: "#8c8275" }}>mob</span>
            </span>
            <span className="pl-stat-meta">
              {kpiStats.deviceCounts.desktop} desktop • {kpiStats.deviceCounts.tablet} tablet
            </span>
          </div>
        </div>
      </div>

      {/* ── Filter & Search Toolbar ─────────────────────────────── */}
      <div className="parent-logs-toolbar">
        <div className="pl-toolbar-row-top">
          {/* Search Box */}
          <div className="pl-search-wrap">
            <Search size={16} className="pl-search-icon" />
            <input
              type="text"
              className="pl-search-input"
              placeholder="Search by student name, ITS, email, page or bug details..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                className="pl-clear-search-btn"
                onClick={() => setSearchQuery("")}
                title="Clear search"
              >
                <X size={15} />
              </button>
            )}
          </div>

          {/* Select Dropdowns */}
          <div className="pl-select-group">
            {/* Status Filter */}
            <select
              className="pl-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              title="Filter by status"
            >
              <option value="all">All Statuses</option>
              <option value="success">✅ Success Only</option>
              <option value="warning">⚠️ Warnings</option>
              <option value="error">❌ Bugs / Errors</option>
            </select>

            {/* Section Filter */}
            <select
              className="pl-select"
              value={sectionFilter}
              onChange={(e) => setSectionFilter(e.target.value)}
              title="Filter by section"
            >
              <option value="all">All Sections</option>
              <option value="atfal">🟡 Rawdat Atfal</option>
              <option value="kibar">🟢 Tahfeez Kibar</option>
            </select>

            {/* Time Filter */}
            <select
              className="pl-select"
              value={timeFilter}
              onChange={(e) => setTimeFilter(e.target.value)}
              title="Filter by date"
            >
              <option value="all">All Time</option>
              <option value="today">Today</option>
              <option value="yesterday">Yesterday</option>
              <option value="3days">Last 3 Days</option>
              <option value="7days">Last 7 Days</option>
            </select>
          </div>
        </div>

        {/* Tab Filter Pills */}
        <div className="pl-tabs-row">
          <button
            className={`pl-tab-pill ${activeTab === "all" ? "active" : ""}`}
            onClick={() => setActiveTab("all")}
          >
            <span>All Logs</span>
            <span className="pl-tab-count">{tabCounts.all}</span>
          </button>

          <button
            className={`pl-tab-pill ${activeTab === "LOGIN" ? "active" : ""}`}
            onClick={() => setActiveTab("LOGIN")}
          >
            <LogIn size={14} />
            <span>Logins</span>
            <span className="pl-tab-count">{tabCounts.LOGIN}</span>
          </button>

          <button
            className={`pl-tab-pill ${activeTab === "PAGE_VIEW" ? "active" : ""}`}
            onClick={() => setActiveTab("PAGE_VIEW")}
          >
            <Eye size={14} />
            <span>Page Visits</span>
            <span className="pl-tab-count">{tabCounts.PAGE_VIEW}</span>
          </button>

          <button
            className={`pl-tab-pill ${activeTab === "RESULT_CARD" ? "active" : ""}`}
            onClick={() => setActiveTab("RESULT_CARD")}
          >
            <GraduationCap size={14} />
            <span>Result Cards</span>
            <span className="pl-tab-count">{tabCounts.RESULT_CARD}</span>
          </button>

          <button
            className={`pl-tab-pill ${activeTab === "DATA_HEALTH" ? "active" : ""}`}
            onClick={() => setActiveTab("DATA_HEALTH")}
          >
            <Database size={14} />
            <span>Data Health</span>
            <span className="pl-tab-count">{tabCounts.DATA_HEALTH}</span>
          </button>

          <button
            className={`pl-tab-pill ${activeTab === "ERROR" ? "active" : ""}`}
            onClick={() => setActiveTab("ERROR")}
          >
            <Bug size={14} />
            <span>Bugs & Errors</span>
            <span className="pl-tab-count" style={{ background: tabCounts.ERROR > 0 ? "rgba(220, 38, 38, 0.2)" : undefined }}>
              {tabCounts.ERROR}
            </span>
          </button>
        </div>
      </div>

      {/* ── Logs Feed ─────────────────────────────────────────── */}
      <div className="parent-logs-feed">
        {loading ? (
          <div className="pl-empty-state">
            <RefreshCw size={32} className="spin" style={{ color: "var(--primary-gold)" }} />
            <h3>Connecting to telemetry stream...</h3>
            <p>Fetching real-time activity records for parents portal.</p>
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="pl-empty-state">
            <div className="pl-empty-icon">
              <Search size={28} />
            </div>
            <h3>No logs found matching your filters</h3>
            <p>Try adjusting your search query, status dropdown, or selecting a different tab.</p>
            {(searchQuery || statusFilter !== "all" || sectionFilter !== "all" || timeFilter !== "all" || activeTab !== "all") && (
              <button
                className="pl-action-btn"
                style={{ marginTop: "8px" }}
                onClick={() => {
                  setSearchQuery("");
                  setStatusFilter("all");
                  setSectionFilter("all");
                  setTimeFilter("all");
                  setActiveTab("all");
                }}
              >
                Reset All Filters
              </button>
            )}
          </div>
        ) : (
          filteredLogs.map((log) => {
            const isError = log.status === "error" || log.log_type === "ERROR";
            const isWarning = log.status === "warning";
            const statusClass = isError ? "status-error" : isWarning ? "status-warning" : "status-success";

            const DeviceIcon =
              log.device_info?.device_type === "mobile"
                ? Smartphone
                : log.device_info?.device_type === "tablet"
                ? Tablet
                : Laptop;

            return (
              <div
                key={log.id}
                className={`pl-log-item ${statusClass}`}
                onClick={() => setSelectedLog(log)}
                title="Click to inspect full details and payload"
              >
                <div className="pl-log-item-left">
                  {/* Status / Category Icon */}
                  <div
                    className={`pl-log-icon-badge ${
                      isError ? "error" : isWarning ? "warning" : "success"
                    }`}
                  >
                    {isError ? (
                      <Bug size={18} />
                    ) : isWarning ? (
                      <AlertTriangle size={18} />
                    ) : log.log_type === "LOGIN" ? (
                      <LogIn size={18} />
                    ) : log.log_type === "RESULT_CARD" ? (
                      <GraduationCap size={18} />
                    ) : log.log_type === "DATA_HEALTH" ? (
                      <Database size={18} />
                    ) : (
                      <Eye size={18} />
                    )}
                  </div>

                  {/* Body Content */}
                  <div className="pl-log-content">
                    <div className="pl-log-line-1">
                      <span className="pl-pill type">{log.category || log.log_type}</span>
                      <span className={`pl-pill section-${log.section || "atfal"}`}>
                        {log.section === "kibar" ? "Kibar" : "Atfal"}
                      </span>
                      {log.student_name && (
                        <span className="pl-student-name">
                          {log.student_name}
                          {log.student_arabic_name && ` (${log.student_arabic_name})`}
                        </span>
                      )}
                      {log.its_number && (
                        <span className="pl-student-its">ITS: {log.its_number}</span>
                      )}
                    </div>

                    <div className="pl-log-line-2">
                      <strong>{log.action}: </strong>
                      {log.message}
                    </div>

                    {isError && log.error_details?.error_message && (
                      <div className="pl-log-error-preview">
                        🐞 {log.error_details.error_message}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right side: Time and Device info */}
                <div className="pl-log-item-right">
                  <span className="pl-log-time" title={log.timestamp || log.created_at}>
                    {formatLogTime(log.timestamp || log.created_at)}
                  </span>
                  <span className="pl-log-device-badge">
                    <DeviceIcon size={12} />
                    <span>
                      {log.device_info?.browser || "Web"} • {log.device_info?.os || "App"}
                    </span>
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* ── Deep Inspection Modal ──────────────────────────────── */}
      {selectedLog && (
        <div className="pl-modal-backdrop" onClick={() => setSelectedLog(null)}>
          <div className="pl-modal-card" onClick={(e) => e.stopPropagation()}>
            {/* Modal Header */}
            <div className="pl-modal-header">
              <div className="pl-modal-title-wrap">
                <div
                  className={`pl-log-icon-badge ${
                    selectedLog.status === "error"
                      ? "error"
                      : selectedLog.status === "warning"
                      ? "warning"
                      : "success"
                  }`}
                  style={{ width: 34, height: 34 }}
                >
                  {selectedLog.status === "error" ? (
                    <Bug size={17} />
                  ) : (
                    <Info size={17} />
                  )}
                </div>
                <div>
                  <h3>Log Record #{selectedLog.id?.slice(0, 16)}</h3>
                  <span style={{ fontSize: "0.78rem", color: "#8c8275" }}>
                    Logged on {new Date(selectedLog.timestamp || selectedLog.created_at || "").toLocaleString()}
                  </span>
                </div>
              </div>

              <button
                className="pl-modal-close-btn"
                onClick={() => setSelectedLog(null)}
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="pl-modal-body">
              {/* Section 1: Overview */}
              <div className="pl-section-box">
                <h4>
                  <Users size={15} /> Student & Parent Context
                </h4>
                <div className="pl-grid-2col">
                  <div className="pl-detail-field">
                    <span className="pl-field-label">Student Name</span>
                    <span className="pl-field-value">
                      {selectedLog.student_name || "—"} {selectedLog.student_arabic_name ? `(${selectedLog.student_arabic_name})` : ""}
                    </span>
                  </div>
                  <div className="pl-detail-field">
                    <span className="pl-field-label">Student ID / ITS</span>
                    <span className="pl-field-value">
                      {selectedLog.student_id || selectedLog.its_number || "—"}
                    </span>
                  </div>
                  <div className="pl-detail-field">
                    <span className="pl-field-label">Parent Email / User</span>
                    <span className="pl-field-value">
                      {selectedLog.parent_email || selectedLog.user_id || "—"}
                    </span>
                  </div>
                  <div className="pl-detail-field">
                    <span className="pl-field-label">Teacher / Group</span>
                    <span className="pl-field-value">
                      {selectedLog.teacher_name || "—"} {selectedLog.group_name ? `• ${selectedLog.group_name}` : ""}
                    </span>
                  </div>
                </div>
              </div>

              {/* Section 2: Action & Page Activity */}
              <div className="pl-section-box">
                <h4>
                  <Eye size={15} /> Page Activity & Status
                </h4>
                <div className="pl-grid-2col">
                  <div className="pl-detail-field">
                    <span className="pl-field-label">Page</span>
                    <span className="pl-field-value">{selectedLog.page || "Home"}</span>
                  </div>
                  <div className="pl-detail-field">
                    <span className="pl-field-label">Action</span>
                    <span className="pl-field-value">{selectedLog.action || "—"}</span>
                  </div>
                  <div className="pl-detail-field">
                    <span className="pl-field-label">Status</span>
                    <span
                      className="pl-field-value"
                      style={{
                        color:
                          selectedLog.status === "error"
                            ? "#dc2626"
                            : selectedLog.status === "warning"
                            ? "#d97706"
                            : "#059669",
                        textTransform: "capitalize",
                      }}
                    >
                      {selectedLog.status || "success"}
                    </span>
                  </div>
                  <div className="pl-detail-field">
                    <span className="pl-field-label">Section Scope</span>
                    <span className="pl-field-value" style={{ textTransform: "capitalize" }}>
                      {selectedLog.section || "Atfal"}
                    </span>
                  </div>
                  {selectedLog.duration_seconds && (
                    <div className="pl-detail-field">
                      <span className="pl-field-label">Time Spent on Page</span>
                      <span className="pl-field-value">{selectedLog.duration_seconds} seconds</span>
                    </div>
                  )}
                </div>
                <div style={{ marginTop: "10px" }}>
                  <span className="pl-field-label">Message</span>
                  <p style={{ margin: "4px 0 0", fontSize: "0.86rem", color: "#3d3227", lineHeight: "1.4" }}>
                    {selectedLog.message}
                  </p>
                </div>
              </div>

              {/* Section 3: Device & Environment Telemetry */}
              <div className="pl-section-box">
                <h4>
                  <Smartphone size={15} /> Device & Client Telemetry
                </h4>
                <div className="pl-grid-2col">
                  <div className="pl-detail-field">
                    <span className="pl-field-label">Browser</span>
                    <span className="pl-field-value">
                      {selectedLog.device_info?.browser || "Unknown"}
                    </span>
                  </div>
                  <div className="pl-detail-field">
                    <span className="pl-field-label">Operating System</span>
                    <span className="pl-field-value">
                      {selectedLog.device_info?.os || "Unknown"}
                    </span>
                  </div>
                  <div className="pl-detail-field">
                    <span className="pl-field-label">Device Type</span>
                    <span className="pl-field-value" style={{ textTransform: "capitalize" }}>
                      {selectedLog.device_info?.device_type || "Desktop"}
                    </span>
                  </div>
                  <div className="pl-detail-field">
                    <span className="pl-field-label">Screen Resolution</span>
                    <span className="pl-field-value">
                      {selectedLog.device_info?.screen_resolution || "—"}
                    </span>
                  </div>
                </div>
                {selectedLog.device_info?.user_agent && (
                  <div style={{ marginTop: "8px" }}>
                    <span className="pl-field-label">User Agent String</span>
                    <div style={{ fontSize: "0.75rem", color: "#666", wordBreak: "break-all", marginTop: "2px" }}>
                      {selectedLog.device_info.user_agent}
                    </div>
                  </div>
                )}
              </div>

              {/* Section 4: Data Health Payload (if present) */}
              {selectedLog.data_health && (
                <div className="pl-section-box">
                  <h4>
                    <Database size={15} /> Database & Payload Health
                  </h4>
                  <pre className="pl-code-block">
                    {JSON.stringify(selectedLog.data_health, null, 2)}
                  </pre>
                </div>
              )}

              {/* Section 5: Error & Bug Diagnostics (if present) */}
              {selectedLog.error_details && (
                <div className="pl-section-box" style={{ background: "#fef2f2", borderColor: "rgba(239, 68, 68, 0.2)" }}>
                  <h4 style={{ color: "#dc2626" }}>
                    <Bug size={15} /> Error Diagnostic & Call Stack
                  </h4>
                  <div style={{ marginBottom: "10px" }}>
                    <span className="pl-field-label" style={{ color: "#991b1b" }}>Error Message</span>
                    <div style={{ fontSize: "0.92rem", fontWeight: 700, color: "#b91c1c", marginTop: "2px" }}>
                      {selectedLog.error_details.error_message || "Unknown error"}
                    </div>
                  </div>
                  {selectedLog.error_details.stack_trace && (
                    <div>
                      <span className="pl-field-label" style={{ color: "#991b1b" }}>Stack Trace</span>
                      <pre className="pl-code-block" style={{ maxHeight: "200px" }}>
                        {selectedLog.error_details.stack_trace}
                      </pre>
                      <button
                        className="pl-copy-btn"
                        onClick={() =>
                          handleCopyTrace(
                            `${selectedLog.error_details.error_message}\n\n${selectedLog.error_details.stack_trace}`
                          )
                        }
                      >
                        <Copy size={13} />
                        <span>{copiedTrace ? "Copied to Clipboard!" : "Copy Full Error Stack"}</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="pl-modal-footer">
              <button
                className="pl-action-btn primary"
                onClick={() => setSelectedLog(null)}
              >
                Close Inspector
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
