import React, { useMemo, useState } from "react";
import {
  TrendingUp,
  Award,
  BookOpen,
  Trophy,
  Medal,
  ChevronDown,
  Calendar,
} from "lucide-react";
import { calculateMarhalaRanks, getStudentMarhala } from "../utils/marhalaRanking.js";
import { cleanPhotoUrl } from "../utils/imageUtils.js";
import "./TeacherResultBoard.css";

function calcEffectiveScore(res) {
  if (!res) return 0;
  const ts = Number(res.total_score);
  if (Number.isFinite(ts) && ts > 0) return ts;
  const m = Number(res.murajazah) || 0;
  const jh = Number(res.juz_hali) || 0;
  const jd = Number(res.jadeed) || 0;
  const tk = Number(res.takhteet) || 0;
  return m + jh + jd + tk;
}

function formatTotalJadeed(res) {
  if (!res) return "—";
  const rawPages =
    res.total_jadeed_pages !== undefined && res.total_jadeed_pages !== null
      ? String(res.total_jadeed_pages).trim()
      : "";
  const rawUnit = String(res.total_jadeed_unit || "صفه").trim();
  if (rawPages !== "") {
    if (
      rawPages.includes("صفه") ||
      rawPages.includes("صفحہ") ||
      rawPages.includes("سطر") ||
      rawPages.toLowerCase().includes("safah") ||
      rawPages.toLowerCase().includes("satar")
    ) {
      return rawPages;
    }
    return `${rawPages} ${rawUnit}`;
  }
  if (res.total_jadeed) return String(res.total_jadeed).trim();
  if (res.jadeed !== undefined && res.jadeed !== null && res.jadeed !== "") {
    return String(res.jadeed);
  }
  return "—";
}

