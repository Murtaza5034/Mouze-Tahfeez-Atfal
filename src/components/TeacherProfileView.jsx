import React, { useState, useEffect, useMemo, useRef } from "react";
import "./TeacherProfileView.css";
import { compressImageToDataUrl, cleanPhotoUrl } from "../utils/imageUtils.js";
import { supabase } from "../supabaseClient.js";
import { doc, setDoc, getFirestore } from "firebase/firestore";
import { firebaseApp } from "../firebase/config.js";
import {
  getCachedPermissions,
  subscribeProfilePermissions,
  resolveTeacherPermissions,
} from "../utils/teacherProfilePermissions.js";
import {
  User,
  Camera,
  Phone,
  MessageCircle,
  Mail,
  BookOpen,
  Award,
  GraduationCap,
  Sparkles,
  Users,
  CalendarCheck,
  TrendingUp,
  DollarSign,
  Shield,
  Edit3,
  Save,
  Check,
  RotateCw,
  X,
  Lock,
} from "lucide-react";

function resolveTeacherPhoto(url) {
  return cleanPhotoUrl(url);
}

// Generate realistic Code 128 / EAN style SVG barcode lines
function BarcodeGraphic({ value = "50432737" }) {
  const seed = String(value)
    .split("")
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 17);

  // Generate pattern of bar widths based on seed
  const bars = [];
  let currentX = 10;
  for (let i = 0; i < 48; i++) {
    const pseudo = (seed * (i + 3) * 13) % 100;
    const width = (i % 5 === 0 || pseudo > 65) ? 3 : (pseudo > 35 ? 2 : 1);
    const gap = (pseudo % 3 === 0) ? 2 : 1.5;
    bars.push({ x: currentX, width });
    currentX += width + gap;
  }

  return (
    <svg
      viewBox={`0 0 ${currentX + 10} 38`}
      className="barcode-svg"
      preserveAspectRatio="none"
      style={{ width: "100%", height: "36px" }}
    >
      {bars.map((bar, idx) => (
        <rect
          key={idx}
          x={bar.x}
          y="0"
          width={bar.width}
          height={idx % 7 === 0 ? "38" : "33"}
          fill="#332414"
        />
      ))}
    </svg>
  );
}

// Generate stylized QR Code SVG with Mauze Tahfeez center emblem
function QRCodeGraphic({ text = "https://mauze-tahfeez.app" }) {
  return (
    <svg viewBox="0 0 100 100" style={{ width: "100%", height: "100%" }}>
      {/* Position Detection Squares (Top-Left, Top-Right, Bottom-Left) */}
      <rect x="6" y="6" width="26" height="26" rx="4" fill="none" stroke="#7b591d" strokeWidth="4" />
      <rect x="12" y="12" width="14" height="14" rx="2" fill="#7b591d" />

      <rect x="68" y="6" width="26" height="26" rx="4" fill="none" stroke="#7b591d" strokeWidth="4" />
      <rect x="74" y="12" width="14" height="14" rx="2" fill="#7b591d" />

      <rect x="6" y="68" width="26" height="26" rx="4" fill="none" stroke="#7b591d" strokeWidth="4" />
      <rect x="12" y="74" width="14" height="14" rx="2" fill="#7b591d" />

      {/* Grid Pattern Dots */}
      {[
        [38, 8], [44, 8], [56, 8],
        [38, 14], [50, 14],
        [38, 20], [44, 20], [56, 20],
        [8, 38], [14, 38], [20, 38], [26, 38], [68, 38], [80, 38], [86, 38],
        [8, 44], [20, 44], [38, 44], [56, 44], [74, 44], [86, 44],
        [8, 50], [14, 50], [26, 50], [68, 50], [80, 50],
        [8, 56], [20, 56], [38, 56], [56, 56], [74, 56], [86, 56],
        [38, 68], [50, 68], [68, 68], [86, 68],
        [44, 74], [56, 74], [74, 74],
        [38, 80], [50, 80], [80, 80],
        [38, 86], [44, 86], [56, 86], [68, 86], [86, 86]
      ].map(([x, y], i) => (
        <rect key={i} x={x} y={y} width="4" height="4" rx="1" fill="#7b591d" />
      ))}

      {/* Center Shield / Seal */}
      <rect x="42" y="42" width="16" height="16" rx="3" fill="#d4af37" />
      <circle cx="50" cy="50" r="5" fill="#ffffff" />
    </svg>
  );
}

