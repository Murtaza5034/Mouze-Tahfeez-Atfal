import React, { useState, useEffect, useMemo, useRef } from "react";
import "./AtfalLeagueTop3Card.css";
import { supabase } from "../supabaseClient";
import { callAtfalDb } from "../services/atfalDbApi";
import { onDataChange } from "../firebase/db";
import { collection, onSnapshot, getFirestore } from "firebase/firestore";
import { firebaseApp } from "../firebase/config";
import { auth } from "../firebase/auth";
import { onAuthStateChanged } from "firebase/auth";
import {
  Download,
  Calendar,
  Sparkles,
  Trophy,
  Award,
  Check,
  User
} from "lucide-react";
import { reshapeArabic } from "../utils/arabicReshaper";
import { MONTHS_CONFIG, getMonthlyTop3, getPodiumOrder } from "../utils/atfalLeagueUtils";
import { cleanPhotoUrl } from "../utils/imageUtils";

// Ornate Crown SVGs for Top 3 Podiums
const RoyalCrown = ({ rank }) => {
  if (rank === 1) {
    return (
      <svg className="league-crown-svg gold-crown" viewBox="0 0 48 32" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M4 26H44V29C44 30.1 43.1 31 42 31H6C4.9 31 4 30.1 4 29V26Z" fill="#d97706" />
        <path d="M4 25L10 11L18 20L24 4L30 20L38 11L44 25H4Z" fill="url(#goldCrownGrad)" stroke="#b45309" strokeWidth="1.2" />
        <circle cx="24" cy="4" r="3" fill="#fde047" stroke="#b45309" strokeWidth="1" />
        <circle cx="10" cy="11" r="2.5" fill="#fde047" stroke="#b45309" strokeWidth="1" />
        <circle cx="38" cy="11" r="2.5" fill="#fde047" stroke="#b45309" strokeWidth="1" />
        <circle cx="24" cy="18" r="2.2" fill="#10b981" filter="drop-shadow(0 0 3px #34d399)" />
        <defs>
          <linearGradient id="goldCrownGrad" x1="4" y1="4" x2="44" y2="31" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="35%" stopColor="#facc15" />
            <stop offset="70%" stopColor="#d97706" />
            <stop offset="100%" stopColor="#92400e" />
          </linearGradient>
        </defs>
      </svg>
    );
  }
  if (rank === 2) {
    return (
      <svg className="league-crown-svg silver-crown" viewBox="0 0 48 32" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M4 26H44V29C44 30.1 43.1 31 42 31H6C4.9 31 4 30.1 4 29V26Z" fill="#64748b" />
        <path d="M4 25L10 12L18 19L24 6L30 19L38 12L44 25H4Z" fill="url(#silverCrownGrad)" stroke="#475569" strokeWidth="1.2" />
        <circle cx="24" cy="6" r="2.8" fill="#f8fafc" stroke="#475569" strokeWidth="1" />
        <circle cx="10" cy="12" r="2.2" fill="#f8fafc" stroke="#475569" strokeWidth="1" />
        <circle cx="38" cy="12" r="2.2" fill="#f8fafc" stroke="#475569" strokeWidth="1" />
        <circle cx="24" cy="18" r="2" fill="#f43f5e" filter="drop-shadow(0 0 3px #fb7185)" />
        <defs>
          <linearGradient id="silverCrownGrad" x1="4" y1="6" x2="44" y2="31" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="35%" stopColor="#e2e8f0" />
            <stop offset="70%" stopColor="#94a3b8" />
            <stop offset="100%" stopColor="#475569" />
          </linearGradient>
        </defs>
      </svg>
    );
  }
  return (
    <svg className="league-crown-svg bronze-crown" viewBox="0 0 48 32" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M4 26H44V29C44 30.1 43.1 31 42 31H6C4.9 31 4 30.1 4 29V26Z" fill="#78350f" />
      <path d="M4 25L10 13L18 19L24 7L30 19L38 13L44 25H4Z" fill="url(#bronzeCrownGrad)" stroke="#78350f" strokeWidth="1.2" />
      <circle cx="24" cy="7" r="2.6" fill="#fed7aa" stroke="#78350f" strokeWidth="1" />
      <circle cx="10" cy="13" r="2" fill="#fed7aa" stroke="#78350f" strokeWidth="1" />
      <circle cx="38" cy="13" r="2" fill="#fed7aa" stroke="#78350f" strokeWidth="1" />
      <circle cx="24" cy="18" r="1.8" fill="#38bdf8" filter="drop-shadow(0 0 3px #38bdf8)" />
      <defs>
        <linearGradient id="bronzeCrownGrad" x1="4" y1="7" x2="44" y2="31" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffedd5" />
          <stop offset="35%" stopColor="#fb923c" />
          <stop offset="70%" stopColor="#c2410c" />
          <stop offset="100%" stopColor="#7c2d12" />
        </linearGradient>
      </defs>
    </svg>
  );
};