function getInitials(name) {
  const parts = String(name || "S").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ""}${parts[1][0] || ""}`.toUpperCase();
}

export default function TeacherResultBoard({
  groupStudents = [],
  allStudents = [],
  weeklyResults = [],
  teacherName = "",
  selectedGroup = "All",
}) {
  const [openIds, setOpenIds] = useState(() => new Set());

  // Compute full Rank Preview table across all students so Overall Rank & Marhala Rank
  // match the Admin Rank Preview table identically, then project onto teacher's group.
  const { groupRows, summary } = useMemo(() => {
    const pool = (allStudents && allStudents.length > 0 ? allStudents : groupStudents) || [];

    const resolvedPool = pool.map((s) => {
      let res = s.latestResult;
      if (
        !res ||
        Object.keys(res).length === 0 ||
        (!res.week_date &&
          res.total_score === undefined &&
          res.murajazah === undefined &&
          res.juz_hali === undefined &&
          res.jadeed === undefined)
      ) {
        const sId = String(s.student_id || s.id || "").trim().toLowerCase();
        const sIts = String(s.its || s.its_number || "").trim().toLowerCase();
        const sName = String(s.name || s.full_name || "")
          .trim()
          .toLowerCase()
          .replace(/\s+/g, " ");

        const matched = (weeklyResults || []).filter((r) => {
          if (!r?.week_date) return false;
          const rSid = String(r?.student_id ?? "").trim().toLowerCase();
          if (sId && rSid === sId) return true;
          if (sIts && rSid === sIts) return true;
          if (
            Array.isArray(s.allIds) &&
            s.allIds.some((aid) => String(aid).trim().toLowerCase() === rSid)
          ) {
            return true;
          }
          const rn = String(r?.student_name || r?.name || r?.full_name || "")
            .trim()
            .toLowerCase()
            .replace(/\s+/g, " ");
          return Boolean(sName && rn && (sName === rn || sName.includes(rn) || rn.includes(sName)));
        });

        if (matched.length > 0) {
          matched.sort((a, b) => new Date(b.week_date || 0) - new Date(a.week_date || 0));
          res = matched[0];
        } else {
          res = s.latestResult || null;
        }
      }

      return {
        ...s,
        latestResult: res,
        resolvedResult: res,
      };
    });

    let marhalaRankById = new Map();
    try {
      const mRes = calculateMarhalaRanks(resolvedPool, weeklyResults);
      marhalaRankById = mRes.marhalaRankById || new Map();
    } catch (_) {}

    const withScores = resolvedPool.map((s) => {
      const res = s.resolvedResult;
      const hasMarks = Boolean(
        res &&
          ((res.total_score !== undefined && res.total_score !== null && res.total_score !== "") ||
            (res.murajazah !== undefined && res.murajazah !== null && res.murajazah !== "") ||
            (res.juz_hali !== undefined && res.juz_hali !== null && res.juz_hali !== "") ||
            (res.jadeed !== undefined && res.jadeed !== null && res.jadeed !== "") ||
            (res.takhteet !== undefined && res.takhteet !== null && res.takhteet !== "")),
      );
      const hasWeekDates = Boolean(res?.from_date && (res?.till_date || res?.to_date || res?.week_date));
      const dataUpdated = hasMarks || hasWeekDates;

      const score = res ? calcEffectiveScore(res) : 0;
      const jadeed = Number(res?.jadeed) || 0;
      const jadeedPages =
        Number(String(res?.total_jadeed_pages ?? "").replace(/[^0-9.]/g, "")) || 0;
      const attendance = Number(res?.attendance_count) || 0;
      const totalJadeedDisplay = formatTotalJadeed(res);

      const key = String(s.student_id ?? s.id ?? "").trim().toLowerCase();
      const marhalaInfo = marhalaRankById.get(key) || {};
      const marhalaName = marhalaInfo.marhala || getStudentMarhala(s, res);
      const marhalaRank = marhalaInfo.rank || null;

      return {
        ...s,
        key,
        score,
        jadeed,
        jadeedPages,
        attendance,
        totalJadeedDisplay,
        marhalaName,
        marhalaRank,
        dataUpdated,
      };
    });

    withScores.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.jadeed !== a.jadeed) return b.jadeed - a.jadeed;
      if (b.jadeedPages !== a.jadeedPages) return b.jadeedPages - a.jadeedPages;
      return b.attendance - a.attendance;
    });

    const rankedMap = new Map();
    let prevRank = 1;
    withScores.forEach((s, idx) => {
      let currentRank = idx + 1;
      if (idx > 0) {
        const prev = withScores[idx - 1];
        if (
          prev.score === s.score &&
          prev.jadeed === s.jadeed &&
          prev.jadeedPages === s.jadeedPages &&
          prev.attendance === s.attendance
        ) {
          currentRank = prevRank;
        }
      }
      prevRank = currentRank;
      const overallRank = s.resolvedResult?.computedRank || currentRank;
      rankedMap.set(s.key, { ...s, overallRank });
    });

    const rows = (groupStudents || []).map((gs) => {
      const gKey = String(gs.student_id ?? gs.id ?? "").trim().toLowerCase();
      const hit = rankedMap.get(gKey);
      if (hit) return hit;
      const res = gs.latestResult || null;
      return {
        ...gs,
        key: gKey,
        score: res ? calcEffectiveScore(res) : 0,
        totalJadeedDisplay: formatTotalJadeed(res),
        overallRank: res?.computedRank || null,
        marhalaRank: null,
        marhalaName: getStudentMarhala(gs, res),
        dataUpdated: Boolean(res),
        resolvedResult: res,
      };
    });

    rows.sort((a, b) => {
      const ra = a.overallRank ?? 9999;
      const rb = b.overallRank ?? 9999;
      if (ra !== rb) return ra - rb;
      return String(a.name || a.full_name || "").localeCompare(
        String(b.name || b.full_name || ""),
      );
    });

    const graded = rows.filter((r) => r.dataUpdated);
    const avgScore =
      graded.length > 0
        ? Math.round(graded.reduce((sum, r) => sum + (Number(r.score) || 0), 0) / graded.length)
        : 0;
    const bestRank =
      graded.length > 0
        ? Math.min(...graded.map((r) => r.overallRank || 9999))
        : null;

    return {
      groupRows: rows,
      summary: {
        total: rows.length,
        graded: graded.length,
        avgScore,
        bestRank: bestRank && bestRank < 9999 ? `#${bestRank}` : "—",
      },
    };
  }, [allStudents, groupStudents, weeklyResults]);

  const toggleStudent = (id) => {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allOpen = groupRows.length > 0 && openIds.size === groupRows.length;
  const toggleAll = () => {
    if (allOpen) {
      setOpenIds(new Set());
    } else {
      setOpenIds(new Set(groupRows.map((r) => r.key)));
    }
  };

  return (
    <div className="trb-root">
      <div className="trb-hero">
        <div className="trb-hero-top">
          <div className="trb-title-wrap">
            <div className="trb-icon-badge">
              <TrendingUp size={22} />
            </div>
            <div>
              <h2 className="trb-title">Group Result Board</h2>
              <div className="trb-subtitle">
                <span className="trb-live-dot" />
                <span>
                  Synced live with Rank Preview
                  {selectedGroup && selectedGroup !== "All" ? ` • Group ${selectedGroup}` : ""}
                  {teacherName ? ` • ${teacherName}` : ""}
                </span>
              </div>
            </div>
          </div>

          {groupRows.length > 0 && (
            <button type="button" className="trb-toggle-all-btn" onClick={toggleAll}>
              {allOpen ? "Collapse All" : "Expand All"}
            </button>
          )}
        </div>

        <div className="trb-summary-grid">
          <div className="trb-summary-box">
            <div className="trb-summary-val">{summary.total}</div>
            <div className="trb-summary-lbl">Students</div>
          </div>
          <div className="trb-summary-box">
            <div className="trb-summary-val">
              {summary.graded} / {summary.total}
            </div>
            <div className="trb-summary-lbl">Graded</div>
          </div>
          <div className="trb-summary-box">
            <div className="trb-summary-val">{summary.graded > 0 ? summary.avgScore : "—"}</div>
            <div className="trb-summary-lbl">Avg Score</div>
          </div>
          <div className="trb-summary-box">
            <div className="trb-summary-val">{summary.bestRank}</div>
            <div className="trb-summary-lbl">Top Rank</div>
          </div>
        </div>
      </div>

      {groupRows.length === 0 ? (
        <div className="trb-empty">
          No students assigned to your group yet.
        </div>
      ) : (
        <div className="trb-list">
          {groupRows.map((st, idx) => {
            const isOpen = openIds.has(st.key);
            const displayName = st.name || st.full_name || "Student";
            const photoUrl = cleanPhotoUrl(
              st.photo_url || st.photoUrl || st.avatar_url || st.photo || "",
            );
            const res = st.resolvedResult;
            const weekLabel = res?.week_date || res?.till_date || res?.to_date || "";
            const wusoolJuz = res?.wusool_juz || st.juz || st.hifz?.juz || "";
            const wusoolSurah = res?.wusool_surah || st.surat || "";

            return (
              <div
                key={st.key || idx}
                className={`trb-item ${isOpen ? "open" : ""}`}
                style={{ animationDelay: `${Math.min(idx * 35, 280)}ms` }}
              >
                <button
                  type="button"
                  className="trb-name-bar"
                  onClick={() => toggleStudent(st.key)}
                  aria-expanded={isOpen}
                >
                  <div className="trb-name-left">
                    {photoUrl ? (
                      <img
                        src={photoUrl}
                        alt={displayName}
                        className="trb-avatar"
                        onError={(e) => {
                          e.currentTarget.style.display = "none";
                          const fb = e.currentTarget.nextElementSibling;
                          if (fb) fb.style.display = "flex";
                        }}
                      />
                    ) : null}
                    <div
                      className="trb-avatar-fallback"
                      style={{ display: photoUrl ? "none" : "flex" }}
                    >
                      {getInitials(displayName)}
                    </div>

                    <div className="trb-name-text">
                      <div className="trb-student-name">{displayName}</div>
                      <div className="trb-student-sub">
                        {st.marhalaName || "General"}
                        {wusoolJuz ? ` • Juz ${wusoolJuz}` : ""}
                      </div>
                    </div>
                  </div>

                  <div className="trb-name-right">
                    <span className={`trb-mini-pill ${st.dataUpdated ? "" : "pending"}`}>
                      {st.dataUpdated ? `#${st.overallRank} • ${st.score}` : "Pending"}
                    </span>
                    <ChevronDown size={18} className="trb-chevron" />
                  </div>
                </button>

                <div className="trb-collapse">
                  <div className="trb-collapse-inner">
                    <div className="trb-card-body">
                      <div className="trb-metrics-grid">
                        <div className="trb-metric-card score">
                          <div className="trb-metric-label">
                            <Award size={13} /> Total Score
                          </div>
                          <div className="trb-metric-value">
                            {st.dataUpdated ? st.score : "—"}
                          </div>
                          <div className="trb-metric-sub">
                            {st.dataUpdated ? "Weekly Total" : "Not filled yet"}
                          </div>
                        </div>

                        <div className="trb-metric-card jadeed">
                          <div className="trb-metric-label">
                            <BookOpen size={13} /> Total Jadeed
                          </div>
                          <div className="trb-metric-value">
                            {st.dataUpdated ? st.totalJadeedDisplay : "—"}
                          </div>
                          <div className="trb-metric-sub">
                            {res?.jadeed !== undefined && res?.jadeed !== null && st.dataUpdated
                              ? `Jadeed Marks: ${res.jadeed}`
                              : "Pages / Lines"}
                          </div>
                        </div>

                        <div className="trb-metric-card overall">
                          <div className="trb-metric-label">
                            <Trophy size={13} /> Overall Rank
                          </div>
                          <div className="trb-metric-value">
                            {st.dataUpdated && st.overallRank ? `#${st.overallRank}` : "—"}
                          </div>
                          <div className="trb-metric-sub">Rank Preview Sync</div>
                        </div>

                        <div className="trb-metric-card marhala">
                          <div className="trb-metric-label">
                            <Medal size={13} /> Marhala Rank
                          </div>
                          <div className="trb-metric-value">
                            {st.dataUpdated && st.marhalaRank ? `#${st.marhalaRank}` : "—"}
                          </div>
                          <div className="trb-metric-sub">{st.marhalaName || "General"}</div>
                        </div>
                      </div>

                      <div className="trb-card-footer">
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                          <Calendar size={13} />
                          {weekLabel ? `Week: ${weekLabel}` : "Awaiting weekly Mark Progress"}
                        </span>
                        <span>
                          {wusoolJuz || wusoolSurah
                            ? `Wusool: Juz ${wusoolJuz || "—"} ${wusoolSurah ? `• ${wusoolSurah}` : ""}`
                            : "Tap name bar to close"}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
