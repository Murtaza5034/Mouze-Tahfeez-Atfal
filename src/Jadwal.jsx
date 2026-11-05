import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { supabase } from './supabaseClient';
import { Download, Save, Loader2, ChevronLeft, ChevronRight, Calendar, BookOpen, Sparkles, Repeat, Calculator, Info, Layers3, User, Clock } from 'lucide-react';
import { jsPDF } from "jspdf";
import html2canvas from "html2canvas";
import { JadwalNotes } from "./JadwalNotes";
import { useFatemiCalendar, summarizeMiqaats } from './fatemiCalendarApi';
import MiqaatPopup from './MiqaatPopup';
import { getAyahPage } from './quranPageMap';
import SearchableSelect from './SearchableSelect';
import './jadwal.css';

const DAYS = ['FRIDAY', 'SATURDAY', 'SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY'];
const DEFAULT_SCHEDULE = {};
DAYS.forEach(day => {
  DEFAULT_SCHEDULE[day] = { juz1: '', juz2: '', juz3: '', juz4: '', murajah: '', juzhali: '', jadeed: '', star: '' };
});

const NO_VALUE = 'NO';

const NoToggleButton = ({ value, onChange, label }) => {
  const isNo = value === NO_VALUE;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onChange(isNo ? '' : NO_VALUE);
      }}
      title={isNo ? `Clear ${label}` : `Mark ${label} as not applicable`}
      style={{
        padding: '5px 10px',
        borderRadius: '8px',
        border: isNo ? '1.5px solid #ef5350' : '1px solid rgba(197, 160, 89, 0.25)',
        background: isNo ? '#ffebee' : '#fdfcf9',
        color: isNo ? '#c62828' : '#8d7362',
        fontSize: '11px',
        fontWeight: isNo ? 800 : 600,
        cursor: 'pointer',
        fontFamily: "'Outfit', 'Plus Jakarta Sans', sans-serif",
        letterSpacing: '0.04em',
        transition: 'all 0.2s cubic-bezier(0.34, 1.56, 0.64, 1)',
        whiteSpace: 'nowrap',
        flexShrink: 0,
        lineHeight: 1,
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.transform = 'scale(1.06)';
        e.currentTarget.style.boxShadow = '0 2px 8px rgba(197, 160, 89, 0.2)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.transform = 'scale(1)';
        e.currentTarget.style.boxShadow = 'none';
      }}
    >
      {isNo ? '✕ NO' : 'NO'}
    </button>
  );
};

function getFontBaseUrl() {
  if (typeof window !== "undefined" && window.location) {
    return window.location.origin;
  }
  return "";
}