export default function AtfalLeagueTop3Card({
  isAdmin = false,
  isTeacher = false,
  showDownload = false,
  isDarkMode = false,
  students = []
}) {
  const [selectedMonthId, setSelectedMonthId] = useState("safar");
  const [leagueEntries, setLeagueEntries] = useState([]);
  const [studentPhotosMap, setStudentPhotosMap] = useState({});
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadDone, setDownloadDone] = useState(false);

  const cardCaptureRef = useRef(null);

  // 0. Seed immediately from `students` prop if available (0ms instant rendering)
  useEffect(() => {
    if (Array.isArray(students) && students.length > 0) {
      const photoMap = {};
      const entriesFromStudents = [];
      students.forEach((st) => {
        const sid = String(st.student_id || st.id || "").trim();
        const name = (st.full_name || st.name || "").trim().toLowerCase();
        const photo = cleanPhotoUrl(st.photo_url || st.photoUrl || st.avatar_url || st.photo || "");
        if (photo && !photo.includes("unsplash.com")) {
          if (sid) photoMap[sid] = photo;
          if (name) photoMap[name] = photo;
        }
        if (st.gem_league || st.months) {
          const gl = st.gem_league || {};
          entriesFromStudents.push({
            student_id: sid,
            student_name: st.full_name || st.name || gl.student_name || "Student",
            photo_url: photo || gl.photo_url || null,
            group_name: st.group_name || st.group || "Atfal",
            its_id: st.its_id || st.its || "",
            months: gl.months || st.months || {},
            total_yearly_gems: gl.total_yearly_gems || st.total_yearly_gems || 0,
          });
        }
      });
      if (Object.keys(photoMap).length > 0) {
        setStudentPhotosMap((prev) => ({ ...photoMap, ...prev }));
      }
      if (entriesFromStudents.length > 0) {
        setLeagueEntries((prev) => (prev.length > 0 ? prev : entriesFromStudents));
      }
    }
  }, [students]);

  // 1. Multi-source loader: PostgreSQL / Prisma + Firestore Realtime onSnapshot + Retry
  useEffect(() => {
    let active = true;

    const loadLeague = async () => {
      // 1. Try Oracle PostgreSQL via Prisma (fastest, authoritative source)
      try {
        const { data } = await supabase.from("atfal_gem_league").select("*");
        if (active && Array.isArray(data) && data.length > 0) {
          setLeagueEntries(
            data.map((d) => ({
              ...d,
              student_id: String(d.student_id || d.id || "").trim(),
              student_name: d.student_name || d.name || "Student",
              photo_url: d.photo_url || d.photoUrl || d.avatar_url || d.photo || null,
              months: d.months || {},
              total_yearly_gems: d.total_yearly_gems || 0,
            }))
          );
          return;
        }
      } catch (err) {
        console.warn("[Top3Card] Postgres league fetch note:", err);
      }

      // 1b. Direct callAtfalDb fallback
      try {
        const res = await callAtfalDb({ action: "select", table: "atfal_gem_league" });
        if (active && res && Array.isArray(res.data) && res.data.length > 0) {
          setLeagueEntries(
            res.data.map((d) => ({
              ...d,
              student_id: String(d.student_id || d.id || "").trim(),
              student_name: d.student_name || d.name || "Student",
              photo_url: d.photo_url || d.photoUrl || d.avatar_url || d.photo || null,
              months: d.months || {},
              total_yearly_gems: d.total_yearly_gems || 0,
            }))
          );
          return;
        }
      } catch (err) {
        console.warn("[Top3Card] Direct atfal-db fallback note:", err);
      }

      // 2. Secondary fallback: child_profiles
      try {
        const { data: profiles } = await supabase
          .from("child_profiles")
          .select("student_id, full_name, photo_url, avatar_url, photo, gem_league, group_name, its_id");
        if (active && Array.isArray(profiles) && profiles.length > 0) {
          const fallbackEntries = profiles
            .filter((p) => p.gem_league && typeof p.gem_league === "object")
            .map((p) => ({
              student_id: String(p.student_id || p.id || "").trim(),
              student_name: p.full_name || "Student",
              photo_url: p.photo_url || p.avatar_url || p.photo || null,
              group_name: p.group_name || "Atfal",
              its_id: p.its_id || "",
              months: p.gem_league.months || {},
              total_yearly_gems: p.gem_league.total_yearly_gems || 0,
            }));
          if (fallbackEntries.length > 0) {
            setLeagueEntries(fallbackEntries);
            return;
          }
        }
      } catch (_) {}
    };

    loadLeague();

    // Real-time listener via Firestore onSnapshot for instant live synchronization
    let unsubSnapshot = () => {};
    try {
      const fDb = getFirestore(firebaseApp);
      const colRef = collection(fDb, "atfal_gem_league");
      unsubSnapshot = onSnapshot(
        colRef,
        (snap) => {
          if (!active || !snap || snap.empty) return;
          const list = [];
          snap.forEach((d) => {
            const data = d.data();
            list.push({
              ...data,
              student_id: String(data.student_id || d.id || "").trim(),
              student_name: data.student_name || "Student",
              photo_url: data.photo_url || data.photoUrl || data.avatar_url || null,
              months: data.months || {},
              total_yearly_gems: data.total_yearly_gems || 0,
            });
          });
          if (list.length > 0) {
            setLeagueEntries((prev) => {
              const prevScored = prev.filter(p => Object.values(p.months || {}).some(m => (m?.monthly_total || 0) > 0 || (m?.weeks && Object.values(m.weeks).some(w => (w?.total || 0) > 0))));
              const nextScored = list.filter(p => Object.values(p.months || {}).some(m => (m?.monthly_total || 0) > 0 || (m?.weeks && Object.values(m.weeks).some(w => (w?.total || 0) > 0))));
              if (prevScored.length >= nextScored.length && prevScored.length > 0) return prev;
              return list;
            });
          }
        },
        () => {}
      );
    } catch (_) {}

    // Auth state changed listener: re-run once Firebase auth initializes
    let unsubAuth = () => {};
    try {
      unsubAuth = onAuthStateChanged(auth, () => {
        if (active) loadLeague();
      });
    } catch (_) {}

    // Adaptive retry timers in case auth / network took a few hundred ms
    const retry1 = setTimeout(() => { if (active) loadLeague(); }, 1200);
    const retry2 = setTimeout(() => { if (active) loadLeague(); }, 3000);

    const unsubWindow = onDataChange("atfal_gem_league", loadLeague);

    return () => {
      active = false;
      unsubSnapshot();
      unsubAuth();
      unsubWindow();
      clearTimeout(retry1);
      clearTimeout(retry2);
    };
  }, []);

  // 2. Resolve authentic student photos from child_profiles (Prisma/PostgreSQL)
  useEffect(() => {
    let active = true;
    const loadPhotos = () => {
      supabase
        .from("child_profiles")
        .select("student_id, full_name, photo_url, avatar_url, photo")
        .then(({ data }) => {
          if (active && data) {
            const map = {};
            data.forEach((st) => {
              const sid = String(st.student_id || "").trim();
              const name = (st.full_name || "").trim().toLowerCase();
              const photo = cleanPhotoUrl(st.photo_url || st.avatar_url || st.photo || "");
              if (photo && !photo.includes("unsplash.com")) {
                if (sid) map[sid] = photo;
                if (name) map[name] = photo;
              }
            });
            setStudentPhotosMap((prev) => ({ ...prev, ...map }));
          }
        })
        .catch(() => {});
    };
    loadPhotos();
    const unsub = onDataChange("child_profiles", loadPhotos);
    return () => {
      active = false;
      unsub();
    };
  }, []);

  // 3. Instant local broadcast update listener (0ms reflection when teacher saves)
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

  // 4. Calculate Top 3 for the currently selected month
  const currentMonthConfig = useMemo(() => {
    return MONTHS_CONFIG.find((m) => m.id === selectedMonthId) || MONTHS_CONFIG[0];
  }, [selectedMonthId]);

  const top3Players = useMemo(() => {
    return getMonthlyTop3(leagueEntries, selectedMonthId, studentPhotosMap);
  }, [leagueEntries, selectedMonthId, studentPhotosMap]);

  // Order for podium display: [Rank 2 (Left), Rank 1 (Center), Rank 3 (Right)]
  const podiumOrder = useMemo(() => {
    return getPodiumOrder(top3Players);
  }, [top3Players]);

  // Helper: fetch any URL as a base64 data-URL.
  // Primary: uses /api/image-proxy (Vercel serverless in prod, Vite middleware in dev)
  // which fetches the image server-side — 100% CORS-free for html2canvas.
  // Fallbacks: direct fetch then canvas crossOrigin for same-origin images.
  const fetchAsDataURL = async (url) => {
    if (!url) return null;
    if (url.startsWith("data:") || url.startsWith("blob:")) return url;

    // 1. Try via our server-side image proxy (bypasses all CORS)
    try {
      const proxyUrl = `/api/image-proxy?url=${encodeURIComponent(url)}`;
      const res = await fetch(proxyUrl);
      if (res.ok) {
        const json = await res.json();
        if (json.dataUrl) return json.dataUrl;
      }
    } catch (_) {}

    // 2. Direct fetch with CORS mode (works if server has permissive CORS)
    try {
      const res = await fetch(url, { mode: "cors" });
      if (res.ok) {
        const blob = await res.blob();
        return await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result);
          reader.readAsDataURL(blob);
        });
      }
    } catch (_) {}

    // 3. Canvas crossOrigin draw (last resort)
    return await new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        try {
          const c = document.createElement("canvas");
          c.width = img.naturalWidth || 200;
          c.height = img.naturalHeight || 200;
          c.getContext("2d").drawImage(img, 0, 0);
          resolve(c.toDataURL("image/png"));
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = url.includes("?") ? `${url}&_cb=${Date.now()}` : `${url}?_cb=${Date.now()}`;
    });
  };

  // 5. Download Card in Full A4 Landscape Canvas (4K quality)
  const handleDownloadA4Landscape = async () => {
    if (!cardCaptureRef.current || isDownloading) return;
    setIsDownloading(true);

    try {
      const html2canvasModule = await import("html2canvas");
      const html2canvas = html2canvasModule.default || html2canvasModule;

      const targetEl = cardCaptureRef.current;

      // --- PRE-FETCH ALL PROFILE IMAGES AS BASE64 ---
      // This solves the CORS blank image problem: html2canvas can't load
      // cross-origin Firebase Storage URLs, so we fetch them ourselves first
      // and replace the <img> src in the live DOM temporarily.
      const imgEls = Array.from(targetEl.querySelectorAll("img.top3-player-photo"));
      const originalSrcs = imgEls.map((el) => el.src);
      const base64Srcs = await Promise.all(imgEls.map((el) => fetchAsDataURL(el.src)));
      // Swap to base64 before capture
      imgEls.forEach((el, i) => {
        if (base64Srcs[i]) el.src = base64Srcs[i];
      });

      // Pre-fetch gem icons too
      const gemEls = Array.from(targetEl.querySelectorAll("img.top3-gem-icon"));
      const origGemSrcs = gemEls.map((el) => el.src);
      const base64GemSrcs = await Promise.all(gemEls.map((el) => fetchAsDataURL(el.src)));
      gemEls.forEach((el, i) => {
        if (base64GemSrcs[i]) el.src = base64GemSrcs[i];
      });

      // Ensure fonts are loaded
      try {
        await Promise.race([
          document.fonts ? document.fonts.ready : Promise.resolve(),
          new Promise((r) => setTimeout(r, 1200)),
        ]);
      } catch (_) {}

      // A4 landscape at 4K: 297mm × 210mm at ~144dpi → 1684×1190, scale=4 gives ~4K
      const A4_W = 1188;
      const A4_H = 840;
      const SCALE = 4; // 4K output

      const canvas = await html2canvas(targetEl, {
        scale: SCALE,
        useCORS: true,
        allowTaint: true,
        backgroundColor: "#fcf8ef",
        width: A4_W,
        height: A4_H,
        windowWidth: A4_W,
        windowHeight: A4_H,
        logging: false,
        onclone: async (clonedDoc) => {
          // 1. Inject @font-face and exact A4 landscape rules into cloned document
          const fontStyle = clonedDoc.createElement('style');
          fontStyle.textContent = `
            @font-face {
              font-family: 'Kanz al Marjaan';
              src: url('/Kanz%20al%20Marjaan/kanz-al-marjaan-webfont.woff2') format('woff2'),
                   url('/Kanz%20al%20Marjaan/kanz-al-marjaan-webfont.woff') format('woff'),
                   url('/Kanz%20al%20Marjaan/kanz-al-marjaan-webfont.ttf') format('truetype');
              font-weight: normal;
              font-style: normal;
            }
            @font-face {
              font-family: 'Al-Kanz';
              src: url('/fonts/al-kanz.ttf') format('truetype');
              font-weight: normal;
              font-style: normal;
            }
            .league-top3-capture-box {
              width: ${A4_W}px !important;
              height: ${A4_H}px !important;
              min-height: ${A4_H}px !important;
              max-height: ${A4_H}px !important;
              border-radius: 0px !important;
              box-shadow: none !important;
              margin: 0 !important;
              padding: 20px 38px 14px !important;
              box-sizing: border-box !important;
              display: flex !important;
              flex-direction: column !important;
              justify-content: flex-start !important;
              align-items: stretch !important;
              gap: 0 !important;
              background: radial-gradient(circle at 50% 18%, #ffffff 0%, #fdfaf3 45%, #f6edd9 100%) !important;
              overflow: hidden !important;
            }
            .top3-parchment-header {
              margin-bottom: 8px !important;
              flex-shrink: 0 !important;
            }
            .top3-arabic-title, .top3-ribbon-ar, .podium-ar-rank, .stamp-ar {
              font-family: 'Kanz al Marjaan', 'Al-Kanz', 'Amiri', serif !important;
              letter-spacing: 0 !important;
            }
            .top3-arabic-title {
              font-size: 1.6rem !important;
              margin: 0 0 4px !important;
            }
            .top3-league-title {
              background: none !important;
              -webkit-background-clip: initial !important;
              -webkit-text-fill-color: #78350f !important;
              color: #78350f !important;
              margin: 0 0 6px !important;
              font-size: 1.85rem !important;
              text-shadow: 0 1px 2px rgba(180, 83, 9, 0.15) !important;
            }
            .top3-month-ribbon {
              margin-bottom: 6px !important;
              padding: 4px 22px !important;
            }
            .top3-podium-container {
              display: flex !important;
              align-items: flex-end !important;
              justify-content: center !important;
              gap: 24px !important;
              margin-top: 4px !important;
              margin-bottom: 6px !important;
              flex: 1 !important;
              flex-shrink: 0 !important;
            }
            .top3-player-card {
              max-width: 320px !important;
              flex: 1 !important;
              box-sizing: border-box !important;
            }
            .top3-player-card.rank-gold {
              height: 430px !important;
              min-height: 430px !important;
              max-height: 430px !important;
            }
            .top3-player-card.rank-silver, .top3-player-card.rank-bronze {
              height: 395px !important;
              min-height: 395px !important;
              max-height: 395px !important;
            }
            .top3-card-footer {
              margin-top: 6px !important;
              padding-top: 6px !important;
              flex-shrink: 0 !important;
            }
          `;
          clonedDoc.head.appendChild(fontStyle);

          // 2. Swap profile photos to base64 in cloned doc too
          const clonedImgEls = Array.from(clonedDoc.querySelectorAll("img.top3-player-photo"));
          clonedImgEls.forEach((el, i) => {
            if (base64Srcs[i]) el.src = base64Srcs[i];
          });
          const clonedGemEls = Array.from(clonedDoc.querySelectorAll("img.top3-gem-icon"));
          clonedGemEls.forEach((el, i) => {
            if (base64GemSrcs[i]) el.src = base64GemSrcs[i];
          });

          // 3. Reshape all Arabic texts for canvas rendering so ligatures are 100% connected
          const reshapeSelectors = [
            ".top3-arabic-title",
            ".top3-ribbon-ar",
            ".podium-ar-rank",
            ".stamp-ar"
          ];
          reshapeSelectors.forEach((sel) => {
            clonedDoc.querySelectorAll(sel).forEach((el) => {
              if (el && el.textContent) {
                el.textContent = reshapeArabic(el.textContent);
              }
            });
          });

          // Wait for fonts + images to be ready in clone
          try {
            await Promise.race([
              clonedDoc.fonts ? clonedDoc.fonts.ready : Promise.resolve(),
              new Promise((r) => setTimeout(r, 2000)),
            ]);
          } catch (_) {}
        },
      });

      // Restore original srcs in live DOM after capture
      imgEls.forEach((el, i) => { el.src = originalSrcs[i]; });
      gemEls.forEach((el, i) => { el.src = origGemSrcs[i]; });

      const imgData = canvas.toDataURL("image/png", 1.0);
      const downloadLink = document.createElement("a");
      const cleanMonth = currentMonthConfig.nameEn.replace(/\s+/g, "_");
      downloadLink.download = `Hifz_League_Top3_${cleanMonth}_1448H.png`;
      downloadLink.href = imgData;
      document.body.appendChild(downloadLink);
      downloadLink.click();
      document.body.removeChild(downloadLink);

      setIsDownloading(false);
      setDownloadDone(true);
      setTimeout(() => setDownloadDone(false), 3000);
    } catch (err) {
      console.error("A4 Landscape Download error:", err);
      setIsDownloading(false);
    }
  };

  return (
    <div className={`atfal-league-top3-root card-appear ${isDarkMode ? "dark-theme" : ""}`}>
      {/* ----------------------------------------------------------------- */}
      {/* CARD TOP TOOLBAR: MONTH TABS & OPTIONAL ADMIN A4 DOWNLOAD */}
      {/* ----------------------------------------------------------------- */}
      <div className="top3-toolbar">
        <div className="top3-title-wrap">
          <div className="top3-trophy-badge">
            <Trophy size={18} />
          </div>
          <div>
            <h3 className="top3-heading">Hifz League Monthly Top 3</h3>
            <span className="top3-subheading">
              روضة تحفيظ الأطفال - {currentMonthConfig.nameAr}
            </span>
          </div>
        </div>

        <div className="top3-actions">
          {/* Month Selector Pills */}
          <div className="top3-month-pills">
            {MONTHS_CONFIG.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`top3-month-btn ${selectedMonthId === m.id ? "active" : ""}`}
                onClick={() => setSelectedMonthId(m.id)}
              >
                <span>{m.nameAr.replace("شهر ", "")}</span>
              </button>
            ))}
          </div>

          {/* Admin A4 Landscape Download Button */}
          {showDownload && (
            <button
              type="button"
              className={`top3-download-btn ${downloadDone ? "done" : ""}`}
              onClick={handleDownloadA4Landscape}
              disabled={isDownloading}
              title="Download full A4 Landscape printable card (No white borders)"
            >
              {isDownloading ? (
                <>
                  <span className="download-spinner-mini" /> Generating A4...
                </>
              ) : downloadDone ? (
                <>
                  <Check size={16} /> A4 Downloaded!
                </>
              ) : (
                <>
                  <Download size={16} />
                  <span>Download A4 Sheet</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* ----------------------------------------------------------------- */}
      {/* MAIN TOP 3 PARCHMENT CARD (TARGET FOR A4 LANDSCAPE CAPTURE) */}
      {/* ----------------------------------------------------------------- */}
      <div className="league-top3-capture-box" ref={cardCaptureRef}>
        {/* Ornate Corner Accents */}
        <div className="top3-corner c-tl" />
        <div className="top3-corner c-tr" />
        <div className="top3-corner c-bl" />
        <div className="top3-corner c-br" />

        {/* Grand Authentic Header */}
        <div className="top3-parchment-header">
          <h2 className="top3-arabic-title">روضة تحفيظ الأطفال - گلياکوٹ</h2>
          <h1 className="top3-league-title">HIFZ LEAGUE 1448H</h1>
          <div className="top3-month-ribbon">
            <span className="top3-ribbon-ar">{currentMonthConfig.nameAr}</span>
            <span className="top3-ribbon-dot">•</span>
            <span className="top3-ribbon-en">{currentMonthConfig.nameEn}</span>
          </div>
          <span className="top3-subtitle-tag">MONTHLY TOP 3 ACHIEVERS</span>
        </div>

        {/* 3 ROYAL PODIUMS */}
        <div className="top3-podium-container">
          {podiumOrder.length === 0 ? (
            <div className="top3-empty-state">
              <Sparkles size={32} style={{ color: "var(--primary-gold)", opacity: 0.5, marginBottom: 8 }} />
              <p>No gem entries recorded yet for {currentMonthConfig.nameEn}.</p>
            </div>
          ) : (
            podiumOrder.map((student) => {
              const isFirst = student.rank === 1;
              const isSecond = student.rank === 2;
              const isThird = student.rank === 3;

              const rankClass = isFirst ? "rank-gold" : isSecond ? "rank-silver" : "rank-bronze";
              const rankGem = isFirst
                ? "/assets/gems/gem-week1-emerald.png"
                : isSecond
                ? "/assets/gems/gem-week2-ruby.png"
                : "/assets/gems/gem-week3-sapphire.png";

              const gemName = isFirst ? "Emerald" : isSecond ? "Heart Ruby" : "Royal Sapphire";

              return (
                <div key={student.id || student.rank} className={`top3-player-card ${rankClass}`}>
                  {/* Ornate Crown Over Avatar */}
                  <div className="top3-crown-slot">
                    <RoyalCrown rank={student.rank} />
                  </div>

                  {/* Profile Picture Frame */}
                  <div className="top3-avatar-halo">
                    {student.photo ? (
                      <img
                        src={student.photo}
                        alt={student.name}
                        className="top3-player-photo"
                        onError={(e) => {
                          e.target.onerror = null;
                          e.target.style.display = "none";
                          const fb = e.target.parentElement?.querySelector(".top3-photo-fallback");
                          if (fb) fb.style.display = "flex";
                        }}
                      />
                    ) : null}
                    <div
                      className="top3-photo-fallback"
                      style={{ display: student.photo ? "none" : "flex" }}
                    >
                      <User size={38} />
                    </div>
                    <span className="top3-rank-pill">#{student.rank}</span>
                  </div>

                  {/* Student Full Name & Info */}
                  <div className="top3-player-details">
                    <h3 className="top3-full-name">{student.name}</h3>
                    <div className="top3-meta-row">
                      {student.group && <span className="top3-group-tag">{student.group}</span>}
                      {student.its && <span className="top3-its-tag">ITS: {student.its}</span>}
                    </div>
                  </div>

                  {/* Gem Score Hero Display */}
                  <div className="top3-score-banner">
                    <img src={rankGem} alt={gemName} className="top3-gem-icon" />
                    <div className="top3-score-text">
                      <strong className="top3-gems-num">{student.gems}</strong>
                      <span className="top3-gems-label">GEMS</span>
                    </div>
                  </div>

                  {/* Authentic Podium Base */}
                  <div className="top3-podium-base">
                    <span className="podium-rank-text">
                      {isFirst ? "1ST PLACE" : isSecond ? "2ND PLACE" : "3RD PLACE"}
                    </span>
                    <span className="podium-ar-rank">
                      {isFirst ? "المرتبة الأولى" : isSecond ? "المرتبة الثانية" : "المرتبة الثالثة"}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Authentic Official Seal at Bottom */}
        <div className="top3-card-footer">
          <div className="top3-official-stamp">
            <span className="stamp-ar">روضة تحفيظ الأطفال • گلياکوٹ</span>
          </div>
        </div>
      </div>
    </div>
  );
}
