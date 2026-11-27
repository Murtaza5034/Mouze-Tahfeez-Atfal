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
  Save,
  Download,
  Printer,
  FolderOpen,
} from "lucide-react";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import { getAyahPage, getJuzFromPage } from "../SelfJadwal";
import "./HifzMarkingDashboard.css";

const JUZ_PAGE_MAP = [
  1, 22, 42, 62, 82, 102, 122, 142, 162, 182, 202, 222, 242, 262, 282,
  302, 322, 342, 362, 382, 402, 422, 442, 462, 482, 502, 522, 542, 562, 582,
];

const SURAH_LIST = [
  { number: 1, nameEn: "Al-Fatiha", nameAr: "الفاتحة", ayahCount: 7 },
  { number: 2, nameEn: "Al-Baqarah", nameAr: "البقرة", ayahCount: 286 },
  { number: 3, nameEn: "Aal-e-Imran", nameAr: "آل عمران", ayahCount: 200 },
  { number: 4, nameEn: "An-Nisa", nameAr: "النساء", ayahCount: 176 },
  { number: 5, nameEn: "Al-Ma'idah", nameAr: "المائدة", ayahCount: 120 },
  { number: 6, nameEn: "Al-An'am", nameAr: "الأنعام", ayahCount: 165 },
  { number: 7, nameEn: "Al-A'raf", nameAr: "الأعراف", ayahCount: 206 },
  { number: 8, nameEn: "Al-Anfal", nameAr: "الأنفال", ayahCount: 75 },
  { number: 9, nameEn: "At-Tawbah", nameAr: "التوبة", ayahCount: 129 },
  { number: 10, nameEn: "Yunus", nameAr: "يونس", ayahCount: 109 },
  { number: 11, nameEn: "Hud", nameAr: "هود", ayahCount: 123 },
  { number: 12, nameEn: "Yusuf", nameAr: "يوسف", ayahCount: 111 },
  { number: 13, nameEn: "Ar-Ra'd", nameAr: "الرعد", ayahCount: 43 },
  { number: 14, nameEn: "Ibrahim", nameAr: "إبراهيم", ayahCount: 52 },
  { number: 15, nameEn: "Al-Hijr", nameAr: "الحجر", ayahCount: 99 },
  { number: 16, nameEn: "An-Nahl", nameAr: "النحل", ayahCount: 128 },
  { number: 17, nameEn: "Al-Isra", nameAr: "الإسراء", ayahCount: 111 },
  { number: 18, nameEn: "Al-Kahf", nameAr: "الكهف", ayahCount: 110 },
  { number: 19, nameEn: "Maryam", nameAr: "مريم", ayahCount: 98 },
  { number: 20, nameEn: "Ta-Ha", nameAr: "طه", ayahCount: 135 },
  { number: 21, nameEn: "Al-Anbiya", nameAr: "الأنبياء", ayahCount: 112 },
  { number: 22, nameEn: "Al-Hajj", nameAr: "الحج", ayahCount: 78 },
  { number: 23, nameEn: "Al-Mu'minun", nameAr: "المؤمنون", ayahCount: 118 },
  { number: 24, nameEn: "An-Nur", nameAr: "النور", ayahCount: 64 },
  { number: 25, nameEn: "Al-Furqan", nameAr: "الفرقان", ayahCount: 77 },
  { number: 26, nameEn: "Ash-Shu'ara", nameAr: "الشعراء", ayahCount: 227 },
  { number: 27, nameEn: "An-Naml", nameAr: "النمل", ayahCount: 93 },
  { number: 28, nameEn: "Al-Qasas", nameAr: "القصص", ayahCount: 88 },
  { number: 29, nameEn: "Al-Ankabut", nameAr: "العنكبوت", ayahCount: 69 },
  { number: 30, nameEn: "Ar-Rum", nameAr: "الروم", ayahCount: 60 },
  { number: 31, nameEn: "Luqman", nameAr: "لقمان", ayahCount: 34 },
  { number: 32, nameEn: "As-Sajdah", nameAr: "السجدة", ayahCount: 30 },
  { number: 33, nameEn: "Al-Ahzab", nameAr: "الأحزاب", ayahCount: 73 },
  { number: 34, nameEn: "Saba", nameAr: "سبأ", ayahCount: 54 },
  { number: 35, nameEn: "Fatir", nameAr: "فاطر", ayahCount: 45 },
  { number: 36, nameEn: "Ya-Sin", nameAr: "يس", ayahCount: 83 },
  { number: 37, nameEn: "As-Saffat", nameAr: "الصافات", ayahCount: 182 },
  { number: 38, nameEn: "Sad", nameAr: "ص", ayahCount: 88 },
  { number: 39, nameEn: "Az-Zumar", nameAr: "الزمر", ayahCount: 75 },
  { number: 40, nameEn: "Ghafir", nameAr: "غافر", ayahCount: 85 },
  { number: 41, nameEn: "Fussilat", nameAr: "فصلت", ayahCount: 54 },
  { number: 42, nameEn: "Ash-Shura", nameAr: "الشورى", ayahCount: 53 },
  { number: 43, nameEn: "Az-Zukhruf", nameAr: "الزخرف", ayahCount: 89 },
  { number: 44, nameEn: "Ad-Dukhan", nameAr: "الدخان", ayahCount: 59 },
  { number: 45, nameEn: "Al-Jathiyah", nameAr: "الجاثية", ayahCount: 37 },
  { number: 46, nameEn: "Al-Ahqaf", nameAr: "الأحقاف", ayahCount: 35 },
  { number: 47, nameEn: "Muhammad", nameAr: "محمد", ayahCount: 38 },
  { number: 48, nameEn: "Al-Fath", nameAr: "الفتح", ayahCount: 29 },
  { number: 49, nameEn: "Al-Hujurat", nameAr: "الحجرات", ayahCount: 18 },
  { number: 50, nameEn: "Qaf", nameAr: "ق", ayahCount: 45 },
  { number: 51, nameEn: "Adh-Dhariyat", nameAr: "الذاريات", ayahCount: 60 },
  { number: 52, nameEn: "At-Tur", nameAr: "الطور", ayahCount: 49 },
  { number: 53, nameEn: "An-Najm", nameAr: "النجم", ayahCount: 62 },
  { number: 54, nameEn: "Al-Qamar", nameAr: "القمر", ayahCount: 55 },
  { number: 55, nameEn: "Ar-Rahman", nameAr: "الرحمن", ayahCount: 78 },
  { number: 56, nameEn: "Al-Waqi'ah", nameAr: "الواقعة", ayahCount: 96 },
  { number: 57, nameEn: "Al-Hadid", nameAr: "الحديد", ayahCount: 29 },
  { number: 58, nameEn: "Al-Mujadilah", nameAr: "المجادلة", ayahCount: 22 },
  { number: 59, nameEn: "Al-Hashr", nameAr: "الحشر", ayahCount: 24 },
  { number: 60, nameEn: "Al-Mumtahanah", nameAr: "الممتحنة", ayahCount: 13 },
  { number: 61, nameEn: "As-Saff", nameAr: "الصف", ayahCount: 14 },
  { number: 62, nameEn: "Al-Jumu'ah", nameAr: "الجمعة", ayahCount: 11 },
  { number: 63, nameEn: "Al-Munafiqun", nameAr: "المنافقون", ayahCount: 11 },
  { number: 64, nameEn: "At-Taghabun", nameAr: "التغابن", ayahCount: 18 },
  { number: 65, nameEn: "At-Talaq", nameAr: "الطلاق", ayahCount: 12 },
  { number: 66, nameEn: "At-Tahrim", nameAr: "التحريم", ayahCount: 12 },
  { number: 67, nameEn: "Al-Mulk", nameAr: "الملك", ayahCount: 30 },
  { number: 68, nameEn: "Al-Qalam", nameAr: "القلم", ayahCount: 52 },
  { number: 69, nameEn: "Al-Haqqah", nameAr: "الحاقة", ayahCount: 52 },
  { number: 70, nameEn: "Al-Ma'arij", nameAr: "المعارج", ayahCount: 44 },
  { number: 71, nameEn: "Nuh", nameAr: "نوح", ayahCount: 28 },
  { number: 72, nameEn: "Al-Jinn", nameAr: "الجن", ayahCount: 28 },
  { number: 73, nameEn: "Al-Muzzammil", nameAr: "المزمل", ayahCount: 20 },
  { number: 74, nameEn: "Al-Muddaththir", nameAr: "المدثر", ayahCount: 56 },
  { number: 75, nameEn: "Al-Qiyamah", nameAr: "القيامة", ayahCount: 40 },
  { number: 76, nameEn: "Al-Insan", nameAr: "الإنسان", ayahCount: 31 },
  { number: 77, nameEn: "Al-Mursalat", nameAr: "المرسلات", ayahCount: 50 },
  { number: 78, nameEn: "An-Naba", nameAr: "النبأ", ayahCount: 40 },
  { number: 79, nameEn: "An-Nazi'at", nameAr: "النازعات", ayahCount: 46 },
  { number: 80, nameEn: "Abasa", nameAr: "عبس", ayahCount: 42 },
  { number: 81, nameEn: "At-Takwir", nameAr: "التكوير", ayahCount: 29 },
  { number: 82, nameEn: "Al-Infitar", nameAr: "الإنفطار", ayahCount: 19 },
  { number: 83, nameEn: "Al-Mutaffifin", nameAr: "المطففين", ayahCount: 36 },
  { number: 84, nameEn: "Al-Inshiqaq", nameAr: "الإنشقاق", ayahCount: 25 },
  { number: 85, nameEn: "Al-Buruj", nameAr: "البروج", ayahCount: 22 },
  { number: 86, nameEn: "At-Tariq", nameAr: "الطارق", ayahCount: 17 },
  { number: 87, nameEn: "Al-Ala", nameAr: "الأعلى", ayahCount: 19 },
  { number: 88, nameEn: "Al-Ghashiyah", nameAr: "الغاشية", ayahCount: 26 },
  { number: 89, nameEn: "Al-Fajr", nameAr: "الفجر", ayahCount: 30 },
  { number: 90, nameEn: "Al-Balad", nameAr: "البلد", ayahCount: 20 },
  { number: 91, nameEn: "Ash-Shams", nameAr: "الشمس", ayahCount: 15 },
  { number: 92, nameEn: "Al-Layl", nameAr: "الليل", ayahCount: 21 },
  { number: 93, nameEn: "Ad-Duha", nameAr: "الضحى", ayahCount: 11 },
  { number: 94, nameEn: "Ash-Sharh", nameAr: "الشرح", ayahCount: 8 },
  { number: 95, nameEn: "At-Tin", nameAr: "التين", ayahCount: 8 },
  { number: 96, nameEn: "Al-Alaq", nameAr: "العلق", ayahCount: 19 },
  { number: 97, nameEn: "Al-Qadr", nameAr: "القدر", ayahCount: 5 },
  { number: 98, nameEn: "Al-Bayyinah", nameAr: "البينة", ayahCount: 8 },
  { number: 99, nameEn: "Az-Zalzalah", nameAr: "الزلزلة", ayahCount: 8 },
  { number: 100, nameEn: "Al-Adiyat", nameAr: "العاديات", ayahCount: 11 },
  { number: 101, nameEn: "Al-Qari'ah", nameAr: "القارعة", ayahCount: 11 },
  { number: 102, nameEn: "At-Takathur", nameAr: "التكاثر", ayahCount: 8 },
  { number: 103, nameEn: "Al-Asr", nameAr: "العصر", ayahCount: 3 },
  { number: 104, nameEn: "Al-Humazah", nameAr: "الهمزة", ayahCount: 9 },
  { number: 105, nameEn: "Al-Fil", nameAr: "الفيل", ayahCount: 5 },
  { number: 106, nameEn: "Quraysh", nameAr: "قريش", ayahCount: 4 },
  { number: 107, nameEn: "Al-Ma'un", nameAr: "الماعون", ayahCount: 7 },
  { number: 108, nameEn: "Al-Kawthar", nameAr: "الكوثر", ayahCount: 3 },
  { number: 109, nameEn: "Al-Kafirun", nameAr: "الكافرون", ayahCount: 6 },
  { number: 110, nameEn: "An-Nasr", nameAr: "النصر", ayahCount: 3 },
  { number: 111, nameEn: "Al-Masad", nameAr: "المسد", ayahCount: 5 },
  { number: 112, nameEn: "Al-Ikhlas", nameAr: "الإخلاص", ayahCount: 4 },
  { number: 113, nameEn: "Al-Falaq", nameAr: "الفلق", ayahCount: 5 },
  { number: 114, nameEn: "An-Nas", nameAr: "الناس", ayahCount: 6 },
];