export default function TeacherProfileView({
  currentUser,
  teacherIdentity,
  teacherProfiles = [],
  portalAccess,
  overviewStudents = [],
  isKibarTeacher = false,
  portalRole = "teacher",
  onShowAction,
  loadPortalData,
}) {
  const [permissionsState, setPermissionsState] = useState(getCachedPermissions);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [isFlipped, setIsFlipped] = useState(false);
  const [isEditingBadge, setIsEditingBadge] = useState(false);
  const fileInputRef = useRef(null);

  // Subscribe to real-time field permissions from admin
  useEffect(() => {
    const unsub = subscribeProfilePermissions((latest) => {
      setPermissionsState(latest);
    });
    return () => unsub();
  }, []);

  // Find the canonical teacher profile record
  const matchedTeacher = useMemo(() => {
    const currentUserId = currentUser?.id;
    const currentEmail = currentUser?.email?.toLowerCase();
    const identityNorm = String(teacherIdentity || "").trim().toLowerCase();

    // 1. Try matching by user_id or id
    let found = teacherProfiles.find(
      (p) =>
        (p.user_id && String(p.user_id) === String(currentUserId)) ||
        (p.id && String(p.id) === String(currentUserId))
    );

    // 2. Try matching by full_name
    if (!found && identityNorm) {
      found = teacherProfiles.find(
        (p) =>
          p.full_name &&
          p.full_name.trim().toLowerCase() === identityNorm
      );
    }

    // 3. Try matching by email
    if (!found && currentEmail) {
      found = teacherProfiles.find(
        (p) =>
          p.email &&
          p.email.trim().toLowerCase() === currentEmail
      );
    }

    // Fallback object
    return (
      found || {
        full_name:
          portalAccess?.full_name ||
          currentUser?.user_metadata?.full_name ||
          teacherIdentity ||
          "Teacher",
        email: currentUser?.email || portalAccess?.email || "",
        phone_number: portalAccess?.phone_number || "",
        whatsapp_number: portalAccess?.whatsapp_number || "",
        photo_url:
          portalAccess?.photo_url ||
          currentUser?.user_metadata?.avatar_url ||
          "",
        teacher_role: portalAccess?.portal_role || "muhaffiz",
        user_id: currentUserId,
      }
    );
  }, [currentUser, teacherIdentity, teacherProfiles, portalAccess]);

  // Compute effective field permissions for this teacher
  const effectivePermissions = useMemo(() => {
    const idOrName =
      matchedTeacher?.user_id ||
      matchedTeacher?.id ||
      matchedTeacher?.full_name ||
      teacherIdentity;
    return resolveTeacherPermissions(permissionsState, idOrName);
  }, [permissionsState, matchedTeacher, teacherIdentity]);

  // Form draft state for badge fields
  const [formData, setFormData] = useState({
    full_name: "",
    arabic_name: "",
    phone_number: "",
    whatsapp_number: "",
    email: "",
    photo_url: "",
    bio: "",
    qualification: "",
    hifz_sanad: "",
    its_id: "",
    joining_date: "",
    halqa: "",
    address: "",
    emergency_contact: "",
  });

  // Populate form with matched data
  useEffect(() => {
    if (matchedTeacher) {
      const uId = String(currentUser?.id || matchedTeacher.user_id || matchedTeacher.id || "");
      const cachedPhoto =
        typeof localStorage !== "undefined" && uId
          ? localStorage.getItem(`mauze_teacher_photo_${uId}`) || ""
          : "";
      const rawPhoto =
        matchedTeacher.photo_url ||
        matchedTeacher.avatar_url ||
        matchedTeacher.photo ||
        matchedTeacher.photoUrl ||
        portalAccess?.photo_url ||
        portalAccess?.avatar_url ||
        currentUser?.user_metadata?.avatar_url ||
        currentUser?.user_metadata?.photo_url ||
        cachedPhoto ||
        "";
      const resolvedPhoto = resolveTeacherPhoto(rawPhoto) || cachedPhoto || "";

      const itsVal =
        matchedTeacher.its_id ||
        matchedTeacher.its ||
        matchedTeacher.its_no ||
        matchedTeacher.its_number ||
        (matchedTeacher.user_id && /^\d{6,9}$/.test(String(matchedTeacher.user_id).trim())
          ? matchedTeacher.user_id
          : "50432737");

      setFormData((prev) => ({
        ...prev,
        full_name: matchedTeacher.full_name || prev.full_name || "",
        arabic_name: matchedTeacher.arabic_name || prev.arabic_name || "",
        phone_number: matchedTeacher.phone_number || prev.phone_number || "",
        whatsapp_number: matchedTeacher.whatsapp_number || prev.whatsapp_number || "",
        email: matchedTeacher.email || currentUser?.email || prev.email || "",
        photo_url: resolvedPhoto || prev.photo_url || "",
        bio: matchedTeacher.bio || matchedTeacher.about || prev.bio || "Devoted to guiding students in Tahfeez al-Qur'an al-Kareem with precision, tajweed, and discipline.",
        qualification:
          matchedTeacher.qualification ||
          matchedTeacher.qualifications ||
          prev.qualification ||
          "Al-Faqih al-Jayyid (Al-Jamea-tus-Saifiyah)",
        hifz_sanad:
          matchedTeacher.hifz_sanad ||
          matchedTeacher.sanad ||
          prev.hifz_sanad ||
          "Mahad al-Zahra Certified Mutqin",
        its_id: itsVal,
        joining_date: matchedTeacher.joining_date || prev.joining_date || "2021",
        halqa:
          matchedTeacher.halqa ||
          matchedTeacher.assigned_group ||
          matchedTeacher.group_name ||
          (matchedTeacher.full_name ? `Halqa ${matchedTeacher.full_name}` : "Tahfeez Halqa"),
        address: matchedTeacher.address || prev.address || "",
        emergency_contact: matchedTeacher.emergency_contact || prev.emergency_contact || "",
      }));
    }
  }, [matchedTeacher, currentUser, portalAccess]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    // Allow direct badge edits smoothly
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  // Photo Upload Handler
  const handlePhotoUpload = async (e) => {
    if (effectivePermissions.photo_url === false) {
      if (onShowAction) {
        onShowAction("error", "Profile photo is locked by administration.");
      }
      return;
    }

    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      if (onShowAction) onShowAction("error", "Please select a valid image file.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      if (onShowAction) onShowAction("error", "Image size must be less than 5MB.");
      return;
    }

    setUploadingPhoto(true);
    try {
      // 1. High-fidelity client compression
      const compressedDataUrl = await compressImageToDataUrl(file, 400, 0.85);
      let publicUrl = compressedDataUrl;

      // 2. Cloud storage upload attempt
      try {
        const fileExt = (file.name.split(".").pop() || "jpg")
          .toLowerCase()
          .replace(/[^a-z0-9]/g, "");
        const fileName = `teacher_${Date.now()}_${Math.random().toString(36).substring(2)}.${fileExt}`;
        const filePath = `teacher-photos/${fileName}`;

        const { data, error } = await supabase.storage
          .from("teacher_photos")
          .upload(filePath, file, { contentType: file.type, upsert: true });

        if (!error && data?.publicUrl) {
          publicUrl = data.publicUrl;
        }
      } catch (cloudErr) {
        console.warn("Storage upload fallback notice:", cloudErr);
      }

      setFormData((prev) => ({ ...prev, photo_url: publicUrl }));

      // 3. Immediately persist to database and local cache
      const targetTable = isKibarTeacher
        ? "kibar_teacher_profiles"
        : "teacher_profiles";
      const targetId =
        matchedTeacher?.id ||
        matchedTeacher?.user_id ||
        currentUser?.id;

      if (targetId) {
        await supabase
          .from(targetTable)
          .update({ photo_url: publicUrl })
          .eq("id", targetId);
        if (matchedTeacher?.user_id) {
          await supabase
            .from(targetTable)
            .update({ photo_url: publicUrl })
            .eq("user_id", matchedTeacher.user_id);
        }
      }
      if (currentUser?.id) {
        localStorage.setItem(`mauze_teacher_photo_${currentUser.id}`, publicUrl);
      }
      if (typeof loadPortalData === "function") {
        loadPortalData(portalRole, currentUser, null, { silent: true });
      }

      if (onShowAction) {
        onShowAction("success", "Badge photo updated successfully!");
      }
    } catch (err) {
      console.warn("Upload warning:", err);
      if (onShowAction) {
        onShowAction("error", "Failed to upload photo: " + err.message);
      }
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  // Direct Badge Save Handler
  const handleSaveProfile = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    setIsSaving(true);

    try {
      const targetTable = isKibarTeacher
        ? "kibar_teacher_profiles"
        : "teacher_profiles";

      const targetId =
        matchedTeacher?.id ||
        matchedTeacher?.user_id ||
        currentUser?.id ||
        "staff_" + (formData.full_name || "teacher").replace(/[^a-zA-Z0-9]/g, "_");

      const updates = {
        full_name: (formData.full_name || "").trim(),
        arabic_name: (formData.arabic_name || "").trim(),
        phone_number: (formData.phone_number || "").trim(),
        whatsapp_number: (formData.whatsapp_number || "").trim(),
        photo_url: (formData.photo_url || "").trim(),
        qualification: (formData.qualification || "").trim(),
        hifz_sanad: (formData.hifz_sanad || "").trim(),
        its_id: (formData.its_id || "").trim(),
        bio: (formData.bio || "").trim(),
        joining_date: (formData.joining_date || "").trim(),
        halqa: (formData.halqa || "").trim(),
        address: (formData.address || "").trim(),
        emergency_contact: (formData.emergency_contact || "").trim(),
        updated_at: new Date().toISOString(),
      };
      if (formData.email) {
        updates.email = formData.email.trim();
      }

      // 1. Update Supabase table
      await supabase
        .from(targetTable)
        .upsert({ id: targetId, user_id: matchedTeacher?.user_id || currentUser?.id, ...updates }, { onConflict: "id" });

      if (matchedTeacher?.user_id) {
        await supabase
          .from(targetTable)
          .update(updates)
          .eq("user_id", matchedTeacher.user_id);
      }

      // 2. Persist directly into Firestore
      try {
        const db = getFirestore(firebaseApp);
        const docRef = doc(db, targetTable, String(targetId));
        await setDoc(docRef, { ...updates, updatedAt: new Date().toISOString() }, { merge: true });
        if (matchedTeacher?.user_id && String(matchedTeacher.user_id) !== String(targetId)) {
          const userDocRef = doc(db, targetTable, String(matchedTeacher.user_id));
          await setDoc(userDocRef, { ...updates, updatedAt: new Date().toISOString() }, { merge: true });
        }
      } catch (fErr) {
        console.warn("Firestore extended sync notice:", fErr);
      }

      // 3. Cache photo locally
      if (formData.photo_url && currentUser?.id) {
        localStorage.setItem(`mauze_teacher_photo_${currentUser.id}`, formData.photo_url);
      }

      setSaveSuccess(true);
      setIsEditingBadge(false);
      setTimeout(() => setSaveSuccess(false), 3500);

      if (onShowAction) {
        onShowAction("success", "Badge details saved successfully!");
      }

      if (typeof loadPortalData === "function") {
        loadPortalData(portalRole, currentUser, null, { silent: true });
      }
    } catch (err) {
      console.error("Save error:", err);
      if (onShowAction) {
        onShowAction("error", "Could not save badge details: " + err.message);
      }
    } finally {
      setIsSaving(false);
    }
  };

  // Metrics
  const totalStudents = overviewStudents.length;
  const markedResultsCount = overviewStudents.filter((s) => s.latestResult).length;
  const resultCompletionRate =
    totalStudents > 0
      ? Math.round((markedResultsCount / totalStudents) * 100)
      : 0;

  const showSalary = !!matchedTeacher?.show_salary_card;
  const salaryRate = matchedTeacher?.salary_per_minute || "2.3";
  const teacherRoleStr = (matchedTeacher?.teacher_role || "muhaffiz").toUpperCase();

  return (
    <div className="teacher-pv-wrapper">
      {/* ─── Hanging Lanyard Ribbon & Clasp Rig ─── */}
      <div className="teacher-lanyard-stage">
        {/* Woven neck ribbon draped from top */}
        <div className="lanyard-ribbon" title="Mauze Tahfeez Official Faculty Lanyard">
          <span className="lanyard-ribbon-text">MAUZE TAHFEEZ • مَوْضِعُ التَّحْفِيظِ</span>
        </div>

        {/* Metallic clamp buckle & swivel ring */}
        <div className="lanyard-hardware">
          <div className="lanyard-crimp" />
          <div className="lanyard-ring" />
        </div>

        {/* ─── 3D Hanging Badge (Entrance Drop Animation + Hover Sway) ─── */}
        <div className={`teacher-badge-rig ${isEditingBadge ? "is-editing" : ""}`}>
          <div
            className={`teacher-badge-flipper ${isEditingBadge ? "is-editing" : ""}`}
            onClick={(e) => {
              // When in edit mode, DO NOT flip the card on badge click so inputs can be edited smoothly without flipping!
              if (isEditingBadge) {
                return;
              }
              if (
                e.target.closest(
                  "input, textarea, select, button, a, label, .badge-avatar-upload-btn"
                )
              ) {
                return;
              }
              setIsFlipped((prev) => !prev);
            }}
            role="button"
            tabIndex={0}
            aria-label="Teacher ID Card. Touch or click to flip."
            onKeyDown={(e) => {
              if (isEditingBadge) return;
              if (e.key === "Enter" || e.key === " ") {
                if (
                  !e.target.closest(
                    "input, textarea, select, button, a, label, .badge-avatar-upload-btn"
                  )
                ) {
                  e.preventDefault();
                  setIsFlipped((prev) => !prev);
                }
              }
            }}
          >
            <div className={`teacher-badge-inner ${isFlipped ? "flipped" : ""} ${isEditingBadge ? "is-editing" : ""}`}>
              {/* ════════════ FRONT SIDE ════════════ */}
              <div className={`badge-side front-side ${isEditingBadge ? "is-editing" : ""}`}>
                {/* Background decorative patterns */}
                <div className="badge-bg-pattern" />
                <div className="badge-bg-swirls" />

                {/* Top Slot Punch Cutout */}
                <div className="badge-slot-punch" />

                <div className="badge-front-content">
                  {/* Brand Header */}
                  <div className="badge-brand-header">
                    <div className="badge-school-emblem">
                      <h4 className="badge-school-title">Mauze Tahfeez</h4>
                    </div>
                    <p className="badge-school-sub">Faculty Identity Card • Galiakot</p>
                  </div>

                  {/* Circular Teacher Photo with Gold Concentric Ring */}
                  <div className="badge-avatar-frame">
                    {formData.photo_url && formData.photo_url !== "/logo.png" ? (
                      <img
                        src={formData.photo_url}
                        alt={formData.full_name}
                        className="badge-avatar-ring"
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          const uId = String(currentUser?.id || matchedTeacher?.user_id || matchedTeacher?.id || "");
                          const cached = typeof localStorage !== "undefined" && uId ? localStorage.getItem(`mauze_teacher_photo_${uId}`) : "";
                          if (cached && e.currentTarget.src !== cached) {
                            e.currentTarget.src = cached;
                          } else {
                            e.currentTarget.style.display = "none";
                            const fb = e.currentTarget.parentElement?.querySelector(".badge-avatar-placeholder");
                            if (fb) fb.style.display = "flex";
                          }
                        }}
                      />
                    ) : null}
                    <div
                      className="badge-avatar-placeholder"
                      style={{ display: formData.photo_url && formData.photo_url !== "/logo.png" ? "none" : "flex" }}
                    >
                      <User size={50} />
                    </div>

                    {/* Camera upload action */}
                    {effectivePermissions.photo_url !== false && (
                      <label className="badge-avatar-upload-btn" title="Upload Badge Photo">
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/*"
                          onChange={handlePhotoUpload}
                          disabled={uploadingPhoto}
                        />
                        {uploadingPhoto ? (
                          <span className="upload-spinner" />
                        ) : (
                          <Camera size={16} />
                        )}
                      </label>
                    )}
                  </div>

                  {/* Identity Block */}
                  <div className="badge-identity-block">
                    {isEditingBadge ? (
                      <div className="badge-edit-identity-group" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="text"
                          name="full_name"
                          value={formData.full_name}
                          onChange={handleInputChange}
                          onClick={(e) => e.stopPropagation()}
                          onTouchStart={(e) => e.stopPropagation()}
                          className="badge-inline-input badge-input-name"
                          placeholder="Teacher Full Name (English)"
                          autoComplete="off"
                        />
                        <input
                          type="text"
                          name="arabic_name"
                          value={formData.arabic_name}
                          onChange={handleInputChange}
                          onClick={(e) => e.stopPropagation()}
                          onTouchStart={(e) => e.stopPropagation()}
                          className="badge-inline-input badge-input-arabic"
                          placeholder="الاسم بالعربية (Arabic Name)"
                          dir="rtl"
                          autoComplete="off"
                        />
                      </div>
                    ) : (
                      <>
                        <h2 className="badge-teacher-name">{formData.full_name || "Teacher Name"}</h2>
                        {formData.arabic_name && (
                          <span className="badge-teacher-arabic">{formData.arabic_name}</span>
                        )}
                      </>
                    )}

                    <div className="badge-pills-row">
                      <span className="badge-pill role">
                        <Award size={11} />
                        {teacherRoleStr}
                      </span>
                      {isEditingBadge ? (
                        <div className="badge-edit-pills-inputs" onClick={(e) => e.stopPropagation()}>
                          <div className="badge-edit-field-item">
                            <span className="badge-edit-field-tag">ITS:</span>
                            <input
                              type="text"
                              name="its_id"
                              value={formData.its_id}
                              onChange={handleInputChange}
                              onClick={(e) => e.stopPropagation()}
                              onTouchStart={(e) => e.stopPropagation()}
                              className="badge-inline-input badge-input-pill"
                              placeholder="ITS Number"
                              autoComplete="off"
                            />
                          </div>
                          <div className="badge-edit-field-item">
                            <span className="badge-edit-field-tag">Halqa:</span>
                            <input
                              type="text"
                              name="halqa"
                              value={formData.halqa}
                              onChange={handleInputChange}
                              onClick={(e) => e.stopPropagation()}
                              onTouchStart={(e) => e.stopPropagation()}
                              className="badge-inline-input badge-input-pill"
                              placeholder="Assigned Halqa"
                              autoComplete="off"
                            />
                          </div>
                        </div>
                      ) : (
                        <>
                          {formData.its_id && (
                            <span className="badge-pill its">
                              ITS: {formData.its_id}
                            </span>
                          )}
                          {formData.halqa && (
                            <span className="badge-pill halqa">
                              🕌 {formData.halqa}
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {/* Barcode Graphic Section matching user reference */}
                  <div className="badge-barcode-block">
                    <div className="barcode-svg-wrap">
                      <BarcodeGraphic value={formData.its_id || "50432737"} />
                    </div>
                    <p className="barcode-id-text">
                      ID No : {formData.its_id || "50432737"}
                    </p>
                    <p className="badge-footer-sub">Authorized Faculty Badge • Mauze Tahfeez</p>
                  </div>
                </div>
              </div>

              {/* ════════════ BACK SIDE (Academic Credentials & Dossier) ════════════ */}
              <div className={`badge-side back-side ${isEditingBadge ? "is-editing" : ""}`}>
                {/* Background decorative patterns */}
                <div className="badge-bg-pattern" />
                <div className="badge-bg-swirls" />

                {/* Top Slot Punch Cutout */}
                <div className="badge-slot-punch" />

                <div className="badge-back-content">
                  {/* Back Header */}
                  <div className="badge-back-header">
                    <h4 className="badge-back-title">Academic & Faculty Dossier</h4>
                    <p className="badge-back-ayah">وَرَتِّلِ الْقُرْآنَ تَرْتِيلًا</p>
                  </div>

                  {/* Credentials List */}
                  <div className="badge-dossier-list" onClick={(e) => isEditingBadge && e.stopPropagation()}>
                    {/* Qualification */}
                    <div className="badge-dossier-row">
                      <div className="badge-dossier-icon">
                        <GraduationCap size={13} />
                      </div>
                      <div className="badge-dossier-body">
                        <p className="badge-dossier-label">Academic Qualification</p>
                        {isEditingBadge ? (
                          <input
                            type="text"
                            name="qualification"
                            value={formData.qualification}
                            onChange={handleInputChange}
                            onClick={(e) => e.stopPropagation()}
                            onTouchStart={(e) => e.stopPropagation()}
                            className="badge-inline-input"
                            placeholder="e.g. Al-Faqih al-Jayyid, Al-Jamea graduate..."
                            autoComplete="off"
                          />
                        ) : (
                          <p className="badge-dossier-value">{formData.qualification || "Al-Faqih al-Jayyid"}</p>
                        )}
                      </div>
                    </div>

                    {/* Hifz Sanad */}
                    <div className="badge-dossier-row">
                      <div className="badge-dossier-icon">
                        <BookOpen size={13} />
                      </div>
                      <div className="badge-dossier-body">
                        <p className="badge-dossier-label">Hifz Sanad / Certification</p>
                        {isEditingBadge ? (
                          <input
                            type="text"
                            name="hifz_sanad"
                            value={formData.hifz_sanad}
                            onChange={handleInputChange}
                            onClick={(e) => e.stopPropagation()}
                            onTouchStart={(e) => e.stopPropagation()}
                            className="badge-inline-input"
                            placeholder="e.g. Mahad al-Zahra Certified Mutqin..."
                            autoComplete="off"
                          />
                        ) : (
                          <p className="badge-dossier-value">{formData.hifz_sanad || "Mahad al-Zahra Certified"}</p>
                        )}
                      </div>
                    </div>

                    {/* Faculty Experience / Joined Date */}
                    <div className="badge-dossier-row">
                      <div className="badge-dossier-icon">
                        <CalendarCheck size={13} />
                      </div>
                      <div className="badge-dossier-body">
                        <p className="badge-dossier-label">Faculty Member Since</p>
                        {isEditingBadge ? (
                          <input
                            type="text"
                            name="joining_date"
                            value={formData.joining_date}
                            onChange={handleInputChange}
                            onClick={(e) => e.stopPropagation()}
                            onTouchStart={(e) => e.stopPropagation()}
                            className="badge-inline-input"
                            placeholder="e.g. 2021 (4+ Years Experience)"
                            autoComplete="off"
                          />
                        ) : (
                          <p className="badge-dossier-value">{formData.joining_date ? `Joined ${formData.joining_date}` : "Joined 2021"}</p>
                        )}
                      </div>
                    </div>

                    {/* WhatsApp Contact */}
                    <div className="badge-dossier-row">
                      <div className="badge-dossier-icon">
                        <MessageCircle size={13} />
                      </div>
                      <div className="badge-dossier-body">
                        <p className="badge-dossier-label">WhatsApp Contact</p>
                        {isEditingBadge ? (
                          <input
                            type="text"
                            name="whatsapp_number"
                            value={formData.whatsapp_number}
                            onChange={handleInputChange}
                            onClick={(e) => e.stopPropagation()}
                            onTouchStart={(e) => e.stopPropagation()}
                            className="badge-inline-input"
                            placeholder="WhatsApp Number (e.g. 923001234567)"
                            autoComplete="off"
                          />
                        ) : (
                          <p className="badge-dossier-value">
                            {formData.whatsapp_number ? (
                              <a
                                href={`https://wa.me/${formData.whatsapp_number.replace(/[^0-9]/g, "")}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{ color: "#1c5e31", textDecoration: "none" }}
                              >
                                {formData.whatsapp_number}
                              </a>
                            ) : (
                              "Not registered"
                            )}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Bio / Teaching Philosophy */}
                    <div className="badge-dossier-row">
                      <div className="badge-dossier-icon">
                        <Award size={13} />
                      </div>
                      <div className="badge-dossier-body">
                        <p className="badge-dossier-label">Teaching Philosophy / Bio</p>
                        {isEditingBadge ? (
                          <textarea
                            name="bio"
                            value={formData.bio}
                            onChange={handleInputChange}
                            onClick={(e) => e.stopPropagation()}
                            onTouchStart={(e) => e.stopPropagation()}
                            rows={2}
                            className="badge-inline-textarea"
                            placeholder="Brief teaching statement..."
                          />
                        ) : (
                          <p className="badge-dossier-value" style={{ fontSize: "10px", lineHeight: "1.3" }}>
                            {formData.bio || "Devoted to guiding students in Tahfeez al-Qur'an."}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Back Footer: QR Code & Security Stamp */}
                  <div className="badge-back-footer">
                    <div className="badge-qr-box" title="Scan to verify faculty credential">
                      <QRCodeGraphic text={`https://mauze-tahfeez.app/verify/teacher/${formData.its_id || "50432737"}`} />
                    </div>
                    <div className="badge-security-seal">
                      <div className="badge-seal-badge">
                        <Shield size={10} color="#d4af37" />
                        VERIFIED FACULTY
                      </div>
                      <p className="badge-seal-text">Mauze Tahfeez Galiakot</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ─── Control Dock Below Badge ─── */}
        <div className="badge-control-dock">
          {/* Flip Card Toggle */}
          <button
            type="button"
            className="badge-dock-btn flip"
            onClick={() => setIsFlipped((prev) => !prev)}
          >
            <RotateCw size={15} />
            {isFlipped ? "Flip to Front Details" : "Flip to Academic Dossier"}
          </button>

          {/* Direct Edit / Save Actions */}
          {!isEditingBadge ? (
            <button
              type="button"
              className="badge-dock-btn edit"
              onClick={() => setIsEditingBadge(true)}
            >
              <Edit3 size={15} />
              Edit Badge Directly
            </button>
          ) : (
            <>
              <button
                type="button"
                className="badge-dock-btn cancel"
                onClick={() => setIsEditingBadge(false)}
                disabled={isSaving}
              >
                <X size={15} />
                Cancel
              </button>
              <button
                type="button"
                className="badge-dock-btn save"
                onClick={handleSaveProfile}
                disabled={isSaving}
              >
                {isSaving ? (
                  <>
                    <span className="upload-spinner" /> Saving...
                  </>
                ) : (
                  <>
                    <Save size={15} /> Save Badge Details
                  </>
                )}
              </button>
            </>
          )}

          {/* Photo change shortcut */}
          <label className="badge-dock-btn" style={{ background: "#fbf6ec", color: "#8c6b2d", border: "1.5px solid #d4af37", cursor: "pointer" }}>
            <Camera size={15} /> Change Photo
            <input
              type="file"
              accept="image/*"
              style={{ display: "none" }}
              onChange={handlePhotoUpload}
              disabled={uploadingPhoto}
            />
          </label>
        </div>
      </div>

      {/* ─── Key Stats Ribbon Below Badge ─── */}
      <div className="teacher-pv-stats-ribbon">
        <div className="teacher-pv-stat-card">
          <div className="teacher-pv-stat-icon gold">
            <Users size={22} />
          </div>
          <div>
            <h4 className="teacher-pv-stat-value">{totalStudents}</h4>
            <p className="teacher-pv-stat-label">Assigned Students</p>
          </div>
        </div>

        <div className="teacher-pv-stat-card">
          <div className="teacher-pv-stat-icon emerald">
            <TrendingUp size={22} />
          </div>
          <div>
            <h4 className="teacher-pv-stat-value">{resultCompletionRate}%</h4>
            <p className="teacher-pv-stat-label">Progress Marked</p>
          </div>
        </div>

        <div className="teacher-pv-stat-card">
          <div className="teacher-pv-stat-icon blue">
            <CalendarCheck size={22} />
          </div>
          <div>
            <h4 className="teacher-pv-stat-value">Active</h4>
            <p className="teacher-pv-stat-label">Faculty Status</p>
          </div>
        </div>

        {showSalary && (
          <div className="teacher-pv-stat-card">
            <div className="teacher-pv-stat-icon purple">
              <DollarSign size={22} />
            </div>
            <div>
              <h4 className="teacher-pv-stat-value">Rs. {salaryRate}</h4>
              <p className="teacher-pv-stat-label">Per Minute Rate</p>
            </div>
          </div>
        )}
      </div>

      {/* ─── Assigned Halqa Students Preview ─── */}
      <div className="teacher-pv-halqa-card">
        <div className="teacher-pv-halqa-header">
          <h3 className="teacher-pv-halqa-title">
            <Users size={18} color="#d4af37" />
            Assigned Halqa Students ({overviewStudents.length})
          </h3>
        </div>

        <div className="teacher-pv-students-grid">
          {overviewStudents.map((student) => {
            const stPhoto = resolveTeacherPhoto(student.photoUrl || student.photo_url || student.avatar_url || student.photo || "");
            return (
              <div key={student.student_id || student.id} className="teacher-pv-student-card">
                {stPhoto ? (
                  <img
                    src={stPhoto}
                    alt={student.name || student.full_name}
                    className="teacher-pv-student-avatar"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.style.display = "none";
                      const fb = e.currentTarget.parentElement?.querySelector(".teacher-pv-student-fallback");
                      if (fb) fb.style.display = "flex";
                    }}
                  />
                ) : null}
                <div
                  className="teacher-pv-student-fallback"
                  style={{ display: stPhoto ? "none" : "flex" }}
                >
                  <User size={16} />
                </div>
                <div className="teacher-pv-student-info">
                  <h5 className="teacher-pv-student-name">
                    {student.name || student.full_name}
                  </h5>
                  <div className="teacher-pv-student-meta">
                    <span>Juz: {student.hifz?.juz || "—"}</span>
                    <span>•</span>
                    <span>Surat: {student.hifz?.surat || "—"}</span>
                  </div>
                </div>
              </div>
            );
          })}
          {overviewStudents.length === 0 && (
            <p style={{ color: "#806e5e", padding: "12px", margin: 0, fontSize: "13px" }}>
              No students currently assigned to this Halqa.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