function makeFontUrlsAbsolute(css) {
  const base = getFontBaseUrl();
  if (!base || base === "null" || base === "undefined") return css;
  return css.replace(/url\(\s*['"]?\//g, `url('${base}/`);
}

const FONT_FACE_CSS = makeFontUrlsAbsolute(`
@font-face {
  font-family: 'Kanz al Marjaan';
  src: url('/Kanz%20al%20Marjaan/kanz-al-marjaan-webfont.woff2') format('woff2'),
       url('/Kanz%20al%20Marjaan/kanz-al-marjaan-webfont.woff') format('woff'),
       url('/Kanz%20al%20Marjaan/kanz-al-marjaan-webfont.ttf') format('truetype');
  font-weight: normal;
  font-style: normal;
  font-display: swap;
}
@font-face {
  font-family: 'Al-Kanz';
  src: url('/fonts/al-kanz.ttf') format('truetype');
  font-weight: normal;
  font-style: normal;
  font-display: swap;
}
`);

const hexToRgb = (hex) => {
  const c = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '#ffffff');
  return c ? `${parseInt(c[1], 16)},${parseInt(c[2], 16)},${parseInt(c[3], 16)}` : '255,255,255';
};

const getDefaultTheme = () => ({
  primaryColor: '#5d4037',
  accentColor: '#d4af37',
  backgroundColor: '#ffffff',
  backgroundUrl: '',
  backgroundOpacity: 1,
  fontFamily: 'Inter',
});

const SURAH_AYAH_DATA = [
  { number: 1, nameEn: 'Al-Fatiha', nameAr: 'الفاتحة', ayahCount: 7 },
  { number: 2, nameEn: "Al-Baqarah", nameAr: 'البقرة', ayahCount: 286 },
  { number: 3, nameEn: "Aal-e-Imran", nameAr: 'آل عمران', ayahCount: 200 },
  { number: 4, nameEn: "An-Nisa", nameAr: 'النساء', ayahCount: 176 },
  { number: 5, nameEn: "Al-Ma'idah", nameAr: 'المائدة', ayahCount: 120 },
  { number: 6, nameEn: "Al-An'am", nameAr: 'الأنعام', ayahCount: 165 },
  { number: 7, nameEn: "Al-A'raf", nameAr: 'الأعراف', ayahCount: 206 },
  { number: 8, nameEn: "Al-Anfal", nameAr: 'الأنفال', ayahCount: 75 },
  { number: 9, nameEn: "At-Tawbah", nameAr: 'التوبة', ayahCount: 129 },
  { number: 10, nameEn: "Yunus", nameAr: 'يونس', ayahCount: 109 },
  { number: 11, nameEn: "Hud", nameAr: 'هود', ayahCount: 123 },
  { number: 12, nameEn: "Yusuf", nameAr: 'يوسف', ayahCount: 111 },
  { number: 13, nameEn: "Ar-Ra'd", nameAr: 'الرعد', ayahCount: 43 },
  { number: 14, nameEn: "Ibrahim", nameAr: 'إبراهيم', ayahCount: 52 },
  { number: 15, nameEn: "Al-Hijr", nameAr: 'الحجر', ayahCount: 99 },
  { number: 16, nameEn: "An-Nahl", nameAr: 'النحل', ayahCount: 128 },
  { number: 17, nameEn: "Al-Isra", nameAr: 'الإسراء', ayahCount: 111 },
  { number: 18, nameEn: "Al-Kahf", nameAr: 'الكهف', ayahCount: 110 },
  { number: 19, nameEn: "Maryam", nameAr: 'مريم', ayahCount: 98 },
  { number: 20, nameEn: "Ta-Ha", nameAr: 'طه', ayahCount: 135 },
  { number: 21, nameEn: "Al-Anbiya", nameAr: 'الأنبياء', ayahCount: 112 },
  { number: 22, nameEn: "Al-Hajj", nameAr: 'الحج', ayahCount: 78 },
  { number: 23, nameEn: "Al-Mu'minun", nameAr: 'المؤمنون', ayahCount: 118 },
  { number: 24, nameEn: "An-Nur", nameAr: 'النور', ayahCount: 64 },
  { number: 25, nameEn: "Al-Furqan", nameAr: 'الفرقان', ayahCount: 77 },
  { number: 26, nameEn: "Ash-Shu'ara", nameAr: 'الشعراء', ayahCount: 227 },
  { number: 27, nameEn: "An-Naml", nameAr: 'النمل', ayahCount: 93 },
  { number: 28, nameEn: "Al-Qasas", nameAr: 'القصص', ayahCount: 88 },
  { number: 29, nameEn: "Al-Ankabut", nameAr: 'العنكبوت', ayahCount: 69 },
  { number: 30, nameEn: "Ar-Rum", nameAr: 'الروم', ayahCount: 60 },
  { number: 31, nameEn: "Luqman", nameAr: 'لقمان', ayahCount: 34 },
  { number: 32, nameEn: "As-Sajdah", nameAr: 'السجدة', ayahCount: 30 },
  { number: 33, nameEn: "Al-Ahzab", nameAr: 'الأحزاب', ayahCount: 73 },
  { number: 34, nameEn: "Saba", nameAr: 'سبأ', ayahCount: 54 },
  { number: 35, nameEn: "Fatir", nameAr: 'فاطر', ayahCount: 45 },
  { number: 36, nameEn: "Ya-Sin", nameAr: 'يس', ayahCount: 83 },
  { number: 37, nameEn: "As-Saffat", nameAr: 'الصافات', ayahCount: 182 },
  { number: 38, nameEn: "Sad", nameAr: 'ص', ayahCount: 88 },
  { number: 39, nameEn: "Az-Zumar", nameAr: 'الزمر', ayahCount: 75 },
  { number: 40, nameEn: "Ghafir", nameAr: 'غافر', ayahCount: 85 },
  { number: 41, nameEn: "Fussilat", nameAr: 'فصلت', ayahCount: 54 },
  { number: 42, nameEn: "Ash-Shura", nameAr: 'الشورى', ayahCount: 53 },
  { number: 43, nameEn: "Az-Zukhruf", nameAr: 'الزخرف', ayahCount: 89 },
  { number: 44, nameEn: "Ad-Dukhan", nameAr: 'الدخان', ayahCount: 59 },
  { number: 45, nameEn: "Al-Jathiyah", nameAr: 'الجاثية', ayahCount: 37 },
  { number: 46, nameEn: "Al-Ahqaf", nameAr: 'الأحقاف', ayahCount: 35 },
  { number: 47, nameEn: "Muhammad", nameAr: 'محمد', ayahCount: 38 },
  { number: 48, nameEn: "Al-Fath", nameAr: 'الفتح', ayahCount: 29 },
  { number: 49, nameEn: "Al-Hujurat", nameAr: 'الحجرات', ayahCount: 18 },
  { number: 50, nameEn: "Qaf", nameAr: 'ق', ayahCount: 45 },
  { number: 51, nameEn: "Adh-Dhariyat", nameAr: 'الذاريات', ayahCount: 60 },
  { number: 52, nameEn: "At-Tur", nameAr: 'الطور', ayahCount: 49 },
  { number: 53, nameEn: "An-Najm", nameAr: 'النجم', ayahCount: 62 },
  { number: 54, nameEn: "Al-Qamar", nameAr: 'القمر', ayahCount: 55 },
  { number: 55, nameEn: "Ar-Rahman", nameAr: 'الرحمن', ayahCount: 78 },
  { number: 56, nameEn: "Al-Waqi'ah", nameAr: 'الواقعة', ayahCount: 96 },
  { number: 57, nameEn: "Al-Hadid", nameAr: 'الحديد', ayahCount: 29 },
  { number: 58, nameEn: "Al-Mujadilah", nameAr: 'المجادلة', ayahCount: 22 },
  { number: 59, nameEn: "Al-Hashr", nameAr: 'الحشر', ayahCount: 24 },
  { number: 60, nameEn: "Al-Mumtahanah", nameAr: 'الممتحنة', ayahCount: 13 },
  { number: 61, nameEn: "As-Saff", nameAr: 'الصف', ayahCount: 14 },
  { number: 62, nameEn: "Al-Jumu'ah", nameAr: 'الجمعة', ayahCount: 11 },
  { number: 63, nameEn: "Al-Munafiqun", nameAr: 'المنافقون', ayahCount: 11 },
  { number: 64, nameEn: "At-Taghabun", nameAr: 'التغابن', ayahCount: 18 },
  { number: 65, nameEn: "At-Talaq", nameAr: 'الطلاق', ayahCount: 12 },
  { number: 66, nameEn: "At-Tahrim", nameAr: 'التحريم', ayahCount: 12 },
  { number: 67, nameEn: "Al-Mulk", nameAr: 'الملك', ayahCount: 30 },
  { number: 68, nameEn: "Al-Qalam", nameAr: 'القلم', ayahCount: 52 },
  { number: 69, nameEn: "Al-Haqqah", nameAr: 'الحاقة', ayahCount: 52 },
  { number: 70, nameEn: "Al-Ma'arij", nameAr: 'المعارج', ayahCount: 44 },
  { number: 71, nameEn: "Nuh", nameAr: 'نوح', ayahCount: 28 },
  { number: 72, nameEn: "Al-Jinn", nameAr: 'الجن', ayahCount: 28 },
  { number: 73, nameEn: "Al-Muzzammil", nameAr: 'المزمل', ayahCount: 20 },
  { number: 74, nameEn: "Al-Muddaththir", nameAr: 'المدثر', ayahCount: 56 },
  { number: 75, nameEn: "Al-Qiyamah", nameAr: 'القيامة', ayahCount: 40 },
  { number: 76, nameEn: "Al-Insan", nameAr: 'الإنسان', ayahCount: 31 },
  { number: 77, nameEn: "Al-Mursalat", nameAr: 'المرسلات', ayahCount: 50 },
  { number: 78, nameEn: "An-Naba", nameAr: 'النبأ', ayahCount: 40 },
  { number: 79, nameEn: "An-Nazi'at", nameAr: 'النازعات', ayahCount: 46 },
  { number: 80, nameEn: "Abasa", nameAr: 'عبس', ayahCount: 42 },
  { number: 81, nameEn: "At-Takwir", nameAr: 'التكوير', ayahCount: 29 },
  { number: 82, nameEn: "Al-Infitar", nameAr: 'الإنفطار', ayahCount: 19 },
  { number: 83, nameEn: "Al-Mutaffifin", nameAr: 'المطففين', ayahCount: 36 },
  { number: 84, nameEn: "Al-Inshiqaq", nameAr: 'الإنشقاق', ayahCount: 25 },
  { number: 85, nameEn: "Al-Buruj", nameAr: 'البروج', ayahCount: 22 },
  { number: 86, nameEn: "At-Tariq", nameAr: 'الطارق', ayahCount: 17 },
  { number: 87, nameEn: "Al-Ala", nameAr: 'الأعلى', ayahCount: 19 },
  { number: 88, nameEn: "Al-Ghashiyah", nameAr: 'الغاشية', ayahCount: 26 },
  { number: 89, nameEn: "Al-Fajr", nameAr: 'الفجر', ayahCount: 30 },
  { number: 90, nameEn: "Al-Balad", nameAr: 'البلد', ayahCount: 20 },
  { number: 91, nameEn: "Ash-Shams", nameAr: 'الشمس', ayahCount: 15 },
  { number: 92, nameEn: "Al-Layl", nameAr: 'الليل', ayahCount: 21 },
  { number: 93, nameEn: "Ad-Duha", nameAr: 'الضحى', ayahCount: 11 },
  { number: 94, nameEn: "Ash-Sharh", nameAr: 'الشرح', ayahCount: 8 },
  { number: 95, nameEn: "At-Tin", nameAr: 'التين', ayahCount: 8 },
  { number: 96, nameEn: "Al-Alaq", nameAr: 'العلق', ayahCount: 19 },
  { number: 97, nameEn: "Al-Qadr", nameAr: 'القدر', ayahCount: 5 },
  { number: 98, nameEn: "Al-Bayyinah", nameAr: 'البينة', ayahCount: 8 },
  { number: 99, nameEn: "Az-Zalzalah", nameAr: 'الزلزلة', ayahCount: 8 },
  { number: 100, nameEn: "Al-Adiyat", nameAr: 'العاديات', ayahCount: 11 },
  { number: 101, nameEn: "Al-Qari'ah", nameAr: 'القارعة', ayahCount: 11 },
  { number: 102, nameEn: "At-Takathur", nameAr: 'التكاثر', ayahCount: 8 },
  { number: 103, nameEn: "Al-Asr", nameAr: 'العصر', ayahCount: 3 },
  { number: 104, nameEn: "Al-Humazah", nameAr: 'الهمزة', ayahCount: 9 },
  { number: 105, nameEn: "Al-Fil", nameAr: 'الفيل', ayahCount: 5 },
  { number: 106, nameEn: "Quraysh", nameAr: 'قريش', ayahCount: 4 },
  { number: 107, nameEn: "Al-Ma'un", nameAr: 'الماعون', ayahCount: 7 },
  { number: 108, nameEn: "Al-Kawthar", nameAr: 'الكوثر', ayahCount: 3 },
  { number: 109, nameEn: "Al-Kafirun", nameAr: 'الكافرون', ayahCount: 6 },
  { number: 110, nameEn: "An-Nasr", nameAr: 'النصر', ayahCount: 3 },
  { number: 111, nameEn: "Al-Masad", nameAr: 'المسد', ayahCount: 5 },
  { number: 112, nameEn: "Al-Ikhlas", nameAr: 'الإخلاص', ayahCount: 4 },
  { number: 113, nameEn: "Al-Falaq", nameAr: 'الفلق', ayahCount: 5 },
  { number: 114, nameEn: "An-Nas", nameAr: 'الناس', ayahCount: 6 },
];

const SURAH_PAGE_MAP = {
  1:1,2:2,3:50,4:77,5:106,6:128,7:151,8:177,9:187,10:208,
  11:221,12:235,13:249,14:255,15:262,16:267,17:282,18:293,
  19:305,20:312,21:322,22:332,23:342,24:350,25:359,26:367,
  27:377,28:385,29:396,30:404,31:411,32:415,33:418,34:428,
  35:434,36:440,37:446,38:453,39:458,40:467,41:477,42:483,
  43:489,44:496,45:499,46:502,47:507,48:511,49:515,50:518,
  51:520,52:523,53:526,54:528,55:531,56:534,57:537,58:542,
  59:545,60:549,61:551,62:553,63:554,64:556,65:558,66:560,
  67:562,68:564,69:566,70:568,71:570,72:572,73:574,74:575,
  75:577,76:578,77:580,78:582,79:583,80:585,81:586,82:587,
  83:587,84:589,85:590,86:591,87:591,88:592,89:593,90:594,
  91:595,92:595,93:596,94:596,95:597,96:597,97:598,98:598,
  99:599,100:599,101:600,102:600,103:601,104:601,105:601,
  106:602,107:602,108:602,109:603,110:603,111:603,112:604,
  113:604,114:604
};

// getAyahPage now imported from ./quranPageMap (exact 604-page Madani mushaf layout).

const JUZ_PAGE_MAP = [1,22,42,62,82,102,122,142,162,182,202,222,242,262,282,302,322,342,362,382,402,422,442,462,482,502,522,542,562,582];

const getJuzFromPage = (page) => {
  for (let j = JUZ_PAGE_MAP.length - 1; j >= 0; j--) {
    if (page >= JUZ_PAGE_MAP[j]) return j + 1;
  }
  return 1;
};

const JuzhaliPicker = ({ value, onChange, jadeedValue, mode }) => {
  const jadeedParts = (jadeedValue || '').split(':');
  const jadeedSurah = jadeedParts[0];
  const jadeedAyah = jadeedParts[1];
  const jadeedSurahNum = parseInt(jadeedSurah);

  if (mode === 'surah-wise') {
    const parts = (value || '').split(/\s+til\s+/i);
    const fromSurah = parts[0] || '';
    const tillSurah = parts[1] || '';

    const startFrom = !isNaN(jadeedSurahNum) ? jadeedSurahNum : 0;
    const fromSurahs = SURAH_AYAH_DATA.filter(s => s.number > startFrom);
    const fromSurahObj = SURAH_AYAH_DATA.find(s => s.nameEn === fromSurah);
    const fromNum = fromSurahObj ? fromSurahObj.number : 0;

    const handleFrom = (e) => {
      const from = e.target.value;
      if (!from) { onChange(''); return; }
      onChange(from && tillSurah ? `${from} til ${tillSurah}` : `${from} til ${from}`);
    };

    const handleTill = (e) => {
      const till = e.target.value;
      if (!till) { onChange(''); return; }
      onChange(fromSurah && till ? `${fromSurah} til ${till}` : `${till} til ${till}`);
    };

    const selectStyle = {
      padding: '6px 8px', borderRadius: '6px', border: '1px solid var(--border-color, #d4af37)',
      background: '#fff', fontSize: '12px', fontFamily: "'Al-Kanz', 'Kanz al Marjaan', serif",
    };

    return (
      <div className="jadwal-jadeed-picker">
        <select value={fromSurah} onChange={handleFrom} style={selectStyle}>
          <option value="" style={{ direction: 'ltr' }}>From Sûrah</option>
          {fromSurahs.map(s => (
            <option key={s.number} value={s.nameEn}>{s.nameAr}</option>
          ))}
        </select>
        <select value={tillSurah} onChange={handleTill} style={selectStyle}>
          <option value="" style={{ direction: 'ltr' }}>Till Sûrah</option>
          {SURAH_AYAH_DATA.filter(s => s.number >= fromNum).map(s => (
            <option key={s.number} value={s.nameEn}>{s.nameAr}</option>
          ))}
        </select>
      </div>
    );
  }

  const jadeedAyahPage = jadeedSurah && jadeedAyah ? getAyahPage(jadeedSurah, jadeedAyah) : 0;
  const juz = getJuzFromPage(jadeedAyahPage);

  const isLastFiveJuz = juz >= 26;
  const rangeStart = isLastFiveJuz ? Math.min(604, jadeedAyahPage + 1) : Math.max(1, jadeedAyahPage - 10);
  const rangeEnd = isLastFiveJuz ? Math.min(604, jadeedAyahPage + 10) : Math.max(1, jadeedAyahPage - 1);
  const pages = [];
  for (let p = rangeStart; p <= rangeEnd; p++) {
    pages.push(p);
  }

  const parts = (value || '').split(':');
  const fromVal = parts[0] || '';
  const toVal = parts[1] || '';

  const valid = fromVal && toVal && Number(fromVal) <= Number(toVal);

  const handleFrom = (e) => {
    const f = e.target.value;
    const t = toVal && Number(toVal) >= Number(f) ? toVal : f;
    onChange(f && t ? `${f}:${t}` : '');
  };

  const handleTo = (e) => {
    const t = e.target.value;
    const f = fromVal && Number(fromVal) <= Number(t) ? fromVal : t;
    onChange(f && t ? `${f}:${t}` : '');
  };

  return (
    <div className="jadwal-jadeed-picker">
      <select
        value={fromVal}
        onChange={handleFrom}
        style={{
          padding: '6px 8px', borderRadius: '6px', border: '1px solid var(--border-color, #d4af37)',
          background: '#fff', fontSize: '12px',
        }}
      >
        <option value="">From</option>
        {pages.map(p => (
          <option key={p} value={String(p)}>{p} صــ</option>
        ))}
      </select>
      <select
        value={toVal}
        onChange={handleTo}
        style={{
          padding: '6px 8px', borderRadius: '6px', border: '1px solid var(--border-color, #d4af37)',
          background: '#fff', fontSize: '12px',
        }}
      >
        <option value="">To</option>
        {pages.filter(p => !fromVal || Number(p) >= Number(fromVal)).map(p => (
          <option key={p} value={String(p)}>{p} صــ</option>
        ))}
      </select>
    </div>
  );
};

const toArabicNum = (n) => {
  const arabicDigits = '٠١٢٣٤٥٦٧٨٩';
  return String(n).replace(/\d/g, d => arabicDigits[d]);
};

const formatJuzhali = (val) => {
  if (!val) return '-';
  if (val === NO_VALUE) return 'NO';
  if (val.includes(' til ')) {
    const parts = val.split(/\s+til\s+/i);
    const fromSurah = SURAH_AYAH_DATA.find(s => s.nameEn.toLowerCase() === parts[0].toLowerCase() || s.nameAr === parts[0]);
    const toSurah = SURAH_AYAH_DATA.find(s => s.nameEn.toLowerCase() === (parts[1] || '').toLowerCase() || s.nameAr === (parts[1] || ''));
    const fromName = fromSurah ? fromSurah.nameAr : parts[0];
    const toName = toSurah ? toSurah.nameAr : (parts[1] || '');
    return `${fromName} إلى ${toName}`;
  }
  const parts = val.split(':');
  if (parts.length === 2 && parts[0] && parts[1]) {
    return `${toArabicNum(parts[0])}-${toArabicNum(parts[1])} صــ`;
  }
  return `${toArabicNum(val)} صــ`;
};

const formatJadeed = (val) => {
  if (!val) return '-';
  if (val === NO_VALUE) return 'NO';
  const parts = val.split(':');
  if (parts.length === 2 && parts[0] && parts[1]) {
    const surah = SURAH_AYAH_DATA.find(s => s.number === Number(parts[0]));
    const surahName = surah ? surah.nameAr : parts[0];
    return `${surahName}: ${toArabicNum(parts[1])} آية`;
  }
  return val;
};

const formatMurajah = (val) => {
  if (!val) return '-';
  if (val === NO_VALUE) return 'NO';
  const parts = val.split(' til ');
  if (parts.length >= 2) {
    const from = findSurahByName(parts[0]);
    const till = findSurahByName(parts[1]);
    const fromName = from ? from.nameAr : parts[0];
    const tillName = till ? till.nameAr : parts[1];
    return `${fromName} إلى ${tillName}`;
  }
  const single = findSurahByName(val);
  return single ? single.nameAr : val;
};

const findSurahByName = (name) => {
  const clean = name.trim().replace(/^["']|["']$/g, '');
  if (!clean) return null;
  return SURAH_AYAH_DATA.find(s =>
    s.nameEn.toLowerCase() === clean.toLowerCase() || s.nameAr === clean
  );
};

const calcTotalPages = (row, mode) => {
  if (!row) return 0;
  let murajahPages = 0;
  if (mode === 'juz-wise') {
    ['juz1', 'juz2', 'juz3', 'juz4'].forEach(f => {
      if (row[f] && row[f].toString().trim()) murajahPages += 20;
    });
  } else {
    const val = (row.murajah || '').trim();
    if (val && val !== NO_VALUE) {
      const juzMatch = val.match(/[Jj]uz\s*(\d+)/);
      if (juzMatch) {
        murajahPages = 20;
      } else {
        const tilMatch = val.match(/(.+?)\s+til\s+(.+)/i);
        if (tilMatch) {
          const startSurah = findSurahByName(tilMatch[1]);
          const endSurah = findSurahByName(tilMatch[2]);
          if (startSurah && endSurah) {
            const startPage = SURAH_PAGE_MAP[startSurah.number] || 1;
            const endIdx = SURAH_AYAH_DATA.findIndex(s => s.number === endSurah.number);
            let endPage = 604;
            if (endIdx < SURAH_AYAH_DATA.length - 1) {
              const endStartPage = SURAH_PAGE_MAP[endSurah.number] || 1;
              for (let i = endIdx + 1; i < SURAH_AYAH_DATA.length; i++) {
                const nextStart = SURAH_PAGE_MAP[SURAH_AYAH_DATA[i].number];
                if (nextStart > endStartPage) {
                  endPage = nextStart - 1;
                  break;
                }
              }
            }
            const fromPage = Math.min(startPage, endPage);
            const toPage = Math.max(startPage, endPage);
            murajahPages = toPage - fromPage + 1;
          }
        } else {
          // Single surah
          const surah = findSurahByName(val);
          if (surah) {
            const startPage = SURAH_PAGE_MAP[surah.number] || 1;
            const idx = SURAH_AYAH_DATA.findIndex(s => s.number === surah.number);
            let endPage = 604;
            if (idx < SURAH_AYAH_DATA.length - 1) {
              const endStartPage = SURAH_PAGE_MAP[surah.number] || 1;
              for (let i = idx + 1; i < SURAH_AYAH_DATA.length; i++) {
                const nextStart = SURAH_PAGE_MAP[SURAH_AYAH_DATA[i].number];
                if (nextStart > endStartPage) {
                  endPage = nextStart - 1;
                  break;
                }
              }
            }
            const fromPage = Math.min(startPage, endPage);
            const toPage = Math.max(startPage, endPage);
            murajahPages = toPage - fromPage + 1;
          }
        }
      }
    }
  }
  let juzhaliPages = 0;
  const juzhaliVal = (row.juzhali || '').trim();
  if (juzhaliVal && juzhaliVal !== NO_VALUE) {
    const tilMatch = juzhaliVal.match(/(.+?)\s+til\s+(.+)/i);
    if (tilMatch) {
      const startSurah = findSurahByName(tilMatch[1]);
      const endSurah = findSurahByName(tilMatch[2]);
      if (startSurah && endSurah) {
        const startPage = SURAH_PAGE_MAP[startSurah.number] || 1;
        const endIdx = SURAH_AYAH_DATA.findIndex(s => s.number === endSurah.number);
        let endPage = 604;
        if (endIdx < SURAH_AYAH_DATA.length - 1) {
          const endStartPage = SURAH_PAGE_MAP[endSurah.number] || 1;
          for (let i = endIdx + 1; i < SURAH_AYAH_DATA.length; i++) {
            const nextStart = SURAH_PAGE_MAP[SURAH_AYAH_DATA[i].number];
            if (nextStart > endStartPage) {
              endPage = nextStart - 1;
              break;
            }
          }
        }
        const fromPage = Math.min(startPage, endPage);
        const toPage = Math.max(startPage, endPage);
        juzhaliPages = toPage - fromPage + 1;
      }
    } else {
      const parts = juzhaliVal.split(':');
      if (parts.length === 2 && parts[0] && parts[1]) {
        const from = parseInt(parts[0]);
        const to = parseInt(parts[1]);
        if (!isNaN(from) && !isNaN(to) && to >= from) {
          juzhaliPages = to - from + 1;
        }
      }
    }
  }
  return murajahPages + juzhaliPages;
};

const JadeedPicker = ({ value, onChange, defaultSurah }) => {
  const parts = (value || '').split(':');
  const [surahNum, setSurahNum] = useState(parts[0] || defaultSurah || '');
  const [ayahNum, setAyahNum] = useState(parts[1] || '');

  useEffect(() => {
    const p = (value || '').split(':');
    setSurahNum(p[0] || defaultSurah || '');
    setAyahNum(p[1] || '');
  }, [value, defaultSurah]);

  const surah = SURAH_AYAH_DATA.find(s => String(s.number) === surahNum);
  const ayahCount = surah?.ayahCount || 0;

  const handleSurah = (e) => {
    const num = e.target.value;
    setSurahNum(num);
    setAyahNum('1');
    onChange(num ? `${num}:1` : '');
  };

  const handleAyah = (e) => {
    const ayah = e.target.value;
    setAyahNum(ayah);
    onChange(surahNum ? `${surahNum}:${ayah}` : '');
  };

  return (
    <div className="jadwal-jadeed-picker">
      <select
        value={surahNum}
        onChange={handleSurah}
        style={{
          padding: '6px 8px', borderRadius: '6px', border: '1px solid var(--border-color, #d4af37)',
          background: '#fff', fontSize: '12px', fontFamily: "'Al-Kanz', 'Kanz al Marjaan', serif",
          direction: (surahNum && SURAH_AYAH_DATA.find(s => String(s.number) === surahNum)?.nameAr) ? 'rtl' : 'ltr',
        }}
      >
        <option value="" style={{ direction: 'ltr' }}>-- Surah --</option>
        {SURAH_AYAH_DATA.map(s => (
          <option key={s.number} value={String(s.number)}>
            {s.nameAr}
          </option>
        ))}
      </select>
      <select
        value={ayahNum}
        onChange={handleAyah}
        disabled={!surahNum}
        style={{
          padding: '6px 8px', borderRadius: '6px', border: '1px solid var(--border-color, #d4af37)',
          background: '#fff', fontSize: '12px',
        }}
      >
        <option value="">Ayah</option>
        {ayahCount > 0 && Array.from({ length: ayahCount }, (_, i) => (
          <option key={i + 1} value={String(i + 1)}>{i + 1}</option>
        ))}
      </select>
    </div>
  );
};

const JuzPicker = ({ value, onChange }) => {
  return (
    <div className="jadwal-jadeed-picker">
      <select
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
        style={{
          padding: '6px 8px', borderRadius: '6px', border: '1px solid var(--border-color, #d4af37)',
          background: '#fff', fontSize: '12px', fontFamily: "'Al-Kanz', 'Kanz al Marjaan', serif",
        }}
      >
        <option value="">-- Juz --</option>
        {Array.from({ length: 30 }, (_, i) => (
          <option key={i + 1} value={String(i + 1)}>{i + 1}</option>
        ))}
      </select>
    </div>
  );
};

const JuzSelect = ({ value, onChange }) => (
  <select
    value={value || ''}
    onChange={(e) => onChange(e.target.value)}
        style={{
          padding: '6px 8px', borderRadius: '6px', border: '1px solid var(--border-color, #d4af37)',
          background: '#fff', fontSize: '12px', fontFamily: "'Al-Kanz', 'Kanz al Marjaan', serif",
        }}
  >
    <option value="">-</option>
    {Array.from({ length: 30 }, (_, i) => (
      <option key={i + 1} value={String(i + 1)} style={{ fontFamily: "'Al-Kanz', 'Kanz al Marjaan', serif", direction: 'rtl' }}>{toArabicNum(i + 1)}</option>
    ))}
  </select>
);

const SurahRangePicker = ({ value, onChange }) => {
  const parts = (value || '').split(/\s+til\s+/i);
  const fromSurah = parts[0] || '';
  const tillSurah = parts[1] || '';

  const handleFrom = (e) => {
    const from = e.target.value;
    if (!from) { onChange(''); return; }
    onChange(from && tillSurah ? `${from} til ${tillSurah}` : `${from} til ${from}`);
  };

  const handleTill = (e) => {
    const till = e.target.value;
    if (!till) { onChange(''); return; }
    onChange(fromSurah && till ? `${fromSurah} til ${till}` : `${till} til ${till}`);
  };

  return (
    <div className="jadwal-jadeed-picker">
      <select
        value={fromSurah}
        onChange={handleFrom}
        style={{
          padding: '6px 8px', borderRadius: '6px', border: '1px solid var(--border-color, #d4af37)',
          background: '#fff', fontSize: '12px', fontFamily: "'Al-Kanz', 'Kanz al Marjaan', serif",
        }}
      >
        <option value="">From Surah</option>
        {SURAH_AYAH_DATA.map(s => (
          <option key={s.number} value={s.nameEn}>{s.nameAr}</option>
        ))}
      </select>
      <select
        value={tillSurah}
        onChange={handleTill}
        style={{
          padding: '6px 8px', borderRadius: '6px', border: '1px solid var(--border-color, #d4af37)',
          background: '#fff', fontSize: '12px', fontFamily: "'Al-Kanz', 'Kanz al Marjaan', serif",
        }}
      >
        <option value="">Till Surah</option>
        {SURAH_AYAH_DATA.map(s => (
          <option key={s.number} value={s.nameEn}>{s.nameAr}</option>
        ))}
      </select>
    </div>
  );
};

const handleDownloadPDF = async (studentName, scheduleData, mode = 'juz-wise', theme = {}, style = 'table', dayDates = [], onDownloadComplete = null) => {
  const t = { ...getDefaultTheme(), ...theme };
  const bgRgb = hexToRgb(t.backgroundColor);
  const bgCss = t.backgroundUrl
    ? `background-image:linear-gradient(rgba(${bgRgb},${1 - (t.backgroundOpacity ?? 1)}),rgba(${bgRgb},${1 - (t.backgroundOpacity ?? 1)})),url('${t.backgroundUrl}');background-size:cover;background-position:center;`
    : '';
  const { weekStart: pdfWeekStart, weekEnd: pdfWeekEnd } = t.jadwalType === 'weekly'
    ? getCurrentWeekRange()
    : { weekStart: null, weekEnd: null };
  const customDays = t.jadwalType === 'miqaat' && t.weekStart && t.weekEnd ? (() => {
    const start = new Date(t.weekStart + 'T00:00:00Z');
    const end = new Date(t.weekEnd + 'T00:00:00Z');
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || start > end) return null;
    const names = ['SUNDAY','MONDAY','TUESDAY','WEDNESDAY','THURSDAY','FRIDAY','SATURDAY'];
    const days = [];
    const current = new Date(start);
    while (current <= end) {
      const dateStr = current.toISOString().split('T')[0];
      days.push({ dayName: names[current.getUTCDay()], date: dateStr, fatemiDate: getFatemiDateStr(dateStr) });
      current.setUTCDate(current.getUTCDate() + 1);
    }
    return days;
  })() : t.jadwalType === 'weekly' && pdfWeekStart ? (() => {
    const names = ['SUNDAY','MONDAY','TUESDAY','WEDNESDAY','THURSDAY','FRIDAY','SATURDAY'];
    const days = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(pdfWeekStart);
      d.setDate(d.getDate() + i);
      const dateStr = d.toISOString().split('T')[0];
      days.push({ dayName: names[d.getUTCDay()], date: dateStr, fatemiDate: getFatemiDateStr(dateStr) });
    }
    return days;
  })() : null;

  const pdfDays = customDays ? customDays.map(d => d.dayName) : (() => {
    return DAYS;
  })();

  const fatemiDates = customDays ? customDays.map(d => d.fatemiDate) : pdfDays.map((_, idx) => {
    if (dayDates && dayDates[idx]) return dayDates[idx];
    const dayIdx = DAYS.indexOf(pdfDays[idx]);
    if (dayIdx === -1) return '';
    const now = new Date();
    const monday = new Date(now);
    monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    const d = new Date(monday);
    d.setDate(d.getDate() + dayIdx);
    return getFatemiDateStr(d.toISOString().split('T')[0]);
  });

  const containerWidth = style === 'calendar' ? 1100 : 850;

  const contentCss = "font-family: 'Al-Kanz', 'Segoe UI', sans-serif; font-size: 19px; line-height: 1.6; direction: ltr;";
  const arabicCss = "font-family: 'Al-Kanz', serif; font-size: 19px; line-height: 1.6; direction: rtl;";
  const jadeedCss = "font-family: 'Al-Kanz', serif; font-size: 19px; line-height: 1.6; direction: rtl;";

  const buildCardHtml = (day, idx) => {
    const dataKey = customDays && idx >= 6 ? `${day}_${idx}` : day;
    const row = scheduleData[dataKey] || scheduleData[day] || {};
    if (style === 'calendar') {
      return `
        <div style="flex: 1 1 calc(33.33% - 20px); min-width: 300px;  border: 1.5px solid ${t.accentColor}; border-radius: 14px; padding: 18px; background: ${idx % 2 === 0 ? '#fff' : `${t.backgroundColor}f2`}; box-sizing: border-box;">
          <div style="border-bottom: 2px solid ${t.accentColor}; padding-bottom: 10px; margin-bottom: 12px;">
            <div style="font-size: 16px; font-weight: 800; color: ${t.primaryColor}; letter-spacing: 0.5px; text-transform: uppercase;">${day}</div>
            <div style="font-family: 'Al-Kanz', serif; font-size: 13px; color: ${t.accentColor}; margin-top: 4px; direction: rtl;">${fatemiDates[idx]}</div>
          </div>
          ${mode === 'juz-wise'
            ? ['juz1', 'juz2', 'juz3', 'juz4'].map(juz => {
                const label = juz.charAt(0).toUpperCase() + juz.slice(1).replace(/\d/, ' $&');
                const juzVal = row[juz];
                const formattedJuz = juzVal ? toArabicNum(juzVal) : '-';
                return `<div style="display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid rgba(212, 175, 55, 0.15);">
                  <span style="font-size: 11px; font-weight: 600; color: ${t.accentColor}; text-transform: uppercase; letter-spacing: 0.5px;">${label}</span>
                  <span style="font-family: 'Al-Kanz', serif; font-size: 19px; font-weight: 500; color: #333; direction: rtl;">${formattedJuz}</span>
                </div>`;
              }).join('')
            : `<div style="display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid rgba(212, 175, 55, 0.15);">
              <span style="font-size: 11px; font-weight: 600; color: ${t.accentColor}; text-transform: uppercase; letter-spacing: 0.5px;">MURAJAH</span>
              <span style="${arabicCss} font-size: 19px; font-weight: 500; color: #333;">${formatMurajah(row.murajah)}</span>
            </div>`
          }
          <div style="display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid rgba(212, 175, 55, 0.15);">
            <span style="font-size: 11px; font-weight: 600; color: ${t.accentColor}; text-transform: uppercase; letter-spacing: 0.5px;">JADEED</span>
            <span style="${jadeedCss} font-size: 19px; color: #333;">${formatJadeed(row.jadeed)}</span>
          </div>
          <div style="display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid rgba(212, 175, 55, 0.15);">
            <span style="font-size: 11px; font-weight: 600; color: ${t.accentColor}; text-transform: uppercase; letter-spacing: 0.5px;">JUZHALI</span>
            <span style="${jadeedCss} font-size: 19px; font-weight: 500; color: #333;">${formatJuzhali(row.juzhali)}</span>
          </div>
          <div style="display: flex; justify-content: space-between; padding: 6px 0;">
            <span style="font-size: 11px; font-weight: 600; color: ${t.accentColor}; text-transform: uppercase; letter-spacing: 0.5px;">TOTAL</span>
            <span style="font-size: 16px; font-weight: 700; color: #d4af37;">${calcTotalPages(row, mode)} Pages to do</span>
          </div>
        </div>`;
    }
    const bg = idx % 2 === 0 ? t.backgroundColor : `${t.backgroundColor}f2`;
    const dayTd = `<td style="padding: 12px 14px; border: 1px solid ${t.accentColor}; font-weight: bold; font-size: 13px; color: ${t.primaryColor}; text-align: left;">${day}<div style="font-family: 'Al-Kanz', serif; font-size: 11px; color: ${t.accentColor}; margin-top: 4px; direction: rtl;">${fatemiDates[idx]}</div></td>`;
    const totalTd = `<td style="padding: 12px 14px; border: 1px solid ${t.accentColor}; font-size: 16px; color: #d4af37; font-weight: 700; text-align: center;">${calcTotalPages(row, mode)} Pages to do</td>`;
    const tdStyle = `style="padding: 12px 14px; border: 1px solid ${t.accentColor}; font-size: 19px; color: #333; text-align: center; font-weight: 500; ${contentCss}"`;
    const arabicTdStyle = `style="padding: 12px 14px; border: 1px solid ${t.accentColor}; font-size: 19px; color: #333; text-align: center; font-weight: 500; ${arabicCss}"`;
    const jadeedTdStyle = `style="padding: 12px 14px; border: 1px solid ${t.accentColor}; font-size: 19px; color: #333; text-align: center; font-weight: 500; ${jadeedCss}"`;
    if (mode === 'juz-wise') {
      const juzCss = `style="padding: 12px 14px; border: 1px solid ${t.accentColor}; font-size: 19px; color: #333; text-align: center; font-weight: 500; font-family: 'Al-Kanz', serif; direction: rtl;"`;
      return `<tr style="background: ${bg};">${dayTd}`
        + `<td ${juzCss}>${toArabicNum(row.juz1) || '-'}</td>`
        + `<td ${juzCss}>${toArabicNum(row.juz2) || '-'}</td>`
        + `<td ${juzCss}>${toArabicNum(row.juz3) || '-'}</td>`
        + `<td ${juzCss}>${toArabicNum(row.juz4) || '-'}</td>`
        + `<td ${jadeedTdStyle}>${formatJadeed(row.jadeed)}</td>`
        + `<td ${jadeedTdStyle}>${formatJuzhali(row.juzhali)}</td>`
        + `${totalTd}</tr>`;
    }
    return `<tr style="background: ${bg};">${dayTd}`
      + `<td ${arabicTdStyle}>${formatMurajah(row.murajah)}</td>`
      + `<td ${jadeedTdStyle}>${formatJadeed(row.jadeed)}</td>`
      + `<td ${tdStyle}>${formatJuzhali(row.juzhali)}</td>`
      + `${totalTd}</tr>`;
  };

  const pageFrameHtml = (inner) => `
    <div style="border: 2px solid ${t.accentColor}; border-radius: 16px; padding: 30px; box-sizing: border-box;">
      <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid ${t.accentColor}; padding-bottom: 20px; margin-bottom: 25px;">
        <div>
          <h1 style="margin: 0; font-size: 26px; color: ${t.primaryColor}; font-family: 'Cinzel', serif; font-weight: bold; letter-spacing: 1px;">${t.pdfTitle}</h1>
           <p style="margin: 5px 0 0 0; font-size: 14px; color: ${t.accentColor}; font-weight: 600; letter-spacing: 0.5px;">${t.pdfSubtitle}</p>
        </div>
        ${t.pdfLogoUrl ? `<div><img src="${t.pdfLogoUrl}" alt="Logo" style="height:120px; width:auto; object-fit:contain;" /></div>` : ''}
      </div>
      <div style="background: rgba(212, 175, 55, 0.05); border: 1px solid rgba(212, 175, 55, 0.2); border-radius: 12px; padding: 18px 24px; margin-bottom: 30px; display: flex; justify-content: space-between; align-items: center; box-sizing: border-box;">
        <div>
          <span style="font-size: 11px; color: ${t.accentColor}; font-weight: bold; text-transform: uppercase; letter-spacing: 1px; display: block; margin-bottom: 4px;">STUDENT NAME</span>
          <span style="font-size: 20px; color: ${t.primaryColor}; font-weight: 800;">${studentName}</span>
        </div>
        <div style="text-align: right;">
          <span style="font-size: 11px; color: ${t.accentColor}; font-weight: bold; text-transform: uppercase; letter-spacing: 1px; display: block; margin-bottom: 4px;">${t.pdfAcademicPortal}</span>
          <span style="font-size: 14px; color: #ffffff; font-weight: 700; background: ${t.primaryColor}; padding: 4px 12px; border-radius: 20px;">${t.pdfHifzProgram}</span>
        </div>
      </div>
      ${inner}
    </div>`;

  const pageFrameNoHeaderHtml = (inner) => `
    <div style="border: 2px solid ${t.accentColor}; border-radius: 16px; padding: 30px; box-sizing: border-box;">
      ${inner}
    </div>`;

  const tableHeaders = mode === 'juz-wise'
    ? `<tr style="background: ${t.primaryColor}; color: #ffffff;">`
      + `<th style="padding: 10px 14px; border: 1px solid ${t.accentColor}; font-size: 11px; text-transform: uppercase; font-weight: bold; text-align: left; width: 120px;">DAYS</th>`
      + `<th style="padding: 10px 14px; border: 1px solid ${t.accentColor}; font-size: 11px; text-transform: uppercase; font-weight: bold; text-align: center;">MUR 1</th>`
      + `<th style="padding: 10px 14px; border: 1px solid ${t.accentColor}; font-size: 11px; text-transform: uppercase; font-weight: bold; text-align: center;">MUR 2</th>`
      + `<th style="padding: 10px 14px; border: 1px solid ${t.accentColor}; font-size: 11px; text-transform: uppercase; font-weight: bold; text-align: center;">MUR 3</th>`
      + `<th style="padding: 10px 14px; border: 1px solid ${t.accentColor}; font-size: 11px; text-transform: uppercase; font-weight: bold; text-align: center;">MUR 4</th>`
      + `<th style="padding: 10px 14px; border: 1px solid ${t.accentColor}; font-size: 11px; text-transform: uppercase; font-weight: bold; text-align: center;">JADEED</th>`
      + `<th style="padding: 10px 14px; border: 1px solid ${t.accentColor}; font-size: 11px; text-transform: uppercase; font-weight: bold; text-align: center;">JUZHALI</th>`
      + `<th style="padding: 10px 14px; border: 1px solid ${t.accentColor}; font-size: 11px; text-transform: uppercase; font-weight: bold; text-align: center; width: 90px;">TOTAL</th>`
      + '</tr>'
    : `<tr style="background: ${t.primaryColor}; color: #ffffff;">`
      + `<th style="padding: 10px 14px; border: 1px solid ${t.accentColor}; font-size: 11px; text-transform: uppercase; font-weight: bold; text-align: left; width: 120px;">DAYS</th>`
      + `<th style="padding: 10px 14px; border: 1px solid ${t.accentColor}; font-size: 11px; text-transform: uppercase; font-weight: bold; text-align: center;">MURAJAH</th>`
      + `<th style="padding: 10px 14px; border: 1px solid ${t.accentColor}; font-size: 11px; text-transform: uppercase; font-weight: bold; text-align: center;">JADEED</th>`
      + `<th style="padding: 10px 14px; border: 1px solid ${t.accentColor}; font-size: 11px; text-transform: uppercase; font-weight: bold; text-align: center;">JUZHALI</th>`
      + `<th style="padding: 10px 14px; border: 1px solid ${t.accentColor}; font-size: 11px; text-transform: uppercase; font-weight: bold; text-align: center; width: 90px;">TOTAL</th>`
      + '</tr>';

  // Load fonts first, with timeout
  try {
    await Promise.race([
      document.fonts.ready,
      new Promise(resolve => setTimeout(resolve, 5000)),
    ]);
    const kanzFamily = ['Kanz al Marjaan', 'Al-Kanz'];
    for (const family of kanzFamily) {
      if (!document.fonts.check('1em "' + family + '"', 'abcdefghijklmnopqrstuvwxyz0123456789')) {
        const fontSrc = family === 'Kanz al Marjaan'
          ? "url(/Kanz%20al%20Marjaan/kanz-al-marjaan-webfont.woff2) format('woff2'),url(/Kanz%20al%20Marjaan/kanz-al-marjaan-webfont.woff) format('woff'),url(/Kanz%20al%20Marjaan/kanz-al-marjaan-webfont.ttf) format('truetype')"
          : "url(/fonts/al-kanz.ttf) format('truetype')";
        const ff = new FontFace(family, fontSrc);
        await Promise.race([ff.load(), new Promise(resolve => setTimeout(resolve, 5000))]);
        document.fonts.add(ff);
      }
    }
    await Promise.race([
      document.fonts.ready,
      new Promise(resolve => setTimeout(resolve, 5000)),
    ]);
  } catch (e) {
    console.warn('Custom font loading for Jadwal PDF failed:', e);
  }

  const allCards = pdfDays.map((_, idx) => buildCardHtml(pdfDays[idx], idx));

  const margin = 10;
  const printableWidth = 210 - margin * 2;
  const printableHeight = 297 - margin * 2;
  const containerOuterWidth = containerWidth + 80;
  const pageLimit = containerOuterWidth * (printableHeight / printableWidth);
  const measureEl = document.createElement("div");
  measureEl.style.cssText = `position:fixed;left:0;top:0;z-index:-10000;width:${containerWidth}px;padding:40px;background:${t.backgroundColor};${bgCss}font-family:'Inter','Segoe UI',sans-serif;color:#2c1e11;box-sizing:content-box;`;
  document.body.appendChild(measureEl);

  let pageGroups = [];
  let currentGroup = [];
  let firstPage = true;
  for (const card of allCards) {
    const frameFn = firstPage ? pageFrameHtml : pageFrameNoHeaderHtml;
    if (style === 'calendar') {
      measureEl.innerHTML = frameFn(`<div style="display:flex;flex-wrap:wrap;gap:20px;margin-top:20px;">${[...currentGroup, card].join('')}</div>`);
    } else {
      const headersHtml = firstPage ? `<thead>${tableHeaders}</thead>` : '';
      measureEl.innerHTML = frameFn(`<table style="width:100%;border-collapse:collapse;margin-top:10px;border-radius:8px;overflow:hidden;">${headersHtml}<tbody>${[...currentGroup, card].join('')}</tbody></table>`);
    }
    if (measureEl.scrollHeight > pageLimit && currentGroup.length > 0) {
      pageGroups.push([...currentGroup]);
      currentGroup = [card];
      firstPage = false;
    } else {
      currentGroup.push(card);
    }
  }
  if (currentGroup.length > 0) pageGroups.push(currentGroup);
  document.body.removeChild(measureEl);

  // Render each page group as a separate html2canvas → PDF page
  const pdf = new jsPDF({ orientation: "p", unit: "mm", format: "a4" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();

  for (let pi = 0; pi < pageGroups.length; pi++) {
    const group = pageGroups[pi];
    const container = document.createElement("div");
    container.style.cssText = `position:fixed;left:0;top:0;z-index:-10000;width:${containerWidth}px;padding:40px;background:${t.backgroundColor};${bgCss}font-family:'Inter','Segoe UI',sans-serif;color:#2c1e11;box-sizing:content-box;`;
    const frameFn = pi === 0 ? pageFrameHtml : pageFrameNoHeaderHtml;
    if (style === 'calendar') {
      container.innerHTML = frameFn(`<div style="display:flex;flex-wrap:wrap;gap:20px;margin-top:20px;">${group.join('')}</div>`);
    } else {
      const showHeaders = pi === 0;
      container.innerHTML = frameFn(`<table style="width:100%;border-collapse:collapse;margin-top:10px;border-radius:8px;overflow:hidden;">${showHeaders ? `<thead>${tableHeaders}</thead>` : ''}<tbody>${group.join('')}</tbody></table>`);
    }
    document.body.appendChild(container);

    const isMobile = window.innerWidth < 768;
    const captureScale = isMobile ? 1.5 : 2;
    const retries = 2;
    let canvas = null;
    for (let attempt = 0; attempt <= retries; attempt++) {
      canvas = await html2canvas(container, {
        scale: captureScale,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        width: container.offsetWidth,
        onclone: async (clonedDoc) => {
          const style = clonedDoc.createElement('style');
          style.textContent = FONT_FACE_CSS;
          clonedDoc.head.appendChild(style);
          try {
            await Promise.race([
              clonedDoc.fonts ? clonedDoc.fonts.ready : Promise.resolve(),
              new Promise(resolve => setTimeout(resolve, 4000)),
            ]);
          } catch (e) { /* ignore */ }
        },
      });
      if (canvas && canvas.width > 10 && canvas.height > 10) {
        const testData = canvas.toDataURL("image/jpeg", 0.5);
        if (testData.length > 5000) break;
      }
      if (attempt < retries) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }

    const imgData = canvas.toDataURL("image/jpeg", 0.85);
    if (pi > 0) pdf.addPage();
    const imgProps = pdf.getImageProperties(imgData);
    const fitScale = Math.min(
      printableWidth / imgProps.width,
      printableHeight / imgProps.height
    );
    const imgW = imgProps.width * fitScale;
    const imgH = imgProps.height * fitScale;
    const imgX = (pageWidth - imgW) / 2;
    const imgY = margin;
    pdf.addImage(imgData, "JPEG", imgX, imgY, imgW, imgH, undefined, 'FAST');
    document.body.removeChild(container);
  }

  const pdfBlob = pdf.output('blob');
  const fileName = `${studentName.replace(/[^a-z0-9]/gi, '_')}_Jadwal.pdf`;
  const dlResult = await import("./downloadUtils").then(m => m.downloadFile(pdfBlob, fileName));
  if (dlResult?.type === "native" && onDownloadComplete) {
    onDownloadComplete({ filePath: dlResult.filePath, fileName });
  }
};

const JadwalTableStyle = ({ mode, scheduleData, onCellChange, readOnly, dayDates, customDays, onMiqaatClick }) => {
  const daysToRender = customDays || DAYS.map((day, idx) => ({ dayName: day, fatemiDate: dayDates?.[idx] || '' }));
  

  const defaultJadeedSurah = React.useMemo(() => {
    for (const dayObj of daysToRender) {
      const day = dayObj.dayName;
      const idx = daysToRender.indexOf(dayObj);
      const dataKey = customDays && idx >= 6 ? `${day}_${idx}` : day;
      const row = scheduleData[dataKey] || scheduleData[day] || {};
      if (row && row.jadeed) {
        return row.jadeed.split(':')[0];
      }
    }
    return '';
  }, [scheduleData, daysToRender, customDays]);

  return (
    <div className="jadwal-table-wrapper">
      <table className="jadwal-table">
        <thead>
          {mode === 'juz-wise' ? (
            <>
              <tr>
                <th rowSpan="2">Days</th>
                <th colSpan="4" style={{ textAlign: 'center', borderBottom: 'none' }}>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', justifyContent: 'center' }}>
                    <BookOpen size={14} /> <span>Murajah</span>
                  </div>
                </th>
                <th rowSpan="2">
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', justifyContent: 'center', flexDirection: 'column' }}>
                    <Sparkles size={14} /> <span>Jadeed</span>
                  </div>
                </th>
                <th rowSpan="2">
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', justifyContent: 'center', flexDirection: 'column' }}>
                    <Repeat size={14} /> <span>Juzhali</span>
                  </div>
                </th>
                <th rowSpan="2">
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', justifyContent: 'center', flexDirection: 'column' }}>
                    <Calculator size={14} /> <span>Total</span>
                  </div>
                </th>
              </tr>
              <tr>
                <th>1</th>
                <th>2</th>
                <th>3</th>
                <th>4</th>
              </tr>
            </>
          ) : (
            <tr>
              <th>Days</th>
              <th>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', justifyContent: 'center' }}>
                  <BookOpen size={14} /> <span>Murajah</span>
                </div>
              </th>
              <th>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', justifyContent: 'center' }}>
                  <Sparkles size={14} /> <span>Jadeed</span>
                </div>
              </th>
              <th>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', justifyContent: 'center' }}>
                  <Repeat size={14} /> <span>Juzhali</span>
                </div>
              </th>
              <th>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', justifyContent: 'center' }}>
                  <Calculator size={14} /> <span>Total</span>
                </div>
              </th>
            </tr>
          )}
        </thead>
        <tbody>
          {daysToRender.map((dayObj, idx) => {
            const day = dayObj.dayName;
            const dataKey = customDays && idx >= 6 ? `${day}_${idx}` : day;
            const row = scheduleData[dataKey] || scheduleData[day] || {};
            const todayIso = new Date().toISOString().split('T')[0];
            const isToday = customDays
              ? dayObj?.date === todayIso
              : (dayDates && dayDates[idx] && dayDates[idx] === todayIso) || DAYS[new Date().getDay()] === day;
            const gregorianDateStr = dayObj?.date
              ? new Date(dayObj.date + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
              : (dayDates && dayDates[idx] ? dayDates[idx] : '');
            return (
            <tr key={`${day}-${idx}`} className={isToday ? 'jadwal-today-row' : ''}>
              <td className="day-cell">
                <div className="day-cell-content">
                  <span className="day-cell-name">{day}</span>
                  {gregorianDateStr && (
                    <span className="day-gregorian-badge">{gregorianDateStr}</span>
                  )}
                  {isToday && (
                    <span className="jadwal-today-pill">Today</span>
                  )}
                   {dayObj.miqaats && dayObj.miqaats.length > 0 && (
                     <span className="miqaat-badge" data-tooltip={dayObj.miqaatSummary?.summary || dayObj.miqaats.map(e => e.name).join(', ')}
                       onClick={(e) => { e.stopPropagation(); onMiqaatClick && onMiqaatClick(dayObj); }}>
                       <Sparkles size={10} className="miqaat-icon-pulse" />
                       <span className="miqaat-text">Miqaat</span>
                     </span>
                   )}
                 </div>
                 {dayObj.fatemiDate ? <div className="day-fatemi-date">{dayObj.fatemiDate}</div> : null}
               </td>
               {mode === 'juz-wise' ? (
                <>
                  {['juz1', 'juz2', 'juz3', 'juz4'].map(juz => {
                    const label = juz.charAt(0).toUpperCase() + juz.slice(1).replace(/\d/, ' $&');
                    const juzVal = row[juz] || '';
                    return (
                      <td key={juz} data-label={label}>
                        {readOnly ? (
                          <span style={{ fontFamily: "'Al-Kanz', 'Kanz al Marjaan', serif", direction: 'rtl', fontSize: '14px' }}>{toArabicNum(juzVal) || '-'}</span>
                        ) : (
                          <JuzSelect
                            value={juzVal}
                            onChange={(val) => onCellChange(day, juz, val, idx)}
                          />
                        )}
                      </td>
                    );
                  })}
                    <td data-label="Jadeed">
                    {readOnly ? (
                      <span style={{ fontFamily: "'Al-Kanz', 'Kanz al Marjaan', serif", direction: 'rtl', fontSize: '14px' }}>{formatJadeed(row.jadeed)}</span>
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'nowrap' }}>
                        {row.jadeed === NO_VALUE ? (
                          <span style={{ fontFamily: "'Inter', sans-serif", fontSize: '12px', fontWeight: 700, color: '#c62828', padding: '4px 8px', background: '#ffebee', borderRadius: '4px', border: '1px solid #ef9a9a' }}>NO</span>
                        ) : (
                          <JadeedPicker
                            value={row.jadeed || ''}
                            onChange={(val) => onCellChange(day, 'jadeed', val, idx)}
                            defaultSurah={defaultJadeedSurah}
                          />
                        )}
                        <NoToggleButton value={row.jadeed || ''} onChange={(val) => onCellChange(day, 'jadeed', val, idx)} label="Jadeed" />
                      </div>
                    )}
                  </td>
                  <td data-label="Juzhali">
                    {readOnly ? (
                      <span style={{ fontFamily: "'Al-Kanz', 'Kanz al Marjaan', serif", direction: 'rtl', fontSize: '14px' }}>{formatJuzhali(row.juzhali)}</span>
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'nowrap' }}>
                        {row.juzhali === NO_VALUE ? (
                          <span style={{ fontFamily: "'Inter', sans-serif", fontSize: '12px', fontWeight: 700, color: '#c62828', padding: '4px 8px', background: '#ffebee', borderRadius: '4px', border: '1px solid #ef9a9a' }}>NO</span>
                        ) : (
                          <JuzhaliPicker
                            value={row.juzhali || ''}
                            onChange={(val) => onCellChange(day, 'juzhali', val, idx)}
                            jadeedValue={row.jadeed || ''}
                            mode={mode}
                          />
                        )}
                        <NoToggleButton value={row.juzhali || ''} onChange={(val) => onCellChange(day, 'juzhali', val, idx)} label="Juzhali" />
                      </div>
                    )}
                  </td>
                </>
              ) : (
                <>
                  <td data-label="Murajah">
                    {readOnly ? (
                      <span style={{ fontFamily: "'Al-Kanz', 'Kanz al Marjaan', serif", direction: 'rtl', fontSize: '14px' }}>{formatMurajah(row.murajah)}</span>
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'nowrap' }}>
                        {row.murajah === NO_VALUE ? (
                          <span style={{ fontFamily: "'Inter', sans-serif", fontSize: '12px', fontWeight: 700, color: '#c62828', padding: '4px 8px', background: '#ffebee', borderRadius: '4px', border: '1px solid #ef9a9a' }}>NO</span>
                        ) : (
                          <SurahRangePicker
                            value={row.murajah || ''}
                            onChange={(val) => onCellChange(day, 'murajah', val, idx)}
                          />
                        )}
                        <NoToggleButton value={row.murajah || ''} onChange={(val) => onCellChange(day, 'murajah', val, idx)} label="Murajah" />
                      </div>
                    )}
                  </td>
                  <td data-label="Jadeed">
                    {readOnly ? (
                      <span style={{ fontFamily: "'Al-Kanz', 'Kanz al Marjaan', serif", direction: 'rtl', fontSize: '14px' }}>{formatJadeed(row.jadeed)}</span>
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'nowrap' }}>
                        {row.jadeed === NO_VALUE ? (
                          <span style={{ fontFamily: "'Inter', sans-serif", fontSize: '12px', fontWeight: 700, color: '#c62828', padding: '4px 8px', background: '#ffebee', borderRadius: '4px', border: '1px solid #ef9a9a' }}>NO</span>
                        ) : (
                          <JadeedPicker
                            value={row.jadeed || ''}
                            onChange={(val) => onCellChange(day, 'jadeed', val, idx)}
                            defaultSurah={defaultJadeedSurah}
                          />
                        )}
                        <NoToggleButton value={row.jadeed || ''} onChange={(val) => onCellChange(day, 'jadeed', val, idx)} label="Jadeed" />
                      </div>
                    )}
                  </td>
                  <td data-label="Juzhali">
                    {readOnly ? (
                      <span style={{ fontFamily: "'Al-Kanz', 'Kanz al Marjaan', serif", direction: 'rtl', fontSize: '14px' }}>{formatJuzhali(row.juzhali)}</span>
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'nowrap' }}>
                        {row.juzhali === NO_VALUE ? (
                          <span style={{ fontFamily: "'Inter', sans-serif", fontSize: '12px', fontWeight: 700, color: '#c62828', padding: '4px 8px', background: '#ffebee', borderRadius: '4px', border: '1px solid #ef9a9a' }}>NO</span>
                        ) : (
                          <JuzhaliPicker
                            value={row.juzhali || ''}
                            onChange={(val) => onCellChange(day, 'juzhali', val, idx)}
                            jadeedValue={row.jadeed || ''}
                            mode={mode}
                          />
                        )}
                        <NoToggleButton value={row.juzhali || ''} onChange={(val) => onCellChange(day, 'juzhali', val, idx)} label="Juzhali" />
                      </div>
                    )}
                  </td>
                </>
              )}
              <td className="star-cell" data-label="Total">
                <span style={{ fontWeight: 700, color: '#d4af37', fontSize: '16px' }}>{calcTotalPages(row, mode)} Pages to do</span>
              </td>
            </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

const JadwalCalendarStyle = ({ mode, scheduleData, onCellChange, readOnly, compact, customDays, onRepeatPattern, onMiqaatClick, fatemiData }) => {
  const [currentWeekOffset, setCurrentWeekOffset] = useState(0);

  const getWeekDays = () => {
    const now = new Date();
    now.setDate(now.getDate() + currentWeekOffset * 7);
    const day = now.getDay();
    const mondayOffset = day === 0 ? -6 : 1 - day;
    return DAYS.map((_, idx) => {
      const d = new Date(now);
      d.setDate(now.getDate() + mondayOffset + idx);
      return d;
    });
  };

  const weekDays = getWeekDays();
  const fatemiDates = weekDays.map(d => getFatemiDateStr(d.toISOString().split('T')[0]));

  // Enriched day objects for week navigation so miqaat badges show
  const enrichedWeekDays = React.useMemo(() => {
    return DAYS.map((day, idx) => {
      const dateStr = weekDays[idx]?.toISOString().split('T')[0];
      if (!dateStr) return { dayName: day, miqaats: [], miqaatSummary: null };
      const apiData = fatemiData?.[dateStr];
      return {
        dayName: day,
        fatemiDate: fatemiDates[idx],
        date: dateStr,
        miqaats: apiData?.miqaats || [],
        miqaatSummary: (apiData?.miqaats && apiData.miqaats.length > 0) ? summarizeMiqaats(apiData.miqaats) : null,
      };
    });
  }, [DAYS, weekDays, fatemiDates, fatemiData]);

  const defaultJadeedSurah = React.useMemo(() => {
    const daysArr = customDays || weekDays.map((d, i) => ({ dayName: DAYS[i] }));
    for (const dayObj of daysArr) {
      const day = dayObj.dayName;
      const idx = daysArr.indexOf(dayObj);
      const dayKey = customDays && idx >= 6 ? `${day}_${idx}` : day;
      const row = scheduleData[dayKey] || scheduleData[day] || {};
      if (row && row.jadeed) {
        return row.jadeed.split(':')[0];
      }
    }
    return '';
  }, [scheduleData, customDays, weekDays]);

  const renderDayCell = (day, dateObj, customFatemi, idx, dayObj) => {
    const dayKey = customDays && idx >= 6 ? `${day}_${idx}` : day;
    const row = scheduleData[dayKey] || scheduleData[day] || {};
    const dateStr = customDays
      ? (dayObj?.date ? new Date(dayObj.date + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : (dateObj?.date || ''))
      : (dateObj instanceof Date ? dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : (dateObj?.date || ''));
    const todayIso = new Date().toISOString().split('T')[0];
    const isToday = customDays
      ? (dayObj?.date === todayIso || dateObj?.date === todayIso)
      : (dateObj instanceof Date ? dateObj.toDateString() === new Date().toDateString() : DAYS[new Date().getDay()] === day);
    const fatemi = customFatemi || (customDays ? '' : fatemiDates[DAYS.indexOf(day)]);

    return (
      <div key={`${day}-${idx}`} className={`jadwal-calendar-card ${isToday ? 'today' : ''}`}>
        <div className="jadwal-calendar-card-header">
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span className="jadwal-calendar-day-name">{day}</span>
            {isToday && <span className="jadwal-today-pill" style={{ fontSize: '10px', padding: '2px 7px' }}>Today</span>}
            {dayObj && dayObj.miqaats && dayObj.miqaats.length > 0 && (
              <span className="miqaat-badge miqaat-badge-inline" data-tooltip={dayObj.miqaatSummary?.summary || dayObj.miqaats.map(e => e.name).join(', ')}
                onClick={(e) => { e.stopPropagation(); onMiqaatClick && onMiqaatClick(dayObj); }}>
                <Sparkles size={9} className="miqaat-icon-pulse" />
                <span className="miqaat-text">Miqaat</span>
              </span>
            )}
          </div>
          {dateStr ? <span className="jadwal-calendar-date">{dateStr}</span> : null}
        </div>
        {fatemi ? (
          <div style={{ textAlign: 'center', fontSize: '0.7rem', fontFamily: "'Al-Kanz', 'Kanz al Marjaan', serif", color: 'var(--primary-gold)', padding: '2px 0 4px', lineHeight: 1.2, direction: 'rtl' }}>
            {fatemi}
          </div>
        ) : null}
        <div className="jadwal-calendar-card-body">
          {mode === 'juz-wise' ? (
            ['juz1', 'juz2', 'juz3', 'juz4'].map(juz => {
              const label = juz.charAt(0).toUpperCase() + juz.slice(1).replace(/\d/, ' $&');
              return (
                  <div className="jadwal-calendar-field" key={juz}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <BookOpen size={13} style={{ flexShrink: 0 }} /> <span>{label}</span>
                  </label>
                  {readOnly ? (
                    <span style={{ fontFamily: "'Al-Kanz', 'Kanz al Marjaan', serif", direction: 'rtl', fontSize: '14px' }}>{toArabicNum(row[juz]) || '-'}</span>
                  ) : (
                    <JuzSelect
                      value={row[juz] || ''}
                      onChange={(val) => onCellChange(day, juz, val, idx)}
                    />
                  )}
                </div>
              );
            })
          ) : (
            <div className="jadwal-calendar-field">
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', justifyContent: 'space-between', width: '100%' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <BookOpen size={13} style={{ flexShrink: 0 }} /> <span>Murajah</span>
                </span>
                {!readOnly && <NoToggleButton value={row.murajah || ''} onChange={(val) => onCellChange(day, 'murajah', val, idx)} label="Murajah" />}
              </label>
              {readOnly ? (
                <span style={{ fontFamily: "'Al-Kanz', 'Kanz al Marjaan', serif", direction: 'rtl', fontSize: '14px' }}>{formatMurajah(row.murajah)}</span>
              ) : (
                <div>
                  {row.murajah === NO_VALUE ? (
                    <span style={{ fontFamily: "'Inter', sans-serif", fontSize: '11px', fontWeight: 700, color: '#c62828', padding: '3px 6px', background: '#ffebee', borderRadius: '4px', border: '1px solid #ef9a9a' }}>NO</span>
                  ) : (
                    <SurahRangePicker
                      value={row.murajah || ''}
                      onChange={(val) => onCellChange(day, 'murajah', val, idx)}
                    />
                  )}
                </div>
              )}
            </div>
          )}
          <div className="jadwal-calendar-field">
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', justifyContent: 'space-between', width: '100%' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <Sparkles size={13} style={{ flexShrink: 0 }} /> <span>Jadeed</span>
              </span>
              {!readOnly && <NoToggleButton value={row.jadeed || ''} onChange={(val) => onCellChange(day, 'jadeed', val, idx)} label="Jadeed" />}
            </label>
            {readOnly ? (
              <span style={{ fontFamily: "'Al-Kanz', 'Kanz al Marjaan', serif", direction: 'rtl', fontSize: '14px' }}>{formatJadeed(row.jadeed)}</span>
            ) : (
              <div>
                {row.jadeed === NO_VALUE ? (
                  <span style={{ fontFamily: "'Inter', sans-serif", fontSize: '11px', fontWeight: 700, color: '#c62828', padding: '3px 6px', background: '#ffebee', borderRadius: '4px', border: '1px solid #ef9a9a' }}>NO</span>
                ) : (
                  <JadeedPicker
                    value={row.jadeed || ''}
                    onChange={(val) => onCellChange(day, 'jadeed', val, idx)}
                    defaultSurah={defaultJadeedSurah}
                  />
                )}
              </div>
            )}
          </div>
          <div className="jadwal-calendar-field">
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', justifyContent: 'space-between', width: '100%' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <Repeat size={13} style={{ flexShrink: 0 }} /> <span>Juzhali</span>
              </span>
              {!readOnly && <NoToggleButton value={row.juzhali || ''} onChange={(val) => onCellChange(day, 'juzhali', val, idx)} label="Juzhali" />}
            </label>
            {readOnly ? (
              <span style={{ fontFamily: "'Al-Kanz', 'Kanz al Marjaan', serif", direction: 'rtl', fontSize: '14px' }}>{formatJuzhali(row.juzhali)}</span>
            ) : (
              <div>
                {row.juzhali === NO_VALUE ? (
                  <span style={{ fontFamily: "'Inter', sans-serif", fontSize: '11px', fontWeight: 700, color: '#c62828', padding: '3px 6px', background: '#ffebee', borderRadius: '4px', border: '1px solid #ef9a9a' }}>NO</span>
                ) : (
                  <JuzhaliPicker
                    value={row.juzhali || ''}
                    onChange={(val) => onCellChange(day, 'juzhali', val, idx)}
                    jadeedValue={row.jadeed || ''}
                    mode={mode}
                  />
                )}
              </div>
            )}
          </div>
          <div className="jadwal-calendar-field">
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <Calculator size={13} style={{ flexShrink: 0 }} /> <span>Total</span>
            </label>
            <span style={{ fontWeight: 700, color: '#d4af37', fontSize: '16px' }}>{calcTotalPages(row, mode)} Pages to do</span>
          </div>
          {customDays && !readOnly && idx % 6 === 0 && idx > 0 && (
            <div style={{ marginTop: '10px', textAlign: 'center' }}>
              <button
                onClick={() => onRepeatPattern(customDays, idx)}
                style={{
                  padding: '6px 14px', borderRadius: '8px', border: '1px solid #d4af37',
                  background: '#fdfaf4', color: '#5d4037', fontSize: '12px', fontWeight: 600,
                  cursor: 'pointer', fontFamily: 'Inter, sans-serif', whiteSpace: 'nowrap'
                }}
              >
                ↻ Repeat Pattern
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  if (customDays) {
    return (
      <div className="jadwal-calendar-container">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', marginBottom: '12px', fontSize: '0.85rem', color: 'var(--soft-brown)' }}>
          <Calendar size={16} />
          <span>Showing <strong>{customDays.length}</strong> day{customDays.length !== 1 ? 's' : ''} — {customDays[0]?.date} to {customDays[customDays.length - 1]?.date}</span>
        </div>
        <div className="jadwal-calendar-grid">
          {customDays.map((d, idx) => renderDayCell(d.dayName, d, d.fatemiDate, idx, d))}
        </div>
      </div>
    );
  }

  return (
    <div className="jadwal-calendar-container">
      <div className="jadwal-calendar-nav">
        <button className="jadwal-calendar-nav-btn" onClick={() => setCurrentWeekOffset(prev => prev - 1)}>
          <ChevronLeft size={18} /> Previous Week
        </button>
        <span className="jadwal-calendar-week-label">
          {weekDays[0]?.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} - {weekDays[6]?.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
        </span>
        <button className="jadwal-calendar-nav-btn" onClick={() => setCurrentWeekOffset(prev => prev + 1)}>
          Next Week <ChevronRight size={18} />
        </button>
      </div>
      <div className="jadwal-calendar-grid">
        {enrichedWeekDays.map((dayObj, idx) => renderDayCell(dayObj.dayName, weekDays[idx], null, idx, dayObj))}
      </div>
    </div>
  );
};

const JadwalSingleDayCardStyle = ({ mode, scheduleData, onCellChange, readOnly, dayDates, customDays, onRepeatPattern, onMiqaatClick }) => {
  const daysList = customDays || DAYS.map((day, idx) => ({ dayName: day, date: '', fatemiDate: dayDates?.[idx] || '' }));
  const maxIdx = daysList.length - 1;
  const [currentDayIndex, setCurrentDayIndex] = useState(() => {
    if (customDays && Array.isArray(customDays)) {
      const todayIso = new Date().toISOString().split('T')[0];
      const matchIdx = customDays.findIndex(d => d.date === todayIso);
      if (matchIdx >= 0) return matchIdx;
      return 0;
    }
    const today = new Date().getDay();
    return today === 0 ? 6 : today - 1;
  });

  const dayObj = daysList[currentDayIndex];
  const day = dayObj?.dayName || '';
  const dayKey = customDays && currentDayIndex >= 6 ? `${day}_${currentDayIndex}` : day;
  const row = scheduleData[dayKey] || scheduleData[day] || {};
  const fatemiDate = dayObj?.fatemiDate || '';
  const { date } = dayObj;

  const goToDay = (offset) => {
    setCurrentDayIndex(prev => {
      const next = prev + offset;
      if (next < 0) return maxIdx;
      if (next > maxIdx) return 0;
      return next;
    });
  };

  const getNavDayName = (offset) => {
    const idx = ((currentDayIndex + offset) % (maxIdx + 1) + (maxIdx + 1)) % (maxIdx + 1);
    return daysList[idx]?.dayName || '';
  };

  return (
    <div className="jadwal-single-day-container">
      <div className="jadwal-single-day-nav">
        <button className="jadwal-calendar-nav-btn" onClick={() => goToDay(-1)}>
          <ChevronLeft size={18} /> {getNavDayName(-1)}
        </button>
        <div className="jadwal-single-day-title">
          <h3>
            {date ? `${day} - ${date}` : day}
            {dayObj && dayObj.miqaats && dayObj.miqaats.length > 0 && (
              <span className="miqaat-badge miqaat-badge-inline" data-tooltip={dayObj.miqaatSummary?.summary || dayObj.miqaats.map(e => e.name).join(', ')}
                onClick={(e) => { e.stopPropagation(); onMiqaatClick && onMiqaatClick(dayObj); }}>
                <Sparkles size={9} className="miqaat-icon-pulse" />
                <span className="miqaat-text">Miqaat</span>
              </span>
            )}
          </h3>
          {fatemiDate && <span style={{ fontSize: '0.75rem', fontFamily: "'Al-Kanz', 'Kanz al Marjaan', serif", color: 'var(--primary-gold)', direction: 'rtl', display: 'block', marginTop: '2px' }}>{fatemiDate}</span>}
          {customDays ? null : <span className="jadwal-single-day-subtitle">Current Day View</span>}
        </div>
        <button className="jadwal-calendar-nav-btn" onClick={() => goToDay(1)}>
          {getNavDayName(1)} <ChevronRight size={18} />
        </button>
      </div>
        <div className="jadwal-single-day-card">
        <div className="jadwal-single-day-card-body">
          {mode === 'juz-wise' ? (
            ['juz1', 'juz2', 'juz3', 'juz4'].map(juz => {
              const label = juz.charAt(0).toUpperCase() + juz.slice(1).replace(/\d/, ' $&');
              return (
                <div className="jadwal-calendar-field" key={juz}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <BookOpen size={13} style={{ flexShrink: 0 }} /> <span>{label}</span>
                  </label>
                  {readOnly ? (
                    <span style={{ fontFamily: "'Al-Kanz', 'Kanz al Marjaan', serif", direction: 'rtl', fontSize: '14px' }}>{toArabicNum(row[juz]) || '-'}</span>
                  ) : (
                    <JuzSelect
                      value={row[juz] || ''}
                      onChange={(val) => onCellChange(day, juz, val, currentDayIndex)}
                    />
                  )}
                </div>
              );
            })
          ) : (
            <div className="jadwal-calendar-field">
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', justifyContent: 'space-between', width: '100%' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <BookOpen size={13} style={{ flexShrink: 0 }} /> <span>Murajah</span>
                </span>
                {!readOnly && <NoToggleButton value={row.murajah || ''} onChange={(val) => onCellChange(day, 'murajah', val, currentDayIndex)} label="Murajah" />}
              </label>
              {readOnly ? (
                <span style={{ fontFamily: "'Al-Kanz', 'Kanz al Marjaan', serif", direction: 'rtl', fontSize: '14px' }}>{formatMurajah(row.murajah)}</span>
              ) : (
                <div>
                  {row.murajah === NO_VALUE ? (
                    <span style={{ fontFamily: "'Inter', sans-serif", fontSize: '11px', fontWeight: 700, color: '#c62828', padding: '3px 6px', background: '#ffebee', borderRadius: '4px', border: '1px solid #ef9a9a' }}>NO</span>
                  ) : (
                    <SurahRangePicker
                      value={row.murajah || ''}
                      onChange={(val) => onCellChange(day, 'murajah', val, currentDayIndex)}
                    />
                  )}
                </div>
              )}
            </div>
          )}
          <div className="jadwal-calendar-field">
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', justifyContent: 'space-between', width: '100%' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <Sparkles size={13} style={{ flexShrink: 0 }} /> <span>Jadeed</span>
              </span>
              {!readOnly && <NoToggleButton value={row.jadeed || ''} onChange={(val) => onCellChange(day, 'jadeed', val, currentDayIndex)} label="Jadeed" />}
            </label>
            {readOnly ? (
              <span style={{ fontFamily: "'Al-Kanz', 'Kanz al Marjaan', serif", direction: 'rtl', fontSize: '14px' }}>{formatJadeed(row.jadeed)}</span>
            ) : (
              <div>
                {row.jadeed === NO_VALUE ? (
                  <span style={{ fontFamily: "'Inter', sans-serif", fontSize: '11px', fontWeight: 700, color: '#c62828', padding: '3px 6px', background: '#ffebee', borderRadius: '4px', border: '1px solid #ef9a9a' }}>NO</span>
                ) : (
                  <JadeedPicker
                    value={row.jadeed || ''}
                    onChange={(val) => onCellChange(day, 'jadeed', val, currentDayIndex)}
                  />
                )}
              </div>
            )}
          </div>
          <div className="jadwal-calendar-field">
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', justifyContent: 'space-between', width: '100%' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <Repeat size={13} style={{ flexShrink: 0 }} /> <span>Juzhali</span>
              </span>
              {!readOnly && <NoToggleButton value={row.juzhali || ''} onChange={(val) => onCellChange(day, 'juzhali', val, currentDayIndex)} label="Juzhali" />}
            </label>
            {readOnly ? (
              <span style={{ fontFamily: "'Al-Kanz', 'Kanz al Marjaan', serif", direction: 'rtl', fontSize: '14px' }}>{formatJuzhali(row.juzhali)}</span>
            ) : (
              <div>
                {row.juzhali === NO_VALUE ? (
                  <span style={{ fontFamily: "'Inter', sans-serif", fontSize: '11px', fontWeight: 700, color: '#c62828', padding: '3px 6px', background: '#ffebee', borderRadius: '4px', border: '1px solid #ef9a9a' }}>NO</span>
                ) : (
                  <JuzhaliPicker
                    value={row.juzhali || ''}
                    onChange={(val) => onCellChange(day, 'juzhali', val, currentDayIndex)}
                    jadeedValue={row.jadeed || ''}
                    mode={mode}
                  />
                )}
              </div>
            )}
          </div>
          <div className="jadwal-calendar-field">
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <Calculator size={13} style={{ flexShrink: 0 }} /> <span>Total</span>
            </label>
            <span style={{ fontWeight: 700, color: '#d4af37', fontSize: '16px' }}>{calcTotalPages(row, mode)} Pages to do</span>
          </div>
        </div>
        {customDays && !readOnly && currentDayIndex % 6 === 0 && currentDayIndex > 0 && (
          <div style={{ marginTop: '14px', textAlign: 'center' }}>
            <button
              onClick={() => onRepeatPattern(customDays, currentDayIndex)}
              style={{
                padding: '6px 14px', borderRadius: '8px', border: '1px solid #d4af37',
                background: '#fdfaf4', color: '#5d4037', fontSize: '12px', fontWeight: 600,
                cursor: 'pointer', fontFamily: 'Inter, sans-serif', whiteSpace: 'nowrap'
              }}
            >
              ↻ Repeat Pattern
            </button>
          </div>
        )}
      </div>
    </div>
  );
};


const getJadwalThemeFromSettings = (settings = {}) => ({
  primaryColor: settings.jadwal_pdf_primary_color || '#5d4037',
  accentColor: settings.jadwal_pdf_accent_color || '#d4af37',
  backgroundColor: settings.jadwal_pdf_background_color || '#ffffff',
  backgroundUrl: settings.jadwal_pdf_background_url || '',
  backgroundOpacity: settings.jadwal_pdf_background_opacity != null ? settings.jadwal_pdf_background_opacity : 1,
  fontFamily: settings.jadwal_pdf_font_family || 'Inter',
  jadwalType: settings.jadwal_type || 'weekly',
  weekStart: settings.jadwal_week_start || '',
  weekEnd: settings.jadwal_week_end || '',
  pdfTitle: settings.jadwal_pdf_title || 'MAUZE TAHFEEZ ATFAL',
  pdfSubtitle: settings.jadwal_pdf_subtitle || 'Weekly Quran Jadwal (Timetable)',
  pdfAcademicPortal: settings.jadwal_pdf_academic_portal || 'ACADEMIC PORTAL',
  pdfHifzProgram: settings.jadwal_pdf_hifz_program || 'Hifz Program',
  pdfLogoUrl: settings.jadwal_pdf_logo_url || '',
});

const getFatemiDateStr = (dateStr) => {
  if (!dateStr) return '';
  try {
    const date = new Date(dateStr);
    const parts = new Intl.DateTimeFormat('en-u-ca-islamic-tbla-nu-latn', {
      day: 'numeric', month: 'numeric', year: 'numeric'
    }).formatToParts(date);
    let d = parseInt(parts.find(p => p.type === 'day').value);
    let m = parseInt(parts.find(p => p.type === 'month').value);
    let y = parseInt(parts.find(p => p.type === 'year').value);
    const arabicMonths = [
      "محرم الحرام", "صفر المظفر", "ربيع الأول", "ربيع الآخر",
      "جمادى الأولى", "جمادى الآخرة", "رجب الأصب", "شعبان الكريم",
      "رمضان المعظم", "شوال المكرم", "ذي القعدة الحرام", "ذي الحجة الحرام"
    ];
    d += 1;
    const monthLengths = [30, 29, 30, 29, 30, 29, 30, 29, 30, 29, 30, 29];
    const isLeapYear = (y * 11 + 14) % 30 < 11;
    const lastMonthLen = isLeapYear ? 30 : 29;
    const currentMonthLen = m === 12 ? lastMonthLen : monthLengths[m - 1];
    if (d > currentMonthLen) {
      d = 1;
      m += 1;
      if (m > 12) {
        m = 1;
        y += 1;
      }
    }
    return `${d} ${arabicMonths[m - 1] || ''} ${y}`;
  } catch { return ''; }
};

const getDayDate = (weekStart, dayIndex) => {
  if (!weekStart) return '';
  const d = new Date(weekStart);
  d.setDate(d.getDate() + dayIndex);
  return getFatemiDateStr(d.toISOString().split('T')[0]);
};

const getCurrentWeekRange = () => {
  const now = new Date();
  // Friday is day 5 in getDay() (0=Sunday, 5=Friday)
  // Find the most recent Friday (including today if it's Friday)
  const today = now.getDay();
  const daysSinceFri = (today + 2) % 7; // Friday=5, (5+2)%7=0
  const friday = new Date(now);
  friday.setDate(now.getDate() - daysSinceFri);
  // Week starts on Saturday after that Friday
  const weekStart = new Date(friday);
  weekStart.setDate(friday.getDate() + 1);
  // Week ends on Thursday (6 days after Saturday start)
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekStart.getDate() + 6);
  return { weekStart: weekStart.toISOString().split('T')[0], weekEnd: weekEnd.toISOString().split('T')[0] };
};

const getDaysFromRange = (startStr, endStr) => {
  if (!startStr || !endStr) return null;
  const start = new Date(startStr + 'T00:00:00Z');
  const end = new Date(endStr + 'T00:00:00Z');
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || start > end) return null;
  const DAY_NAMES = ['SUNDAY','MONDAY','TUESDAY','WEDNESDAY','THURSDAY','FRIDAY','SATURDAY'];
  const days = [];
  const current = new Date(start);    while (current <= end) {
      const dateStr = current.toISOString().split('T')[0];
      days.push({
        dayName: DAY_NAMES[current.getUTCDay()],
        date: dateStr,
        fatemiDate: getFatemiDateStr(dateStr)
      });
      current.setUTCDate(current.getUTCDate() + 1);
    }
    // Remove only the very last day if the range exceeds 19
    if (days.length > 19) {
      days.pop();
    }
    return days;
};

export const JadwalTeacherView = ({ students, onShowAction, onBroadcastNotification, initialStudentId, jadwalSettings, onDownloadComplete }) => {
  const settings = Array.isArray(jadwalSettings) ? jadwalSettings[0] : jadwalSettings;
  const [selectedStudentId, setSelectedStudentId] = useState(initialStudentId || '');
  const [scheduleData, setScheduleData] = useState({ ...DEFAULT_SCHEDULE, _mode: 'juz-wise' });
  const [mode, setMode] = useState('juz-wise');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const autoSaveTimerRef = useRef(null);
  const lastSavedSnapshotRef = useRef('');

  const displayStyle = settings?.jadwal_style || 'table';
  const [teacherDisplayStyle, setTeacherDisplayStyle] = useState(displayStyle);
  const teacherStyle = settings?.jadwal_teacher_style || 'default';
  const isCompact = teacherStyle === 'compact';
  const theme = getJadwalThemeFromSettings(settings);
  const [miqaatPopup, setMiqaatPopup] = useState(null);
  const weekRange = useMemo(() => theme.jadwalType === 'weekly' ? getCurrentWeekRange() : null, [theme.jadwalType]);
  const dayDates = weekRange ? DAYS.map((_, idx) => getDayDate(weekRange.weekStart, idx)) : (theme.weekStart ? DAYS.map((_, idx) => getDayDate(theme.weekStart, idx)) : []);
  const customDays = theme.jadwalType === 'miqaat' ? getDaysFromRange(theme.weekStart, theme.weekEnd)
    : theme.jadwalType === 'weekly' && weekRange ? getDaysFromRange(weekRange.weekStart, weekRange.weekEnd)
    : null;

  // Fatemi calendar & miqaat API
  const apiWeekStart = theme.jadwalType === 'miqaat' ? theme.weekStart : (weekRange?.weekStart || null);
  const apiWeekEnd = theme.jadwalType === 'miqaat' ? theme.weekEnd : (weekRange?.weekEnd || null);
  const { loading: fatemiLoading, fatemiData } = useFatemiCalendar(apiWeekStart, apiWeekEnd);
  // Compute enriched days directly from fatemiData using useMemo
  const enrichedDays = useMemo(() => {
    if (!customDays || !fatemiData || Object.keys(fatemiData).length === 0) {
      console.log('\u{1F50D} JadwalTeacherView: useMemo skipping (no data)');
      return null;
    }
    console.log('\u{1F50D} JadwalTeacherView: useMemo enriching', { daysCount: customDays.length });
    const enriched = customDays.map(day => {
      const apiData = fatemiData[day.date];
      if (apiData && apiData.hijri) {
        return {
          ...day,
          fatemiDate: apiData.hijri.date_arabic || day.fatemiDate,
          miqaats: apiData.miqaats || [],
          miqaatSummary: summarizeMiqaats(apiData.miqaats),
        };
      }
      return { ...day, miqaats: [], miqaatSummary: null };
    });
    const miqaatDays = enriched.filter(d => d.miqaats && d.miqaats.length > 0);
    console.log('\u{1F50D} JadwalTeacherView: useMemo done', enriched.length, 'days,', miqaatDays.length, 'with miqaats');
    return enriched;
  }, [customDays, fatemiData]);

  useEffect(() => {
    if (initialStudentId) {
      setSelectedStudentId(initialStudentId);
    }
  }, [initialStudentId]);

  useEffect(() => {
    if (selectedStudentId) {
      fetchJadwal();
    } else {
      setScheduleData(DEFAULT_SCHEDULE);
    }
  }, [selectedStudentId]);

  useEffect(() => {
    if (!selectedStudentId) return;
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);

    const currentSnapshot = JSON.stringify({ data: scheduleData, mode });
    if (currentSnapshot === lastSavedSnapshotRef.current) return;

    autoSaveTimerRef.current = setTimeout(async () => {
      if (!selectedStudentId) return;
      const { error } = await supabase
        .from('jadawal')
        .upsert({
          student_id: selectedStudentId,
          schedule_data: { ...scheduleData, _mode: mode },
          updated_at: new Date().toISOString()
        }, { onConflict: 'student_id' });

      if (error) {
        console.error('Auto-save failed:', error);
      } else {
        lastSavedSnapshotRef.current = JSON.stringify({ data: scheduleData, mode });
      }
    }, 1500);

    return () => {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    };
  }, [scheduleData, mode, selectedStudentId]);

  const fetchJadwal = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('jadawal')
      .select('schedule_data')
      .eq('student_id', selectedStudentId)
      .single();

    if (error && error.code !== 'PGRST116') {
      console.error(error);
      onShowAction('error', 'Failed to fetch Jadwal');
    } else if (data && data.schedule_data) {
      const savedMode = data.schedule_data._mode || 'juz-wise';
      setMode(savedMode);
      const loaded = { ...DEFAULT_SCHEDULE, ...data.schedule_data, _mode: savedMode };
      setScheduleData(loaded);
      lastSavedSnapshotRef.current = JSON.stringify({ data: loaded, mode: savedMode });
    } else {
      setScheduleData(DEFAULT_SCHEDULE);
      lastSavedSnapshotRef.current = JSON.stringify({ data: DEFAULT_SCHEDULE, mode: 'juz-wise' });
    }
    setLoading(false);
  };

  const handleNotifyParents = async () => {
    if (!selectedStudentId) return;
    setSaving(true);
    onShowAction('info', 'Sending notification to parents...');

    if (onBroadcastNotification) {
      try {
        let targetStudent = (students || []).find(s =>
          String(s.student_id) === String(selectedStudentId) ||
          (s.allIds && s.allIds.includes(String(selectedStudentId)))
        );
        let parentId = targetStudent?.parent_user_id || targetStudent?.parent_email;
        if (!parentId) {
          try {
            const isKibar = getSectionScope() === 'kibar' || (portalRole && String(portalRole).startsWith('kibar'));
            const { data: cp } = await supabase
              .from(isKibar ? 'kibar_child_profiles' : 'child_profiles')
              .select('parent_user_id, parent_email, student_id, name, full_name, mobile, phone, parent_phone')
              .eq('student_id', String(selectedStudentId))
              .maybeSingle();
            if (cp) {
              parentId = cp.parent_user_id || cp.parent_email;
              if (!targetStudent) targetStudent = cp;
            }
          } catch (_) {}
        }
        const effectiveRecipient = parentId || String(selectedStudentId);
        await onBroadcastNotification(
          "Jadwal Timetable Updated 📅",
          `The weekly Quran study schedule (Jadwal) for ${studentName} has been updated by the teacher. Tap to view.`,
          "parents",
          effectiveRecipient,
          "Jadwal",
          {
            redirectPage: "Jadwal",
            studentId: String(selectedStudentId),
            student_name: studentName,
            phone: targetStudent?.mobile || targetStudent?.phone || targetStudent?.parent_phone || "",
            its: targetStudent?.its || targetStudent?.its_id || targetStudent?.student_id || String(selectedStudentId),
            note: `The weekly Quran study schedule (Jadwal) for ${studentName} has been updated by the teacher.`
          }
        );
        onShowAction('success', 'Parents notified successfully');
      } catch (e) {
        console.warn("Jadwal notification failed:", e);
        onShowAction('error', 'Failed to send notification to parents');
      }
    }
    setSaving(false);
  };

  const handleCellChange = (day, field, value, idx) => {
    setScheduleData(prev => {
      const key = customDays && idx >= 6 ? `${day}_${idx}` : day;
      return {
        ...prev,
        [key]: {
          ...(prev[key] || {}),
          [field]: value
        }
      };
    });
  };

  const selectedStudentObj = (students || []).find(s => String(s.student_id) === String(selectedStudentId));
  const studentName = selectedStudentObj ? (selectedStudentObj.full_name || selectedStudentObj.name) : "Student";

  const handleRepeatPattern = (daysList, blockStartIdx) => {
    if (!daysList || daysList.length < 7) return;
    setScheduleData(prev => {
      const sourceData = {};
      for (let i = 0; i < 6; i++) {
        const sourceKey = typeof daysList[i] === 'string' ? daysList[i] : daysList[i].dayName;
        if (prev[sourceKey]) {
          sourceData[i] = { ...prev[sourceKey] };
        }
      }
      const updated = { ...prev };
      for (let i = 0; i < 6; i++) {
        const targetIdx = blockStartIdx + i;
        if (targetIdx >= daysList.length) break;
        const dayName = typeof daysList[targetIdx] === 'string' ? daysList[targetIdx] : daysList[targetIdx].dayName;
        const targetKey = `${dayName}_${targetIdx}`;
        if (sourceData[i]) {
          updated[targetKey] = { ...sourceData[i] };
        }
      }
      return updated;
    });
  };

  const handleMiqaatClick = (dayObj) => {
    setMiqaatPopup({
      events: dayObj.miqaats || [],
      dayName: dayObj.dayName,
      fatemiDate: dayObj.fatemiDate || '',
    });
  };

  const renderJadwalContent = () => {
    const days = enrichedDays || customDays;
    switch (teacherDisplayStyle) {
      case 'calendar':
        return (
          <JadwalCalendarStyle
            mode={mode}
            scheduleData={scheduleData}
            onCellChange={handleCellChange}
            compact={isCompact}
            dayDates={dayDates}
            customDays={days}
            onRepeatPattern={handleRepeatPattern}
            onMiqaatClick={handleMiqaatClick}
            fatemiData={fatemiData}
          />
        );
      case 'single_day_card':
        return (
          <JadwalSingleDayCardStyle
            mode={mode}
            scheduleData={scheduleData}
            onCellChange={handleCellChange}
            dayDates={dayDates}
            customDays={days}
            onRepeatPattern={handleRepeatPattern}
            onMiqaatClick={handleMiqaatClick}
          />
        );
      default:
        return (
          <JadwalTableStyle
            mode={mode}
            scheduleData={scheduleData}
            onCellChange={handleCellChange}
            dayDates={dayDates}
            customDays={days}
            onMiqaatClick={handleMiqaatClick}
          />
        );
    }
  };

  return (
    <div className="jadwal-container">
      <div className="jadwal-header">
        <h2>Teacher Jadwal Editor</h2>
        <div className="student-selector">
          <select
            className="premium-select"
            value={selectedStudentId || ""}
            onChange={(e) => setSelectedStudentId(e.target.value)}
          >
            <option value="">-- Select Student --</option>
            {(students || []).map(s => (
              <option key={s.student_id} value={s.student_id}>
                {s.full_name || s.name}
              </option>
            ))}
          </select>
          {selectedStudentId && (
            <div className="jadwal-actions-row">
              <button className="jadwal-save-btn" onClick={handleNotifyParents} disabled={saving}>
                {saving ? (
                  <>
                    <Loader2 className="animate-spin" size={16} />
                    <span>Notifying...</span>
                  </>
                ) : (
                  <>
                    <Save size={16} />
                    <span>Notify Parents</span>
                  </>
                )}
              </button>
              <button
                className="jadwal-download-btn"
onClick={() => handleDownloadPDF(studentName, scheduleData, mode, theme, teacherDisplayStyle, dayDates, onDownloadComplete)}
              >
                <Download size={16} /> Download PDF
              </button>
            </div>
          )}
        </div>
      </div>

      {loading ? (
        <div className="loading-spinner">Loading...</div>
      ) : selectedStudentId ? (
        <>
          {weekRange && (
            <div style={{
              background: 'linear-gradient(135deg, rgba(212,175,55,0.08), rgba(212,175,55,0.02))',
              border: '1px solid rgba(212,175,55,0.25)', borderRadius: '12px',
              padding: '12px 20px', marginBottom: '16px', textAlign: 'center',
              fontFamily: "'Al-Kanz', 'Kanz al Marjaan', serif", direction: 'rtl'
            }}>
              <span style={{ fontSize: '15px', color: '#8b6d31', fontWeight: 600 }}>
                من {getFatemiDateStr(weekRange.weekStart)} إلى {getFatemiDateStr(weekRange.weekEnd)}
              </span>
            </div>
          )}
          <div className="jadwal-mode-row">
            <label style={{ fontWeight: 700, color: '#3d2b1f', fontSize: '14px', fontFamily: "'Outfit', 'Plus Jakarta Sans', sans-serif" }}>Schedule Mode:</label>
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value)}
              className="premium-select"
              style={{ padding: '8px 16px', borderRadius: '12px', border: '1px solid rgba(197, 160, 89, 0.35)', background: '#fdfaf4', fontFamily: "'Outfit', 'Plus Jakarta Sans', sans-serif", fontSize: '13px', fontWeight: 600, color: '#3d2b1f', cursor: 'pointer', outline: 'none' }}
            >
              <option value="juz-wise">Juz Wise</option>
              <option value="surah-wise">Surah Wise</option>
            </select>
            {mode === 'surah-wise' && (
              <span style={{ fontSize: '12px', color: '#8a6515', fontStyle: 'italic', fontFamily: "'Outfit', sans-serif" }}>Free text: English or Arabic</span>
            )}
            <select
              value={teacherDisplayStyle}
              onChange={(e) => setTeacherDisplayStyle(e.target.value)}
              className="jadwal-style-select"
            >
              <option value="table">Table</option>
              <option value="calendar">Calendar</option>
              <option value="single_day_card">Single Day Card</option>
            </select>
          </div>
          {renderJadwalContent()}
        </>
      ) : (
        <div className="jadwal-empty">Please select a student from the dropdown to view and edit their Jadwal timetable.</div>
      )}

      {selectedStudentId && (
        <JadwalNotes
          role="teacher"
          studentId={selectedStudentId}
          studentName={studentName}
          showAction={onShowAction}
        />
      )}

      {miqaatPopup && (
        <MiqaatPopup
          events={miqaatPopup.events}
          dayName={miqaatPopup.dayName}
          fatemiDate={miqaatPopup.fatemiDate}
          onClose={() => setMiqaatPopup(null)}
        />
      )}
    </div>
  );
};

export const JadwalParentView = ({
  studentId,
  studentName: propStudentName,
  teacherName,
  teacherId,
  teacherProfiles,
  showAction,
  jadwalSettings: propJadwalSettings,
  onDownloadComplete,
}) => {
  const [liveSettings, setLiveSettings] = useState(() => {
    const s = Array.isArray(propJadwalSettings) ? propJadwalSettings[0] : propJadwalSettings;
    return s || null;
  });

  const [scheduleData, setScheduleData] = useState(DEFAULT_SCHEDULE);
  const [studentName, setStudentName] = useState(propStudentName || 'Student');
  const [mode, setMode] = useState('juz-wise');
  const [loading, setLoading] = useState(true);
  const [miqaatPopup, setMiqaatPopup] = useState(null);

  // Sync prop settings if updated
  useEffect(() => {
    const s = Array.isArray(propJadwalSettings) ? propJadwalSettings[0] : propJadwalSettings;
    if (s && Object.keys(s).length > 0) {
      setLiveSettings(s);
    }
  }, [propJadwalSettings]);

  // Fetch live settings directly from jadwal_settings table & subscribe to real-time changes
  useEffect(() => {
    const fetchLatestSettings = async () => {
      try {
        const { data, error } = await supabase
          .from('jadwal_settings')
          .select('*')
          .eq('id', 1)
          .maybeSingle();
        if (data && !error) {
          setLiveSettings(data);
        }
      } catch (e) {
        console.warn("Failed to fetch live jadwal_settings:", e);
      }
    };

    fetchLatestSettings();

    const channel = supabase
      .channel('jadwal-parent-settings-live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'jadwal_settings', filter: 'id=eq.1' },
        (payload) => {
          if (payload.new) {
            setLiveSettings(payload.new);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const settings = liveSettings || (Array.isArray(propJadwalSettings) ? propJadwalSettings[0] : propJadwalSettings) || {};
  const defaultDisplayStyle = settings?.jadwal_style || 'table';
  const [activeStyle, setActiveStyle] = useState(defaultDisplayStyle);

  // Keep activeStyle synced if admin setting changes
  useEffect(() => {
    if (settings?.jadwal_style) {
      setActiveStyle(settings.jadwal_style);
    }
  }, [settings?.jadwal_style]);

  const theme = getJadwalThemeFromSettings(settings);
  const weekRange = useMemo(() => theme.jadwalType === 'weekly' ? getCurrentWeekRange() : null, [theme.jadwalType]);
  const dayDates = weekRange ? DAYS.map((_, idx) => getDayDate(weekRange.weekStart, idx)) : (theme.weekStart ? DAYS.map((_, idx) => getDayDate(theme.weekStart, idx)) : []);
  
  // Exact days from miqaat date range or weekly range
  const customDays = useMemo(() => {
    if (theme.jadwalType === 'miqaat') {
      return getDaysFromRange(theme.weekStart, theme.weekEnd);
    }
    if (theme.jadwalType === 'weekly' && weekRange) {
      return getDaysFromRange(weekRange.weekStart, weekRange.weekEnd);
    }
    return null;
  }, [theme.jadwalType, theme.weekStart, theme.weekEnd, weekRange]);

  // Fatemi calendar & miqaat API
  const apiWeekStart = theme.jadwalType === 'miqaat' ? theme.weekStart : (weekRange?.weekStart || null);
  const apiWeekEnd = theme.jadwalType === 'miqaat' ? theme.weekEnd : (weekRange?.weekEnd || null);
  const { loading: fatemiLoading, fatemiData } = useFatemiCalendar(apiWeekStart, apiWeekEnd);

  // Compute enriched days directly from fatemiData using useMemo
  const enrichedDays = useMemo(() => {
    if (!customDays || !fatemiData || Object.keys(fatemiData).length === 0) {
      return null;
    }
    return customDays.map(day => {
      const apiData = fatemiData[day.date];
      if (apiData && apiData.hijri) {
        return {
          ...day,
          fatemiDate: apiData.hijri.date_arabic || day.fatemiDate,
          miqaats: apiData.miqaats || [],
          miqaatSummary: summarizeMiqaats(apiData.miqaats),
        };
      }
      return { ...day, miqaats: [], miqaatSummary: null };
    });
  }, [customDays, fatemiData]);

  const fetchJadwal = useCallback(async () => {
    if (!studentId) {
      setLoading(false);
      return;
    }
    setLoading(true);

    try {
      if (!propStudentName) {
        const { data: studentData } = await supabase
          .from('child_profiles')
          .select('full_name, student_id')
          .or(`student_id.eq.${studentId},id.eq.${studentId}`)
          .maybeSingle();

        if (studentData?.full_name) {
          setStudentName(studentData.full_name);
        }
      } else {
        setStudentName(propStudentName);
      }
    } catch (e) {
      console.warn("Failed to fetch student name:", e);
    }

    try {
      const { data, error } = await supabase
        .from('jadawal')
        .select('schedule_data')
        .eq('student_id', studentId)
        .maybeSingle();

      if (error && error.code !== 'PGRST116') {
        console.error("Failed to fetch Jadwal:", error);
      } else if (data && data.schedule_data) {
        const savedMode = data.schedule_data._mode || 'juz-wise';
        setMode(savedMode);
        setScheduleData({ ...DEFAULT_SCHEDULE, ...data.schedule_data, _mode: savedMode });
      } else {
        setScheduleData(DEFAULT_SCHEDULE);
      }
    } catch (err) {
      console.warn("fetchJadwal error:", err);
    } finally {
      setLoading(false);
    }
  }, [studentId, propStudentName]);

  useEffect(() => {
    fetchJadwal();
  }, [fetchJadwal]);

  // Realtime subscription on jadawal table so updates by the teacher reflect immediately
  useEffect(() => {
    if (!studentId) return;
    const channel = supabase
      .channel(`parent-jadwal-live-${studentId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'jadawal',
          filter: `student_id=eq.${studentId}`,
        },
        () => {
          fetchJadwal();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [studentId, fetchJadwal]);

  const handleMiqaatClick = (dayObj) => {
    setMiqaatPopup({
      events: dayObj.miqaats || [],
      dayName: dayObj.dayName,
      fatemiDate: dayObj.fatemiDate || '',
    });
  };

  // Compute banner range details
  const dateRangeDisplay = useMemo(() => {
    if (theme.jadwalType === 'miqaat' && theme.weekStart && theme.weekEnd) {
      const s = new Date(theme.weekStart + 'T00:00:00');
      const e = new Date(theme.weekEnd + 'T00:00:00');
      const startStr = s.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
      const endStr = e.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
      const daysCount = customDays ? customDays.length : Math.max(1, Math.round((e - s) / (1000 * 60 * 60 * 24)) + 1);
      return {
        isMiqaat: true,
        gregorian: `${startStr} – ${endStr}`,
        fatemi: `من ${getFatemiDateStr(theme.weekStart)} إلى ${getFatemiDateStr(theme.weekEnd)}`,
        daysCount,
      };
    }
    if (weekRange) {
      const s = new Date(weekRange.weekStart + 'T00:00:00');
      const e = new Date(weekRange.weekEnd + 'T00:00:00');
      const startStr = s.toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
      const endStr = e.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
      return {
        isMiqaat: false,
        gregorian: `${startStr} – ${endStr}`,
        fatemi: `من ${getFatemiDateStr(weekRange.weekStart)} إلى ${getFatemiDateStr(weekRange.weekEnd)}`,
        daysCount: 7,
      };
    }
    return null;
  }, [theme.jadwalType, theme.weekStart, theme.weekEnd, weekRange, customDays]);

  const renderJadwalContent = () => {
    const noop = () => {};
    const days = enrichedDays || customDays;
    switch (activeStyle) {
      case 'calendar':
        return (
          <JadwalCalendarStyle
            mode={mode}
            scheduleData={scheduleData}
            onCellChange={noop}
            readOnly
            dayDates={dayDates}
            customDays={days}
            onMiqaatClick={handleMiqaatClick}
            fatemiData={fatemiData}
          />
        );
      case 'single_day_card':
        return (
          <JadwalSingleDayCardStyle
            mode={mode}
            scheduleData={scheduleData}
            onCellChange={noop}
            readOnly
            dayDates={dayDates}
            customDays={days}
            onMiqaatClick={handleMiqaatClick}
          />
        );
      default:
        return (
          <JadwalTableStyle
            mode={mode}
            scheduleData={scheduleData}
            onCellChange={noop}
            readOnly
            dayDates={dayDates}
            customDays={days}
            onMiqaatClick={handleMiqaatClick}
          />
        );
    }
  };

  if (loading) {
    return (
      <div className="jadwal-container parent-view">
        <div className="jadwal-header">
          <div className="skeleton-el" style={{ height: '32px', width: '280px', borderRadius: '8px' }} />
          <div className="skeleton-el" style={{ height: '40px', width: '160px', borderRadius: '10px' }} />
        </div>
        <div className="skeleton-el" style={{ height: '90px', width: '100%', borderRadius: '14px', marginBottom: '16px' }} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px', padding: '16px 0' }}>
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="skeleton-el" style={{ height: '140px', borderRadius: '14px' }} />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="jadwal-container parent-view">
      <div className="jadwal-parent-hero">
        <div className="jadwal-header">
          <div>
            <div className="jadwal-title-badge-row">
              <h2>{theme.jadwalType === 'miqaat' ? "Miqaāt Jadwal Schedule" : "Weekly Quran Jadwal"}</h2>
              <span className={`jadwal-period-tag ${theme.jadwalType === 'miqaat' ? 'miqaat' : 'weekly'}`}>
                <Sparkles size={13} />
                {theme.jadwalType === 'miqaat' ? 'Miqaāt Period' : 'Weekly'}
              </span>
            </div>
            <p className="jadwal-parent-subtext">
              <span>Student: <strong>{studentName}</strong></span>
              {teacherName && <span> • Teacher: <strong>{teacherName}</strong></span>}
            </p>
          </div>

          <div className="jadwal-parent-top-actions">
            <button
              type="button"
              className="jadwal-save-btn download-btn"
              onClick={() => handleDownloadPDF(studentName, scheduleData, mode, theme, activeStyle, dayDates, onDownloadComplete)}
            >
              <Download size={16} />
              <span>Download PDF</span>
            </button>
          </div>
        </div>

        {dateRangeDisplay && (
          <div className={`jadwal-premium-banner ${dateRangeDisplay.isMiqaat ? 'is-miqaat' : 'is-weekly'}`}>
            <div className="jpb-content">
              <div className="jpb-badge-row">
                <span className="jpb-type-badge">
                  <Sparkles size={12} />
                  {dateRangeDisplay.isMiqaat ? 'Miqaāt Active Schedule' : 'Regular Weekly Cycle'}
                </span>
                <span className="jpb-count-badge">
                  <Calendar size={12} />
                  {dateRangeDisplay.daysCount} Days
                </span>
              </div>
              <div className="jpb-dates-main">
                <span className="jpb-gregorian">{dateRangeDisplay.gregorian}</span>
                <span className="jpb-fatemi">{dateRangeDisplay.fatemi}</span>
              </div>
            </div>
          </div>
        )}

        <div className="jadwal-parent-controls-bar">
          <div className="jadwal-style-switcher">
            <button
              type="button"
              className={`jadwal-style-pill ${activeStyle === 'table' ? 'active' : ''}`}
              onClick={() => setActiveStyle('table')}
            >
              <Layers3 size={15} />
              <span>Table View</span>
            </button>
            <button
              type="button"
              className={`jadwal-style-pill ${activeStyle === 'calendar' ? 'active' : ''}`}
              onClick={() => setActiveStyle('calendar')}
            >
              <Calendar size={15} />
              <span>Calendar Cards</span>
            </button>
            <button
              type="button"
              className={`jadwal-style-pill ${activeStyle === 'single_day_card' ? 'active' : ''}`}
              onClick={() => setActiveStyle('single_day_card')}
            >
              <BookOpen size={15} />
              <span>Day by Day</span>
            </button>
          </div>
        </div>
      </div>

      {renderJadwalContent()}

      {miqaatPopup && (
        <MiqaatPopup
          events={miqaatPopup.events}
          dayName={miqaatPopup.dayName}
          fatemiDate={miqaatPopup.fatemiDate}
          onClose={() => setMiqaatPopup(null)}
        />
      )}

      <JadwalNotes
        role="parent"
        studentId={studentId}
        studentName={studentName}
        teacherName={teacherName}
        teacherId={teacherId}
        teacherProfiles={teacherProfiles}
        showAction={showAction}
      />
    </div>
  );
};