const MARKING_MODES = [
  { id: "tasmee", labelEn: "Tasmee", labelAr: "تسميع" },
  { id: "murajah", labelEn: "Murajah", labelAr: "مراجعة" },
  { id: "juzhali", labelEn: "Juzhali", labelAr: "جزء حالي" },
  { id: "jadeed", labelEn: "Jadeed", labelAr: "جديد" },
];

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

const formatDisplayDate = (isoDate) => {
  if (!isoDate || !isoDate.includes("-")) return isoDate || "";
  const [y, m, d] = isoDate.split("-");
  return `${d}/${m}/${y}`;
};

const MUSHAF_PAGE_CACHE = new Map();

export default function HifzMarkingDashboard({
  students = [],
  allStudents = [],
  teacherName = "Ustadh",
  selectedGroup = "",
  onShowAction,
}) {
  const normalizeStudentItem = (s, fallbackGroup = "Atfal") => ({
    id: String(s.student_id || s.id || s.its || s.name || ""),
    name: s.name || s.full_name || s.student_name || "Student",
    roll: String(s.its || s.roll_no || s.its_number || "—"),
    division: s.groupName || s.group || s.group_name || s.marhala || fallbackGroup,
  });

  const groupStudents = useMemo(() => {
    const list = (students || [])
      .map((s) => normalizeStudentItem(s, selectedGroup || "My Group"))
      .filter((s) => s.name && s.id);
    if (list.length > 0) return list;
    return [
      { id: "preset-1", name: "Abdullah Al-Mansoor", roll: "HFZ-104", division: selectedGroup || "Hifz Senior - A" },
      { id: "preset-2", name: "Yusuf Siddiqui", roll: "HFZ-112", division: selectedGroup || "Hifz Intermediate - B" },
    ];
  }, [students, selectedGroup]);

  const [extraStudents, setExtraStudents] = useState(() => {
    try {
      const saved = localStorage.getItem("mauze_hifz_extra_students_v1");
      return saved ? JSON.parse(saved) : [];
    } catch (_) {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("mauze_hifz_extra_students_v1", JSON.stringify(extraStudents));
    } catch (_) {}
  }, [extraStudents]);

  const studentOptions = useMemo(() => {
    const map = new Map();
    groupStudents.forEach((s) => map.set(s.id, { ...s, isExtra: false }));
    extraStudents.forEach((s) => {
      if (s?.id && !map.has(s.id)) map.set(s.id, { ...s, isExtra: true });
    });
    return Array.from(map.values());
  }, [groupStudents, extraStudents]);

  const allAtfalOptions = useMemo(() => {
    const source = (allStudents && allStudents.length > 0) ? allStudents : students;
    const map = new Map();
    (source || []).forEach((s) => {
      const item = normalizeStudentItem(s, "Atfal");
      if (item.id && item.name && !item.name.toLowerCase().includes("demo student")) {
        map.set(item.id, item);
      }
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [allStudents, students]);

  const [activeStudentId, setActiveStudentId] = useState(() => studentOptions[0]?.id || "preset-1");

  const [studentInfo, setStudentInfo] = useState(() => ({
    name: studentOptions[0]?.name || "",
    rollNo: studentOptions[0]?.roll || "",
    division: studentOptions[0]?.division || selectedGroup || "Hifz",
    date: new Date().toISOString().split("T")[0],
    examiner: teacherName || "Ustadh",
    lessonType: "Tasmee",
  }));

  const handleSelectActiveStudent = (sid) => {
    const found = studentOptions.find((s) => s.id === sid) || allAtfalOptions.find((s) => s.id === sid);
    if (!found) return;
    setActiveStudentId(found.id);
    setStudentInfo((prev) => ({
      ...prev,
      name: found.name,
      rollNo: found.roll,
      division: found.division,
    }));
    showToast(`Switched to ${found.name}`);
  };

  const handleAddExtraAtfalStudent = (sid) => {
    if (!sid) return;
    const found = allAtfalOptions.find((s) => s.id === sid);
    if (!found) return;
    setExtraStudents((prev) => {
      if (prev.some((x) => x.id === found.id) || groupStudents.some((x) => x.id === found.id)) {
        return prev;
      }
      return [found, ...prev];
    });
    setActiveStudentId(found.id);
    setStudentInfo((prev) => ({
      ...prev,
      name: found.name,
      rollNo: found.roll,
      division: found.division,
    }));
    showToast(`Added ${found.name} for Hifz Marking`);
  };

  useEffect(() => {
    if (studentOptions.length > 0 && !studentInfo.name) {
      setActiveStudentId(studentOptions[0].id);
      setStudentInfo((prev) => ({
        ...prev,
        name: studentOptions[0].name,
        rollNo: studentOptions[0].roll,
        division: studentOptions[0].division,
      }));
    }
  }, [studentOptions, studentInfo.name]);

  // 4 Marking Mode Tabs State
  const [markingMode, setMarkingMode] = useState("tasmee"); // 'tasmee' | 'murajah' | 'juzhali' | 'jadeed'
  const [selectedJuz, setSelectedJuz] = useState(1);
  const [juzhaliStartPage, setJuzhaliStartPage] = useState("1");
  const [jadeedSurah, setJadeedSurah] = useState(68);
  const [jadeedAyat, setJadeedAyat] = useState(1);

  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState("1");
  const [pageData, setPageData] = useState(null);
  const [loadingPage, setLoadingPage] = useState(false);
  const [fetchError, setFetchError] = useState(null);

  // Per-Student Isolated Markings Store
  const [markingsByStudent, setMarkingsByStudent] = useState(() => {
    try {
      const saved = localStorage.getItem("mauze_hifz_markings_by_student_v1");
      return saved ? JSON.parse(saved) : {};
    } catch (_) {
      return {};
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("mauze_hifz_markings_by_student_v1", JSON.stringify(markingsByStudent));
    } catch (_) {}
  }, [markingsByStudent]);

  const currentStudentBucket = markingsByStudent[activeStudentId] || {
    markedWords: {},
    pageEvaluations: {},
    mistakeLogs: [],
  };
  const markedWords = currentStudentBucket.markedWords || {};
  const pageEvaluations = currentStudentBucket.pageEvaluations || {};
  const mistakeLogs = currentStudentBucket.mistakeLogs || [];

  const setMarkedWords = (updater) => {
    setMarkingsByStudent((prev) => {
      const curr = prev[activeStudentId] || { markedWords: {}, pageEvaluations: {}, mistakeLogs: [] };
      const nextVal = typeof updater === "function" ? updater(curr.markedWords || {}) : updater;
      return { ...prev, [activeStudentId]: { ...curr, markedWords: nextVal } };
    });
  };

  const setPageEvaluations = (updater) => {
    setMarkingsByStudent((prev) => {
      const curr = prev[activeStudentId] || { markedWords: {}, pageEvaluations: {}, mistakeLogs: [] };
      const nextVal = typeof updater === "function" ? updater(curr.pageEvaluations || {}) : updater;
      return { ...prev, [activeStudentId]: { ...curr, pageEvaluations: nextVal } };
    });
  };

  const setMistakeLogs = (updater) => {
    setMarkingsByStudent((prev) => {
      const curr = prev[activeStudentId] || { markedWords: {}, pageEvaluations: {}, mistakeLogs: [] };
      const nextVal = typeof updater === "function" ? updater(curr.mistakeLogs || []) : updater;
      return { ...prev, [activeStudentId]: { ...curr, mistakeLogs: nextVal } };
    });
  };

  const [activeBrush, setActiveBrush] = useState("tanbeeh");
  const [mistakeWordInput, setMistakeWordInput] = useState("");
  const [mistakeCategory, setMistakeCategory] = useState("tanbeeh");
  const [selectedAhkaam, setSelectedAhkaam] = useState(["harakat"]);
  const [ahkaamDropdownOpen, setAhkaamDropdownOpen] = useState(false);
  const [ahkaamSearch, setAhkaamSearch] = useState("");

  // Saved Sessions (for Export, Continue/Add Today, Delete)
  const [savedSessions, setSavedSessions] = useState(() => {
    try {
      const saved = localStorage.getItem("mauze_hifz_saved_sessions_v1");
      return saved ? JSON.parse(saved) : [];
    } catch (_) {
      return [];
    }
  });
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [modalTab, setModalTab] = useState("export"); // 'export' | 'saved'

  const [toastMessage, setToastMessage] = useState(null);
  const [summaryModalOpen, setSummaryModalOpen] = useState(false);
  const dropdownRef = useRef(null);
  const exportSheetRef = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem("mauze_hifz_saved_sessions_v1", JSON.stringify(savedSessions));
    } catch (_) {}
  }, [savedSessions]);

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

  // Unique evaluation key per mode + juz + page
  const activeJuz = useMemo(() => {
    if (markingMode === "tasmee" || markingMode === "murajah") return selectedJuz;
    return getJuzFromPage(currentPage);
  }, [markingMode, selectedJuz, currentPage]);

  const evalKey = `${markingMode}:${activeJuz}:${currentPage}`;

  const currentEval = useMemo(() => {
    return (
      pageEvaluations[evalKey] || {
        mode: markingMode,
        juz: activeJuz,
        page: currentPage,
        date: studentInfo.date,
        tanbeeh: 0,
        tanbeehVerified: false,
        talqeen: 0,
        talqeenVerified: false,
        fullPageComplete: false,
      }
    );
  }, [pageEvaluations, evalKey, markingMode, activeJuz, currentPage, studentInfo.date]);

  const updateCurrentEval = (updater) => {
    setPageEvaluations((prev) => {
      const existing = prev[evalKey] || {
        mode: markingMode,
        juz: activeJuz,
        page: currentPage,
        date: studentInfo.date,
        tanbeeh: 0,
        tanbeehVerified: false,
        talqeen: 0,
        talqeenVerified: false,
        fullPageComplete: false,
      };
      const updated = typeof updater === "function" ? updater(existing) : { ...existing, ...updater };
      return {
        ...prev,
        [evalKey]: {
          ...updated,
          mode: markingMode,
          juz: activeJuz,
          page: currentPage,
          date: studentInfo.date,
        },
      };
    });
  };

  const handleSelectMode = (modeId) => {
    setMarkingMode(modeId);
    const labelObj = MARKING_MODES.find((m) => m.id === modeId);
    setStudentInfo((prev) => ({ ...prev, lessonType: labelObj?.labelEn || modeId }));
    if (modeId === "tasmee" || modeId === "murajah") {
      const startPage = JUZ_PAGE_MAP[selectedJuz - 1] || 1;
      setCurrentPage(startPage);
    } else if (modeId === "juzhali") {
      const p = parseInt(juzhaliStartPage, 10);
      if (!isNaN(p) && p >= 1 && p <= 604) setCurrentPage(p);
    } else if (modeId === "jadeed") {
      const p = getAyahPage(jadeedSurah, jadeedAyat) || 1;
      setCurrentPage(p);
    }
  };

  const handleSelectJuz = (juzNum) => {
    const j = Math.max(1, Math.min(30, Number(juzNum) || 1));
    setSelectedJuz(j);
    const startPage = JUZ_PAGE_MAP[j - 1] || 1;
    setCurrentPage(startPage);
    showToast(`Opened Juz ${j} (Page ${startPage})`);
  };

  const handleJuzhaliPageGo = (e) => {
    e.preventDefault();
    const p = parseInt(juzhaliStartPage, 10);
    if (!isNaN(p) && p >= 1 && p <= 604) {
      setCurrentPage(p);
      showToast(`Juzhali continuing from Page ${p}`);
    } else {
      showToast("Enter a valid page (1 – 604)");
    }
  };

  const handleJadeedSurahAyatChange = (nextSurah, nextAyat) => {
    const surahObj = SURAH_LIST.find((s) => s.number === Number(nextSurah)) || SURAH_LIST[0];
    const clampedAyat = Math.max(1, Math.min(surahObj.ayahCount, Number(nextAyat) || 1));
    setJadeedSurah(surahObj.number);
    setJadeedAyat(clampedAyat);
    const p = getAyahPage(surahObj.number, clampedAyat) || 1;
    setCurrentPage(p);
    showToast(`Jadeed: ${surahObj.nameEn}, Ayat ${clampedAyat} (Page ${p})`);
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

  const handleWordClick = (ayah, wordIndex, rawWord) => {
    const ayahNumber = ayah.number;
    const wordKey = `${currentPage}-${ayahNumber}-${wordIndex}`;
    setMistakeWordInput(rawWord);

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(rawWord).catch(() => {});
    }

    const surahMeta = SURAH_LIST.find((s) => s.number === ayah?.surah?.number);
    const modeObj = MARKING_MODES.find((m) => m.id === markingMode);

    const existingMark = markedWords[wordKey];
    const shouldRemove = activeBrush === "erase" || existingMark?.color === activeBrush;

    setMarkedWords((prev) => {
      const next = { ...prev };
      if (shouldRemove) {
        delete next[wordKey];
      } else {
        next[wordKey] = { color: activeBrush, word: rawWord };
      }
      return next;
    });

    if (shouldRemove) {
      setMistakeLogs((prev) => prev.filter((item) => item.wordKey !== wordKey));
      showToast(
        activeBrush === "erase"
          ? `Cleared mark & removed "${rawWord}"`
          : `Unselected "${rawWord}" & removed from mistakes`
      );
    } else {
      setMistakeCategory(activeBrush);
      const newEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        wordKey,
        page: currentPage,
        mode: markingMode,
        modeLabel: modeObj?.labelEn || markingMode,
        juz: activeJuz,
        surahNumber: ayah?.surah?.number || jadeedSurah,
        surahNameEn: surahMeta?.nameEn || ayah?.surah?.englishName || "",
        surahNameAr: surahMeta?.nameAr || ayah?.surah?.name || "",
        ayahNumber: ayah?.numberInSurah || jadeedAyat,
        date: studentInfo.date,
        word: rawWord,
        type: activeBrush,
        ahkaam: selectedAhkaam.length > 0 ? [...selectedAhkaam] : ["General Recitation"],
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };
      setMistakeLogs((prev) => [newEntry, ...prev.filter((item) => item.wordKey !== wordKey)]);
      showToast(
        `Auto-added "${rawWord}" (${activeBrush === "tanbeeh" ? "Tanbeeh" : "Talqeen"})`
      );
    }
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

    const modeObj = MARKING_MODES.find((m) => m.id === markingMode);
    const surahMeta = SURAH_LIST.find((s) => s.number === Number(jadeedSurah));
    const newEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      page: currentPage,
      mode: markingMode,
      modeLabel: modeObj?.labelEn || markingMode,
      juz: activeJuz,
      surahNumber: markingMode === "jadeed" ? Number(jadeedSurah) : undefined,
      surahNameEn: markingMode === "jadeed" ? surahMeta?.nameEn : undefined,
      surahNameAr: markingMode === "jadeed" ? surahMeta?.nameAr : undefined,
      ayahNumber: markingMode === "jadeed" ? Number(jadeedAyat) : undefined,
      date: studentInfo.date,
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
    setMistakeLogs((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.wordKey) {
        setMarkedWords((mw) => {
          const next = { ...mw };
          delete next[target.wordKey];
          return next;
        });
      }
      return prev.filter((item) => item.id !== id);
    });
  };

  // Save current session (creates new or updates active continued session)
  const handleSaveSession = () => {
    const id = activeSessionId || `sess-${Date.now()}`;
    const sessionRecord = {
      id,
      studentId: activeStudentId,
      studentInfo: { ...studentInfo },
      pageEvaluations: { ...pageEvaluations },
      mistakeLogs: [...mistakeLogs],
      markedWords: { ...markedWords },
      updatedAt: new Date().toISOString(),
    };
    setSavedSessions((prev) => {
      const idx = prev.findIndex((s) => s.id === id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = sessionRecord;
        return next;
      }
      return [sessionRecord, ...prev];
    });
    setActiveSessionId(id);
    showToast(`Saved session for ${studentInfo.name} (${formatDisplayDate(studentInfo.date)})`);
    if (onShowAction) onShowAction("success", `Hifz Marking session saved for ${studentInfo.name}!`);
  };

  // Continue / Add Today's markings on top of a saved session
  const handleContinueSession = (session) => {
    const today = new Date().toISOString().split("T")[0];
    const targetSid = session.studentId || activeStudentId;
    setActiveStudentId(targetSid);
    setStudentInfo({ ...session.studentInfo, date: today });
    setMarkingsByStudent((prev) => ({
      ...prev,
      [targetSid]: {
        pageEvaluations: session.pageEvaluations || {},
        mistakeLogs: session.mistakeLogs || [],
        markedWords: session.markedWords || {},
      },
    }));
    setActiveSessionId(session.id);
    setSummaryModalOpen(false);
    showToast(`Loaded previous marks — tagged today (${formatDisplayDate(today)}) for new markings`);
  };

  // Start a clean fresh session (clearing active markings without touching savedSessions)
  const handleNewSession = () => {
    setPageEvaluations({});
    setMistakeLogs([]);
    setMarkedWords({});
    setActiveSessionId(null);
    showToast("Started fresh marking session");
  };

  const handleDeleteSavedSession = (id) => {
    setSavedSessions((prev) => prev.filter((s) => s.id !== id));
    if (activeSessionId === id) setActiveSessionId(null);
    showToast("Deleted saved session");
  };

  // Build 20-page blocks for Export Sheet (exact match to uploaded image)
  const exportBlocks = useMemo(() => {
    const groups = new Map();
    Object.values(pageEvaluations).forEach((ev) => {
      if (!ev || !ev.page) return;
      const hasAny =
        (ev.tanbeeh || 0) > 0 ||
        (ev.talqeen || 0) > 0 ||
        ev.tanbeehVerified ||
        ev.talqeenVerified ||
        ev.fullPageComplete;
      if (!hasAny) return;

      const mode = ev.mode || "tasmee";
      const juz = ev.juz || getJuzFromPage(ev.page);
      const key = `${mode}-${juz}`;
      if (!groups.has(key)) {
        groups.set(key, { mode, juz, pages: {} });
      }
      groups.get(key).pages[ev.page] = ev;
    });

    return Array.from(groups.values()).map((grp) => {
      const startPage = JUZ_PAGE_MAP[grp.juz - 1] || 1;
      const endPage = grp.juz < 30 ? JUZ_PAGE_MAP[grp.juz] - 1 : 604;
      const pageCount = Math.min(20, Math.max(20, endPage - startPage + 1));
      // Build 20 columns RTL: 20, 19, ..., 1
      const cols = [];
      for (let rel = 20; rel >= 1; rel--) {
        const absPage = startPage + (rel - 1);
        cols.push({
          rel,
          absPage: absPage <= endPage ? absPage : null,
          eval: absPage <= endPage ? grp.pages[absPage] || null : null,
        });
      }
      const modeObj = MARKING_MODES.find((m) => m.id === grp.mode);
      const modeTitle =
        grp.mode === "murajah"
          ? "MURAJAT"
          : (modeObj?.labelEn || grp.mode).toUpperCase();
      const juzAr = `الجزء ${toArabicDigits(grp.juz)}`;
      return {
        key: `${grp.mode}-${grp.juz}`,
        modeTitle,
        juzAr,
        title: `${modeTitle} - ${juzAr} (P1 - P20)`,
        cols,
        pageCount,
      };
    });
  }, [pageEvaluations]);

  const activeSurahObj = SURAH_LIST.find((s) => s.number === Number(jadeedSurah)) || SURAH_LIST[0];

  // Group mistake words from the same Ayah (same date, mode, juz, page, surah, ayah, type)
  // into a single row with comma-separated Arabic words
  const groupedExportMistakes = useMemo(() => {
    const map = new Map();
    mistakeLogs.forEach((m) => {
      const dateStr = m.date || studentInfo.date || "";
      const modeStr = m.mode || "";
      const juzStr = m.juz || "";
      const surahName =
        m.surahNameEn || (m.mode === "jadeed" ? activeSurahObj.nameEn : "");
      const ayahNum =
        m.ayahNumber || (m.mode === "jadeed" ? jadeedAyat : "");
      const surahKey = m.surahNumber || surahName || "";
      const ayahKey = ayahNum ? String(ayahNum) : m.id;
      const groupKey = `${dateStr}__${modeStr}__${juzStr}__${m.page}__${surahKey}__${ayahKey}__${m.type}`;

      if (!map.has(groupKey)) {
        map.set(groupKey, {
          id: m.id,
          date: dateStr,
          mode: m.mode,
          modeLabel: m.modeLabel,
          juz: m.juz,
          page: m.page,
          surahNameEn: surahName,
          ayahNumber: ayahNum,
          type: m.type,
          words: [m.word],
          ahkaamSet: new Set(m.ahkaam || []),
        });
      } else {
        const entry = map.get(groupKey);
        if (m.word && !entry.words.includes(m.word)) {
          entry.words.push(m.word);
        }
        (m.ahkaam || []).forEach((a) => entry.ahkaamSet.add(a));
      }
    });

    return Array.from(map.values()).map((entry) => {
      const allAhkaam = Array.from(entry.ahkaamSet);
      const specificAhkaam = allAhkaam.filter((a) => a !== "General Recitation");
      return {
        ...entry,
        wordsDisplay: entry.words.join(" ، "),
        ahkaam: specificAhkaam.length > 0 ? specificAhkaam : allAhkaam,
      };
    });
  }, [mistakeLogs, studentInfo.date, activeSurahObj.nameEn, jadeedAyat]);

  const captureExportSheetCanvas = async (targetWidth = 1080, scale = 2) => {
    if (!exportSheetRef.current) return null;
    return html2canvas(exportSheetRef.current, {
      scale,
      width: targetWidth,
      windowWidth: targetWidth,
      scrollX: 0,
      scrollY: 0,
      backgroundColor: "#FFFFFF",
      useCORS: true,
      onclone: (clonedDoc) => {
        clonedDoc.documentElement.style.background = "#FFFFFF";
        clonedDoc.body.style.background = "#FFFFFF";
        clonedDoc.body.style.margin = "0";
        clonedDoc.body.style.padding = "0";

        const overlay = clonedDoc.querySelector(".hm-export-modal-overlay");
        if (overlay) {
          overlay.style.position = "static";
          overlay.style.display = "block";
          overlay.style.padding = "0";
          overlay.style.margin = "0";
          overlay.style.background = "#FFFFFF";
          overlay.style.width = `${targetWidth}px`;
          overlay.style.height = "auto";
          overlay.style.overflow = "visible";
        }
        const card = clonedDoc.querySelector(".hm-export-modal-card");
        if (card) {
          card.style.position = "static";
          card.style.width = `${targetWidth}px`;
          card.style.maxWidth = "none";
          card.style.maxHeight = "none";
          card.style.padding = "0";
          card.style.margin = "0";
          card.style.border = "none";
          card.style.borderRadius = "0";
          card.style.boxShadow = "none";
          card.style.background = "#FFFFFF";
          card.style.overflow = "visible";
        }
        const sheet = clonedDoc.querySelector(".hm-export-sheet");
        if (sheet) {
          sheet.style.width = `${targetWidth}px`;
          sheet.style.maxWidth = "none";
          sheet.style.margin = "0";
          sheet.style.padding = "22px 24px";
          sheet.style.boxSizing = "border-box";
          sheet.style.overflow = "visible";
          sheet.style.boxShadow = "none";
          sheet.style.background = "#FFFFFF";
          sheet.style.borderRadius = "12px";
        }
        clonedDoc.querySelectorAll(".hm-export-table-wrap").forEach((wrap) => {
          wrap.style.overflow = "visible";
          wrap.style.width = "100%";
        });
        clonedDoc.querySelectorAll(".hm-export-grid-table").forEach((tbl) => {
          tbl.style.width = "100%";
          tbl.style.minWidth = "0";
        });
      },
    });
  };

  const handleDownloadExportPng = async () => {
    if (!exportSheetRef.current) return;
    try {
      const canvas = await captureExportSheetCanvas(1080, 2);
      if (!canvas) return;
      const link = document.createElement("a");
      link.download = `Hifz_Marking_${(studentInfo.name || "Student").replace(/\s+/g, "_")}_${studentInfo.date}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
      showToast("Exported report image downloaded!");
    } catch (_) {
      showToast("Could not generate PNG image");
    }
  };

  const handleDownloadExportPdf = async () => {
    if (!exportSheetRef.current) return;
    try {
      showToast("Generating high-resolution PDF report...");
      // High-resolution 2x capture at 1080px width (2160px effective) of ONLY the export sheet
      const canvas = await captureExportSheetCanvas(1080, 2);
      if (!canvas) return;

      const imgData = canvas.toDataURL("image/png");
      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
        compress: true,
      });

      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = 8;
      const usableWidth = pageWidth - margin * 2;
      const usableHeight = pageHeight - margin * 2;
      const imgHeightMm = (canvas.height * usableWidth) / canvas.width;

      let heightLeft = imgHeightMm;
      let position = margin;

      pdf.addImage(imgData, "PNG", margin, position, usableWidth, imgHeightMm, undefined, "FAST");
      heightLeft -= usableHeight;

      while (heightLeft > 1) {
        position = margin - (imgHeightMm - heightLeft);
        pdf.addPage();
        pdf.addImage(imgData, "PNG", margin, position, usableWidth, imgHeightMm, undefined, "FAST");
        heightLeft -= usableHeight;
      }

      const fileName = `Hifz_Marking_${(studentInfo.name || "Student").replace(/\s+/g, "_")}_${studentInfo.date}.pdf`;
      pdf.save(fileName);
      showToast("High-resolution PDF downloaded!");
    } catch (_) {
      showToast("Could not generate PDF report");
    }
  };

  const handleCopyReport = () => {
    const lines = [
      `${formatDisplayDate(studentInfo.date)} | ${(studentInfo.name || "").toUpperCase()}`,
      `Class: ${studentInfo.division} | Examiner: ${studentInfo.examiner}`,
      ...exportBlocks.map((b) => {
        const marked = b.cols
          .filter((c) => c.eval)
          .map(
            (c) =>
              `P${c.rel}: Tanbeeh=${c.eval.tanbeeh}, Talqeen=${c.eval.talqeen}${
                c.eval.fullPageComplete ? " [✓]" : ""
              }`
          );
        return `${b.title}\n  ${marked.join(" | ")}`;
      }),
      `--- Page-Wise Mistakes & Tajweed Ahkaam ---`,
      ...groupedExportMistakes.map(
        (m, idx) =>
          `${idx + 1}. [${formatDisplayDate(m.date || studentInfo.date)} • Page ${m.page}${m.surahNameEn ? ` • Surah: ${m.surahNameEn}${m.ayahNumber ? `, Ayat: ${m.ayahNumber}` : ""}` : ""}] ${m.wordsDisplay} (${m.type.toUpperCase()}) — ${m.ahkaam.join(", ")}`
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
    if (count > 1) return "dot-blue";
    return "dot-yellow";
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
                Select Tasmee, Murajah, Juzhali or Jadeed, mark pages, save &amp; export block-wise sheets
              </p>
            </div>
          </div>

          <div className="hm-header-actions">
            {/* 1. Group Students Selector */}
            <select
              aria-label="Select Group Student"
              value={activeStudentId}
              onChange={(e) => handleSelectActiveStudent(e.target.value)}
              className="hm-preset-select"
            >
              <optgroup label={selectedGroup ? `My Group (${selectedGroup})` : "My Group Students"}>
                {groupStudents.map((st, idx) => (
                  <option key={`grp-${st.id}-${idx}`} value={st.id}>
                    {st.name} ({st.division})
                  </option>
                ))}
              </optgroup>
              {extraStudents.length > 0 && (
                <optgroup label="Added Atfal Students">
                  {extraStudents.map((st, idx) => (
                    <option key={`ext-${st.id}-${idx}`} value={st.id}>
                      {st.name} ({st.division})
                    </option>
                  ))}
                </optgroup>
              )}
            </select>

            {/* 2. Add Any Atfal Student for Marking */}
            <select
              aria-label="Add Student for Marking"
              value=""
              onChange={(e) => {
                if (e.target.value) handleAddExtraAtfalStudent(e.target.value);
              }}
              className="hm-preset-select"
              style={{ borderColor: "#C59B27", background: "#FFF9E8" }}
            >
              <option value="">+ Add Student (All Atfal: {allAtfalOptions.length})</option>
              {allAtfalOptions.map((st, idx) => (
                <option key={`all-${st.id}-${idx}`} value={st.id}>
                  {st.name} — {st.division} ({st.roll})
                </option>
              ))}
            </select>

            <button type="button" onClick={handleSaveSession} className="hm-save-session-btn">
              <Save size={14} />
              <span>Save Session</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setModalTab("saved");
                setSummaryModalOpen(true);
              }}
              className="hm-nav-btn"
            >
              <FolderOpen size={14} />
              <span>Saved ({savedSessions.length})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setModalTab("export");
                setSummaryModalOpen(true);
              }}
              className="hm-report-btn"
            >
              <FileText size={14} color="#D4AF37" />
              <span>Session Export ({mistakeLogs.length})</span>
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
              <Award size={13} color="#C59B27" /> Active Mode
            </label>
            <input
              type="text"
              readOnly
              value={
                markingMode === "tasmee" || markingMode === "murajah"
                  ? `${studentInfo.lessonType} • Juz ${selectedJuz}`
                  : markingMode === "jadeed"
                    ? `Jadeed • ${activeSurahObj.nameEn}:${jadeedAyat}`
                    : `Juzhali • Page ${currentPage}`
              }
              className="hm-field-input"
              style={{ background: "#FDFBF7" }}
            />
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
                          const isTargetJadeedAyah =
                            markingMode === "jadeed" &&
                            section.surah.number === Number(jadeedSurah) &&
                            ayah.numberInSurah === Number(jadeedAyat);

                          return (
                            <React.Fragment key={ayah.number}>
                              {words.map((word, wIdx) => {
                                const wordKey = `${currentPage}-${ayah.number}-${wIdx}`;
                                const mark = markedWords[wordKey];
                                return (
                                  <React.Fragment key={wordKey}>
                                    <span
                                      onClick={() => handleWordClick(ayah, wIdx, word)}
                                      title="Click to highlight & auto-log word"
                                      className={`hm-word ${mark?.color || ""}`}
                                      style={
                                        isTargetJadeedAyah && !mark
                                          ? { background: "rgba(16, 185, 129, 0.14)", borderRadius: 6 }
                                          : undefined
                                      }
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

        {/* RIGHT COLUMN: 4 AL-KANZ MODE TABS, PAGE JUMP, TALLY & AHKAAM */}
        <section className="hm-right-col">
          {/* 0. PREMIUM 4 MODE TABS (Al-Kanz Font) */}
          <div className="hm-mode-tabs-card">
            <div className="hm-mode-tabs-grid">
              {MARKING_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleSelectMode(m.id)}
                  className={`hm-mode-tab-btn ${markingMode === m.id ? "active" : ""}`}
                >
                  <span className="hm-mode-tab-ar">{m.labelAr}</span>
                  <span className="hm-mode-tab-en">{m.labelEn}</span>
                </button>
              ))}
            </div>

            <div className="hm-mode-panel">
              {(markingMode === "tasmee" || markingMode === "murajah") && (
                <div className="hm-mode-row">
                  <span style={{ fontSize: 12, fontWeight: 800, color: "#5D4037" }}>
                    Select Juz ({markingMode === "tasmee" ? "تسميع" : "مراجعة"}):
                  </span>
                  <select
                    value={selectedJuz}
                    onChange={(e) => handleSelectJuz(e.target.value)}
                    className="hm-mode-select"
                  >
                    {Array.from({ length: 30 }, (_, i) => i + 1).map((j) => (
                      <option key={j} value={j}>
                        Juz {j} — الجزء {toArabicDigits(j)} (Pages {JUZ_PAGE_MAP[j - 1]}–{j < 30 ? JUZ_PAGE_MAP[j] - 1 : 604})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {markingMode === "juzhali" && (
                <form onSubmit={handleJuzhaliPageGo} className="hm-mode-row">
                  <span style={{ fontSize: 12, fontWeight: 800, color: "#5D4037" }}>
                    Continue Page:
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={604}
                    value={juzhaliStartPage}
                    onChange={(e) => setJuzhaliStartPage(e.target.value)}
                    placeholder="Page # (1-604)"
                    className="hm-mode-select"
                  />
                  <button type="submit" className="hm-gold-btn" style={{ height: 40 }}>
                    Go to Page
                  </button>
                </form>
              )}

              {markingMode === "jadeed" && (
                <div className="hm-mode-row">
                  <select
                    value={jadeedSurah}
                    onChange={(e) => handleJadeedSurahAyatChange(e.target.value, 1)}
                    className="hm-mode-select"
                  >
                    {SURAH_LIST.map((s) => (
                      <option key={s.number} value={s.number}>
                        {s.number}. {s.nameEn} ({s.nameAr})
                      </option>
                    ))}
                  </select>
                  <select
                    value={jadeedAyat}
                    onChange={(e) => handleJadeedSurahAyatChange(jadeedSurah, e.target.value)}
                    className="hm-mode-select"
                    style={{ maxWidth: 130 }}
                  >
                    {Array.from({ length: activeSurahObj.ayahCount }, (_, i) => i + 1).map((a) => (
                      <option key={a} value={a}>
                        Ayat {a}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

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
              <span className="hm-pill-tag">
                {MARKING_MODES.find((m) => m.id === markingMode)?.labelEn} • P.{currentPage}
              </span>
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
                            {entry.modeLabel || "Page"} • P.{entry.page}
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

      {/* SESSION EXPORT & SAVED SESSIONS MODAL */}
      {summaryModalOpen && (
        <div className="hm-modal-backdrop" onClick={() => setSummaryModalOpen(false)}>
          <div className="hm-export-modal-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10, paddingBottom: 12, marginBottom: 14, borderBottom: "1px solid rgba(212,175,55,0.3)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <ClipboardCheck size={22} color="#C59B27" />
                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: "#3E2723" }}>
                  Session Export &amp; Saved Markings
                </h3>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <button
                  type="button"
                  onClick={() => setModalTab("export")}
                  className={modalTab === "export" ? "hm-report-btn" : "hm-nav-btn"}
                >
                  Export Sheet
                </button>
                <button
                  type="button"
                  onClick={() => setModalTab("saved")}
                  className={modalTab === "saved" ? "hm-report-btn" : "hm-nav-btn"}
                >
                  Saved Sessions ({savedSessions.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSummaryModalOpen(false)}
                  style={{ border: "none", background: "none", cursor: "pointer", color: "#6D4C41", padding: 4 }}
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {modalTab === "saved" ? (
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, flexWrap: "wrap", gap: 8 }}>
                  <span style={{ fontSize: 12.5, color: "#6D4C41", fontWeight: 600 }}>
                    Continue a previous session to add today&apos;s new marks, or delete old sessions.
                  </span>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button type="button" onClick={handleSaveSession} className="hm-save-session-btn">
                      <Save size={13} /> Save Current
                    </button>
                    <button type="button" onClick={handleNewSession} className="hm-nav-btn">
                      <Plus size={13} /> New Session
                    </button>
                  </div>
                </div>

                {savedSessions.length === 0 ? (
                  <div style={{ borderRadius: 14, border: "1px dashed rgba(212,175,55,0.45)", background: "#FFFFFF", padding: 24, textAlign: "center", fontSize: 13, color: "#8D6E63" }}>
                    No saved sessions yet. Mark pages and click &quot;Save Session&quot; to store them here.
                  </div>
                ) : (
                  <div className="hm-saved-sessions-strip">
                    {savedSessions.map((sess) => {
                      const markedPagesCount = Object.keys(sess.pageEvaluations || {}).length;
                      const isCurrent = sess.id === activeSessionId;
                      return (
                        <div key={sess.id} className="hm-saved-session-row">
                          <div>
                            <div style={{ fontWeight: 800, fontSize: 14, color: "#3E2723" }}>
                              {sess.studentInfo?.name || "Student"}{" "}
                              {isCurrent && (
                                <span style={{ fontSize: 10.5, background: "#DCFCE7", color: "#166534", padding: "2px 7px", borderRadius: 6, marginLeft: 6 }}>
                                  Active
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: 11.5, color: "#6D4C41", marginTop: 2 }}>
                              Date: {formatDisplayDate(sess.studentInfo?.date)} • {markedPagesCount} Page(s) Marked • {(sess.mistakeLogs || []).length} Mistake(s)
                            </div>
                          </div>

                          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                            <button
                              type="button"
                              onClick={() => handleContinueSession(sess)}
                              className="hm-save-session-btn"
                              style={{ padding: "6px 11px", fontSize: 11.5 }}
                            >
                              Continue / Add Today
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                handleContinueSession(sess);
                                setModalTab("export");
                                setSummaryModalOpen(true);
                              }}
                              className="hm-nav-btn"
                              style={{ padding: "6px 11px", fontSize: 11.5 }}
                            >
                              View Export
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSavedSession(sess.id)}
                              title="Delete Saved Session"
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 4,
                                borderRadius: 10,
                                border: "1px solid #FECDD3",
                                background: "#FFF1F2",
                                color: "#BE123C",
                                padding: "6px 10px",
                                fontSize: 11.5,
                                fontWeight: 700,
                                cursor: "pointer",
                              }}
                            >
                              <Trash2 size={13} /> Delete
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <div>
                {/* EXPORTABLE REPORT SHEET (Matches Uploaded Image Grid) */}
                <div ref={exportSheetRef} className="hm-export-sheet">
                  <div className="hm-export-sheet-header">
                    {formatDisplayDate(studentInfo.date)} &nbsp;|&nbsp; {(studentInfo.name || "STUDENT").toUpperCase()}
                  </div>

                  {exportBlocks.length === 0 ? (
                    <div style={{ textAlign: "center", padding: "24px 12px", color: "#64748B", fontSize: 13 }}>
                      No page markings recorded yet. Tap + / − or Full Page Passed on any page to generate the block grid.
                    </div>
                  ) : (
                    exportBlocks.map((block) => (
                      <div key={block.key} className="hm-export-block">
                        <div className="hm-export-block-title">
                          <span style={{ fontSize: 11, color: "#64748B", fontWeight: 600 }}>
                            {studentInfo.division}
                          </span>
                          <span style={{ fontFamily: "'Al-Kanz', 'Plus Jakarta Sans', sans-serif", display: "inline-flex", alignItems: "center", gap: 5, direction: "ltr" }}>
                            <span dir="ltr">{block.modeTitle}</span>
                            <span>-</span>
                            <span dir="rtl">{block.juzAr}</span>
                            <span dir="ltr">(P1 - P20)</span>
                          </span>
                        </div>

                        <div className="hm-export-table-wrap">
                          <table className="hm-export-grid-table">
                            <thead>
                              <tr>
                                {block.cols.map((col) => (
                                  <th key={col.rel}>{col.rel}</th>
                                ))}
                                <th className="hm-export-row-label" />
                              </tr>
                            </thead>
                            <tbody>
                              {/* TANBIH ROW */}
                              <tr>
                                {block.cols.map((col) => {
                                  const ev = col.eval;
                                  const count = ev?.tanbeeh || 0;
                                  const tinted = count >= 3 || ev?.fullPageComplete;
                                  return (
                                    <td key={col.rel} className={tinted ? "hm-export-cell-tinted" : ""}>
                                      {ev?.fullPageComplete || ev?.tanbeehVerified ? (
                                        <span className="hm-export-check">✓</span>
                                      ) : count > 0 ? (
                                        <span className="hm-export-dots">
                                          {Array.from({ length: count }).map((_, di) => (
                                            <span key={di} className={`hm-export-dot ${getDotColorClass(count)}`} />
                                          ))}
                                        </span>
                                      ) : null}
                                    </td>
                                  );
                                })}
                                <td className="hm-export-row-label">
                                  <div className="hm-export-row-label-inner">
                                    <span dir="ltr">TANBIH</span>
                                    <span dir="rtl" className="hm-export-row-ar">(تنبيه)</span>
                                  </div>
                                </td>
                              </tr>

                              {/* TALQEEN ROW */}
                              <tr>
                                {block.cols.map((col) => {
                                  const ev = col.eval;
                                  const count = ev?.talqeen || 0;
                                  const tinted = count >= 3;
                                  return (
                                    <td key={col.rel} className={tinted ? "hm-export-cell-tinted" : ""}>
                                      {ev?.talqeenVerified ? (
                                        <span className="hm-export-check">✓</span>
                                      ) : count > 0 ? (
                                        <span className="hm-export-dots">
                                          {Array.from({ length: count }).map((_, di) => (
                                            <span key={di} className={`hm-export-dot ${getDotColorClass(count)}`} />
                                          ))}
                                        </span>
                                      ) : null}
                                    </td>
                                  );
                                })}
                                <td className="hm-export-row-label">
                                  <div className="hm-export-row-label-inner">
                                    <span dir="ltr">TALQEEN</span>
                                    <span dir="rtl" className="hm-export-row-ar">(تلقين)</span>
                                  </div>
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ))
                  )}

                  <div style={{ textAlign: "center", fontSize: 11, color: "#795548", marginTop: 8, marginBottom: 12, fontWeight: 600 }}>
                    ● 1 Yellow &nbsp;•&nbsp; ● 2–5 Blue &nbsp;•&nbsp; ● 6+ Red &nbsp;&nbsp;|&nbsp;&nbsp; ✓ = Verified / Full Page Passed
                  </div>

                  {/* PAGE-WISE MISTAKES & MULTI-SELECTED AHKAAM TABLE */}
                  <div style={{ marginTop: 14 }}>
                    <div style={{ fontSize: 12, fontWeight: 800, color: "#3E2723", textTransform: "uppercase", marginBottom: 4 }}>
                      Page-Wise Mistakes &amp; Tajweed Ahkaam ({groupedExportMistakes.length})
                    </div>
                    {groupedExportMistakes.length === 0 ? (
                      <div style={{ fontSize: 12, color: "#795548", fontStyle: "italic", padding: "8px 0" }}>
                        No word mistakes logged in this session.
                      </div>
                    ) : (
                      <div className="hm-export-table-wrap">
                        <table className="hm-export-mistakes-table">
                          <thead>
                            <tr>
                              <th>Date</th>
                              <th>Mode / Juz</th>
                              <th>Surah &amp; Ayat</th>
                              <th>Page</th>
                              <th>Mistake Word</th>
                              <th>Type</th>
                              <th>Selected Tajweed Ahkaam</th>
                            </tr>
                          </thead>
                          <tbody>
                            {groupedExportMistakes.map((m) => (
                              <tr key={m.id}>
                                <td>{formatDisplayDate(m.date || studentInfo.date)}</td>
                                <td>
                                  {m.modeLabel || "Hifz"} {m.juz ? `(Juz ${m.juz})` : ""}
                                </td>
                                <td style={{ fontWeight: 600 }}>
                                  {m.surahNameEn
                                    ? `Surah: ${m.surahNameEn}${m.ayahNumber ? `, Ayat: ${m.ayahNumber}` : ""}`
                                    : "—"}
                                </td>
                                <td style={{ fontWeight: 700 }}>P.{m.page}</td>
                                <td dir="rtl" style={{ fontFamily: "'Amiri', serif", fontSize: 16, fontWeight: 700 }}>
                                  {m.wordsDisplay}
                                </td>
                                <td style={{ textTransform: "uppercase", fontWeight: 700, fontSize: 10.5 }}>
                                  {m.type}
                                </td>
                                <td>{(m.ahkaam || []).join(", ")}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>

                {/* EXPORT ACTION BAR */}
                <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 8, marginTop: 14 }}>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button type="button" onClick={handleSaveSession} className="hm-save-session-btn">
                      <Save size={14} /> Save Session
                    </button>
                    {activeSessionId && (
                      <button
                        type="button"
                        onClick={() => handleDeleteSavedSession(activeSessionId)}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 5,
                          borderRadius: 12,
                          border: "1px solid #FECDD3",
                          background: "#FFF1F2",
                          color: "#BE123C",
                          padding: "8px 12px",
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        <Trash2 size={14} /> Delete Session
                      </button>
                    )}
                  </div>

                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button type="button" onClick={handleCopyReport} className="hm-nav-btn">
                      <Copy size={14} /> Copy Text
                    </button>
                    <button type="button" onClick={handleDownloadExportPdf} className="hm-nav-btn">
                      <Printer size={14} /> Export PDF
                    </button>
                    <button type="button" onClick={handleDownloadExportPng} className="hm-report-btn">
                      <Download size={14} color="#D4AF37" /> Export PNG Sheet
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
