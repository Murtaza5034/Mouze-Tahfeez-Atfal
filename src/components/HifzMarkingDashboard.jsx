import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Plus,
  Minus,
  Check,
  Copy,
  Trash2,
  User,
  Calendar,
  Hash,
  Layers,
  Award,
  Sparkles,
  CheckCircle2,
  X,
  ChevronDown,
  Highlighter,
  ClipboardCheck,
  FileText,
  RotateCcw,
  Search,
} from "lucide-react";
import "./HifzMarkingDashboard.css";

const FALLBACK_PAGES = {
  1: {
    number: 1,
    surahs: {
      1: {
        number: 1,
        name: "سُورَةُ ٱلْفَاتِحَةِ",
        englishName: "Al-Faatiha",
        revelationType: "Meccan",
        numberOfAyahs: 7,
      },
    },
    ayahs: [
      { number: 1, numberInSurah: 1, juz: 1, hizbQuarter: 1, surah: { number: 1, name: "سُورَةُ ٱلْفَاتِحَةِ" }, text: "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ" },
      { number: 2, numberInSurah: 2, juz: 1, hizbQuarter: 1, surah: { number: 1, name: "سُورَةُ ٱلْفَاتِحَةِ" }, text: "ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ" },
      { number: 3, numberInSurah: 3, juz: 1, hizbQuarter: 1, surah: { number: 1, name: "سُورَةُ ٱلْفَاتِحَةِ" }, text: "ٱلرَّحْمَٰنِ ٱلرَّحِيمِ" },
      { number: 4, numberInSurah: 4, juz: 1, hizbQuarter: 1, surah: { number: 1, name: "سُورَةُ ٱلْفَاتِحَةِ" }, text: "مَٰلِكِ يَوْمِ ٱلدِّينِ" },
      { number: 5, numberInSurah: 5, juz: 1, hizbQuarter: 1, surah: { number: 1, name: "سُورَةُ ٱلْفَاتِحَةِ" }, text: "إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ" },
      { number: 6, numberInSurah: 6, juz: 1, hizbQuarter: 1, surah: { number: 1, name: "سُورَةُ ٱلْفَاتِحَةِ" }, text: "ٱهْدِنَا ٱلصِّرَٰطَ ٱلْمُسْتَقِيمَ" },
      { number: 7, numberInSurah: 7, juz: 1, hizbQuarter: 1, surah: { number: 1, name: "سُورَةُ ٱلْفَاتِحَةِ" }, text: "صِرَٰطَ ٱلَّذِينَ أَنْعَمْتَ عَلَيْهِمْ غَيْرِ ٱلْمَغْضُوبِ عَلَيْهِمْ وَلَا ٱلضَّآلِّينَ" },
    ],
  },
  2: {
    number: 2,
    surahs: {
      2: {
        number: 2,
        name: "سُورَةُ البَقَرَةِ",
        englishName: "Al-Baqara",
        revelationType: "Medinan",
        numberOfAyahs: 286,
      },
    },
    ayahs: [
      { number: 8, numberInSurah: 1, juz: 1, hizbQuarter: 1, surah: { number: 2, name: "سُورَةُ البَقَرَةِ" }, text: "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ الٓمٓ" },
      { number: 9, numberInSurah: 2, juz: 1, hizbQuarter: 1, surah: { number: 2, name: "سُورَةُ البَقَرَةِ" }, text: "ذَٰلِكَ ٱلْكِتَٰبُ لَا رَيْبَ ۛ فِيهِ ۛ هُدًى لِّلْمُتَّقِينَ" },
      { number: 10, numberInSurah: 3, juz: 1, hizbQuarter: 1, surah: { number: 2, name: "سُورَةُ البَقَرَةِ" }, text: "ٱلَّذِينَ يُؤْمِنُونَ بِٱلْغَيْبِ وَيُقِيمُونَ ٱلصَّلَوٰةَ وَمِمَّا رَزَقْنَٰهُمْ يُنفِقُونَ" },
      { number: 11, numberInSurah: 4, juz: 1, hizbQuarter: 1, surah: { number: 2, name: "سُورَةُ البَقَرَةِ" }, text: "وَٱلَّذِينَ يُؤْمِنُونَ بِمَآ أُنزِلَ إِلَيْكَ وَمَآ أُنزِلَ مِن قَبْلِكَ وَبِٱلْءَاخِرَةِ هُمْ يُوقِنُونَ" },
      { number: 12, numberInSurah: 5, juz: 1, hizbQuarter: 1, surah: { number: 2, name: "سُورَةُ البَقَرَةِ" }, text: "أُو۟لَٰٓئِكَ عَلَىٰ هُدًى مِّن رَّبِّهِمْ ۖ وَأُو۟لَٰٓئِكَ هُمُ ٱلْمُفْلِحُونَ" },
    ],
  },
};

const AHKAAM_OPTIONS = [
  { id: "ghunnah", label: "Ghunnah (غنة)", category: "Noon/Meem" },
  { id: "ikhfa", label: "Ikhfa (إخفاء)", category: "Noon Sakinah" },
  { id: "idgham", label: "Idgham (إدغام)", category: "Noon Sakinah" },
  { id: "iqlab", label: "Iqlab (إقلاب)", category: "Noon Sakinah" },
  { id: "izhar", label: "Izhar (إظهار)", category: "Noon Sakinah" },
  { id: "qalqalah", label: "Qalqalah (قلقلة)", category: "Sifaat" },
  { id: "madd", label: "Madd (مدّ)", category: "Elongation" },
  { id: "makharij", label: "Makharij (مخارج الحروف)", category: "Articulation" },
  { id: "harakat", label: "Harakat / Aerab (إعراب وحركات)", category: "Vowels" },
  { id: "waqf", label: "Waqf / Ibtida (وقف وابتداء)", category: "Stopping" },
  { id: "tafkheem", label: "Tafkheem / Tarqeeq (تفخيم وترقيق)", category: "Heavy/Light" },
  { id: "shaddah", label: "Shaddah / Tashdeed (تشديد)", category: "Doubling" },
];

