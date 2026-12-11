import React, { useState, useEffect, useMemo } from "react";
import "./AtfalLeagueAdminInfographic.css";
import { supabase } from "../supabaseClient";
import { firebaseApp } from "../firebase/config";
import { collection, onSnapshot, getFirestore } from "firebase/firestore";
import {
  Calendar,
  Sparkles,
  Trophy,
  CheckCircle2,
  Clock,
  Search,
  Users,
  Filter,
  ArrowUpDown,
  ChevronRight,
  Award,
  AlertCircle,
  Gem,
  BookOpen,
  Lock,
  ShieldCheck,
  Download,
  FileSpreadsheet,
  Crown,
  Medal,
  Check,
} from "lucide-react";
import AtfalLeagueLockModal from "./AtfalLeagueLockModal";
import {
  MONTHS_CONFIG,
  calculateStudentMonthlyGems,
  getMonthlyTop3
} from "../utils/atfalLeagueUtils";
import { cleanPhotoUrl } from "../utils/imageUtils";

export default function AtfalLeagueAdminInfographic({
  students = [],
  teacherProfiles = [],
  portalAccessList = [],
  isDarkMode = false,
  showRoster = true,
  onNavigateToTracking = null,
  initialMonth = "safar",
}) {
  const [selectedMonthId, setSelectedMonthId] = useState(initialMonth || "safar");
  const [selectedWeek, setSelectedWeek] = useState("all"); // "all" | "week1" | "week2" | "week3" | "week4"
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const [exportSuccess, setExportSuccess] = useState(false);
  const [leagueEntries, setLeagueEntries] = useState([]);
  const [childProfilesMap, setChildProfilesMap] = useState({});
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all"); // 'all' | 'filled' | 'pending' | 'top'
  const [sortBy, setSortBy] = useState("gems-desc"); // 'gems-desc' | 'gems-asc' | 'name'
  const [showLockModal, setShowLockModal] = useState(false);

  // Reset week filter when month changes to ensure fresh view
  useEffect(() => {
    setSelectedWeek("all");
  }, [selectedMonthId]);

  // 1. Subscribe in real-time to atfal_gem_league in Firestore
  useEffect(() => {
    let unsub = () => { };
    try {
      const db = getFirestore(firebaseApp);
      const colRef = collection(db, "atfal_gem_league");
      unsub = onSnapshot(
        colRef,
        (snap) => {
          const list = [];
          snap.forEach((d) => {
            const data = d.data();
            list.push({
              ...data,
              student_id: String(data.student_id || d.id || "").trim(),
              student_name: data.student_name || "Student",
              photo_url: data.photo_url || data.photoUrl || data.avatar_url || null,
            });
          });
          setLeagueEntries(list);
        },
        (err) => {
          console.warn("Admin Infographic Firestore note:", err);
          supabase
            .from("atfal_gem_league")
            .select("*")
            .then(({ data }) => {
              if (data && data.length > 0) setLeagueEntries(data);
            })
            .catch(() => { });
        }
      );
    } catch (_e) {
      supabase
        .from("atfal_gem_league")
        .select("*")
        .then(({ data }) => {
          if (data && data.length > 0) setLeagueEntries(data);
        })
        .catch(() => { });
    }
    return () => unsub();
  }, []);

  // 2. Subscribe to child_profiles to resolve authentic profile pictures and fallback gem_league docs
  useEffect(() => {
    let unsub = () => { };
    try {
      const db = getFirestore(firebaseApp);
      const cpCol = collection(db, "child_profiles");
      unsub = onSnapshot(
        cpCol,
        (snap) => {
          const map = {};
          snap.forEach((d) => {
            const data = d.data();
            const sid = String(data.student_id || d.id || "").trim();
            if (sid) {
              map[sid] = {
                photo: cleanPhotoUrl(data.photo_url || data.photoUrl || data.avatar_url || data.photo || "") || null,
                gem_league: data.gem_league || null,
                full_name: data.full_name || data.name || data.student_name || null,
              };
            }
          });
          setChildProfilesMap(map);
        },
        () => {
          supabase
            .from("child_profiles")
            .select("student_id, photo_url, full_name, gem_league")
            .then(({ data }) => {
              if (data) {
                const map = {};
                data.forEach((d) => {
                  const sid = String(d.student_id || "").trim();
                  if (sid) {
                    map[sid] = {
                      photo: cleanPhotoUrl(d.photo_url || "") || null,
                      gem_league: d.gem_league || null,
                      full_name: d.full_name || null,
                    };
                  }
                });
                setChildProfilesMap(map);
              }
            })
            .catch(() => { });
        }
      );
    } catch (_e) { }
    return () => unsub();
  }, []);

  // 3. Listen to local broadcast updates for 0ms reflection when teacher saves
  useEffect(() => {
    const handleUpdate = (e) => {
      const { studentId, payload } = e.detail || {};
      if (!studentId || !payload) return;
      setLeagueEntries((prev) => {
        const idx = prev.findIndex((item) => String(item.student_id) === String(studentId));
        if (idx !== -1) {
          const next = [...prev];
          next[idx] = { ...next[idx], ...payload };
          return next;
        }
        return [...prev, payload];
      });
    };
    window.addEventListener("atfal-gem-league-updated", handleUpdate);
    return () => window.removeEventListener("atfal-gem-league-updated", handleUpdate);
  }, []);

  // 4. Determine list of effective Atfal students
  const effectiveAtfalStudents = useMemo(() => {
    // If students passed from AdminApp, use them; filter out Kibar if marked
    const source = (students && students.length > 0) ? students : leagueEntries;
    const map = new Map();

    source.forEach((st) => {
      const sid = String(st.student_id || st.id || "").trim();
      if (!sid || sid.startsWith("benchmark-")) return;

      const groupName = st.group_name || st.group || "Atfal";
      // Skip strictly Kibar students if explicitly marked
      if (typeof groupName === "string" && groupName.toLowerCase().includes("kibar")) {
        return;
      }

      const name = st.name || st.student_name || st.full_name || "Student";
      const cleanPhoto = cleanPhotoUrl(
        st.photo_url ||
        st.photoUrl ||
        st.avatar_url ||
        st.photo ||
        childProfilesMap[sid]?.photo ||
        ""
      );

      map.set(sid, {
        id: sid,
        name,
        group: groupName,
        its: st.its_id || st.its || "",
        teacherName: st.teacher_name || st.teacherName || "Muhaffiz",
        photo: (cleanPhoto && !cleanPhoto.includes("unsplash.com")) ? cleanPhoto : null,
      });
    });

    // Also include any students present in leagueEntries that weren't in students prop
    leagueEntries.forEach((entry) => {
      const sid = String(entry.student_id || entry.id || "").trim();
      if (!sid || map.has(sid) || sid.startsWith("benchmark-")) return;
      const entryPhoto = cleanPhotoUrl(entry.photo_url || entry.photoUrl || entry.avatar_url || entry.photo || childProfilesMap[sid]?.photo || "");
      map.set(sid, {
        id: sid,
        name: entry.student_name || "Student",
        group: entry.group_name || entry.group || "Atfal",
        its: entry.its_id || entry.its || "",
        teacherName: entry.teacher_name || "Muhaffiz",
        photo: (entryPhoto && !entryPhoto.includes("unsplash.com")) ? entryPhoto : null,
      });
    });

    return Array.from(map.values());
  }, [students, leagueEntries, childProfilesMap]);

  // 5. Month-Wise Completion Infographic Matrix (Calculated for all 6 Islamic Months)
  const monthWiseInfographics = useMemo(() => {
    const totalStudentsCount = effectiveAtfalStudents.length || 1;

    return MONTHS_CONFIG.map((month) => {
      let filledCount = 0;
      let totalGemsInMonth = 0;
      let topScorer = null;
      let highestGems = -1;

      effectiveAtfalStudents.forEach((student) => {
        // Find league doc
        const entry =
          leagueEntries.find((e) => String(e.student_id) === String(student.id)) ||
          childProfilesMap[student.id]?.gem_league ||
          null;

        const mData = entry?.months?.[month.id] || null;
        const calc = calculateStudentMonthlyGems(mData);

        if (calc.isFilled) {
          filledCount++;
        }
        totalGemsInMonth += calc.totalGems;

        if (calc.totalGems > highestGems && calc.totalGems > 0) {
          highestGems = calc.totalGems;
          topScorer = {
            name: student.name,
            gems: calc.totalGems,
            photo: student.photo,
          };
        }
      });

      const completionPct = Math.round((filledCount / totalStudentsCount) * 100);
      const avgGems = filledCount > 0 ? Math.round(totalGemsInMonth / filledCount) : 0;

      return {
        ...month,
        filledCount,
        totalStudentsCount: effectiveAtfalStudents.length,
        completionPct,
        totalGemsInMonth,
        avgGems,
        topScorer,
        status:
          completionPct === 100
            ? "completed"
            : completionPct > 0
              ? "in-progress"
              : "pending",
      };
    });
  }, [effectiveAtfalStudents, leagueEntries, childProfilesMap]);

  // Active month metadata
  const activeMonthInfo = useMemo(() => {
    return (
      monthWiseInfographics.find((m) => m.id === selectedMonthId) ||
      monthWiseInfographics[0]
    );
  }, [monthWiseInfographics, selectedMonthId]);

  // 6. Detailed Student Roster with Month Score Breakdown (out of 480)
  const studentRosterWithScores = useMemo(() => {
    return effectiveAtfalStudents.map((student) => {
      const entry =
        leagueEntries.find((e) => String(e.student_id) === String(student.id)) ||
        childProfilesMap[student.id]?.gem_league ||
        null;

      const mData = entry?.months?.[selectedMonthId] || null;
      const calc = calculateStudentMonthlyGems(mData);

      return {
        ...student,
        gems: calc.totalGems,
        maxGems: 480,
        isFilled: calc.isFilled,
        weeks: calc.weeks,
        teacherName: entry?.teacher_name || student.teacherName || "Muhaffiz",
      };
    });
  }, [effectiveAtfalStudents, leagueEntries, childProfilesMap, selectedMonthId]);

  const WEEK_KEYS = ["week1", "week2", "week3", "week4"];
  const WEEK_CONFIG = {
    week1: { label: "Week 1", arabic: "الأسبوع الأول", num: 1, short: "W1" },
    week2: { label: "Week 2", arabic: "الأسبوع الثاني", num: 2, short: "W2" },
    week3: { label: "Week 3", arabic: "الأسبوع الثالث", num: 3, short: "W3" },
    week4: { label: "Week 4", arabic: "الأسبوع الرابع", num: 4, short: "W4" },
  };

  // Calculate top performer for every week of the selected month
  const weekToppers = useMemo(() => {
    const res = {};
    WEEK_KEYS.forEach((wkKey) => {
      const candidates = studentRosterWithScores
        .map((s) => ({
          student: s,
          score: Number(s.weeks?.[wkKey]?.total) || 0,
          post_it: Number(s.weeks?.[wkKey]?.post_it) || 0,
          activity: Number(s.weeks?.[wkKey]?.activity) || 0,
        }))
        .filter((c) => c.score > 0)
        .sort(
          (a, b) =>
            b.score - a.score ||
            b.student.gems - a.student.gems ||
            a.student.name.localeCompare(b.student.name)
        );

      if (candidates.length > 0) {
        const topScore = candidates[0].score;
        const tiedStudents = candidates.filter((c) => c.score === topScore);
        res[wkKey] = {
          topScorer: candidates[0],
          topScore,
          tiedCount: tiedStudents.length,
          allTied: tiedStudents,
          totalParticipants: candidates.length,
        };
      } else {
        res[wkKey] = null;
      }
    });
    return res;
  }, [studentRosterWithScores]);

  // Filtered & Sorted Student Roster
  const filteredStudents = useMemo(() => {
    let list = [...studentRosterWithScores];
    const isWeekMode = selectedWeek !== "all";

    // Search query filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.its.includes(q) ||
          s.group.toLowerCase().includes(q) ||
          s.teacherName.toLowerCase().includes(q)
      );
    }

    // Status filter
    if (statusFilter === "filled") {
      list = list.filter((s) =>
        isWeekMode ? (s.weeks?.[selectedWeek]?.total || 0) > 0 : s.isFilled
      );
    } else if (statusFilter === "pending") {
      list = list.filter((s) =>
        isWeekMode ? (s.weeks?.[selectedWeek]?.total || 0) === 0 : !s.isFilled
      );
    } else if (statusFilter === "top") {
      list = list.filter((s) =>
        isWeekMode
          ? (s.weeks?.[selectedWeek]?.total || 0) >= 80
          : s.gems >= 300
      );
    }

    // Sort order
    if (isWeekMode) {
      if (sortBy === "gems-desc") {
        list.sort(
          (a, b) =>
            (b.weeks?.[selectedWeek]?.total || 0) -
            (a.weeks?.[selectedWeek]?.total || 0) ||
            b.gems - a.gems ||
            a.name.localeCompare(b.name)
        );
      } else if (sortBy === "gems-asc") {
        list.sort(
          (a, b) =>
            (a.weeks?.[selectedWeek]?.total || 0) -
            (b.weeks?.[selectedWeek]?.total || 0) ||
            a.gems - b.gems ||
            a.name.localeCompare(b.name)
        );
      } else if (sortBy === "name") {
        list.sort((a, b) => a.name.localeCompare(b.name));
      }
    } else {
      if (sortBy === "gems-desc") {
        list.sort((a, b) => b.gems - a.gems || a.name.localeCompare(b.name));
      } else if (sortBy === "gems-asc") {
        list.sort((a, b) => a.gems - b.gems || a.name.localeCompare(b.name));
      } else if (sortBy === "name") {
        list.sort((a, b) => a.name.localeCompare(b.name));
      }
    }

    return list;
  }, [studentRosterWithScores, searchQuery, statusFilter, sortBy, selectedWeek]);

  // Excel (.xlsx) Export Handler
  const handleExportExcel = async () => {
    try {
      setIsExportingExcel(true);
      const ExcelJS =
        (await import("exceljs/dist/exceljs.min.js")).default ||
        (await import("exceljs")).default;
      const wb = new ExcelJS.Workbook();
      wb.creator = "Mauze Tahfeez Atfal";
      wb.lastModifiedBy = "Admin";
      wb.created = new Date();

      const isWeekMode = selectedWeek !== "all";
      const weekNum = isWeekMode ? selectedWeek.replace("week", "") : "";
      const monthLabel = activeMonthInfo.nameEn;

      const ws = wb.addWorksheet(
        isWeekMode
          ? `${monthLabel.substring(0, 15)} W${weekNum}`
          : `${monthLabel.substring(0, 20)} Month`,
        {
          views: [{ state: "frozen", ySplit: 4 }],
          pageSetup: {
            paperSize: 9,
            orientation: isWeekMode ? "portrait" : "landscape",
            fitToPage: true,
            fitToWidth: 1,
            fitToHeight: 0,
          },
        }
      );

      // Title Banner
      const lastColLetter = isWeekMode ? "K" : "T";
      ws.mergeCells(`A1:${lastColLetter}1`);
      const titleCell = ws.getCell("A1");
      titleCell.value = isWeekMode
        ? `RAWDAT TAHFEEZ AL ATFAL — HIFZ LEAGUE ${monthLabel.toUpperCase()} (WEEK ${weekNum} TOPPERS & LEADERBOARD)`
        : `RAWDAT TAHFEEZ AL ATFAL — HIFZ LEAGUE ${monthLabel.toUpperCase()} (FULL MONTH 4-WEEKS ROSTER)`;
      titleCell.font = {
        name: "Arial",
        size: 13,
        bold: true,
        color: { argb: "FFFFD700" },
      };
      titleCell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF152238" },
      };
      titleCell.alignment = { vertical: "middle", horizontal: "center" };
      ws.getRow(1).height = 36;

      // Subtitle
      ws.mergeCells(`A2:${lastColLetter}2`);
      const subCell = ws.getCell("A2");
      const topperInfo =
        isWeekMode && weekToppers[selectedWeek]
          ? ` • Week ${weekNum} Topper: ${weekToppers[selectedWeek].topScorer.student.name} (${weekToppers[selectedWeek].topScore}/120 Gems)`
          : "";
      subCell.value = `Exported on: ${new Date().toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      })} • Total Students: ${filteredStudents.length}${topperInfo}`;
      subCell.font = {
        name: "Arial",
        size: 9,
        italic: true,
        color: { argb: "FF64748B" },
      };
      subCell.alignment = { vertical: "middle", horizontal: "center" };
      ws.getRow(2).height = 20;

      ws.addRow([]); // Row 3 empty

      // Column Headers
      const headers = isWeekMode
        ? [
          "Rank",
          "Student Name",
          "ITS ID",
          "Group / Class",
          "Teacher",
          "Post-It Gems (60)",
          "Activity Gems (60)",
          `Week ${weekNum} Total (120)`,
          "Week %",
          "Distinction",
          "Month Total (480)",
        ]
        : [
          "Rank",
          "Student Name",
          "ITS ID",
          "Group / Class",
          "Teacher",
          "W1 Post-It (60)",
          "W1 Activity (60)",
          "W1 Total (120)",
          "W2 Post-It (60)",
          "W2 Activity (60)",
          "W2 Total (120)",
          "W3 Post-It (60)",
          "W3 Activity (60)",
          "W3 Total (120)",
          "W4 Post-It (60)",
          "W4 Activity (60)",
          "W4 Total (120)",
          "Month Total (480)",
          "Month %",
          "Distinction",
        ];

      const headerRow = ws.addRow(headers);
      headerRow.height = 28;
      headerRow.eachCell((cell) => {
        cell.font = {
          name: "Arial",
          size: 10,
          bold: true,
          color: { argb: "FFFFFFFF" },
        };
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FF1E293B" },
        };
        cell.alignment = {
          vertical: "middle",
          horizontal: "center",
          wrapText: true,
        };
        cell.border = {
          top: { style: "thin", color: { argb: "FFC5A059" } },
          bottom: { style: "medium", color: { argb: "FFC5A059" } },
          left: { style: "thin", color: { argb: "FF334155" } },
          right: { style: "thin", color: { argb: "FF334155" } },
        };
      });

      // Data Rows
      filteredStudents.forEach((student, idx) => {
        const rank = idx + 1;
        let rowValues = [];
        let highlightColor = null;

        if (isWeekMode) {
          const w = student.weeks?.[selectedWeek] || {
            post_it: 0,
            activity: 0,
            total: 0,
          };
          const weekPct = Math.round((w.total / 120) * 100);
          let distinction = "Not Filled";
          if (w.total > 0) {
            if (rank === 1) {
              distinction = "1st Place Topper 🏆";
              highlightColor = "FFFEF9C3";
            } else if (rank === 2) {
              distinction = "2nd Place 🥈";
              highlightColor = "FFF1F5F9";
            } else if (rank === 3) {
              distinction = "3rd Place 🥉";
              highlightColor = "FFFFEDD5";
            } else if (w.total >= 100) {
              distinction = "High Achiever ⭐";
            } else {
              distinction = "Completed ✓";
            }
          }

          rowValues = [
            `#${rank}`,
            student.name,
            student.its || "-",
            student.group,
            student.teacherName,
            w.post_it,
            w.activity,
            w.total,
            `${weekPct}%`,
            distinction,
            student.gems,
          ];
        } else {
          const w1 = student.weeks?.week1 || {
            post_it: 0,
            activity: 0,
            total: 0,
          };
          const w2 = student.weeks?.week2 || {
            post_it: 0,
            activity: 0,
            total: 0,
          };
          const w3 = student.weeks?.week3 || {
            post_it: 0,
            activity: 0,
            total: 0,
          };
          const w4 = student.weeks?.week4 || {
            post_it: 0,
            activity: 0,
            total: 0,
          };
          const monthPct = Math.round((student.gems / 480) * 100);

          let distinction = "Not Filled";
          if (student.isFilled) {
            if (rank === 1) {
              distinction = "1st Place Champion 🏆";
              highlightColor = "FFFEF9C3";
            } else if (rank === 2) {
              distinction = "2nd Place 🥈";
              highlightColor = "FFF1F5F9";
            } else if (rank === 3) {
              distinction = "3rd Place 🥉";
              highlightColor = "FFFFEDD5";
            } else if (student.gems >= 400) {
              distinction = "Star Achiever ⭐";
            } else {
              distinction = "Completed ✓";
            }
          }

          rowValues = [
            `#${rank}`,
            student.name,
            student.its || "-",
            student.group,
            student.teacherName,
            w1.post_it,
            w1.activity,
            w1.total,
            w2.post_it,
            w2.activity,
            w2.total,
            w3.post_it,
            w3.activity,
            w3.total,
            w4.post_it,
            w4.activity,
            w4.total,
            student.gems,
            `${monthPct}%`,
            distinction,
          ];
        }

        const dataRow = ws.addRow(rowValues);
        dataRow.height = 22;

        dataRow.eachCell((cell, colNumber) => {
          cell.font = { name: "Arial", size: 9 };
          if (colNumber === 2 || colNumber === 5) {
            cell.alignment = { vertical: "middle", horizontal: "left" };
          } else {
            cell.alignment = { vertical: "middle", horizontal: "center" };
          }

          if (highlightColor) {
            cell.fill = {
              type: "pattern",
              pattern: "solid",
              fgColor: { argb: highlightColor },
            };
          } else if (idx % 2 === 1) {
            cell.fill = {
              type: "pattern",
              pattern: "solid",
              fgColor: { argb: "FFF8FAFC" },
            };
          }

          cell.border = {
            top: { style: "thin", color: { argb: "FFE2E8F0" } },
            bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
            left: { style: "thin", color: { argb: "FFE2E8F0" } },
            right: { style: "thin", color: { argb: "FFE2E8F0" } },
          };
        });
      });

      // Auto-fit column widths
      ws.columns.forEach((col) => {
        let maxLen = 12;
        col.eachCell({ includeEmpty: false }, (cell, rowIdx) => {
          if (rowIdx > 3) {
            const val = String(cell.value || "");
            maxLen = Math.max(maxLen, val.length + 3);
          }
        });
        col.width = Math.min(32, Math.max(10, maxLen));
      });

      // Enable Auto-filter on header
      ws.autoFilter = `A4:${lastColLetter}${4 + filteredStudents.length}`;

      const buf = await wb.xlsx.writeBuffer();
      const blob = new Blob([buf], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });

      const dateStr = new Date().toISOString().split("T")[0];
      const safeMonth = activeMonthInfo.nameEn.replace(/[^a-zA-Z0-9]/g, "_");
      const fileName = isWeekMode
        ? `Hifz_League_${safeMonth}_Week_${weekNum}_Toppers_${dateStr}.xlsx`
        : `Hifz_League_${safeMonth}_Full_Month_Roster_${dateStr}.xlsx`;

      const { downloadFile } = await import("../downloadUtils");
      await downloadFile(blob, fileName);

      setExportSuccess(true);
      setTimeout(() => setExportSuccess(false), 4000);
    } catch (err) {
      console.error("Excel export error:", err);
      alert("Failed to export Excel: " + (err.message || "Unknown error"));
    } finally {
      setIsExportingExcel(false);
    }
  };

  // Overall statistics across all months
  const overallStats = useMemo(() => {
    const totalFilledMonths = monthWiseInfographics.reduce((acc, m) => acc + m.filledCount, 0);
    const totalPossibleSlots = (effectiveAtfalStudents.length * MONTHS_CONFIG.length) || 1;
    const overallRate = Math.round((totalFilledMonths / totalPossibleSlots) * 100);
    const totalGemsAll = monthWiseInfographics.reduce((acc, m) => acc + m.totalGemsInMonth, 0);

    const isDark =
      Boolean(isDarkMode) ||
      (typeof document !== "undefined" &&
        (document.body.classList.contains("dark") ||
          document.documentElement.classList.contains("dark")));

    return {
      overallRate,
      totalStudents: effectiveAtfalStudents.length,
      totalGemsAll,
      isDark,
    };
  }, [monthWiseInfographics, effectiveAtfalStudents, isDarkMode]);

  return (
    <div className={`atfal-admin-infographic-card card-appear ${overallStats.isDark ? "dark-theme" : ""}`}>
      {/* ----------------------------------------------------------------- */}
      {/* GRAND HERO HEADER WITH AUDIT METRICS */}
      {/* ----------------------------------------------------------------- */}
      <div className="infographic-hero-header">
        <div className="hero-left-col">
          <div className="hero-badge-icon-wrap">
            <Trophy size={26} className="hero-gold-trophy" />
          </div>
          <div>
            <div className="hero-title-row">
              <h2 className="hero-main-title">HIFZ GEM LEAGUE</h2>
              <span className="hero-year-tag">1448H ACADEMY AUDIT</span>
            </div>
            <p className="hero-subtext">
              Month-wise student completion infographic & teacher-filled marks tracking (out of 480 gems)
            </p>
          </div>
        </div>

        {/* Live Academy Overview Stats */}
        <div className="hero-stats-row">
          <div className="hero-stat-pill">
            <span className="stat-pill-label">Total Atfal</span>
            <strong className="stat-pill-val">{overallStats.totalStudents}</strong>
          </div>
          <div className="hero-stat-pill">
            <span className="stat-pill-label">Academy Completion</span>
            <strong className="stat-pill-val stat-green">{overallStats.overallRate}%</strong>
          </div>
          <div className="hero-stat-pill">
            <span className="stat-pill-label">Total Gems Awarded</span>
            <strong className="stat-pill-val stat-gold">{overallStats.totalGemsAll.toLocaleString()}</strong>
          </div>
        </div>
      </div>

      {/* ----------------------------------------------------------------- */}
      {/* 6-MONTH INTERACTIVE INFOGRAPHIC CARDS STRIP */}
      {/* ----------------------------------------------------------------- */}
      <div className="infographic-section-title-wrap">
        <div className="section-title-left">
          <Calendar size={18} />
          <h3 className="section-title-text">MONTH-WISE COMPLETION INFOGRAPHIC</h3>
          <span className="section-sub-pill">Click a month card to inspect all student marks</span>
        </div>
        <div className="section-title-right">
          <button
            type="button"
            className="league-lock-admin-trigger-btn"
            onClick={() => setShowLockModal(true)}
            title="Configure monthly and weekly lock permissions for teachers"
          >
            <Lock size={15} />
            <span>Lock & Entry Permissions</span>
          </button>
          <span className="active-month-reminder">
            Active: <strong>{activeMonthInfo.nameEn}</strong>
          </span>
        </div>
      </div>

      <div className="month-cards-infographic-grid">
        {monthWiseInfographics.map((month) => {
          const isSelected = selectedMonthId === month.id;
          return (
            <div
              key={month.id}
              className={`month-infographic-card ${isSelected ? "selected-month" : ""} status-${month.status}`}
              onClick={() => setSelectedMonthId(month.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") setSelectedMonthId(month.id);
              }}
            >
              {/* Card Top Strip */}
              <div className="month-card-top-row">
                <div className="month-gem-icon-halo">
                  <img src={month.gemImg} alt={month.nameEn} className="month-3d-gem" />
                </div>
                <div className="month-status-pill">
                  {month.status === "completed" ? (
                    <span className="tag-completed">
                      <CheckCircle2 size={12} /> 100% Done
                    </span>
                  ) : month.status === "in-progress" ? (
                    <span className="tag-in-progress">
                      <Clock size={12} /> In Progress
                    </span>
                  ) : (
                    <span className="tag-pending">
                      <AlertCircle size={12} /> Pending
                    </span>
                  )}
                </div>
              </div>

              {/* Month Name & Hijri */}
              <div className="month-card-name-group">
                <span className="month-card-ar">{month.nameAr}</span>
                <strong className="month-card-en">{month.nameEn}</strong>
              </div>

              {/* Completion Progress Gauge */}
              <div className="month-progress-block">
                <div className="progress-labels-row">
                  <span className="prog-label">Filled Progress</span>
                  <span className="prog-ratio">
                    <strong>{month.filledCount}</strong> / {month.totalStudentsCount} Students
                  </span>
                </div>
                <div className="month-progress-track">
                  <div
                    className="month-progress-bar"
                    style={{
                      width: `${month.completionPct}%`,
                      background:
                        month.completionPct === 100
                          ? "linear-gradient(90deg, #10b981, #34d399)"
                          : month.completionPct >= 50
                            ? "linear-gradient(90deg, #f59e0b, #fbbf24)"
                            : "linear-gradient(90deg, #3b82f6, #60a5fa)",
                    }}
                  />
                </div>
                <div className="prog-pct-sub">{month.completionPct}% Completed</div>
              </div>

              {/* Average & Top Scorer Snippet */}
              <div className="month-card-footer-stats">
                <div className="footer-stat-col">
                  <span className="footer-stat-label">Avg Gems:</span>
                  <strong className="footer-stat-val">{month.avgGems} / 480</strong>
                </div>
                {month.topScorer && (
                  <div className="footer-stat-col top-scorer-col" title={`Top Scorer: ${month.topScorer.name}`}>
                    <span className="footer-stat-label">Top:</span>
                    <strong className="footer-stat-val">{month.topScorer.name.split(" ")[0]} ({month.topScorer.gems}✦)</strong>
                  </div>
                )}
              </div>

              {/* Active Arrow Indicator */}
              {isSelected && (
                <div className="month-card-selected-indicator">
                  <span>{showRoster ? "Selected Month • View Roster Below" : "Selected Month • Open Tracking Below"}</span>
                  <ChevronRight size={14} />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* ----------------------------------------------------------------- */}
      {/* DETAILED STUDENT ROSTER FOR SELECTED MONTH */}
      {/* ----------------------------------------------------------------- */}
      {!showRoster ? (
        <div className="roster-preview-cta-strip">
          <div className="cta-strip-info">
            <div className="cta-strip-title">
              <span className="cta-strip-ar">{activeMonthInfo.nameAr}</span>
              <span className="cta-strip-en">{activeMonthInfo.nameEn} — Student Marks Roster</span>
            </div>
            <div className="cta-strip-sub">
              {activeMonthInfo.filledCount} of {activeMonthInfo.totalStudentsCount} Filled • Class Avg: {activeMonthInfo.avgGems}/480 Gems • Total: {activeMonthInfo.totalGemsInMonth} Gems
            </div>
          </div>
          {onNavigateToTracking && (
            <button
              type="button"
              className="cta-strip-action-btn"
              onClick={() => onNavigateToTracking(selectedMonthId)}
            >
              <Trophy size={16} /> Open Full Tracking & Student Marks <ChevronRight size={16} />
            </button>
          )}
        </div>
      ) : (
        <div className="month-details-roster-container">
          {/* --------------------------------------------------------------- */}
          {/* 4-WEEK TOPPERS SPOTLIGHT SHOWCASE STRIP                         */}
          {/* --------------------------------------------------------------- */}
          <div className="week-toppers-showcase-container">
            <div className="showcase-header-row">
              <div className="showcase-title-col">
                <div className="showcase-badge">
                  <Trophy size={14} className="trophy-gold" />
                  <span>4-WEEK TOPPERS SPOTLIGHT</span>
                </div>
                <h3 className="showcase-heading">
                  {activeMonthInfo.nameEn} • Every Week's Highest Scorer
                </h3>
                <p className="showcase-sub">
                  Select any week below to inspect its ranked leaderboard or export to Excel (scored out of 120 gems)
                </p>
              </div>

              <div className="showcase-actions-col">
                <button
                  type="button"
                  className={`week-filter-chip ${selectedWeek === "all" ? "active" : ""}`}
                  onClick={() => setSelectedWeek("all")}
                >
                  <Trophy size={13} />
                  <span>Full Month (480✦)</span>
                </button>
              </div>
            </div>

            <div className="week-toppers-grid">
              {WEEK_KEYS.map((wkKey) => {
                const cfg = WEEK_CONFIG[wkKey];
                const topperData = weekToppers[wkKey];
                const isSelected = selectedWeek === wkKey;

                return (
                  <div
                    key={wkKey}
                    className={`week-topper-card ${isSelected ? "selected-week" : ""} ${topperData ? "has-topper" : "is-empty"
                      }`}
                    onClick={() => setSelectedWeek(isSelected ? "all" : wkKey)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        setSelectedWeek(isSelected ? "all" : wkKey);
                      }
                    }}
                    title={`Click to filter roster by ${cfg.label}`}
                  >
                    {/* Card Top Pill */}
                    <div className="topper-card-top">
                      <span className="week-pill-badge">
                        <Calendar size={12} /> {cfg.label}
                      </span>
                      {topperData ? (
                        <span className="topper-crown-badge">
                          <Crown size={12} /> TOPPER
                        </span>
                      ) : (
                        <span className="topper-pending-badge">Awaiting Marks</span>
                      )}
                    </div>

                    {topperData ? (
                      <>
                        {/* Topper Student Row */}
                        <div className="topper-student-row">
                          <div className="topper-avatar-wrap">
                            {topperData.topScorer.student.photo ? (
                              <img
                                src={topperData.topScorer.student.photo}
                                alt={topperData.topScorer.student.name}
                                className="topper-avatar-img"
                                onError={(e) => {
                                  e.target.onerror = null;
                                  e.target.style.display = "none";
                                  const fb = e.target.parentElement?.querySelector(".topper-avatar-fallback");
                                  if (fb) fb.style.display = "flex";
                                }}
                              />
                            ) : null}
                            <div
                              className="topper-avatar-fallback"
                              style={{ display: topperData.topScorer.student.photo ? "none" : "flex" }}
                            >
                              {topperData.topScorer.student.name.charAt(0).toUpperCase()}
                            </div>
                            <span className="rank-1-chip">#1</span>
                          </div>
                          <div className="topper-student-info">
                            <h4 className="topper-student-name">
                              {topperData.topScorer.student.name}
                            </h4>
                            <div className="topper-student-sub">
                              {topperData.topScorer.student.its && (
                                <span className="topper-its">ITS: {topperData.topScorer.student.its}</span>
                              )}
                              <span className="topper-group">{topperData.topScorer.student.group}</span>
                            </div>
                          </div>
                        </div>

                        {/* Score Highlight Box */}
                        <div className="topper-score-box">
                          <div className="topper-score-num">
                            <span className="score-big">{topperData.topScore}</span>
                            <span className="score-denom">/ 120 GEMS</span>
                          </div>
                          <div className="topper-breakdown-mini">
                            <span title="Post-It Gems (out of 60)">
                              P: {topperData.topScorer.post_it}
                            </span>
                            <span className="sep">•</span>
                            <span title="Activity Gems (out of 60)">
                              A: {topperData.topScorer.activity}
                            </span>
                          </div>
                        </div>

                        {topperData.tiedCount > 1 && (
                          <div className="topper-tied-note">
                            +{topperData.tiedCount - 1} other student tied for 1st
                          </div>
                        )}

                        <div className="topper-card-footer">
                          <span className="topper-footer-action">
                            {isSelected ? "Active Filter • Showing Below" : "Tap to View Week Leaderboard"}
                          </span>
                          <ChevronRight size={13} />
                        </div>
                      </>
                    ) : (
                      <div className="topper-empty-body">
                        <Clock size={22} className="empty-clock-icon" />
                        <p className="empty-topper-text">No marks entered yet</p>
                        <span className="empty-sub">Awaiting teacher entries</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* --------------------------------------------------------------- */}
          {/* ROSTER HEADER & CONTROLS BAR                                    */}
          {/* --------------------------------------------------------------- */}
          <div className="roster-header-banner">
            <div className="roster-header-left">
              <div className="month-lead-badge">
                <span className="lead-ar">{activeMonthInfo.nameAr}</span>
                <h3 className="lead-en">
                  {activeMonthInfo.nameEn} —{" "}
                  {selectedWeek === "all"
                    ? "Full Month Student Marks Roster"
                    : `Week ${selectedWeek.replace("week", "")} Leaderboard & Toppers`}
                </h3>
              </div>
              <div className="roster-meta-tags">
                <span className="meta-tag filled-tag">
                  <CheckCircle2 size={13} /> {activeMonthInfo.filledCount} of {activeMonthInfo.totalStudentsCount} Filled
                </span>
                <span className="meta-tag avg-tag">
                  <Gem size={13} /> Class Avg: {activeMonthInfo.avgGems} / 480 Gems
                </span>
                <span className="meta-tag total-tag">
                  <Award size={13} /> Total Awarded: {activeMonthInfo.totalGemsInMonth} Gems
                </span>
              </div>
            </div>

            {/* Search and Filters */}
            <div className="roster-controls-right">
              {/* Search Input */}
              <div className="roster-search-box">
                <Search size={15} className="search-icon" />
                <input
                  type="text"
                  placeholder="Search child name, ITS, group..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="roster-search-input"
                />
              </div>

              {/* Status Filter Buttons */}
              <div className="roster-status-pills">
                <button
                  type="button"
                  className={`filter-pill ${statusFilter === "all" ? "active" : ""}`}
                  onClick={() => setStatusFilter("all")}
                >
                  All ({studentRosterWithScores.length})
                </button>
                <button
                  type="button"
                  className={`filter-pill filter-filled ${statusFilter === "filled" ? "active" : ""}`}
                  onClick={() => setStatusFilter("filled")}
                >
                  Filled ({studentRosterWithScores.filter((s) => s.isFilled).length})
                </button>
                <button
                  type="button"
                  className={`filter-pill filter-pending ${statusFilter === "pending" ? "active" : ""}`}
                  onClick={() => setStatusFilter("pending")}
                >
                  Pending ({studentRosterWithScores.filter((s) => !s.isFilled).length})
                </button>
                <button
                  type="button"
                  className={`filter-pill filter-top ${statusFilter === "top" ? "active" : ""}`}
                  onClick={() => setStatusFilter("top")}
                >
                  {selectedWeek === "all" ? "300+ Gems" : "80+ Gems"} (
                  {
                    studentRosterWithScores.filter((s) =>
                      selectedWeek === "all"
                        ? s.gems >= 300
                        : (s.weeks?.[selectedWeek]?.total || 0) >= 80
                    ).length
                  }
                  )
                </button>
              </div>

              {/* Sort Toggle */}
              <div className="roster-sort-box">
                <button
                  type="button"
                  className="sort-toggle-btn"
                  onClick={() => {
                    setSortBy((prev) =>
                      prev === "gems-desc"
                        ? "gems-asc"
                        : prev === "gems-asc"
                          ? "name"
                          : "gems-desc"
                    );
                  }}
                  title="Toggle Sort Order"
                >
                  <ArrowUpDown size={14} />
                  <span>
                    {sortBy === "gems-desc"
                      ? "Highest First"
                      : sortBy === "gems-asc"
                        ? "Lowest First"
                        : "Alphabetical"}
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* --------------------------------------------------------------- */}
          {/* WEEK SELECTOR TABS & EXCEL EXPORT BAR                           */}
          {/* --------------------------------------------------------------- */}
          <div className="roster-week-filter-bar">
            <div className="week-filter-tabs-col">
              <div className="week-filter-label-wrap">
                <Filter size={14} className="filter-icon" />
                <span className="week-filter-title">Filter by Week:</span>
              </div>
              <div className="week-filter-tabs">
                <button
                  type="button"
                  className={`week-tab-btn ${selectedWeek === "all" ? "active" : ""}`}
                  onClick={() => setSelectedWeek("all")}
                >
                  <Trophy size={13} />
                  <span>All Month (480✦)</span>
                </button>
                {WEEK_KEYS.map((wkKey, idx) => {
                  const isWkActive = selectedWeek === wkKey;
                  const t = weekToppers[wkKey];
                  return (
                    <button
                      key={wkKey}
                      type="button"
                      className={`week-tab-btn ${isWkActive ? "active" : ""}`}
                      onClick={() => setSelectedWeek(wkKey)}
                    >
                      <Calendar size={13} />
                      <span>Week {idx + 1}</span>
                      {t ? (
                        <span className="week-tab-score-chip">{t.topScore}✦ Top</span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Premium Excel Export Button */}
            <div className="week-export-col">
              <button
                type="button"
                className={`roster-excel-export-btn ${exportSuccess ? "export-success" : ""}`}
                onClick={handleExportExcel}
                disabled={isExportingExcel}
                title={
                  selectedWeek === "all"
                    ? `Export complete ${activeMonthInfo.nameEn} 4-week student marks roster to Excel (.xlsx)`
                    : `Export ${activeMonthInfo.nameEn} Week ${selectedWeek.replace("week", "")} leaderboard and toppers to Excel (.xlsx)`
                }
              >
                <FileSpreadsheet size={16} className="excel-sheet-icon" />
                <span>
                  {isExportingExcel
                    ? "Generating Excel..."
                    : exportSuccess
                      ? "Excel Downloaded ✓"
                      : selectedWeek === "all"
                        ? "Export Month to Excel"
                        : `Export Week ${selectedWeek.replace("week", "")} to Excel`}
                </span>
                <Download size={13} className="download-icon" />
              </button>
            </div>
          </div>

          {/* Student Cards Grid */}
          <div className="students-roster-grid">
            {filteredStudents.length === 0 ? (
              <div className="roster-empty-state">
                <Sparkles size={32} className="empty-sparkle" />
                <h4>No students matching your filter</h4>
                <p>Try clearing your search or switching to "All Students".</p>
                <button
                  type="button"
                  className="clear-filter-btn"
                  onClick={() => {
                    setSearchQuery("");
                    setStatusFilter("all");
                    setSelectedWeek("all");
                  }}
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              filteredStudents.map((child, index) => {
                const rank = index + 1;
                const isWeekMode = selectedWeek !== "all";
                const weekNum = isWeekMode ? selectedWeek.replace("week", "") : "";
                const weekData = isWeekMode
                  ? child.weeks?.[selectedWeek] || { post_it: 0, activity: 0, total: 0 }
                  : null;
                const currentScore = isWeekMode ? weekData.total : child.gems;
                const maxScore = isWeekMode ? 120 : child.maxGems;
                const isTop3 = sortBy === "gems-desc" && rank <= 3 && currentScore > 0;
                const rankClass = isTop3 ? `top-rank-${rank}` : "";
                const pct = Math.round((currentScore / maxScore) * 100);

                return (
                  <div
                    key={child.id}
                    className={`student-roster-card ${child.isFilled ? "filled-card" : "pending-card"
                      } ${rankClass}`}
                  >
                    {/* Card Header: Avatar, Name, Rank */}
                    <div className="card-header-row">
                      <div className="student-avatar-col">
                        {child.photo ? (
                          <img
                            src={child.photo}
                            alt={child.name}
                            className="roster-avatar-img"
                            onError={(e) => {
                              e.target.onerror = null;
                              e.target.style.display = "none";
                              const fb = e.target.parentElement?.querySelector(
                                ".roster-avatar-fallback"
                              );
                              if (fb) fb.style.display = "flex";
                            }}
                          />
                        ) : null}
                        <div
                          className="roster-avatar-fallback"
                          style={{ display: child.photo ? "none" : "flex" }}
                        >
                          {child.name.charAt(0).toUpperCase()}
                        </div>
                        <span className={`rank-badge rank-${rank}`}>
                          #{rank}
                        </span>
                      </div>

                      <div className="student-info-col">
                        <div className="student-name-row">
                          <h4 className="student-name-text">{child.name}</h4>
                          {isTop3 && (
                            <span className="trophy-tag">
                              <Trophy size={13} />{" "}
                              {rank === 1
                                ? isWeekMode
                                  ? `1st (W${weekNum} Topper)`
                                  : "1st"
                                : rank === 2
                                  ? isWeekMode
                                    ? `2nd (W${weekNum})`
                                    : "2nd"
                                  : isWeekMode
                                    ? `3rd (W${weekNum})`
                                    : "3rd"}
                            </span>
                          )}
                        </div>

                        <div className="student-meta-badges">
                          <span className="group-badge">{child.group}</span>
                          {child.its && <span className="its-badge">ITS: {child.its}</span>}
                          <span className="teacher-badge">
                            Teacher: {child.teacherName}
                          </span>
                        </div>
                      </div>

                      {/* Status Pill */}
                      <div className="status-col">
                        {(isWeekMode ? weekData.total > 0 : child.isFilled) ? (
                          <span className="badge-status-filled">
                            <CheckCircle2 size={13} /> {isWeekMode ? `W${weekNum} Scored` : "Filled"}
                          </span>
                        ) : (
                          <span className="badge-status-pending">
                            <AlertCircle size={13} /> Not Filled
                          </span>
                        )}
                      </div>
                    </div>

                    {/* 4 Weeks Detailed Score Breakdown */}
                    <div className="card-weeks-breakdown-row">
                      {["week1", "week2", "week3", "week4"].map((wkKey, wIdx) => {
                        const w = child.weeks?.[wkKey] || { post_it: 0, activity: 0, total: 0 };
                        const isWkFilled = w.total > 0;
                        const isThisWeekActive = isWeekMode && selectedWeek === wkKey;

                        return (
                          <div
                            key={wkKey}
                            className={`week-mini-cell ${isWkFilled ? "week-scored" : "week-empty"
                              } ${isThisWeekActive ? "active-filtered-week" : ""}`}
                            onClick={() => setSelectedWeek(wkKey)}
                            title={`Click to filter by Week ${wIdx + 1}`}
                          >
                            <div className="week-mini-header">
                              <span className="week-mini-num">W{wIdx + 1}</span>
                              <span className="week-mini-total">{w.total}/120</span>
                            </div>
                            <div className="week-mini-items">
                              <span className="item-post-it" title="Post-It Gems (out of 60)">
                                P: {w.post_it}
                              </span>
                              <span className="item-sep">•</span>
                              <span className="item-activity" title="Activity Gems (out of 60)">
                                A: {w.activity}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Total Score Progress Bar */}
                    <div className="card-total-progress-wrap">
                      <div className="total-score-row">
                        <span className="score-label">
                          {isWeekMode ? `Week ${weekNum} Score:` : "Monthly Total:"}
                        </span>
                        <div className="score-val-group">
                          <strong className="gems-hero-val">{currentScore}</strong>
                          <span className="denom-label">/ {maxScore} GEMS</span>
                        </div>
                      </div>

                      <div className="total-progress-track">
                        <div
                          className={`total-progress-bar bar-${isTop3 ? "gold" : (isWeekMode ? weekData.total > 0 : child.isFilled) ? "emerald" : "pending"
                            }`}
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                      <div className="progress-sub-percent">
                        <span>
                          {pct}% of {isWeekMode ? `Week ${weekNum}` : "maximum"} score
                        </span>
                        {isWeekMode ? (
                          <span className="month-cumulative-pill">
                            Month Total: {child.gems}/480✦
                          </span>
                        ) : (
                          child.gems >= 400 && (
                            <span className="star-distinction">✦ High Achiever</span>
                          )
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Admin League Lock Modal */}
      <AtfalLeagueLockModal
        isOpen={showLockModal}
        onClose={() => setShowLockModal(false)}
        teacherProfiles={teacherProfiles}
        portalAccessList={portalAccessList}
        isDarkMode={overallStats.isDark}
      />
    </div>
  );
}
