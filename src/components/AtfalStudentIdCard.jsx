import React, { useState, useEffect } from "react";
import { supabase } from "../supabaseClient.js";
import { cleanPhotoUrl } from "../utils/imageUtils.js";
import {
  GraduationCap,
  Users,
  Hourglass,
  BookOpen,
  Mail,
  Phone,
  MessageCircle,
  Award,
  CalendarCheck,
  UserCheck,
  Check,
  RotateCw,
  Edit3,
  Camera,
  ExternalLink,
  ShieldCheck,
} from "lucide-react";
import "./AtfalStudentIdCard.css";

export default function AtfalStudentIdCard({
  studentProfile = {},
  hifzDetails = {},
  childInfo = {},
  activePhotoUrl = "",
  pendingPhoto = null,
  onOpenEdit,
  fileInputRef,
}) {
  const [isFlipped, setIsFlipped] = useState(false);
  const [imgError, setImgError] = useState(false);

  const displayPhoto =
    cleanPhotoUrl(activePhotoUrl) ||
    cleanPhotoUrl(studentProfile?.photo_url) ||
    cleanPhotoUrl(studentProfile?.photoUrl) ||
    cleanPhotoUrl(studentProfile?.avatar_url) ||
    cleanPhotoUrl(studentProfile?.photo) ||
    cleanPhotoUrl(studentProfile?.image) ||
    (typeof localStorage !== "undefined" && (studentProfile?.student_id || studentProfile?.id || studentProfile?.its)
      ? cleanPhotoUrl(
          localStorage.getItem(`mauze_student_photo_${studentProfile.student_id || studentProfile.id || studentProfile.its}`) ||
          localStorage.getItem(`mauze_photo_${studentProfile.student_id || studentProfile.id || studentProfile.its}`)
        )
      : "");

  useEffect(() => {
    setImgError(false);
  }, [displayPhoto]);

  // Core identifiers
  const displayName =
    studentProfile?.full_name ||
    studentProfile?.name ||
    studentProfile?.student_name ||
    "Student";

  const displayArabic =
    studentProfile?.arabic_name ||
    "محمد بھائی شبير بھائی سرية والا";

  const displayIts = String(
    studentProfile?.its || studentProfile?.student_its || "40908589"
  ).trim();

  const displayGender =
    String(studentProfile?.gender || "male").toLowerCase() === "female"
      ? "Female"
      : "Male";

  const displayGroup =
    studentProfile?.group_name ||
    studentProfile?.groupName ||
    studentProfile?.class ||
    "1 C M";

  // Fallback state for weekly result if not preloaded on studentProfile
  const [fetchedResult, setFetchedResult] = useState(null);

  useEffect(() => {
    // If studentProfile already carries a loaded latestResult with total_score, skip fetch
    if (studentProfile?.latestResult?.total_score != null) return;
    const sid = studentProfile?.student_id || studentProfile?.id;
    const itsVal = studentProfile?.its || displayIts;
    if (!sid && !itsVal) return;

    let isMounted = true;
    (async () => {
      try {
        let query = supabase
          .from("weekly_results")
          .select("total_score, score, murajazah, juz_hali, takhteet, jadeed, attendance_count, week_date, wusool_juz, wusool_surah, wusool_page")
          .order("week_date", { ascending: false })
          .limit(1);

        if (sid && itsVal && String(sid) !== String(itsVal)) {
          query = query.or(`student_id.eq.${sid},student_id.eq.${itsVal}`);
        } else if (sid) {
          query = query.eq("student_id", sid);
        } else {
          query = query.eq("student_id", itsVal);
        }

        const { data } = await query;
        if (isMounted && data && data.length > 0) {
          setFetchedResult(data[0]);
        }
      } catch (_) {}
    })();

    return () => {
      isMounted = false;
    };
  }, [studentProfile?.student_id, studentProfile?.id, studentProfile?.its, displayIts]);

  const activeResult =
    fetchedResult ||
    studentProfile?.latestResult ||
    childInfo?.latestResult ||
    childInfo?.weeklyResult ||
    null;

  const displayJuz =
    activeResult?.wusool_juz ||
    studentProfile?.latestResult?.wusool_juz ||
    studentProfile?.wusool_juz ||
    studentProfile?.juz ||
    hifzDetails?.juz ||
    childInfo?.hifzJuz ||
    "30";

  const displaySurat =
    activeResult?.wusool_surah ||
    studentProfile?.latestResult?.wusool_surah ||
    studentProfile?.wusool_surah ||
    studentProfile?.surat ||
    hifzDetails?.surat ||
    childInfo?.hifzSurat ||
    "سورة النبأ";

  const displayMuhaffiz =
    studentProfile?.teacher_name ||
    studentProfile?.teacherName ||
    hifzDetails?.muhaffiz_name ||
    "Janab Mulla Yusuf bhai Chikli";

  // Parent Contact Details (Father/parent name removed per user request)
  const parentEmail =
    studentProfile?.parent_email ||
    studentProfile?.email ||
    "parent@mauzetahfeez.com";

  const rawWhatsapp =
    studentProfile?.whatsapp_number ||
    studentProfile?.phone_number ||
    studentProfile?.emergency_contact ||
    "9824499840";

  const cleanWhatsappDigits = String(rawWhatsapp).replace(/\D/g, "");
  const formattedWhatsapp = cleanWhatsappDigits.startsWith("91")
    ? `+${cleanWhatsappDigits.slice(0, 2)} ${cleanWhatsappDigits.slice(2, 7)} ${cleanWhatsappDigits.slice(7)}`
    : `+91 ${cleanWhatsappDigits.slice(-10, -5)} ${cleanWhatsappDigits.slice(-5)}`;

  // Helpline
  const HELPLINE_NUMBER = "+91 81079 25353";
  const HELPLINE_WA_LINK = `https://wa.me/918107925353?text=${encodeURIComponent(
    `Afzalus Salam, Mauze Tahfeez Helpline. Regarding Student: ${displayName} (ITS: ${displayIts}).`
  )}`;

  // Weekly Score: Filled by teacher from Mark Progress (never gems)
  const getWeeklyScoreDisplay = () => {
    const res = activeResult || studentProfile?.latestResult;
    if (res) {
      if (res.total_score !== undefined && res.total_score !== null && res.total_score !== "") {
        return `${res.total_score}/100`;
      }
      if (res.score !== undefined && res.score !== null && res.score !== "") {
        return `${res.score}/100`;
      }
      if (res.effectiveScore !== undefined && res.effectiveScore !== null && res.effectiveScore !== "") {
        return `${res.effectiveScore}/100`;
      }
      if (
        res.murajazah != null ||
        res.juz_hali != null ||
        res.takhteet != null ||
        res.jadeed != null
      ) {
        const sum =
          (Number(res.murajazah) || 0) +
          (Number(res.juz_hali) || 0) +
          (Number(res.takhteet) || 0) +
          (Number(res.jadeed) || 0);
        return `${sum}/100`;
      }
    }
    if (childInfo?.weeklyScore != null && childInfo.weeklyScore !== "") {
      const s = String(childInfo.weeklyScore).trim();
      return s.includes("/") ? s : `${s}/100`;
    }
    return "Pending";
  };

  const weeklyScore = getWeeklyScoreDisplay();

  const weeklyAttendance =
    activeResult?.attendance_count != null
      ? `${activeResult.attendance_count}/6 Days`
      : studentProfile?.latestResult?.attendance_count != null
      ? `${studentProfile.latestResult.attendance_count}/6 Days`
      : childInfo?.monthlyAttendance
      ? `${childInfo.monthlyAttendance} Days`
      : "6/6 Present";

  // Age (DOB removed per user request)
  const ageDisplay = studentProfile?.age ? `${studentProfile.age} yrs` : "12 yrs";
  const cityTown = "Galiakot";

  const handleCardClick = (e) => {
    // If user clicked an external link, edit button, or file input, do not flip
    if (
      e.target.closest("a") ||
      e.target.closest("button") ||
      e.target.closest(".atfal-no-flip")
    ) {
      return;
    }
    setIsFlipped((prev) => !prev);
  };

  return (
    <div className="atfal-id-card-section">
      {/* 3D Flip Card Container */}
      <div
        className="atfal-id-card-perspective"
        onClick={handleCardClick}
        title="Click anywhere to flip card"
      >
        <div className={`atfal-id-card-flipper ${isFlipped ? "flipped" : ""}`}>
          {/* ===================== FRONT SIDE: STUDENT ID ===================== */}
          <div className="atfal-id-card atfal-id-card-front">
            {/* Top Navy Header Bar */}
            <div className="atfal-id-header">
              <div className="atfal-id-brand-english" title="Mauze Tahfeez - Galiakot">
                Mauze Tahfeez - Galiakot
              </div>
              <div className="atfal-id-header-title">STUDENT ID</div>
            </div>

            {/* Front Card Body */}
            <div className="atfal-id-body">
              {/* Circular Portrait Photo */}
              <div className="atfal-id-photo-wrapper">
                <div className="atfal-id-photo-container">
                  <div className="atfal-id-photo-frame">
                    {displayPhoto && !imgError ? (
                      <img
                        src={displayPhoto}
                        alt={displayName}
                        className="atfal-id-avatar-img"
                        onError={() => setImgError(true)}
                      />
                    ) : (
                      <div className="atfal-id-avatar-placeholder">
                        <Users size={52} strokeWidth={1.6} />
                      </div>
                    )}
                  </div>

                  {/* Verified Green Badge */}
                  <div
                    className="atfal-id-verified-badge"
                    title="Verified Tahfeez Student"
                  >
                    <Check size={14} strokeWidth={3} />
                  </div>

                  {/* Camera Upload Trigger */}
                  {fileInputRef && (
                    <button
                      type="button"
                      className="atfal-id-photo-trigger atfal-no-flip"
                      onClick={(e) => {
                        e.stopPropagation();
                        fileInputRef.current?.click();
                      }}
                      title="Update student photo"
                    >
                      <Camera size={13} strokeWidth={2.2} />
                    </button>
                  )}
                </div>
              </div>

              {/* Arabic Name in Bold Traditional Calligraphy (Al Kanz font) */}
              <div className="atfal-id-arabic-name arabic-kanz kanz-font" dir="rtl">
                {displayArabic}
              </div>

              {/* Monospace Code Pill (ITS Number in place of T R) */}
              <div className="atfal-id-code-pill" title={`ITS: ${displayIts}`}>
                <span>{displayIts}</span>
              </div>

              {/* Town / Mauze (Galiakot) */}
              <div className="atfal-id-town">{cityTown}</div>

              {/* Golden Highlight Divider */}
              <div className="atfal-id-gold-divider" />

              {/* Metadata Info Lines */}
              <div className="atfal-id-meta-grid">
                {/* Row 1: Group / Class */}
                <div className="atfal-id-meta-row">
                  <span className="atfal-id-meta-item">
                    <GraduationCap size={16} className="atfal-meta-icon" />
                    <span>Class: <strong>{displayGroup}</strong></span>
                  </span>
                </div>

                {/* Row 2: Gender & Age (Date of birth removed) */}
                <div className="atfal-id-meta-row atfal-meta-gender-row">
                  <span className="atfal-id-meta-item atfal-gender-tag">
                    <Users size={15} className="atfal-meta-icon" />
                    <span>{displayGender}</span>
                  </span>
                  <span className="atfal-id-meta-sep">|</span>
                  <span className="atfal-id-meta-item">
                    <Hourglass size={14} className="atfal-meta-icon" />
                    <span>{ageDisplay}</span>
                  </span>
                </div>
              </div>

              {/* Folded Metallic Slate/Navy Corner with Flip Indicator */}
              <div className="atfal-id-corner-accent" title="Click to view details">
                <span className="atfal-corner-arrow">›</span>
              </div>
            </div>
          </div>

          {/* ===================== BACK SIDE: DETAILS ===================== */}
          <div className="atfal-id-card atfal-id-card-back">
            {/* Top Navy Header Bar */}
            <div className="atfal-id-header">
              <div className="atfal-id-brand-english" title="Mauze Tahfeez - Galiakot">
                Mauze Tahfeez - Galiakot
              </div>
              <div className="atfal-id-header-title">DETAILS</div>
            </div>

            {/* Back Card Body */}
            <div className="atfal-id-back-body">
              {/* Centered Heading: English Name & ITS */}
              <div className="atfal-id-back-heading">
                <h3 className="atfal-id-back-name">{displayName}</h3>
                <div className="atfal-id-back-its">ITS: {displayIts}</div>
              </div>

              {/* Table / List Style Details (Father name removed) */}
              <div className="atfal-id-details-table">
                {/* 1. Hifz Status */}
                <div className="atfal-table-row">
                  <div className="atfal-table-icon-cell">
                    <BookOpen size={16} className="atfal-row-icon color-blue" />
                  </div>
                  <div className="atfal-table-content">
                    <span className="atfal-table-label">Hifz Target</span>
                    <span className="atfal-table-val">
                      Juz {displayJuz} · {displaySurat}
                    </span>
                  </div>
                </div>

                {/* 2. Parent Email */}
                <div className="atfal-table-row">
                  <div className="atfal-table-icon-cell">
                    <Mail size={16} className="atfal-row-icon color-amber" />
                  </div>
                  <div className="atfal-table-content">
                    <span className="atfal-table-label">Email</span>
                    <span className="atfal-table-val atfal-truncate">{parentEmail}</span>
                  </div>
                </div>

                {/* 3. WhatsApp Contact */}
                <div className="atfal-table-row">
                  <div className="atfal-table-icon-cell">
                    <Phone size={16} className="atfal-row-icon color-emerald" />
                  </div>
                  <div className="atfal-table-content">
                    <span className="atfal-table-label">WhatsApp</span>
                    <a
                      href={`https://wa.me/${cleanWhatsappDigits}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="atfal-table-val atfal-link atfal-no-flip"
                      title="Direct chat with parent on WhatsApp"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span>{formattedWhatsapp}</span>
                      <ExternalLink size={12} />
                    </a>
                  </div>
                </div>

                {/* 4. Total Score Weekly */}
                <div className="atfal-table-row">
                  <div className="atfal-table-icon-cell">
                    <Award size={16} className="atfal-row-icon color-gold" />
                  </div>
                  <div className="atfal-table-content">
                    <span className="atfal-table-label">Weekly Score</span>
                    <span className="atfal-table-val atfal-score-val">{weeklyScore}</span>
                  </div>
                </div>

                {/* 5. Total Attendance Weekly */}
                <div className="atfal-table-row">
                  <div className="atfal-table-icon-cell">
                    <CalendarCheck size={16} className="atfal-row-icon color-teal" />
                  </div>
                  <div className="atfal-table-content">
                    <span className="atfal-table-label">Weekly Attendance</span>
                    <span className="atfal-table-val">{weeklyAttendance}</span>
                  </div>
                </div>

                {/* 6. Direct Muhaffiz */}
                <div className="atfal-table-row">
                  <div className="atfal-table-icon-cell">
                    <UserCheck size={16} className="atfal-row-icon color-indigo" />
                  </div>
                  <div className="atfal-table-content">
                    <span className="atfal-table-label">Direct Muhaffiz</span>
                    <span className="atfal-table-val">{displayMuhaffiz}</span>
                  </div>
                </div>

                {/* 7. Section */}
                <div className="atfal-table-row">
                  <div className="atfal-table-icon-cell">
                    <ShieldCheck size={16} className="atfal-row-icon color-purple" />
                  </div>
                  <div className="atfal-table-content">
                    <span className="atfal-table-label">Section</span>
                    <span className="atfal-table-val">Mauze Tahfeez (Atfal)</span>
                  </div>
                </div>
              </div>

              {/* Dedicated WhatsApp Helpline Highlight Card */}
              <div className="atfal-helpline-card">
                <div className="atfal-helpline-info">
                  <div className="atfal-helpline-icon-wrap">
                    <MessageCircle size={18} className="atfal-helpline-icon-svg" />
                  </div>
                  <div className="atfal-helpline-text-group">
                    <span className="atfal-helpline-title">Mauze WhatsApp Helpline</span>
                    <span className="atfal-helpline-phone">{HELPLINE_NUMBER}</span>
                  </div>
                </div>
                <a
                  href={HELPLINE_WA_LINK}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="atfal-helpline-cta-btn atfal-no-flip"
                  title="Open direct WhatsApp chat with Mauze Tahfeez Helpline"
                  onClick={(e) => e.stopPropagation()}
                >
                  <MessageCircle size={13} />
                  <span>Chat WhatsApp</span>
                </a>
              </div>

              {/* Folded Metallic Corner with Flip Indicator */}
              <div className="atfal-id-corner-accent" title="Click to view ID card">
                <span className="atfal-corner-arrow">‹</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Floating Action Controls */}
      <div className="atfal-card-controls">
        <button
          type="button"
          className="atfal-flip-btn"
          onClick={() => setIsFlipped((prev) => !prev)}
          title="Flip student card"
        >
          <RotateCw size={15} />
          <span>{isFlipped ? "View Student ID Card" : "View Full Details"}</span>
        </button>

        {onOpenEdit && (
          <button
            type="button"
            className="atfal-edit-profile-btn"
            onClick={onOpenEdit}
            title="Edit student profile"
          >
            <Edit3 size={15} />
            <span>Edit Profile</span>
          </button>
        )}
      </div>
    </div>
  );
}