const toArabicDigits = (num) => {
  const arabicDigits = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];
  return String(num)
    .split("")
    .map((digit) => arabicDigits[parseInt(digit, 10)] ?? digit)
    .join("");
};

// In-memory cache for fast Mushaf page switching
const MUSHAF_PAGE_CACHE = new Map();

export default function HifzMarkingDashboard({
  students = [],
  teacherName = "Ustadh",
  selectedGroup = "",
  onShowAction,
}) {
  const studentOptions = useMemo(() => {
    const list = (students || [])
      .map((s) => ({
        id: String(s.student_id || s.id || ""),
        name: s.name || s.full_name || s.student_name || "Student",
        roll: s.its || s.roll_no || s.its_number || "—",
        division: s.marhala || s.groupName || s.group || selectedGroup || "Hifz",
      }))
      .filter((s) => s.name);
    if (list.length > 0) return list;
    return [
      { id: "preset-1", name: "Abdullah Al-Mansoor", roll: "HFZ-104", division: "Hifz Senior - A" },
      { id: "preset-2", name: "Yusuf Siddiqui", roll: "HFZ-112", division: "Hifz Intermediate - B" },
    ];
  }, [students, selectedGroup]);

  const [studentInfo, setStudentInfo] = useState(() => ({
    name: studentOptions[0]?.name || "",
    rollNo: studentOptions[0]?.roll || "",
    division: studentOptions[0]?.division || selectedGroup || "Hifz",
    date: new Date().toISOString().split("T")[0],
    examiner: teacherName || "Ustadh",
    lessonType: "Sabaq (New Lesson)",
  }));

  useEffect(() => {
    if (studentOptions.length > 0 && !studentInfo.name) {
      setStudentInfo((prev) => ({
        ...prev,
        name: studentOptions[0].name,
        rollNo: studentOptions[0].roll,
        division: studentOptions[0].division,
      }));
    }
  }, [studentOptions, studentInfo.name]);

  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState("1");
  const [pageData, setPageData] = useState(null);
  const [loadingPage, setLoadingPage] = useState(false);
  const [fetchError, setFetchError] = useState(null);

  const [markedWords, setMarkedWords] = useState(() => {
    try {
      const saved = localStorage.getItem("mauze_hifz_marked_words");
      return saved ? JSON.parse(saved) : {};
    } catch (_) {
      return {};
    }
  });
  const [activeBrush, setActiveBrush] = useState("tanbeeh");

  const [pageEvaluations, setPageEvaluations] = useState(() => {
    try {
      const saved = localStorage.getItem("mauze_hifz_page_evals");
      return saved ? JSON.parse(saved) : {};
    } catch (_) {
      return {};
    }
  });

  const [mistakeWordInput, setMistakeWordInput] = useState("");
  const [mistakeCategory, setMistakeCategory] = useState("tanbeeh");
  const [selectedAhkaam, setSelectedAhkaam] = useState(["harakat"]);
  const [ahkaamDropdownOpen, setAhkaamDropdownOpen] = useState(false);
  const [ahkaamSearch, setAhkaamSearch] = useState("");

  const [mistakeLogs, setMistakeLogs] = useState(() => {
    try {
      const saved = localStorage.getItem("mauze_hifz_mistake_logs");
      return saved ? JSON.parse(saved) : [];
    } catch (_) {
      return [];
    }
  });

  const [toastMessage, setToastMessage] = useState(null);
  const [summaryModalOpen, setSummaryModalOpen] = useState(false);
  const dropdownRef = useRef(null);

  // Persist marks locally so nothing is lost on tab switch
  useEffect(() => {
    try {
      localStorage.setItem("mauze_hifz_marked_words", JSON.stringify(markedWords));
    } catch (_) {}
  }, [markedWords]);

  useEffect(() => {
    try {
      localStorage.setItem("mauze_hifz_page_evals", JSON.stringify(pageEvaluations));
    } catch (_) {}
  }, [pageEvaluations]);

  useEffect(() => {
    try {
      localStorage.setItem("mauze_hifz_mistake_logs", JSON.stringify(mistakeLogs));
    } catch (_) {}
  }, [mistakeLogs]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setAhkaamDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2400);
  };

  useEffect(() => {
    let isMounted = true;
    const fetchQuranPage = async () => {
      if (MUSHAF_PAGE_CACHE.has(currentPage)) {
        setPageData(MUSHAF_PAGE_CACHE.get(currentPage));
        setFetchError(null);
        setLoadingPage(false);
        return;
      }
      setLoadingPage(true);
      setFetchError(null);
      try {
        const response = await fetch(
          `https://api.alquran.cloud/v1/page/${currentPage}/quran-uthmani`
        );
        if (!response.ok) throw new Error("Failed to load Mushaf page");
        const json = await response.json();
        if (isMounted && json.code === 200 && json.data) {
          MUSHAF_PAGE_CACHE.set(currentPage, json.data);
          setPageData(json.data);
        } else {
          throw new Error("Invalid Mushaf page response");
        }
      } catch (_) {
        if (isMounted) {
          if (FALLBACK_PAGES[currentPage]) {
            setPageData(FALLBACK_PAGES[currentPage]);
            setFetchError("Offline preview mode active");
          } else {
            setFetchError("Unable to reach Quran API. Check internet or try Page 1–2.");
          }
        }
      } finally {
        if (isMounted) setLoadingPage(false);
      }
    };

    fetchQuranPage();
    setPageInput(String(currentPage));
    return () => {
      isMounted = false;
    };
  }, [currentPage]);

  const currentEval = useMemo(() => {
    return (
      pageEvaluations[currentPage] || {
        tanbeeh: 0,
        tanbeehVerified: false,
        talqeen: 0,
        talqeenVerified: false,
        fullPageComplete: false,
      }
    );
  }, [pageEvaluations, currentPage]);

  const updateCurrentEval = (updater) => {
    setPageEvaluations((prev) => {
      const existing = prev[currentPage] || {
        tanbeeh: 0,
        tanbeehVerified: false,
        talqeen: 0,
        talqeenVerified: false,
        fullPageComplete: false,
      };
      const updated = typeof updater === "function" ? updater(existing) : { ...existing, ...updater };
      return { ...prev, [currentPage]: updated };
    });
  };

  const handleJumpToPage = (targetPage) => {
    const num = parseInt(targetPage, 10);
    if (!isNaN(num) && num >= 1 && num <= 604) {
      setCurrentPage(num);
      setPageInput(String(num));
    } else {
      showToast("Please enter a valid Mushaf page (1 – 604)");
    }
  };

  const handleWordClick = (ayahNumber, wordIndex, rawWord) => {
    const wordKey = `${currentPage}-${ayahNumber}-${wordIndex}`;
    setMistakeWordInput(rawWord);

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(rawWord).catch(() => {});
    }

    setMarkedWords((prev) => {
      const next = { ...prev };
      if (activeBrush === "erase") {
        delete next[wordKey];
        showToast(`Cleared mark on "${rawWord}"`);
      } else if (next[wordKey]?.color === activeBrush) {
        delete next[wordKey];
        showToast(`Copied "${rawWord}" & removed highlight`);
      } else {
        next[wordKey] = { color: activeBrush, word: rawWord };
        setMistakeCategory(activeBrush);
        showToast(`Marked "${rawWord}" (${activeBrush === "tanbeeh" ? "Tanbeeh" : "Talqeen"})`);
      }
      return next;
    });
  };

  const toggleAhkaamOption = (label) => {
    setSelectedAhkaam((prev) =>
      prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label]
    );
  };

  const handleAddMistakeEntry = (e) => {
    e.preventDefault();
    const trimmedWord = mistakeWordInput.trim();
    if (!trimmedWord) {
      showToast("Click a word on the Quran page or paste an Arabic word first");
      return;
    }

    const newEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      page: currentPage,
      word: trimmedWord,
      type: mistakeCategory,
      ahkaam: selectedAhkaam.length > 0 ? [...selectedAhkaam] : ["General Recitation"],
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    setMistakeLogs((prev) => [newEntry, ...prev]);
    setMistakeWordInput("");
    showToast(`Added "${trimmedWord}" to evaluation log`);
  };

  const handleRemoveMistakeEntry = (id) => {
    setMistakeLogs((prev) => prev.filter((item) => item.id !== id));
  };

  const handleCopyReport = () => {
    const lines = [
      `QURAN HIFZ EVALUATION REPORT`,
      `Student: ${studentInfo.name} (${studentInfo.rollNo}) | Class: ${studentInfo.division}`,
      `Date: ${studentInfo.date} | Examiner: ${studentInfo.examiner}`,
      `Current Page: ${currentPage} | Status: ${currentEval.fullPageComplete ? "Completed ✓" : "In Progress"}`,
      `Tanbeeh Count: ${currentEval.tanbeeh} ${currentEval.tanbeehVerified ? "[Verified ✓]" : ""}`,
      `Talqeen Count: ${currentEval.talqeen} ${currentEval.talqeenVerified ? "[Verified ✓]" : ""}`,
      `--- Recorded Word & Tajweed Mistakes ---`,
      ...mistakeLogs.map(
        (m, idx) =>
          `${idx + 1}. [Page ${m.page}] ${m.word} (${m.type.toUpperCase()}) — ${m.ahkaam.join(", ")}`
      ),
    ];
    navigator.clipboard?.writeText(lines.join("\n")).catch(() => {});
    showToast("Evaluation report copied to clipboard!");
    if (onShowAction) onShowAction("success", "Hifz Marking report copied to clipboard!");
  };

  const groupedSurahSections = useMemo(() => {
    if (!pageData || !pageData.ayahs) return [];
    const sections = [];
    let currentSection = null;
    pageData.ayahs.forEach((ayah) => {
      const surahNum = ayah.surah.number;
      if (!currentSection || currentSection.surah.number !== surahNum) {
        currentSection = {
          surah: ayah.surah,
          startsOnThisPage: ayah.numberInSurah === 1,
          ayahs: [],
        };
        sections.push(currentSection);
      }
      currentSection.ayahs.push(ayah);
    });
    return sections;
  }, [pageData]);

  const pageHeaderMeta = useMemo(() => {
    if (!pageData || !pageData.ayahs || pageData.ayahs.length === 0) {
      return { juz: 1, surahNames: "سُورَةُ ٱلْفَاتِحَةِ" };
    }
    const firstAyah = pageData.ayahs[0];
    const uniqueSurahs = Array.from(new Set(pageData.ayahs.map((a) => a.surah.name)));
    return { juz: firstAyah.juz, surahNames: uniqueSurahs.join(" • ") };
  }, [pageData]);

  const filteredAhkaam = AHKAAM_OPTIONS.filter(
    (opt) =>
      opt.label.toLowerCase().includes(ahkaamSearch.toLowerCase()) ||
      opt.category.toLowerCase().includes(ahkaamSearch.toLowerCase())
  );

  const getDotColorClass = (count) => {
    if (count > 5) return "dot-red";
    if (count >= 3) return "dot-yellow";
    return "dot-blue";
  };

  const isFullPageBlocked = currentEval.tanbeeh > 0 || currentEval.talqeen > 0;

  return (
    <div className="hm-root">
      {toastMessage && (
        <div className="hm-toast">
          <Sparkles size={16} color="#D4AF37" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* TOP DYNAMIC CURVED STUDENT & SESSION CARD */}
      <header className="hm-header-card">
        <div className="hm-header-filigree-1" />
        <div className="hm-header-filigree-2" />

        <div className="hm-header-top">
          <div className="hm-brand">
            <div className="hm-brand-icon">
              <BookOpen size={20} />
            </div>
            <div>
              <div className="hm-brand-title-row">
                <h1 className="hm-brand-title">Misri Mushaf Hifz &amp; Tajweed Marking</h1>
                <span className="hm-badge-15line">15-Line Uthmani</span>
              </div>
              <p className="hm-brand-sub">
                Click any Quranic word to highlight, log Tajweed Ahkaam, and track Tanbeeh &amp; Talqeen
              </p>
            </div>
          </div>

          <div className="hm-header-actions">
            <select
              aria-label="Quick Select Student"
              value={studentInfo.name}
              onChange={(e) => {
                const found = studentOptions.find((s) => s.name === e.target.value);
                if (found) {
                  setStudentInfo((prev) => ({
                    ...prev,
                    name: found.name,
                    rollNo: found.roll,
                    division: found.division,
                  }));
                }
              }}
              className="hm-preset-select"
            >
              {studentOptions.map((st, idx) => (
                <option key={`${st.id}-${idx}`} value={st.name}>
                  {st.name} ({st.roll})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setSummaryModalOpen(true)}
              className="hm-report-btn"
            >
              <FileText size={14} color="#D4AF37" />
              <span>Session Report ({mistakeLogs.length})</span>
            </button>
          </div>
        </div>

        <div className="hm-meta-grid">
          <div className="hm-meta-span-2">
            <label className="hm-field-label">
              <User size={13} color="#C59B27" /> Student Name
            </label>
            <input
              type="text"
              value={studentInfo.name}
              onChange={(e) => setStudentInfo({ ...studentInfo, name: e.target.value })}
              placeholder="Enter student full name..."
              className="hm-field-input"
            />
          </div>

          <div>
            <label className="hm-field-label">
              <Hash size={13} color="#C59B27" /> Roll / ITS
            </label>
            <input
              type="text"
              value={studentInfo.rollNo}
              onChange={(e) => setStudentInfo({ ...studentInfo, rollNo: e.target.value })}
              placeholder="ITS / Roll"
              className="hm-field-input"
            />
          </div>

          <div>
            <label className="hm-field-label">
              <Layers size={13} color="#C59B27" /> Halqah / Class
            </label>
            <input
              type="text"
              value={studentInfo.division}
              onChange={(e) => setStudentInfo({ ...studentInfo, division: e.target.value })}
              placeholder="Halqah / Marhala"
              className="hm-field-input"
            />
          </div>

          <div>
            <label className="hm-field-label">
              <Award size={13} color="#C59B27" /> Recitation Type
            </label>
            <select
              value={studentInfo.lessonType}
              onChange={(e) => setStudentInfo({ ...studentInfo, lessonType: e.target.value })}
              className="hm-field-input"
            >
              <option value="Sabaq (New Lesson)">Sabaq (New Lesson)</option>
              <option value="Sabqi (Recent Revision)">Sabqi (Recent Revision)</option>
              <option value="Manzil (Juz Revision)">Manzil (Juz Revision)</option>
              <option value="Nazirah / Tajweed">Nazirah / Tajweed</option>
            </select>
          </div>

          <div>
            <label className="hm-field-label">
              <Calendar size={13} color="#C59B27" /> Date
            </label>
            <input
              type="date"
              value={studentInfo.date}
              onChange={(e) => setStudentInfo({ ...studentInfo, date: e.target.value })}
              className="hm-field-input"
            />
          </div>
        </div>
      </header>

      {/* MAIN TWO-COLUMN SPLIT WORKSPACE */}
      <div className="hm-workspace">
        {/* LEFT COLUMN: AUTHENTIC MISRI MUSHAF QURAN PAGE */}
        <section>
          <div className="hm-brush-bar">
            <div className="hm-brush-title">
              <Highlighter size={15} color="#C59B27" />
              <span>Mushaf Word Brush:</span>
            </div>

            <div className="hm-brush-btns">
              <button
                type="button"
                onClick={() => setActiveBrush("tanbeeh")}
                className={`hm-brush-btn ${activeBrush === "tanbeeh" ? "tanbeeh-active" : ""}`}
              >
                <span className="hm-dot hm-dot-amber" /> Tanbeeh Highlight
              </button>
              <button
                type="button"
                onClick={() => setActiveBrush("talqeen")}
                className={`hm-brush-btn ${activeBrush === "talqeen" ? "talqeen-active" : ""}`}
              >
                <span className="hm-dot hm-dot-rose" /> Talqeen Highlight
              </button>
              <button
                type="button"
                onClick={() => setActiveBrush("erase")}
                className={`hm-brush-btn ${activeBrush === "erase" ? "erase-active" : ""}`}
              >
                <RotateCcw size={13} /> Erase Mark
              </button>
            </div>
          </div>

          <div className="hm-mushaf-outer">
            <div className="hm-mushaf-inner">
              <div dir="rtl" className="hm-mushaf-header">
                <span className="hm-mushaf-pill">{pageHeaderMeta.surahNames}</span>
                <span className="hm-mushaf-meta-mid">
                  الجزء {toArabicDigits(pageHeaderMeta.juz)} • PAGE {currentPage}
                </span>
                <span className="hm-mushaf-pill">ٱلْجُزْءُ {toArabicDigits(pageHeaderMeta.juz)}</span>
              </div>

              {fetchError && (
                <div style={{ marginBottom: 10, borderRadius: 10, background: "#FFFBEB", border: "1px solid #FDE68A", padding: "7px 12px", textAlign: "center", fontSize: 12, fontWeight: 600, color: "#78350F" }}>
                  {fetchError}
                </div>
              )}

              {loadingPage ? (
                <div className="hm-loading-box">
                  <div className="hm-spinner" />
                  <span>Loading Misri Mushaf Page {currentPage}...</span>
                </div>
              ) : (
                <div dir="rtl" lang="ar" className="hm-mushaf-page-box">
                  {groupedSurahSections.map((section, sIdx) => (
                    <div key={`${section.surah.number}-${sIdx}`} style={{ marginBottom: 14 }}>
                      {section.startsOnThisPage && (
                        <div className="hm-surah-banner">
                          <div className="hm-surah-banner-row">
                            <span className="hm-surah-banner-sub">
                              آياتها {toArabicDigits(section.surah.numberOfAyahs)}
                            </span>
                            <h2 className="hm-surah-banner-title">{section.surah.name}</h2>
                            <span className="hm-surah-banner-sub">
                              {section.surah.revelationType === "Meccan" ? "مكية" : "مدنية"}
                            </span>
                          </div>
                          {section.surah.number !== 1 && section.surah.number !== 9 && (
                            <p className="hm-bismillah">بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ</p>
                          )}
                        </div>
                      )}

                      <div className="hm-quran-lines">
                        {section.ayahs.map((ayah) => {
                          let cleanText = ayah.text;
                          const bismillahPrefix = "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ ";
                          if (
                            section.surah.number !== 1 &&
                            ayah.numberInSurah === 1 &&
                            cleanText.startsWith(bismillahPrefix)
                          ) {
                            cleanText = cleanText.slice(bismillahPrefix.length);
                          }
                          const words = cleanText.split(/\s+/).filter(Boolean);

                          return (
                            <React.Fragment key={ayah.number}>
                              {words.map((word, wIdx) => {
                                const wordKey = `${currentPage}-${ayah.number}-${wIdx}`;
                                const mark = markedWords[wordKey];
                                return (
                                  <React.Fragment key={wordKey}>
                                    <span
                                      onClick={() => handleWordClick(ayah.number, wIdx, word)}
                                      title="Click to highlight & copy word to Mistake Box"
                                      className={`hm-word ${mark?.color || ""}`}
                                    >
                                      {word}
                                    </span>{" "}
                                  </React.Fragment>
                                );
                              })}
                              <span className="hm-ayah-medallion" title={`Ayah ${ayah.numberInSurah}`}>
                                ﴿{toArabicDigits(ayah.numberInSurah)}﴾
                              </span>{" "}
                            </React.Fragment>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="hm-mushaf-footer">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => handleJumpToPage(currentPage - 1)}
                  className="hm-nav-btn"
                >
                  <ChevronLeft size={16} /> Prev Page
                </button>

                <div className="hm-page-medallion">
                  <span style={{ fontFamily: "'Amiri', serif", fontSize: 17 }}>
                    {toArabicDigits(currentPage)}
                  </span>
                  <span style={{ fontSize: 12, color: "#8C6812" }}>/ 604</span>
                </div>

                <button
                  type="button"
                  disabled={currentPage >= 604}
                  onClick={() => handleJumpToPage(currentPage + 1)}
                  className="hm-nav-btn"
                >
                  Next Page <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN: PAGE JUMP, TALLY COUNTERS & AHKAAM PANEL */}
        <section className="hm-right-col">
          {/* 1. MUSHAF PAGE JUMP */}
          <div className="hm-card">
            <div className="hm-card-header">
              <span className="hm-card-title">Mushaf Page Jump (1 – 604)</span>
              <span className="hm-pill-tag">Active: Page {currentPage}</span>
            </div>

            <div className="hm-jump-row">
              <button
                type="button"
                onClick={() => handleJumpToPage(currentPage - 1)}
                disabled={currentPage <= 1}
                aria-label="Previous Quran Page"
                className="hm-square-btn"
              >
                <ChevronLeft size={18} />
              </button>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleJumpToPage(pageInput);
                }}
                className="hm-jump-form"
              >
                <input
                  type="number"
                  min={1}
                  max={604}
                  value={pageInput}
                  onChange={(e) => setPageInput(e.target.value)}
                  placeholder="Page #"
                  className="hm-jump-input"
                />
                <button type="submit" className="hm-gold-btn">
                  Open Page
                </button>
              </form>

              <button
                type="button"
                onClick={() => handleJumpToPage(currentPage + 1)}
                disabled={currentPage >= 604}
                aria-label="Next Quran Page"
                className="hm-square-btn"
              >
                <ChevronRight size={18} />
              </button>
            </div>

            <div className="hm-quick-pills">
              <span style={{ fontSize: 11, color: "#8D6E63", fontWeight: 600 }}>Quick Jump:</span>
              {[
                { label: "P.1 Fatiha", p: 1 },
                { label: "P.2 Baqarah", p: 2 },
                { label: "P.22 Juz 2", p: 22 },
                { label: "P.293 Kahf", p: 293 },
                { label: "P.440 Yaseen", p: 440 },
                { label: "P.582 Juz 30", p: 582 },
              ].map((item) => (
                <button
                  key={item.p}
                  type="button"
                  onClick={() => handleJumpToPage(item.p)}
                  className={`hm-quick-pill ${currentPage === item.p ? "active" : ""}`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* 2. RECITATION MARKING TALLY */}
          <div className="hm-card">
            <div className="hm-card-header" style={{ borderBottom: "1px solid rgba(212,175,55,0.22)", paddingBottom: 10 }}>
              <div>
                <h2 className="hm-card-title">Recitation Marking Tally</h2>
                <p className="hm-card-sub">Tap + / − to add mistake dots &amp; verify with right tick</p>
              </div>
              <span className="hm-pill-tag">Page {currentPage}</span>
            </div>

            {/* TANBEEH */}
            <div className="hm-tally-box tanbeeh">
              <div className="hm-tally-top">
                <div className="hm-tally-label">
                  <span className="hm-dot hm-dot-amber" />
                  <span>Tanbeeh</span>
                  <span className="hm-tally-count tanbeeh">{currentEval.tanbeeh}</span>
                </div>
                <div className="hm-tally-controls">
                  <button
                    type="button"
                    onClick={() => updateCurrentEval((prev) => ({ ...prev, tanbeeh: Math.max(0, prev.tanbeeh - 1) }))}
                    aria-label="Decrease Tanbeeh"
                    className="hm-ctrl-btn"
                  >
                    <Minus size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateCurrentEval((prev) => {
                        const nextCount = prev.tanbeeh + 1;
                        return {
                          ...prev,
                          tanbeeh: nextCount,
                          tanbeehVerified: nextCount >= 1 ? false : prev.tanbeehVerified,
                          fullPageComplete: nextCount >= 1 ? false : prev.fullPageComplete,
                        };
                      })
                    }
                    aria-label="Increase Tanbeeh"
                    className="hm-ctrl-btn plus-amber"
                  >
                    <Plus size={16} />
                  </button>
                  <button
                    type="button"
                    disabled={currentEval.tanbeeh >= 1}
                    onClick={() => {
                      if (currentEval.tanbeeh >= 1) return;
                      updateCurrentEval((prev) => ({ ...prev, tanbeehVerified: !prev.tanbeehVerified }));
                    }}
                    title={currentEval.tanbeeh >= 1 ? "Blocked while Tanbeeh has 1 or more dots" : "Verify Tanbeeh Count"}
                    className={`hm-ctrl-btn ${
                      currentEval.tanbeeh >= 1
                        ? "tick-blocked"
                        : currentEval.tanbeehVerified
                          ? "tick-verified"
                          : ""
                    }`}
                  >
                    <Check size={18} strokeWidth={2.5} />
                  </button>
                </div>
              </div>
              <div className="hm-dots-container">
                {currentEval.tanbeeh === 0 ? (
                  <span style={{ fontSize: 12, fontStyle: "italic", color: "#A1887F" }}>
                    No Tanbeeh dots recorded (0)
                  </span>
                ) : (
                  Array.from({ length: currentEval.tanbeeh }).map((_, idx) => (
                    <span
                      key={idx}
                      className={`hm-eval-dot ${getDotColorClass(currentEval.tanbeeh)}`}
                      title={`Tanbeeh #${idx + 1}`}
                    />
                  ))
                )}
              </div>
            </div>

            {/* TALQEEN */}
            <div className="hm-tally-box talqeen">
              <div className="hm-tally-top">
                <div className="hm-tally-label">
                  <span className="hm-dot hm-dot-rose" />
                  <span>Talqeen</span>
                  <span className="hm-tally-count talqeen">{currentEval.talqeen}</span>
                </div>
                <div className="hm-tally-controls">
                  <button
                    type="button"
                    onClick={() => updateCurrentEval((prev) => ({ ...prev, talqeen: Math.max(0, prev.talqeen - 1) }))}
                    aria-label="Decrease Talqeen"
                    className="hm-ctrl-btn"
                  >
                    <Minus size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateCurrentEval((prev) => {
                        const nextCount = prev.talqeen + 1;
                        return {
                          ...prev,
                          talqeen: nextCount,
                          talqeenVerified: nextCount >= 1 ? false : prev.talqeenVerified,
                          fullPageComplete: nextCount >= 1 ? false : prev.fullPageComplete,
                        };
                      })
                    }
                    aria-label="Increase Talqeen"
                    className="hm-ctrl-btn plus-rose"
                  >
                    <Plus size={16} />
                  </button>
                  <button
                    type="button"
                    disabled={currentEval.talqeen >= 1}
                    onClick={() => {
                      if (currentEval.talqeen >= 1) return;
                      updateCurrentEval((prev) => ({ ...prev, talqeenVerified: !prev.talqeenVerified }));
                    }}
                    title={currentEval.talqeen >= 1 ? "Blocked while Talqeen has 1 or more dots" : "Verify Talqeen Count"}
                    className={`hm-ctrl-btn ${
                      currentEval.talqeen >= 1
                        ? "tick-blocked"
                        : currentEval.talqeenVerified
                          ? "tick-verified"
                          : ""
                    }`}
                  >
                    <Check size={18} strokeWidth={2.5} />
                  </button>
                </div>
              </div>
              <div className="hm-dots-container">
                {currentEval.talqeen === 0 ? (
                  <span style={{ fontSize: 12, fontStyle: "italic", color: "#A1887F" }}>
                    No Talqeen dots recorded (0)
                  </span>
                ) : (
                  Array.from({ length: currentEval.talqeen }).map((_, idx) => (
                    <span
                      key={idx}
                      className={`hm-eval-dot ${getDotColorClass(currentEval.talqeen)}`}
                      title={`Talqeen #${idx + 1}`}
                    />
                  ))
                )}
              </div>
            </div>

            {/* FULL PAGE COMPLETE */}
            <button
              type="button"
              disabled={isFullPageBlocked}
              onClick={() => {
                if (isFullPageBlocked) return;
                const nextVal = !currentEval.fullPageComplete;
                updateCurrentEval({ fullPageComplete: nextVal });
                showToast(
                  nextVal ? `Page ${currentPage} marked as Full Page Passed ✓` : `Page ${currentPage} unmarked`
                );
              }}
              className={`hm-fullpage-btn ${
                isFullPageBlocked
                  ? "blocked"
                  : currentEval.fullPageComplete
                    ? "complete"
                    : ""
              }`}
            >
              <div>
                <div style={{ fontSize: 14, fontWeight: 800, color: "#3E2723" }}>
                  Full Page Recitation Passed
                </div>
                <div style={{ fontSize: 11.5, color: "#6D4C41" }}>
                  {isFullPageBlocked
                    ? "Blocked: clear Tanbeeh & Talqeen dots (0) to approve full page"
                    : currentEval.fullPageComplete
                      ? `Verified complete for Mushaf Page ${currentPage}`
                      : "Click right tick icon to approve full page"}
                </div>
              </div>
              <div className="hm-fullpage-icon">
                <CheckCircle2 size={22} />
              </div>
            </button>
          </div>

          {/* 3. MISTAKE WORDS & TAJWEED AHKAAM */}
          <div className="hm-card">
            <div className="hm-card-header">
              <div>
                <h2 className="hm-card-title">Mistake Words &amp; Tajweed Ahkaam</h2>
                <p className="hm-card-sub">Click a word on Mushaf or paste Aerab / Hurf below</p>
              </div>
              <div className="hm-type-toggle">
                <button
                  type="button"
                  onClick={() => setMistakeCategory("tanbeeh")}
                  className={`hm-type-btn ${mistakeCategory === "tanbeeh" ? "tanbeeh" : ""}`}
                >
                  Tanbeeh
                </button>
                <button
                  type="button"
                  onClick={() => setMistakeCategory("talqeen")}
                  className={`hm-type-btn ${mistakeCategory === "talqeen" ? "talqeen" : ""}`}
                >
                  Talqeen
                </button>
              </div>
            </div>

            <form onSubmit={handleAddMistakeEntry}>
              <label className="hm-field-label" style={{ textTransform: "none", fontSize: 12 }}>
                Mistake Word / Aerab / Hurf (Copy-Paste or Click Mushaf Word)
              </label>
              <div className="hm-mistake-input-wrap">
                <input
                  type="text"
                  dir="auto"
                  value={mistakeWordInput}
                  onChange={(e) => setMistakeWordInput(e.target.value)}
                  placeholder="اكتب أو الصق الكلمة / الحرف هنا..."
                  className="hm-mistake-input"
                />
                {mistakeWordInput && (
                  <button
                    type="button"
                    onClick={() => setMistakeWordInput("")}
                    title="Clear input"
                    className="hm-clear-input-btn"
                  >
                    <X size={16} />
                  </button>
                )}
              </div>

              <div className="hm-ahkaam-row">
                <div ref={dropdownRef} className="hm-dropdown-wrap">
                  <button
                    type="button"
                    onClick={() => setAhkaamDropdownOpen((o) => !o)}
                    className="hm-dropdown-trigger"
                  >
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {selectedAhkaam.length === 0
                        ? "Select Tajweed Ahkaam (Multi-select)..."
                        : `${selectedAhkaam.length} Ahkaam Selected`}
                    </span>
                    <ChevronDown size={16} color="#8C6812" />
                  </button>

                  {selectedAhkaam.length > 0 && (
                    <div className="hm-chips">
                      {selectedAhkaam.map((ahk) => (
                        <span key={ahk} className="hm-chip">
                          {ahk.split(" (")[0]}
                          <button
                            type="button"
                            onClick={() => toggleAhkaamOption(ahk)}
                            style={{ border: "none", background: "none", padding: 0, cursor: "pointer", color: "#8C6812" }}
                          >
                            <X size={12} />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  {ahkaamDropdownOpen && (
                    <div className="hm-dropdown-menu">
                      <div style={{ padding: 8, borderBottom: "1px solid rgba(212,175,55,0.2)" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 6, background: "#FDFBF7", border: "1px solid rgba(212,175,55,0.3)", borderRadius: 10, padding: "5px 10px" }}>
                          <Search size={13} color="#8D6E63" />
                          <input
                            type="text"
                            value={ahkaamSearch}
                            onChange={(e) => setAhkaamSearch(e.target.value)}
                            placeholder="Filter Ahkaam..."
                            style={{ border: "none", background: "transparent", outline: "none", fontSize: 12, width: "100%" }}
                          />
                        </div>
                      </div>
                      <div className="hm-dropdown-list">
                        {filteredAhkaam.map((option) => {
                          const isChecked = selectedAhkaam.includes(option.label);
                          return (
                            <div
                              key={option.id}
                              onClick={() => toggleAhkaamOption(option.label)}
                              className={`hm-dropdown-opt ${isChecked ? "checked" : ""}`}
                            >
                              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                <span
                                  style={{
                                    width: 16,
                                    height: 16,
                                    borderRadius: 4,
                                    border: `1px solid ${isChecked ? "#C59B27" : "#BCAAA4"}`,
                                    background: isChecked ? "#C59B27" : "#FFFFFF",
                                    color: "#FFFFFF",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                  }}
                                >
                                  {isChecked && <Check size={11} strokeWidth={3} />}
                                </span>
                                <span>{option.label}</span>
                              </div>
                              <span style={{ fontSize: 10, color: "#8D6E63" }}>{option.category}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                <button type="submit" className="hm-add-btn">
                  <Plus size={16} color="#D4AF37" />
                  <span>Add</span>
                </button>
              </div>
            </form>

            {/* LOGGED MISTAKES LIST */}
            <div style={{ marginTop: 16, paddingTop: 12, borderTop: "1px solid rgba(212,175,55,0.22)" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
                <span className="hm-card-title" style={{ fontSize: 11.5 }}>
                  Logged Mistakes ({mistakeLogs.length})
                </span>
                {mistakeLogs.length > 0 && (
                  <button
                    type="button"
                    onClick={handleCopyReport}
                    style={{ border: "none", background: "none", display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, fontWeight: 700, color: "#8C6812", cursor: "pointer" }}
                  >
                    <Copy size={13} /> Copy Report
                  </button>
                )}
              </div>

              {mistakeLogs.length === 0 ? (
                <div style={{ borderRadius: 14, border: "1px dashed rgba(212,175,55,0.45)", background: "#FDFBF7", padding: "18px 12px", textAlign: "center", fontSize: 12, color: "#8D6E63" }}>
                  No mistake words logged yet. Click any word on the Quran page to begin.
                </div>
              ) : (
                <div className="hm-logs-list">
                  {mistakeLogs.map((entry) => (
                    <div key={entry.id} className="hm-log-item">
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                          <span dir="rtl" className="hm-log-word">{entry.word}</span>
                          <span
                            className={`hm-tally-count ${entry.type}`}
                            style={{ fontSize: 10, textTransform: "uppercase" }}
                          >
                            {entry.type}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleJumpToPage(entry.page)}
                            style={{ border: "none", borderRadius: 6, background: "#E7E5E4", padding: "2px 7px", fontSize: 10.5, fontWeight: 700, color: "#5D4037", cursor: "pointer" }}
                          >
                            Page {entry.page}
                          </button>
                        </div>
                        <div className="hm-chips" style={{ marginTop: 6 }}>
                          {entry.ahkaam.map((rule, i) => (
                            <span
                              key={i}
                              style={{ borderRadius: 6, border: "1px solid rgba(212,175,55,0.28)", background: "#FFFFFF", padding: "2px 7px", fontSize: 10.5, fontWeight: 600, color: "#6D4C41" }}
                            >
                              {rule}
                            </span>
                          ))}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveMistakeEntry(entry.id)}
                        title="Delete entry"
                        style={{ border: "none", background: "none", color: "#A1887F", cursor: "pointer", padding: 4 }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* SESSION REPORT MODAL */}
      {summaryModalOpen && (
        <div className="hm-modal-backdrop" onClick={() => setSummaryModalOpen(false)}>
          <div className="hm-modal-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingBottom: 10, marginBottom: 12, borderBottom: "1px solid rgba(212,175,55,0.3)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <ClipboardCheck size={20} color="#C59B27" />
                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: "#3E2723" }}>
                  Student Evaluation Summary
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSummaryModalOpen(false)}
                style={{ border: "none", background: "none", cursor: "pointer", color: "#6D4C41" }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ borderRadius: 14, border: "1px solid rgba(212,175,55,0.3)", background: "#FFFFFF", padding: 12, marginBottom: 12 }}>
              <div style={{ fontWeight: 800, color: "#3E2723" }}>
                {studentInfo.name} <span style={{ fontWeight: 500, color: "#795548" }}>({studentInfo.rollNo})</span>
              </div>
              <div style={{ fontSize: 12, color: "#6D4C41", marginTop: 2 }}>
                {studentInfo.division} • {studentInfo.lessonType} • {studentInfo.date}
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, textAlign: "center", marginBottom: 12 }}>
              <div style={{ borderRadius: 14, border: "1px solid #FCD34D", background: "#FFFBEB", padding: 10 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#78350F" }}>Tanbeeh</div>
                <div style={{ fontSize: 20, fontWeight: 800, color: "#B45309" }}>{currentEval.tanbeeh}</div>
              </div>
              <div style={{ borderRadius: 14, border: "1px solid #FDA4AF", background: "#FFF1F2", padding: 10 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#881337" }}>Talqeen</div>
                <div style={{ fontSize: 20, fontWeight: 800, color: "#BE123C" }}>{currentEval.talqeen}</div>
              </div>
              <div style={{ borderRadius: 14, border: "1px solid #6EE7B7", background: "#ECFDF5", padding: 10 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#064E3B" }}>Page Status</div>
                <div style={{ fontSize: 13, fontWeight: 800, color: "#047857", marginTop: 4 }}>
                  {currentEval.fullPageComplete ? "Passed ✓" : "In Review"}
                </div>
              </div>
            </div>

            <div style={{ maxHeight: 190, overflowY: "auto", borderRadius: 14, border: "1px solid rgba(212,175,55,0.3)", background: "#FFFFFF", padding: 12 }}>
              <div style={{ fontSize: 11, fontWeight: 800, textTransform: "uppercase", color: "#795548", marginBottom: 8 }}>
                Recorded Mistakes ({mistakeLogs.length})
              </div>
              {mistakeLogs.length === 0 ? (
                <div style={{ fontSize: 12, fontStyle: "italic", color: "#8D6E63" }}>No word mistakes recorded.</div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {mistakeLogs.map((m) => (
                    <div key={m.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, borderBottom: "1px solid #F5F5F4", paddingBottom: 5, fontSize: 12 }}>
                      <span style={{ fontWeight: 600, color: "#5D4037" }}>
                        P.{m.page} • {m.type.toUpperCase()} — {m.ahkaam.join(", ")}
                      </span>
                      <span dir="rtl" style={{ fontFamily: "'Amiri', serif", fontSize: 16, fontWeight: 700, color: "#3E2723" }}>
                        {m.word}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 14 }}>
              <button
                type="button"
                onClick={() => setSummaryModalOpen(false)}
                className="hm-nav-btn"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  handleCopyReport();
                  setSummaryModalOpen(false);
                }}
                className="hm-report-btn"
              >
                <Copy size={14} color="#D4AF37" /> Copy Full Report
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
