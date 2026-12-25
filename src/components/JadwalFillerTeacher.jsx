import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Bell, Download, Settings, Save, Loader2, Sparkles, Ban, RotateCcw, ChevronDown, Search, Check, Lock, AlertCircle } from 'lucide-react';
import { supabase } from '../supabaseClient';
import { useFatemiCalendar, summarizeMiqaats } from '../fatemiCalendarApi';
import { getAyahPage, JUZ_PAGE_MAP, getJuzFromPage } from '../quranPageMap';
import MiqaatPopup from '../MiqaatPopup';
import './JadwalFillerTeacher.css';

// Exact 114 Surahs & Hafs Juz/Page tables from Jadwal Filler (1).html
const SURAHS = [
  ['Al-Fatiha', 7], ['Al-Baqarah', 286], ['Aal-E-Imran', 200], ['An-Nisa', 176], ["Al-Ma'idah", 120],
  ["Al-An'am", 165], ["Al-A'raf", 206], ['Al-Anfal', 75], ['At-Tawbah', 129], ['Yunus', 109],
  ['Hud', 123], ['Yusuf', 111], ["Ar-Ra'd", 43], ['Ibrahim', 52], ['Al-Hijr', 99],
  ['An-Nahl', 128], ['Al-Isra', 111], ['Al-Kahf', 110], ['Maryam', 98], ['Ta-Ha', 135],
  ['Al-Anbiya', 112], ['Al-Hajj', 78], ['Al-Muminun', 118], ['An-Nur', 64], ['Al-Furqan', 77],
  ["Ash-Shu'ara", 227], ['An-Naml', 93], ['Al-Qasas', 88], ['Al-Ankabut', 69], ['Ar-Rum', 60],
  ['Luqman', 34], ['As-Sajdah', 30], ['Al-Ahzab', 73], ['Saba', 54], ['Fatir', 45],
  ['Ya-Sin', 83], ['As-Saffat', 182], ['Sad', 88], ['Az-Zumar', 75], ['Ghafir', 85],
  ['Fussilat', 54], ['Ash-Shura', 53], ['Az-Zukhruf', 89], ['Ad-Dukhan', 59], ['Al-Jathiyah', 37],
  ['Al-Ahqaf', 35], ['Muhammad', 38], ['Al-Fath', 29], ['Al-Hujurat', 18], ['Qaf', 45],
  ['Adh-Dhariyat', 60], ['At-Tur', 49], ['An-Najm', 62], ['Al-Qamar', 55], ['Ar-Rahman', 78],
  ["Al-Waqi'ah", 96], ['Al-Hadid', 29], ['Al-Mujadila', 22], ['Al-Hashr', 24], ['Al-Mumtahanah', 13],
  ['As-Saff', 14], ["Al-Jumu'ah", 11], ['Al-Munafiqun', 11], ['At-Taghabun', 18], ['At-Talaq', 12],
  ['At-Tahrim', 12], ['Al-Mulk', 30], ['Al-Qalam', 52], ['Al-Haqqah', 52], ["Al-Ma'arij", 44],
  ['Nuh', 28], ['Al-Jinn', 28], ['Al-Muzzammil', 20], ['Al-Muddaththir', 56], ['Al-Qiyamah', 40],
  ['Al-Insan', 31], ['Al-Mursalat', 50], ['An-Naba', 40], ["An-Nazi'at", 46], ['Abasa', 42],
  ['At-Takwir', 29], ['Al-Infitar', 19], ['Al-Mutaffifin', 36], ['Al-Inshiqaq', 25], ['Al-Buruj', 22],
  ['At-Tariq', 17], ["Al-A'la", 19], ['Al-Ghashiyah', 26], ['Al-Fajr', 30], ['Al-Balad', 20],
  ['Ash-Shams', 15], ['Al-Layl', 21], ['Ad-Duha', 11], ['Ash-Sharh', 8], ['At-Tin', 8],
  ['Al-Alaq', 19], ['Al-Qadr', 5], ['Al-Bayyinah', 8], ['Az-Zalzalah', 8], ['Al-Adiyat', 11],
  ["Al-Qari'ah", 11], ['At-Takathur', 8], ['Al-Asr', 3], ['Al-Humazah', 9], ['Al-Fil', 5],
  ['Quraish', 4], ["Al-Ma'un", 7], ['Al-Kawthar', 3], ['Al-Kafirun', 6], ['An-Nasr', 3],
  ['Al-Masad', 5], ['Al-Ikhlas', 4], ['Al-Falaq', 5], ['An-Nas', 6],
];

const JSTART = [
  [1, 1], [2, 142], [2, 253], [3, 93], [4, 24], [4, 148], [5, 82], [6, 111], [7, 88], [8, 41],
  [9, 93], [11, 6], [12, 53], [15, 1], [17, 1], [18, 75], [21, 1], [23, 1], [25, 21], [27, 56],
  [29, 46], [33, 31], [36, 28], [39, 32], [41, 47], [46, 1], [51, 31], [58, 1], [67, 1], [78, 1],
];
const PSTART = JUZ_PAGE_MAP;
const N_AYAT = SURAHS.map((s) => s[1]);
const CUM = [];
let TOTAL_AYAT = 0;
N_AYAT.forEach((n, i) => {
  CUM[i] = TOTAL_AYAT;
  TOTAL_AYAT += n;
});

const DAY_NAMES_UPPER = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
const SECTIONS = ['murajah', 'jadeed', 'juzhali'];
const LABEL = { murajah: 'Murajah', jadeed: 'Jadeed', juzhali: 'Juzhali', all: 'All sections' };
const LETTER = { murajah: 'M', jadeed: 'J', juzhali: 'Z', all: '★' };
const CYCLE = 6;
const LINES_PER_PAGE = 15;
const AYAT_PER_PAGE = 6236 / 604;
const AYAT_PER_LINE = 6236 / 9060;
const NO_VALUE = 'NO';

const fmt = (x) => Number((Number(x) || 0).toFixed(1)).toString();
const clone = (x) => JSON.parse(JSON.stringify(x));

const toLocalISO = (d) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const parseLocalDate = (isoStr) => {
  if (!isoStr || typeof isoStr !== 'string') return null;
  const parts = isoStr.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return null;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return Number.isNaN(d.getTime()) ? null : d;
};

const getCurrentWeekRange = () => {
  const now = new Date();
  const daysSinceSat = (now.getDay() + 1) % 7;
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysSinceSat);
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
  return { weekStart: toLocalISO(start), weekEnd: toLocalISO(end) };
};

const buildDaysFromRange = (startStr, endStr) => {
  const start = parseLocalDate(startStr);
  const end = parseLocalDate(endStr);
  if (!start || !end || start > end) return null;
  const days = [];
  const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  while (cursor <= end) {
    const dateStr = toLocalISO(cursor);
    days.push({
      dayName: DAY_NAMES_UPPER[cursor.getDay()],
      date: dateStr,
      dateObj: new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate()),
    });
    cursor.setDate(cursor.getDate() + 1);
  }
  if (days.length > 19) days.pop();
  return days;
};

const getFallbackFatemiDate = (dateStr) => {
  const dObj = parseLocalDate(dateStr);
  if (!dObj) return '';
  try {
    const parts = new Intl.DateTimeFormat('en-u-ca-islamic-tbla-nu-latn', {
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
    }).formatToParts(dObj);
    let d = parseInt(parts.find((p) => p.type === 'day')?.value || '0', 10);
    let m = parseInt(parts.find((p) => p.type === 'month')?.value || '0', 10);
    let y = parseInt(parts.find((p) => p.type === 'year')?.value || '0', 10);
    const arabicMonths = [
      'محرم الحرام', 'صفر المظفر', 'ربيع الأول', 'ربيع الآخر',
      'جمادى الأولى', 'جمادى الآخرة', 'رجب الأصب', 'شعبان الكريم',
      'رمضان المعظم', 'شوال المكرم', 'ذي القعدة الحرام', 'ذي الحجة الحرام',
    ];
    d += 1;
    const monthLengths = [30, 29, 30, 29, 30, 29, 30, 29, 30, 29, 30, 29];
    const isLeapYear = (y * 11 + 14) % 30 < 11;
    const curLen = m === 12 ? (isLeapYear ? 30 : 29) : monthLengths[m - 1];
    if (d > curLen) {
      d = 1;
      m += 1;
      if (m > 12) {
        m = 1;
        y += 1;
      }
    }
    return `${d} ${arabicMonths[m - 1] || ''} ${y}`;
  } catch {
    return '';
  }
};

// Pure Juz / Surah / Page math matching Jadwal Filler (1).html
function juzOfAyah(s, a) {
  let j = 1;
  for (let k = 1; k <= 30; k++) {
    const [js, ja] = JSTART[k - 1];
    if (js < s || (js === s && ja <= a)) j = k;
  }
  return j;
}
const juzOfPage = getJuzFromPage;
const pageStart = (j) => PSTART[j - 1];
const pageEnd = (j) => (j < 30 ? PSTART[j] - 1 : 604);
const juzPages = (j) => pageEnd(j) - pageStart(j) + 1;
const pageOfAyah = getAyahPage;
const firstS = (j) => JSTART[j - 1][0];
const lastS = (j) => {
  if (j >= 30) return 114;
  const [s, a] = JSTART[j];
  return a === 1 ? s - 1 : s;
};
const getNewNizamJuzhaliInfo = (jadeedSurahIdx) => {
  if (jadeedSurahIdx == null) return null;
  const sNum = jadeedSurahIdx + 1;
  const curJ = juzOfAyah(sNum, 1);
  // In New Nizam (working backwards 30 -> 26), when Jadeed starts at the last-numbered surah of Juz 26..29
  // (e.g. Juz 27 Al-Hadid), Juzhali shows ALL surahs of the previous memorized Juz (curJ + 1, e.g. Juz 28).
  const isPrevJuz = curJ >= 26 && curJ < 30 && sNum === lastS(curJ);
  const targetJ = isPrevJuz ? curJ + 1 : curJ;
  return {
    curJ,
    targetJ,
    isPrevJuz,
    from: isPrevJuz ? firstS(targetJ) - 1 : jadeedSurahIdx,
    till: lastS(targetJ) - 1,
    lo: firstS(targetJ) - 1,
    hi: lastS(targetJ) - 1,
  };
};
const rangeAyat = (a, b) => {
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  let n = 0;
  for (let k = lo; k <= hi; k++) n += N_AYAT[k];
  return n;
};
const surahJuzText = (idx) => {
  const f = juzOfAyah(idx + 1, 1);
  const l = juzOfAyah(idx + 1, N_AYAT[idx]);
  return f === l ? `Juz ${f}` : `Juz ${f}–${l}`;
};
const surahAvail = (idx, set) => {
  const f = juzOfAyah(idx + 1, 1);
  const l = juzOfAyah(idx + 1, N_AYAT[idx]);
  for (let j = f; j <= l; j++) if (set.has(j)) return true;
  return false;
};

const parseJuzNumber = (raw) => {
  if (raw === null || raw === undefined) return null;
  const m = String(raw).match(/(\d+)/);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  return Number.isFinite(n) && n >= 1 && n <= 30 ? n : null;
};

// Forgiving Surah matcher for legacy saved entries (handles spelling variations like Al-Fatihah vs Al-Fatiha, Ali 'Imran vs Aal-E-Imran)
const normSurah = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const SURAH_ALIAS = {
  alfatihah: 0, alfatiha: 0,
  aliimran: 2, aaleimran: 2, aalimran: 2,
  almujadilah: 57, almujadila: 57,
  almuminun: 22,
  alankabut: 28,
  abasa: 79,
  alaq: 95, alalaq: 95,
  quraysh: 105, quraish: 105,
  almasad: 110, allahab: 110,
  alasr: 102, aladiyat: 99,
  albayyinah: 97, azzalzalah: 98,
};
const findSurahIndexByName = (name) => {
  const clean = String(name || '').trim();
  if (!clean) return null;
  if (/^\d+$/.test(clean)) {
    const n = parseInt(clean, 10);
    return n >= 1 && n <= 114 ? n - 1 : null;
  }
  const key = normSurah(clean);
  if (SURAH_ALIAS[key] !== undefined) return SURAH_ALIAS[key];
  const exact = SURAHS.findIndex(([en]) => normSurah(en) === key);
  if (exact >= 0) return exact;
  return null;
};

const mkSec = () => ({
  murajah: { on: true, juzs: [], from: null, to: null },
  jadeed: { on: true, surah: null, to: null },
  juzhali: { on: true, pFrom: null, pTo: null, from: null, to: null },
});
const mkDay = () => ({ mode: null, showAll: false, sec: mkSec() });

// Safe legacy -> Jadwal Filler day hydration (zero loss of existing teacher data!)
const hydrateDayFromLegacy = (legacyRow, dayMeta, globalMode) => {
  const day = mkDay();
  if (dayMeta && typeof dayMeta === 'object') {
    day.mode = dayMeta.mode === 'juz' || dayMeta.mode === 'surah' ? dayMeta.mode : null;
    day.showAll = Boolean(dayMeta.showAll);
    if (dayMeta.on) {
      day.sec.murajah.on = dayMeta.on.murajah !== false;
      day.sec.jadeed.on = dayMeta.on.jadeed !== false;
      day.sec.juzhali.on = dayMeta.on.juzhali !== false;
    }
    if (Array.isArray(dayMeta.murajahJuzs)) {
      day.sec.murajah.juzs = [...new Set(dayMeta.murajahJuzs.map(Number).filter((n) => n >= 1 && n <= 30))].sort((a, b) => a - b);
    }
    if (dayMeta.murajahFrom != null) day.sec.murajah.from = Number(dayMeta.murajahFrom);
    if (dayMeta.murajahTo != null) day.sec.murajah.to = Number(dayMeta.murajahTo);
    if (dayMeta.jadeedSurah != null) day.sec.jadeed.surah = Number(dayMeta.jadeedSurah);
    if (dayMeta.jadeedTo != null) day.sec.jadeed.to = Number(dayMeta.jadeedTo);
    if (dayMeta.juzhaliPFrom != null) day.sec.juzhali.pFrom = Number(dayMeta.juzhaliPFrom);
    if (dayMeta.juzhaliPTo != null) day.sec.juzhali.pTo = Number(dayMeta.juzhaliPTo);
    if (dayMeta.juzhaliFrom != null) day.sec.juzhali.from = Number(dayMeta.juzhaliFrom);
    if (dayMeta.juzhaliTo != null) day.sec.juzhali.to = Number(dayMeta.juzhaliTo);
    return day;
  }

  const row = legacyRow && typeof legacyRow === 'object' ? legacyRow : {};
  const isSurahMode = globalMode === 'surah-wise';

  // Murajah / Juz 1..4
  if (isSurahMode) {
    const mRaw = String(row.murajah || '').trim();
    if (mRaw.toUpperCase() === NO_VALUE) {
      day.sec.murajah.on = false;
    } else if (mRaw) {
      const parts = mRaw.split(/\s+til\s+/i);
      const fIdx = findSurahIndexByName(parts[0]);
      const tIdx = parts[1] ? findSurahIndexByName(parts[1]) : fIdx;
      if (fIdx != null) day.sec.murajah.from = fIdx;
      if (tIdx != null) day.sec.murajah.to = tIdx;
    }
  } else {
    const rawJuz = ['juz1', 'juz2', 'juz3', 'juz4']
      .map((k) => String(row[k] || '').trim())
      .filter(Boolean);
    if (rawJuz.length > 0 && rawJuz.every((v) => v.toUpperCase() === NO_VALUE)) {
      day.sec.murajah.on = false;
    } else {
      const extracted = [];
      rawJuz.forEach((v) => {
        const nums = String(v).match(/\d+/g);
        if (nums) nums.forEach((ns) => {
          const n = parseInt(ns, 10);
          if (n >= 1 && n <= 30) extracted.push(n);
        });
      });
      day.sec.murajah.juzs = [...new Set(extracted)].sort((a, b) => a - b);
    }
  }

  // Jadeed (format: "surahNum:ayah" or "NO")
  const jdRaw = String(row.jadeed || '').trim();
  if (jdRaw.toUpperCase() === NO_VALUE) {
    day.sec.jadeed.on = false;
  } else if (jdRaw) {
    const parts = jdRaw.split(':');
    if (parts.length === 2) {
      const sIdx = findSurahIndexByName(parts[0]);
      const ayahMatch = String(parts[1]).match(/(\d+)\s*$/);
      if (sIdx != null) day.sec.jadeed.surah = sIdx;
      if (ayahMatch) day.sec.jadeed.to = parseInt(ayahMatch[1], 10);
    }
  }

  // Juzhali (format: "pageFrom:pageTo" OR "Surah til Surah" OR "NO")
  const jzRaw = String(row.juzhali || '').trim();
  if (jzRaw.toUpperCase() === NO_VALUE) {
    day.sec.juzhali.on = false;
  } else if (jzRaw) {
    if (/\s+til\s+/i.test(jzRaw)) {
      const parts = jzRaw.split(/\s+til\s+/i);
      const fIdx = findSurahIndexByName(parts[0]);
      const tIdx = parts[1] ? findSurahIndexByName(parts[1]) : fIdx;
      if (fIdx != null) day.sec.juzhali.from = fIdx;
      if (tIdx != null) day.sec.juzhali.to = tIdx;
    } else if (/^\d+\s*:\s*\d+$/.test(jzRaw)) {
      const [pf, pt] = jzRaw.split(':').map((s) => parseInt(s.trim(), 10));
      if (Number.isFinite(pf)) day.sec.juzhali.pFrom = pf;
      if (Number.isFinite(pt)) day.sec.juzhali.pTo = pt;
    } else if (/^\d+$/.test(jzRaw)) {
      const p = parseInt(jzRaw, 10);
      day.sec.juzhali.pFrom = p;
      day.sec.juzhali.pTo = p;
    }
  }

  return day;
};

// Serialize a single day back into exact legacy backend format (compatible with ParentJadwalCards, JadwalParentView, PDF, Tracking!)
const serializeDayToLegacy = (dayObj, effectiveMode, existingRow = {}, linkPageVal = null, linkSurahVal = null, linkTillVal = null) => {
  const row = {
    juz1: '',
    juz2: '',
    juz3: '',
    juz4: '',
    murajah: '',
    juzhali: '',
    jadeed: '',
    star: existingRow?.star || '',
  };

  // Murajah / Juz 1..4
  if (!dayObj.sec.murajah.on) {
    if (effectiveMode === 'juz') {
      row.juz1 = NO_VALUE;
    } else {
      row.murajah = NO_VALUE;
    }
  } else if (effectiveMode === 'juz') {
    const sorted = [...(dayObj.sec.murajah.juzs || [])].sort((a, b) => a - b);
    if (sorted.length <= 4) {
      sorted.forEach((j, idx) => {
        row[`juz${idx + 1}`] = String(j);
      });
    } else {
      row.juz1 = String(sorted[0]);
      row.juz2 = String(sorted[1]);
      row.juz3 = String(sorted[2]);
      row.juz4 = sorted.slice(3).join(', ');
    }
  } else if (dayObj.sec.murajah.from != null && dayObj.sec.murajah.to != null) {
    row.murajah = `${SURAHS[dayObj.sec.murajah.from][0]} til ${SURAHS[dayObj.sec.murajah.to][0]}`;
  }

  // Jadeed
  if (!dayObj.sec.jadeed.on) {
    row.jadeed = NO_VALUE;
  } else if (dayObj.sec.jadeed.surah != null && dayObj.sec.jadeed.to != null) {
    row.jadeed = `${dayObj.sec.jadeed.surah + 1}:${dayObj.sec.jadeed.to}`;
  } else if (existingRow?.jadeed && !existingRow.jadeed.includes(':')) {
    row.jadeed = existingRow.jadeed;
  }

  // Juzhali
  if (!dayObj.sec.juzhali.on) {
    row.juzhali = NO_VALUE;
  } else if (effectiveMode === 'juz') {
    const pf = dayObj.sec.juzhali.pFrom ?? linkPageVal;
    const pt = dayObj.sec.juzhali.pTo;
    if (pf != null && pt != null) {
      row.juzhali = `${pf}:${pt}`;
    } else if (pf != null) {
      row.juzhali = `${pf}:${pf}`;
    }
  } else {
    const f = dayObj.sec.juzhali.from ?? linkSurahVal;
    const t = dayObj.sec.juzhali.to ?? linkTillVal;
    if (f != null && t != null) {
      row.juzhali = `${SURAHS[f][0]} til ${SURAHS[t][0]}`;
    }
  }

  return row;
};

const serializeDayMeta = (dayObj) => ({
  mode: dayObj.mode,
  showAll: Boolean(dayObj.showAll),
  on: {
    murajah: Boolean(dayObj.sec.murajah.on),
    jadeed: Boolean(dayObj.sec.jadeed.on),
    juzhali: Boolean(dayObj.sec.juzhali.on),
  },
  murajahJuzs: [...(dayObj.sec.murajah.juzs || [])],
  murajahFrom: dayObj.sec.murajah.from,
  murajahTo: dayObj.sec.murajah.to,
  jadeedSurah: dayObj.sec.jadeed.surah,
  jadeedTo: dayObj.sec.jadeed.to,
  juzhaliPFrom: dayObj.sec.juzhali.pFrom,
  juzhaliPTo: dayObj.sec.juzhali.pTo,
  juzhaliFrom: dayObj.sec.juzhali.from,
  juzhaliTo: dayObj.sec.juzhali.to,
});

export default function JadwalFillerTeacher({
  students = [],
  onShowAction,
  onBroadcastNotification,
  initialStudentId = '',
  jadwalSettings: propJadwalSettings,
  isKibar = false,
  onDownloadComplete,
  onDownloadPdf,
}) {
  // Live Admin jadwal_settings (Weekly Sat–Fri OR Vacation Jadwal custom From–Till)
  const [liveSettings, setLiveSettings] = useState(() => {
    const s = Array.isArray(propJadwalSettings) ? propJadwalSettings[0] : propJadwalSettings;
    return s && Object.keys(s).length > 0 ? s : null;
  });

  useEffect(() => {
    const s = Array.isArray(propJadwalSettings) ? propJadwalSettings[0] : propJadwalSettings;
    if (s && Object.keys(s).length > 0) setLiveSettings(s);
  }, [propJadwalSettings]);

  const settingsTable = isKibar ? 'kibar_jadwal_settings' : 'jadwal_settings';

  useEffect(() => {
    let active = true;
    const fetchSettings = async () => {
      try {
        let res = await supabase.from(settingsTable).select('*').eq('id', 1).maybeSingle();
        if ((!res.data || res.error) && isKibar) {
          res = await supabase.from('jadwal_settings').select('*').eq('id', 1).maybeSingle();
        }
        if (active && res.data && !res.error) setLiveSettings(res.data);
      } catch (e) {
        console.warn('JadwalFiller settings fetch skipped:', e);
      }
    };
    fetchSettings();

    const channel = supabase
      .channel(`jf-settings-${settingsTable}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: settingsTable, filter: 'id=eq.1' }, (payload) => {
        if (!active) return;
        if (payload?.new && Object.keys(payload.new).length > 0) setLiveSettings(payload.new);
        else fetchSettings();
      })
      .subscribe();

    const onVisible = () => {
      if (document.visibilityState === 'visible') fetchSettings();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      supabase.removeChannel(channel);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [settingsTable, isKibar]);

  const settings = liveSettings || (Array.isArray(propJadwalSettings) ? propJadwalSettings[0] : propJadwalSettings) || {};
  const isVacationMode =
    settings.jadwal_type === 'miqaat' &&
    Boolean(settings.jadwal_week_start) &&
    Boolean(settings.jadwal_week_end);

  const rangeInfo = useMemo(() => {
    if (isVacationMode) {
      const built = buildDaysFromRange(settings.jadwal_week_start, settings.jadwal_week_end);
      if (built && built.length > 0) {
        return {
          isVacation: true,
          weekStart: built[0].date,
          weekEnd: built[built.length - 1].date,
          days: built,
        };
      }
    }
    const wk = getCurrentWeekRange();
    const built = buildDaysFromRange(wk.weekStart, wk.weekEnd) || [];
    return {
      isVacation: false,
      weekStart: wk.weekStart,
      weekEnd: wk.weekEnd,
      days: built,
    };
  }, [isVacationMode, settings.jadwal_week_start, settings.jadwal_week_end]);

  const { fatemiData } = useFatemiCalendar(rangeInfo.weekStart, rangeInfo.weekEnd);
  const count = rangeInfo.days.length;

  // Student selection
  const [selectedStudentId, setSelectedStudentId] = useState(
    () => initialStudentId || (students?.[0]?.student_id ? String(students[0].student_id) : '')
  );

  useEffect(() => {
    if (initialStudentId) {
      setSelectedStudentId(String(initialStudentId));
    } else if (!selectedStudentId && students?.length > 0) {
      setSelectedStudentId(String(students[0].student_id || students[0].id || ''));
    }
  }, [initialStudentId, students, selectedStudentId]);

  const selectedStudent = useMemo(
    () => (students || []).find((s) => String(s.student_id || s.id) === String(selectedStudentId)) || null,
    [students, selectedStudentId]
  );

  // Per-child filler config (current juz, old/new nizam, juz/surah mode, daily measure)
  const defaultJuzForStudent = useCallback((stu) => {
    return (
      parseJuzNumber(stu?.latestResult?.wusool_juz) ||
      parseJuzNumber(stu?.wusool_juz) ||
      parseJuzNumber(stu?.juz) ||
      30
    );
  }, []);

  const [childCfg, setChildCfg] = useState(() => ({
    juz: defaultJuzForStudent(selectedStudent),
    nizam: 'new',
    mode: 'juz',
    satar: 5,
    mmode: 'pages',
    pagesDay: 1,
    jadeedStartSurah: null,
    jadeedStartAyah: null,
  }));
  const [days, setDays] = useState(() => Array.from({ length: Math.max(1, count) }, mkDay));
  const [cur, setCur] = useState(0);
  const [clip, setClip] = useState(null);
  const [copySel, setCopySel] = useState([...SECTIONS]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notifying, setNotifying] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  // Sheets state
  const [sheet, setSheet] = useState(null); // null | 'pick' | 'settings' | 'custom' | 'copy' | 'repeat' | 'student'
  const [picking, setPicking] = useState(null); // { sec, f }
  const [searchQ, setSearchQ] = useState('');
  const [studentSearchQ, setStudentSearchQ] = useState('');
  const [draft, setDraft] = useState(null);
  const [customDraft, setCustomDraft] = useState(null);
  const [miqaatPopup, setMiqaatPopup] = useState(null);
  const [reqAlertDay, setReqAlertDay] = useState(null);
  const sectionRefs = useRef({ murajah: null, jadeed: null, juzhali: null });

  // Keep raw loaded DB JSON so we NEVER drop any unrelated existing key!
  const rawScheduleRef = useRef({});
  const studentMemCacheRef = useRef(new Map());
  const draftTimerRef = useRef(null);
  const activeSidRef = useRef(String(selectedStudentId || ''));
  const saveSeqRef = useRef(0);
  const editVersionRef = useRef(0);
  const autoSaveTimerRef = useRef(null);
  const toastTimerRef = useRef(null);
  const stripRef = useRef(null);
  const loadedForRef = useRef('');

  useEffect(() => {
    activeSidRef.current = String(selectedStudentId || '');
  }, [selectedStudentId]);

  // Prevent background page scrolling while any bottom sheet is open (fixes mobile scroll stuck issues)
  useEffect(() => {
    if (!sheet) return undefined;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [sheet]);

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(''), 1900);
  }, []);

  // Clamp current day index if Admin changes range length
  useEffect(() => {
    setCur((c) => Math.max(0, Math.min(Math.max(0, count - 1), c)));
  }, [count]);

  // Load selected child's saved `jadawal` + latest `weekly_results.wusool_juz` (100% data-safe hydration!)
  useEffect(() => {
    if (!selectedStudentId) {
      setLoading(false);
      return undefined;
    }
    let active = true;
    const sid = String(selectedStudentId);
    const loadKey = `${sid}_${rangeInfo.weekStart}_${rangeInfo.weekEnd}`;
    if (loadedForRef.current === loadKey) return undefined;

    // Instant 0ms warm switch from session memory cache while silently syncing from Oracle in background
    const memCached = studentMemCacheRef.current.get(loadKey);
    if (memCached) {
      rawScheduleRef.current = memCached.raw;
      setChildCfg(memCached.cfg);
      setDays(memCached.days);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setDirty(false);
    setCur(0);

    (async () => {
      try {
        const resultsTable = isKibar ? 'kibar_weekly_results' : 'weekly_results';
        const [jadwalRes, wusoolRes] = await Promise.all([
          supabase.from('jadawal').select('schedule_data').eq('student_id', sid).maybeSingle(),
          supabase
            .from(resultsTable)
            .select('wusool_juz, week_date')
            .eq('student_id', sid)
            .order('week_date', { ascending: false })
            .limit(5)
            .then((r) => r, () => ({ data: [] })),
        ]);

        if (!active) return;
        const draftKey = `jf_draft_v1_${sid}`;
        let localDraft = null;
        try {
          const rawDraft = window.localStorage.getItem(draftKey);
          if (rawDraft) localDraft = JSON.parse(rawDraft);
        } catch (_) {}

        // If Oracle read failed transiently, prefer local draft instead of wiping with empty data!
        if (jadwalRes?.error) {
          console.warn('JadwalFiller load error:', jadwalRes.error);
          if (!localDraft?.schedule_data) {
            onShowAction && onShowAction('error', 'Network error loading saved Jadwal — please retry');
            return;
          }
        }

        const serverSaved = jadwalRes?.data?.schedule_data && typeof jadwalRes.data.schedule_data === 'object'
          ? jadwalRes.data.schedule_data
          : {};
        const serverTs = Number(serverSaved?._updatedAt) || new Date(jadwalRes?.data?.updated_at || 0).getTime() || 0;
        const draftTs = Number(localDraft?.updatedAt || localDraft?.schedule_data?._updatedAt || 0) || 0;
        const useLocalDraft = Boolean(localDraft?.schedule_data && draftTs > serverTs);
        const saved = useLocalDraft ? localDraft.schedule_data : serverSaved;
        rawScheduleRef.current = clone(saved);

        // If local draft was newer (e.g. phone closed/lost signal mid-save), push it safely to Oracle right away
        if (useLocalDraft) {
          showToast('Restored unsaved changes — syncing…');
          supabase
            .from('jadawal')
            .upsert(
              {
                student_id: sid,
                schedule_data: saved,
                updated_at: new Date(draftTs || Date.now()).toISOString(),
              },
              { onConflict: 'student_id' }
            )
            .then(({ error }) => {
              if (!error) {
                try {
                  window.localStorage.removeItem(draftKey);
                } catch (_) {}
              }
            })
            .catch(() => {});
        } else if (localDraft && serverTs >= draftTs) {
          try {
            window.localStorage.removeItem(draftKey);
          } catch (_) {}
        }

        const latestWusool =
          (Array.isArray(wusoolRes?.data) && wusoolRes.data.find((r) => parseJuzNumber(r?.wusool_juz))?.wusool_juz) ||
          null;
        // Teacher-saved current Juz in _fillerMeta ALWAYS takes priority over weekly_results.wusool_juz!
        const resolvedJuz =
          parseJuzNumber(saved?._fillerMeta?.juz) ||
          parseJuzNumber(latestWusool) ||
          defaultJuzForStudent(selectedStudent);

        const legacyMode = saved._mode === 'surah-wise' ? 'surah' : 'juz';
        const meta = saved._fillerMeta || {};
        const rawSatar = Number(meta.satar);
        const nextCfg = {
          juz: resolvedJuz,
          nizam: meta.nizam === 'old' || meta.nizam === 'new' ? meta.nizam : 'new',
          mode: meta.mode === 'surah' || meta.mode === 'juz' ? meta.mode : legacyMode,
          satar: Number.isFinite(rawSatar) && rawSatar >= 1 && rawSatar <= 30 ? Math.round(rawSatar) : 5,
          mmode: ['pages', 'satar', 'both'].includes(meta.mmode) ? meta.mmode : 'pages',
          pagesDay: Math.min(5, Math.max(1, Number(meta.pagesDay) || 1)),
          jadeedStartSurah:
            meta.jadeedStartSurah != null && Number.isFinite(Number(meta.jadeedStartSurah))
              ? Number(meta.jadeedStartSurah)
              : null,
          jadeedStartAyah:
            meta.jadeedStartAyah != null && Number.isFinite(Number(meta.jadeedStartAyah))
              ? Math.max(0, Math.round(Number(meta.jadeedStartAyah)))
              : null,
        };
        setChildCfg(nextCfg);

        const dayMetaMap = saved._dayMeta && typeof saved._dayMeta === 'object' ? saved._dayMeta : {};
        const hydratedDays = rangeInfo.days.map((dInfo, idx) => {
          const dataKey = idx >= 6 ? `${dInfo.dayName}_${idx}` : dInfo.dayName;
          const legacyRow = saved[dataKey] || (idx < 7 ? saved[dInfo.dayName] : null) || {};
          const dayMeta = dayMetaMap[dataKey] || (idx < 7 ? dayMetaMap[dInfo.dayName] : null) || null;
          return hydrateDayFromLegacy(legacyRow, dayMeta, saved._mode || 'juz-wise');
        });
        setDays(hydratedDays);
        studentMemCacheRef.current.set(loadKey, {
          raw: clone(saved),
          cfg: nextCfg,
          days: hydratedDays,
          updatedAt: Number(saved?._updatedAt) || 0,
        });
        loadedForRef.current = loadKey;
      } catch (err) {
        console.warn('JadwalFiller load error:', err);
        onShowAction && onShowAction('error', 'Failed to load student Jadwal');
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [selectedStudentId, rangeInfo.weekStart, rangeInfo.weekEnd, rangeInfo.days, isKibar, selectedStudent, defaultJuzForStudent, onShowAction]);

  // Helper calculations (exact Jadwal Filler (1).html logic)
  const effMode = useCallback((i) => days[i]?.mode || childCfg.mode, [days, childCfg.mode]);

  // Resolve starting Jadeed cursor from "Current Jadeed done already" (works for New & Old Nizam, Juz & Surah mode!)
  const getInitialJadeedStart = useCallback((cfg) => {
    if (cfg?.jadeedStartSurah == null) return null;
    let s = Number(cfg.jadeedStartSurah) + 1;
    if (!Number.isFinite(s) || s < 1 || s > 114) return null;
    const doneAyah = Math.max(0, Math.round(Number(cfg.jadeedStartAyah) || 0));
    let a = doneAyah + 1;
    const isNewLast5 = cfg.nizam === 'new' && cfg.juz >= 26;
    let juzF = isNewLast5 ? cfg.juz : null;

    if (a > N_AYAT[s - 1]) {
      if (isNewLast5) {
        s -= 1;
        a = 1;
        if (s < firstS(juzF)) {
          juzF -= 1;
          if (juzF < 26) juzF = null;
          else s = lastS(juzF);
        }
      } else if (s < 114) {
        s += 1;
        a = 1;
      } else {
        a = N_AYAT[s - 1];
      }
    }
    return { juzF, s: Math.max(1, Math.min(114, s)), a: Math.max(1, a) };
  }, []);

  const initialJadeedStart = useMemo(() => getInitialJadeedStart(childCfg), [childCfg, getInitialJadeedStart]);

  const newProgress = useCallback(
    (i) => {
      const c = childCfg.juz;
      if (childCfg.nizam !== 'new' || c < 26) return null;
      const st = initialJadeedStart
        ? { juzF: initialJadeedStart.juzF, s: initialJadeedStart.s, a: initialJadeedStart.a, done: new Set() }
        : { juzF: c, s: lastS(c), a: 1, done: new Set() };
      for (let j = 0; j < i; j++) {
        const v = days[j]?.sec?.jadeed;
        if (!v || !v.on || v.surah == null || v.to == null || st.juzF == null) continue;
        const s = v.surah + 1;
        const t = v.to;
        if (s === st.s) {
          if (t < st.a) continue;
          st.a = t + 1;
        } else {
          st.s = s;
          st.a = t + 1;
        }
        for (;;) {
          if (st.a > N_AYAT[st.s - 1]) {
            st.s -= 1;
            st.a = 1;
          }
          if (st.s < firstS(st.juzF)) {
            st.done.add(st.juzF);
            st.juzF -= 1;
            if (st.juzF < 26) {
              st.juzF = null;
              break;
            }
            st.s = lastS(st.juzF);
            st.a = 1;
            continue;
          }
          break;
        }
      }
      return st;
    },
    [childCfg.juz, childCfg.nizam, days, initialJadeedStart]
  );

  const avJuzSet = useCallback(
    (i) => {
      const d = days[i];
      const set = new Set();
      const base = childCfg.nizam === 'old' ? 30 : 26;
      const c = childCfg.juz;
      const pr = newProgress(i);
      const newMode = childCfg.nizam === 'new' && c >= 26;
      if (newMode) {
        const F = pr ? pr.juzF ?? 25 : 25;
        for (let j = Math.max(26, F + 1); j <= 30; j++) set.add(j);
        // When student is on Juz 30 (F = 30), F + 1 leaves the set empty — include current juz (30) so Murajah shows Juz 30 surahs & chip!
        if (set.size === 0) set.add(Math.min(30, Math.max(26, c)));
      } else {
        for (let j = 1; j <= 30; j++) if (j <= c || j >= base) set.add(j);
      }
      if (d?.showAll) for (let j = 1; j <= 30; j++) set.add(j);
      return set;
    },
    [days, childCfg.nizam, childCfg.juz, newProgress]
  );

  const dailyLinesFor = useCallback(
    (i) => {
      const m = effMode(i);
      if (m === 'surah') return childCfg.satar ?? null;
      if (childCfg.mmode === 'pages') return (childCfg.pagesDay || 1) * LINES_PER_PAGE;
      if (childCfg.mmode === 'satar') return childCfg.satar ?? null;
      if (childCfg.mmode === 'both') return (childCfg.pagesDay || 1) * LINES_PER_PAGE + (childCfg.satar || 0);
      return null;
    },
    [effMode, childCfg]
  );

  const jadeedFrom = useCallback(
    (i) => {
      const v = days[i]?.sec?.jadeed;
      if (!v || v.surah == null) return 1;
      const pr = newProgress(i);
      if (pr) return pr.s === v.surah + 1 ? pr.a : 1;
      for (let j = i - 1; j >= 0; j--) {
        const p = days[j]?.sec?.jadeed;
        if (!p || !p.on || p.surah == null || p.to == null) continue;
        if (p.surah !== v.surah) return 1;
        if (p.to >= N_AYAT[v.surah]) return 1;
        return p.to + 1;
      }
      if (initialJadeedStart && initialJadeedStart.s === v.surah + 1) {
        return initialJadeedStart.a;
      }
      return 1;
    },
    [days, newProgress, initialJadeedStart]
  );

  const jadeedAyat = useCallback(
    (i) => {
      const v = days[i]?.sec?.jadeed;
      if (!v || !v.on || v.surah == null || v.to == null) return 0;
      return Math.max(0, Math.min(v.to, N_AYAT[v.surah]) - jadeedFrom(i) + 1);
    },
    [days, jadeedFrom]
  );

  // Exact Juzhali 10-page window matching previous Jadwal.jsx JuzhaliPicker (using exact 604-page Madani mushaf map)
  const juzhaliPageRange = useCallback(
    (i) => {
      const jd = days[i]?.sec?.jadeed;
      if (!jd || !jd.on || jd.surah == null || jd.to == null) return null;
      const jadeedPage = pageOfAyah(jd.surah + 1, jd.to);
      const juz = juzOfPage(jadeedPage);
      const isLastFiveJuz = juz >= 26;
      const start = isLastFiveJuz ? Math.min(604, jadeedPage + 1) : Math.max(1, jadeedPage - 10);
      const end = isLastFiveJuz ? Math.min(604, jadeedPage + 10) : Math.max(1, jadeedPage - 1);
      return {
        jadeedPage,
        juz,
        isLastFiveJuz,
        start,
        end,
        anchor: isLastFiveJuz ? start : end,
      };
    },
    [days]
  );

  const linkPage = useCallback(
    (i) => {
      const range = juzhaliPageRange(i);
      return range ? range.start : null;
    },
    [juzhaliPageRange]
  );

  const linkSurah = useCallback(
    (i) => {
      const v = days[i]?.sec?.jadeed;
      if (!v || !v.on || v.surah == null) return null;
      if (childCfg.nizam === 'new') {
        return getNewNizamJuzhaliInfo(v.surah)?.from ?? v.surah;
      }
      return v.surah + 1 < 114 ? v.surah + 1 : null;
    },
    [days, childCfg.nizam]
  );

  const linkTill = useCallback(
    (i) => {
      const v = days[i]?.sec?.jadeed;
      if (childCfg.nizam !== 'new' || !v || !v.on || v.surah == null) return null;
      return getNewNizamJuzhaliInfo(v.surah)?.till ?? lastS(juzOfAyah(v.surah + 1, 1)) - 1;
    },
    [days, childCfg.nizam]
  );

  const secPages = useCallback(
    (key, i) => {
      const v = days[i]?.sec?.[key];
      if (!v || !v.on) return 0;
      const m = effMode(i);
      if (key === 'murajah') {
        if (m === 'juz') return (v.juzs || []).reduce((a, j) => a + juzPages(j), 0);
        return v.from != null && v.to != null ? rangeAyat(v.from, v.to) / AYAT_PER_PAGE : 0;
      }
      if (key === 'jadeed') return jadeedAyat(i) / AYAT_PER_PAGE;
      if (m === 'juz') {
        const pf = v.pFrom ?? linkPage(i);
        const pt = v.pTo;
        return pf != null && pt != null && pt >= pf ? pt - pf + 1 : 0;
      }
      const f = v.from ?? linkSurah(i);
      const t = v.to ?? linkTill(i);
      return f != null && t != null ? rangeAyat(f, t) / AYAT_PER_PAGE : 0;
    },
    [days, effMode, jadeedAyat, linkPage, linkSurah, linkTill]
  );

  const isDoneSec = useCallback(
    (key, i) => {
      const v = days[i]?.sec?.[key];
      if (!v) return false;
      const m = effMode(i);
      if (!v.on) return true;
      if (key === 'murajah') {
        return m === 'juz'
          ? (v.juzs || []).length > 0
          : v.from != null && v.to != null;
      }
      if (key === 'jadeed') {
        return v.surah != null && v.to != null && v.to >= 1 && v.to <= N_AYAT[v.surah];
      }
      if (m === 'juz') {
        const pf = v.pFrom ?? linkPage(i);
        return pf != null && v.pTo != null && v.pTo >= pf;
      }
      const f = v.from ?? linkSurah(i);
      const t = v.to ?? linkTill(i);
      return f != null && t != null;
    },
    [days, effMode, jadeedFrom, linkPage, linkSurah, linkTill]
  );

  const countDone = useCallback((i) => SECTIONS.filter((k) => isDoneSec(k, i)).length, [isDoneSec]);

  // Build merged, 100%-backward-compatible payload for `jadawal.schedule_data`
  const buildSchedulePayload = useCallback(
    (overrideCfg = null, overrideDays = null) => {
      const cfg = overrideCfg || childCfg;
      const dayList = overrideDays || days;
      const base = clone(rawScheduleRef.current || {});
      const globalModeStr = cfg.mode === 'surah' ? 'surah-wise' : 'juz-wise';
      const nextDayMeta = { ...(base._dayMeta || {}) };

      rangeInfo.days.forEach((dInfo, idx) => {
        const dayObj = dayList[idx] || mkDay();
        const dataKey = idx >= 6 ? `${dInfo.dayName}_${idx}` : dInfo.dayName;
        const m = dayObj.mode || cfg.mode;
        const jd = dayObj.sec?.jadeed;
        const lp =
          jd && jd.on && jd.surah != null && jd.to != null
            ? (() => {
                const jp = pageOfAyah(jd.surah + 1, jd.to);
                return juzOfPage(jp) >= 26 ? Math.min(604, jp + 1) : Math.max(1, jp - 10);
              })()
            : null;
        const nzInfo = cfg.nizam === 'new' && jd && jd.on && jd.surah != null ? getNewNizamJuzhaliInfo(jd.surah) : null;
        const ls =
          jd && jd.on && jd.surah != null
            ? cfg.nizam === 'new'
              ? nzInfo?.from ?? jd.surah
              : jd.surah + 1 < 114
                ? jd.surah + 1
                : null
            : null;
        const lt = nzInfo ? nzInfo.till : null;
        base[dataKey] = serializeDayToLegacy(dayObj, m, base[dataKey] || {}, lp, ls, lt);
        nextDayMeta[dataKey] = serializeDayMeta(dayObj);
      });

      base._mode = globalModeStr;
      base._fillerMeta = { ...cfg };
      base._dayMeta = nextDayMeta;
      base._updatedAt = Date.now();
      return base;
    },
    [childCfg, rangeInfo.days, days]
  );

  // Save directly to Oracle PostgreSQL `jadawal` table (race-safe + local draft backup + 1x retry!)
  const persistToBackend = useCallback(
    async (silent = false, overrideSid = null, overridePayload = null) => {
      const targetSid = String(overrideSid || selectedStudentId || '');
      if (!targetSid) return false;
      const seq = ++saveSeqRef.current;
      const verAtStart = editVersionRef.current;
      const payload = overridePayload || buildSchedulePayload();
      const stampedTs = Number(payload._updatedAt) || Date.now();
      payload._updatedAt = stampedTs;
      const draftKey = `jf_draft_v1_${targetSid}`;

      // Immediately back up locally so zero edits are ever lost if app closes or network drops
      try {
        window.localStorage.setItem(draftKey, JSON.stringify({ updatedAt: stampedTs, schedule_data: payload }));
      } catch (_) {}

      if (!overrideSid) setSaving(true);
      try {
        let lastErr = null;
        for (let attempt = 0; attempt < 2; attempt++) {
          const { error } = await supabase.from('jadawal').upsert(
            {
              student_id: targetSid,
              schedule_data: payload,
              updated_at: new Date(stampedTs).toISOString(),
            },
            { onConflict: 'student_id' }
          );
          if (!error) {
            lastErr = null;
            break;
          }
          lastErr = error;
          if (attempt === 0) {
            await new Promise((r) => setTimeout(r, 400));
          }
        }
        if (lastErr) throw lastErr;

        // Server confirmed! Clear local draft if it wasn't superseded by a newer edit
        try {
          const curDraftRaw = window.localStorage.getItem(draftKey);
          const curDraft = curDraftRaw ? JSON.parse(curDraftRaw) : null;
          if (!curDraft || Number(curDraft.updatedAt || 0) <= stampedTs) {
            window.localStorage.removeItem(draftKey);
          }
        } catch (_) {}

        // Only update active editor state if still viewing this exact student & no newer save superseded it
        if (activeSidRef.current === targetSid) {
          if (seq === saveSeqRef.current) {
            rawScheduleRef.current = payload;
            if (editVersionRef.current === verAtStart) {
              setDirty(false);
            }
          }
        }
        // Keep session memory cache immediately fresh so switching away and back is 0ms & up-to-date
        const cKey = `${targetSid}_${rangeInfo.weekStart}_${rangeInfo.weekEnd}`;
        if (activeSidRef.current === targetSid && !overridePayload) {
          studentMemCacheRef.current.set(cKey, {
            raw: payload,
            cfg: childCfg,
            days,
            updatedAt: stampedTs,
          });
        } else {
          studentMemCacheRef.current.delete(cKey);
        }
        if (!silent) {
          showToast('Jadwal saved ✓');
          onShowAction && onShowAction('success', 'Jadwal saved successfully!');
        }
        return true;
      } catch (err) {
        console.error('JadwalFiller save failed:', err);
        if (!silent) {
          showToast('Offline — saved on device, retrying');
          onShowAction && onShowAction('error', 'Saved on device. Network error syncing to server: ' + (err?.message || 'Error'));
        }
        return false;
      } finally {
        if (!overrideSid && seq === saveSeqRef.current) {
          setSaving(false);
        }
      }
    },
    [selectedStudentId, buildSchedulePayload, showToast, onShowAction, rangeInfo.weekStart, rangeInfo.weekEnd, childCfg, days]
  );

  // Debounced local backup (180ms, off tap frame!) + debounced Oracle auto-save (500ms)
  useEffect(() => {
    if (!dirty || loading || !selectedStudentId) return undefined;
    const sid = String(selectedStudentId);
    if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    draftTimerRef.current = window.setTimeout(() => {
      try {
        const snap = buildSchedulePayload();
        window.localStorage.setItem(
          `jf_draft_v1_${sid}`,
          JSON.stringify({ updatedAt: snap._updatedAt, schedule_data: snap })
        );
      } catch (_) {}
    }, 180);
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = window.setTimeout(() => {
      persistToBackend(true);
    }, 500);
    return () => {
      if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    };
  }, [dirty, loading, selectedStudentId, days, childCfg, buildSchedulePayload, persistToBackend]);

  // Flush unsaved edits immediately when teacher leaves tab / closes app
  useEffect(() => {
    const flushNow = () => {
      if (!dirty || loading || !selectedStudentId) return;
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
      persistToBackend(true, String(selectedStudentId), buildSchedulePayload());
    };
    const onVis = () => {
      if (document.visibilityState === 'hidden') flushNow();
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', flushNow);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', flushNow);
    };
  }, [dirty, loading, selectedStudentId, buildSchedulePayload, persistToBackend]);

  // Scroll active day chip into center on next animation frame (zero tap jank)
  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      const el = stripRef.current?.querySelector('.jf-chip.on');
      if (el) {
        el.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [cur, count]);

  // Notify Parents
  const handleNotifyParents = async () => {
    if (!selectedStudentId) return;
    if (dirty) {
      await persistToBackend(true);
    }
    if (!onBroadcastNotification) return;
    setNotifying(true);
    try {
      let target = selectedStudent;
      let parentId = target?.parent_user_id || target?.parent_email;
      if (!parentId) {
        try {
          const { data: cp } = await supabase
            .from(isKibar ? 'kibar_child_profiles' : 'child_profiles')
            .select('parent_user_id, parent_email, student_id, name, full_name, mobile, phone, parent_phone')
            .eq('student_id', String(selectedStudentId))
            .maybeSingle();
          if (cp) {
            parentId = cp.parent_user_id || cp.parent_email;
            if (!target) target = cp;
          }
        } catch (_) {}
      }
      const sName = target?.full_name || target?.name || 'Student';
      await onBroadcastNotification(
        'Jadwal Timetable Updated 📅',
        `The Quran study schedule (Jadwal) for ${sName} has been updated by the teacher. Tap to view.`,
        'parents',
        parentId || String(selectedStudentId),
        'Home',
        {
          redirectPage: 'Home',
          studentId: String(selectedStudentId),
          student_name: sName,
          phone: target?.mobile || target?.phone || target?.parent_phone || '',
          its: target?.its || target?.its_id || target?.student_id || String(selectedStudentId),
          note: `The Quran study schedule (Jadwal) for ${sName} has been updated by the teacher.`,
        }
      );
      showToast('Parents notified ✓');
      onShowAction && onShowAction('success', 'Parents notified successfully');
    } catch (e) {
      console.warn('Notify failed:', e);
      onShowAction && onShowAction('error', 'Failed to notify parents');
    } finally {
      setNotifying(false);
    }
  };

  // Fast shallow-clone mutator (only touches the single edited day — zero full-array JSON clone jank!)
  const mutateDay = useCallback((idx, fn) => {
    setDays((prev) => {
      const next = prev.slice();
      while (next.length <= idx) next.push(mkDay());
      const d = next[idx];
      const copied = {
        ...d,
        sec: {
          murajah: { ...d.sec.murajah, juzs: d.sec.murajah.juzs ? d.sec.murajah.juzs.slice() : [] },
          jadeed: { ...d.sec.jadeed },
          juzhali: { ...d.sec.juzhali },
        },
      };
      fn(copied);
      next[idx] = copied;
      return next;
    });
    editVersionRef.current += 1;
    setDirty(true);
  }, []);

  // Current day values
  const curDayInfo = rangeInfo.days[cur];
  const curDay = days[cur] || mkDay();
  const curMode = effMode(cur);
  const curApi = curDayInfo ? fatemiData?.[curDayInfo.date] : null;
  const rawFatemiDate = curApi?.hijri?.date_arabic || (curDayInfo ? getFallbackFatemiDate(curDayInfo.date) : '');
  const curFatemiDate = (() => {
    const clean = String(rawFatemiDate || '').replace(/\s+/g, ' ').trim();
    if (!clean) return '';
    // Ensure proper Arabic-Indic digits and trailing هـ (e.g., "٢ شعبان الكريم ١٤٤٨هـ")
    const withArabicDigits = clean.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
    const normalized = /([٠-٩])\s*(?:هـ|ھ|ه)$/.test(withArabicDigits)
      ? withArabicDigits.replace(/([٠-٩])\s*(?:هـ|ھ|ه)$/, '$1هـ')
      : /[٠-٩]{3,4}$/.test(withArabicDigits)
        ? `${withArabicDigits}هـ`
        : withArabicDigits;
    return normalized;
  })();
  const curMiqaats = curApi?.miqaats || [];
  const curMiqaatSummary = curMiqaats.length ? summarizeMiqaats(curMiqaats) : null;
  const isCustomDay = curDay.mode !== null || curDay.showAll;

  // Progress bar totals
  const totalReady = useMemo(() => days.reduce((a, _, i) => a + countDone(i), 0), [days, countDone]);
  const maxReady = Math.max(1, count * 3);
  const readyPct = Math.round((totalReady / maxReady) * 100);

  // Page estimate summary
  const dayRows = useMemo(
    () => SECTIONS.map((k) => ({ k, on: Boolean(curDay.sec[k]?.on), p: secPages(k, cur) })),
    [curDay, secPages, cur]
  );
  const dayTotalPages = dayRows.reduce((s, r) => s + r.p, 0);
  const allTotals = useMemo(() => {
    const agg = { murajah: 0, jadeed: 0, juzhali: 0 };
    rangeInfo.days.forEach((_, i) => {
      SECTIONS.forEach((k) => {
        agg[k] += secPages(k, i);
      });
    });
    return { ...agg, total: agg.murajah + agg.jadeed + agg.juzhali };
  }, [rangeInfo.days, secPages]);

  const studentDisplayName = selectedStudent?.full_name || selectedStudent?.name || 'Student';
  const studentIndex = useMemo(
    () => (students || []).findIndex((s) => String(s.student_id || s.id) === String(selectedStudentId)),
    [students, selectedStudentId]
  );
  const filteredStudents = useMemo(() => {
    const q = studentSearchQ.trim().toLowerCase();
    if (!q) return students || [];
    return (students || []).filter((stu) => {
      const nm = String(stu.full_name || stu.name || '').toLowerCase();
      const sid = String(stu.student_id || stu.id || '').toLowerCase();
      const its = String(stu.its || stu.its_id || '').toLowerCase();
      const wJuz = String(
        parseJuzNumber(stu?.latestResult?.wusool_juz) ||
          parseJuzNumber(stu?.wusool_juz) ||
          parseJuzNumber(stu?.juz) ||
          ''
      );
      return nm.includes(q) || sid.includes(q) || its.includes(q) || (q.startsWith('juz') ? wJuz && `juz ${wJuz}`.includes(q) : wJuz === q);
    });
  }, [students, studentSearchQ]);

  const handleSelectStudent = useCallback(
    (sid) => {
      const targetId = String(sid);
      if (targetId !== String(selectedStudentId)) {
        if (dirty && !loading && selectedStudentId) {
          if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
          const prevSid = String(selectedStudentId);
          const prevPayload = buildSchedulePayload();
          persistToBackend(true, prevSid, prevPayload);
        }
        setSelectedStudentId(targetId);
        setClip(null);
      }
      setSheet(null);
    },
    [selectedStudentId, dirty, loading, buildSchedulePayload, persistToBackend]
  );

  // Open sheets
  const openPicker = (sec, f) => {
    setPicking({ sec, f });
    setSearchQ('');
    setSheet('pick');
  };
  const openSettings = () => {
    setDraft({ ...childCfg });
    setSheet('settings');
  };
  const openCustom = () => {
    setCustomDraft({ mode: curDay.mode, showAll: curDay.showAll });
    setSheet('custom');
  };

  // Picker filtering
  const pickerContent = useMemo(() => {
    if (sheet !== 'pick' || !picking) return null;
    const set = avJuzSet(cur);
    const v = curDay.sec[picking.sec];
    const pageMode = picking.sec === 'juzhali' && curMode === 'juz';

    if (pageMode) {
      const jr = juzhaliPageRange(cur);
      const rawPf = v.pFrom;
      const effectivePf =
        rawPf != null && (!jr || (rawPf >= jr.start && rawPf <= jr.end)) ? rawPf : linkPage(cur);
      const pt = v.pTo;
      const link = jr ? jr.anchor : null;
      const blocks = [];

      if (jr) {
        const byJuz = new Map();
        for (let p = jr.start; p <= jr.end; p++) {
          const j = juzOfPage(p);
          if (!byJuz.has(j)) byJuz.set(j, []);
          byJuz.get(j).push({
            p,
            sel: picking.f === 'from' ? p === effectivePf : p === pt,
            isLink: p === link,
            dis: picking.f === 'to' && effectivePf != null && p < effectivePf,
          });
        }
        byJuz.forEach((cells, j) => blocks.push({ j, cells }));
      } else {
        for (let j = 1; j <= 30; j++) {
          if (!set.has(j)) continue;
          const cells = [];
          for (let p = pageStart(j); p <= pageEnd(j); p++) {
            cells.push({
              p,
              sel: picking.f === 'from' ? p === effectivePf : p === pt,
              isLink: p === link,
              dis: picking.f === 'to' && effectivePf != null && p < effectivePf,
            });
          }
          if (cells.length) blocks.push({ j, cells });
        }
      }
      return { pageMode: true, blocks };
    }

    const pr = newProgress(cur);
    const newJuzF = pr ? pr.juzF : null;
    const selIdx =
      picking.sec === 'jadeed'
        ? v.surah
        : picking.f === 'from'
          ? v.from ?? linkSurah(cur)
          : v.to ?? linkTill(cur);
    const minIdx = picking.sec === 'juzhali' && picking.f === 'to' ? v.from ?? linkSurah(cur) ?? 0 : 0;

    // Juzhali New Nizam range (switches to previous memorized Juz J+1 when starting at last-numbered surah of Juz 26..29)
    const jd = curDay.sec.jadeed;
    let jlR = null;
    if (picking.sec === 'juzhali' && curMode === 'surah' && childCfg.nizam === 'new' && jd.surah != null) {
      const nz = getNewNizamJuzhaliInfo(jd.surah);
      if (nz) {
        if (picking.f === 'from') jlR = [nz.lo, nz.hi];
        else {
          const from = v.from ?? linkSurah(cur);
          jlR = [Math.max(nz.lo, from ?? nz.lo), nz.hi];
        }
      }
    }

    const q = searchQ.trim().toLowerCase();
    const list = SURAHS.map((x, i) => ({ x, i }))
      .filter(({ i }) => {
        if (jlR) return i >= jlR[0] && i <= jlR[1];
        if (picking.sec === 'jadeed' && curMode === 'juz' && newJuzF == null) {
          return juzOfAyah(i + 1, 1) <= childCfg.juz && juzOfAyah(i + 1, N_AYAT[i]) >= childCfg.juz;
        }
        if (picking.sec === 'jadeed' && newJuzF != null) {
          return juzOfAyah(i + 1, 1) <= newJuzF && juzOfAyah(i + 1, N_AYAT[i]) >= newJuzF;
        }
        return surahAvail(i, set);
      })
      .filter(({ x, i }) => !q || x[0].toLowerCase().includes(q) || String(i + 1) === q);

    return { pageMode: false, list, selIdx, minIdx };
  }, [sheet, picking, avJuzSet, cur, curDay, curMode, juzhaliPageRange, linkPage, linkSurah, linkTill, newProgress, childCfg, searchQ]);

  const copySummary = (k, v) => {
    if (!v.on) return 'NO · not given today';
    if (k === 'jadeed') return v.surah == null ? 'Not set' : `${SURAHS[v.surah][0]} · till ayah ${v.to ?? '—'}`;
    if (k === 'murajah') {
      return curMode === 'juz'
        ? (v.juzs?.length ? `Juz ${[...v.juzs].sort((a, b) => a - b).join(', ')}` : 'Not set')
        : (v.from == null || v.to == null ? 'Not set' : `${SURAHS[v.from][0]} → ${SURAHS[v.to][0]}`);
    }
    if (k === 'juzhali') {
      if (curMode === 'juz') {
        const pf = v.pFrom ?? linkPage(cur);
        return pf != null && v.pTo != null ? `Pages ${pf}–${v.pTo}` : 'Not set';
      }
      const f = v.from ?? linkSurah(cur);
      const t = v.to ?? linkTill(cur);
      return f != null && t != null ? `${SURAHS[f][0]} → ${SURAHS[t][0]}` : 'Not set';
    }
    return 'Not set';
  };

  const toggleSectionNo = useCallback(
    (secKey) => {
      mutateDay(cur, (d) => {
        d.sec[secKey].on = !d.sec[secKey].on;
      });
      const wasOn = curDay.sec[secKey]?.on;
      showToast(wasOn ? `${LABEL[secKey]} marked NO for Day ${cur + 1}` : `${LABEL[secKey]} turned back on`);
    },
    [mutateDay, cur, curDay, showToast]
  );

  // Sequential completion flags: 1. Murajah -> 2. Jadeed -> 3. Juzhali (either filled OR marked NO counts as done)
  const murajahDone = isDoneSec('murajah', cur);
  const jadeedDone = isDoneSec('jadeed', cur);
  const juzhaliDone = isDoneSec('juzhali', cur);
  const jadeedLocked = !murajahDone;
  const juzhaliLocked = !murajahDone || !jadeedDone;
  const missingOnCur = useMemo(() => {
    const miss = [];
    if (!isDoneSec('murajah', cur)) miss.push('murajah');
    if (!isDoneSec('jadeed', cur)) miss.push('jadeed');
    if (!isDoneSec('juzhali', cur)) miss.push('juzhali');
    return miss;
  }, [cur, isDoneSec]);

  const focusMissingSection = useCallback(
    (dayIdx, secKey) => {
      setReqAlertDay(dayIdx);
      const label = LABEL[secKey];
      const msg =
        secKey === 'murajah'
          ? 'Step 1 required: fill Murajah (or tap NO) first'
          : secKey === 'jadeed'
            ? 'Step 2 required: fill Jadeed (or tap NO) first'
            : 'Step 3 required: fill Juzhali (or tap NO) to finish';
      showToast(msg);
      onShowAction && onShowAction('error', `${label} is required on Day ${dayIdx + 1}`);
      window.setTimeout(() => {
        const el = sectionRefs.current?.[secKey];
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);
    },
    [showToast, onShowAction]
  );

  const validateDay = useCallback(
    (dayIdx) => {
      for (const k of SECTIONS) {
        if (!isDoneSec(k, dayIdx)) return k;
      }
      return null;
    },
    [isDoneSec]
  );

  // Clear red alert glow automatically once current day is fully complete
  useEffect(() => {
    if (reqAlertDay === cur && missingOnCur.length === 0) {
      setReqAlertDay(null);
    }
  }, [reqAlertDay, cur, missingOnCur]);

  const renderSectionActions = (secKey, locked = false) => {
    const isOn = Boolean(curDay.sec[secKey]?.on);
    return (
      <div className="jf-sec-actions">
        <button
          type="button"
          className={`jf-no-btn${!isOn ? ' active' : ''}`}
          aria-pressed={!isOn}
          disabled={locked}
          title={
            locked
              ? `Unlock ${LABEL[secKey]} by completing the previous section first`
              : isOn
                ? `Mark ${LABEL[secKey]} as NO (not given today)`
                : `Restore ${LABEL[secKey]} for today`
          }
          onClick={() => toggleSectionNo(secKey)}
        >
          <Ban size={12} strokeWidth={2.4} />
          <span>NO</span>
        </button>
        <button
          type="button"
          className={`jf-switch${isOn ? ' on' : ''}`}
          aria-label={`Toggle ${LABEL[secKey]}`}
          disabled={locked}
          onClick={() => toggleSectionNo(secKey)}
        >
          <i />
        </button>
      </div>
    );
  };

  const renderLockedCard = (secKey, needText) => (
    <div
      className="jf-lock-card"
      role="button"
      tabIndex={0}
      onClick={() => {
        const blocker = !murajahDone ? 'murajah' : 'jadeed';
        focusMissingSection(cur, blocker);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          const blocker = !murajahDone ? 'murajah' : 'jadeed';
          focusMissingSection(cur, blocker);
        }
      }}
    >
      <span className="jf-lock-ic">
        <Lock size={15} strokeWidth={2.3} />
      </span>
      <div>
        <b>{LABEL[secKey]} is locked</b>
        <small>{needText}</small>
      </div>
      <span className="jf-lock-cta">Go ↑</span>
    </div>
  );

  const renderNoCard = (secKey) => (
    <div className="jf-no-card">
      <div className="jf-no-card-left">
        <span className="jf-no-icon">
          <Ban size={15} strokeWidth={2.2} />
        </span>
        <div>
          <b>Marked NO for today</b>
          <small>Not given to the child on Day {cur + 1}</small>
        </div>
      </div>
      <button type="button" className="jf-no-restore" onClick={() => toggleSectionNo(secKey)}>
        <RotateCcw size={12} strokeWidth={2.3} />
        <span>Restore</span>
      </button>
    </div>
  );

  // Fast lookup of already-selected Juz / Surahs / Pages on current day and other days
  const selectedUsage = useMemo(() => {
    const juzOther = new Map();
    const surahToday = new Set();
    const surahOther = new Map();
    const addMapList = (map, key, dayNum) => {
      if (key == null) return;
      const arr = map.get(key) || [];
      if (!arr.includes(dayNum)) arr.push(dayNum);
      map.set(key, arr);
    };

    const markSurahRange = (from, to, targetSet, targetMap, dayNum) => {
      if (from == null && to == null) return;
      const lo = from ?? to;
      const hi = to ?? from;
      const a = Math.min(lo, hi);
      const b = Math.max(lo, hi);
      for (let s = a; s <= b; s++) {
        if (targetSet) targetSet.add(s);
        else addMapList(targetMap, s, dayNum);
      }
    };

    days.forEach((d, idx) => {
      if (!d?.sec) return;
      const dayNum = idx + 1;
      const isCur = idx === cur;
      const m = d.sec.murajah;
      if (m?.on) {
        if (!isCur && Array.isArray(m.juzs)) {
          m.juzs.forEach((j) => addMapList(juzOther, j, dayNum));
        }
        if (m.from != null || m.to != null) {
          markSurahRange(m.from, m.to, isCur ? surahToday : null, surahOther, dayNum);
        }
      }
      const jd = d.sec.jadeed;
      if (jd?.on && jd.surah != null) {
        if (isCur) surahToday.add(jd.surah);
        else addMapList(surahOther, jd.surah, dayNum);
      }
      const jz = d.sec.juzhali;
      if (jz?.on && (jz.from != null || jz.to != null)) {
        markSurahRange(jz.from, jz.to, isCur ? surahToday : null, surahOther, dayNum);
      }
    });

    return { juzOther, surahToday, surahOther };
  }, [days, cur]);

  const formatDaysTag = (arr) => {
    if (!arr || arr.length === 0) return '';
    if (arr.length <= 2) return arr.map((n) => `D${n}`).join(', ');
    return `D${arr[0]}, D${arr[1]} +${arr.length - 2}`;
  };

  // Cycle repeat banner stats
  const showCycleBanner = cur >= CYCLE && cur % CYCLE === 0;
  const cyclePrevDone = useMemo(() => {
    if (!showCycleBanner) return 0;
    let done = 0;
    for (let i = cur - CYCLE; i < cur; i++) if (countDone(i) === 3) done += 1;
    return done;
  }, [showCycleBanner, cur, countDone]);

  const prNow = newProgress(cur);
  const dailyLines = dailyLinesFor(cur);

  // Empty state if teacher has no assigned students
  if (!students || students.length === 0) {
    return (
      <div className="jf-root">
        <header className="jf-top">
          <div className="jf-top-row">
            <div className="jf-top-title-wrap">
              <h1>Jadwal</h1>
              <div className="jf-sub">No students assigned yet</div>
            </div>
          </div>
        </header>
        <div className="jf-empty-card">
          <div className="jf-crest">ج</div>
          <h2>No students found</h2>
          <p>Once students are assigned to your group, you can fill their daily Jadwal right here.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="jf-root">
      {/* Sticky Brown & Gold Header */}
      <header className="jf-top">
        <div className="jf-top-row">
          <div className="jf-top-title-wrap">
            <h1>Jadwal</h1>
            <div className="jf-sub">
              {studentDisplayName} · Juz {childCfg.juz} · {childCfg.mode === 'juz' ? 'Juz-wise' : 'Surah-wise'}
            </div>
          </div>
          <div className="jf-top-actions">
            <button type="button" className="jf-icon-btn" aria-label="Child settings" onClick={openSettings}>
              <Settings size={18} />
            </button>
            <button
              type="button"
              className="jf-icon-btn gold"
              disabled={saving || !selectedStudentId}
              onClick={() => {
                const miss = validateDay(cur);
                if (miss) {
                  focusMissingSection(cur, miss);
                  return;
                }
                persistToBackend(false);
              }}
            >
              {saving ? <Loader2 size={14} className="jf-spin" /> : <Save size={14} />}
              <span>{saving ? 'Saving' : 'Save'}</span>
            </button>
          </div>
        </div>
        <div className="jf-progress">
          <i style={{ width: `${readyPct}%` }} />
        </div>
        <div className="jf-progress-row">
          <span>
            {totalReady} of {maxReady} sections ready
            {dirty ? <span className="jf-saving-dot"> · saving…</span> : ''}
          </span>
          <span className="jf-period-chip">
            {rangeInfo.isVacation ? `Vacation · ${count}d` : 'Weekly · 7d'}
          </span>
        </div>
      </header>

      {/* Real-data Quick Actions (Notify Parents / Download PDF) */}
      <div className="jf-quick-actions">
        <button
          type="button"
          className="jf-qa-btn"
          disabled={notifying || !selectedStudentId}
          onClick={handleNotifyParents}
        >
          {notifying ? <Loader2 size={14} /> : <Bell size={14} />}
          <span>{notifying ? 'Notifying…' : 'Notify Parents'}</span>
        </button>
        <button
          type="button"
          className="jf-qa-btn"
          disabled={!selectedStudentId}
          onClick={() => {
            if (typeof onDownloadPdf === 'function') {
              onDownloadPdf(studentDisplayName, buildSchedulePayload(), settings);
            }
          }}
        >
          <Download size={14} />
          <span>Download PDF</span>
        </button>
      </div>

      {/* Premium Student Selector Dropdown */}
      <div className="jf-stu-wrap">
        <button
          type="button"
          className={`jf-stu-select${sheet === 'student' ? ' open' : ''}`}
          aria-haspopup="listbox"
          aria-expanded={sheet === 'student'}
          onClick={() => {
            setStudentSearchQ('');
            setSheet('student');
          }}
        >
          <span className="jf-stu-av">{studentDisplayName.charAt(0).toUpperCase()}</span>
          <span className="jf-stu-body">
            <span className="jf-stu-eyebrow">
              <span>STUDENT</span>
              {students.length > 0 && (
                <span className="jf-stu-count">
                  {studentIndex >= 0 ? studentIndex + 1 : 1} / {students.length}
                </span>
              )}
            </span>
            <b className="jf-stu-name">{studentDisplayName}</b>
            <small className="jf-stu-meta">
              Juz {childCfg.juz} · {childCfg.nizam === 'old' ? 'Old Nizam' : 'New Nizam'} ·{' '}
              {childCfg.mode === 'juz' ? 'Juz-wise' : 'Surah-wise'}
            </small>
          </span>
          <span className="jf-stu-chev">
            <ChevronDown size={18} strokeWidth={2.4} />
          </span>
        </button>
      </div>

      {/* Horizontal Day Chip Strip */}
      <nav className="jf-strip" ref={stripRef} aria-label="Days">
        {rangeInfo.days.map((dInfo, i) => {
          const wd = dInfo.dateObj.toLocaleDateString('en-US', { weekday: 'short' });
          const md = dInfo.dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
          const isReady = countDone(i) === 3;
          const partialMissing = !isReady && (countDone(i) > 0 || reqAlertDay === i);
          const allNo =
            isReady &&
            !days[i]?.sec?.murajah?.on &&
            !days[i]?.sec?.jadeed?.on &&
            !days[i]?.sec?.juzhali?.on;
          return (
            <button
              key={dInfo.date}
              type="button"
              className={`jf-chip${i === cur ? ' on' : ''}${partialMissing ? ' alert' : ''}`}
              onClick={() => setCur(i)}
            >
              {isReady && (
                <span
                  className={`jf-chip-dot${allNo ? ' no' : ''}`}
                  title={allNo ? 'All sections marked NO' : 'All 3 sections ready'}
                />
              )}
              {partialMissing && (
                <span
                  className="jf-chip-dot req"
                  title="Required sections left to fill"
                />
              )}
              <small>DAY {i + 1}</small>
              <b>{wd}</b>
              <span>{md}</span>
            </button>
          );
        })}
      </nav>

      {loading ? (
        <div className="jf-loading-card">Loading {studentDisplayName}’s saved Jadwal…</div>
      ) : (
        <>
          {/* 6-Day Cycle Repeat Banner */}
          {showCycleBanner && (
            <div className="jf-cycle">
              <div>
                <small>CYCLE {Math.floor(cur / CYCLE) + 1}</small>
                <b>
                  Days {cur + 1}–{Math.min(cur + CYCLE, count)}
                </b>
                <span>
                  {cyclePrevDone} of {CYCLE} days ready in Days {cur - CYCLE + 1}–{cur}
                </span>
              </div>
              <button type="button" className="jf-rep" onClick={() => setSheet('repeat')}>
                Repeat ↻
              </button>
            </div>
          )}

          {/* Main Day Card */}
          <main className={`jf-card${isCustomDay ? ' custom' : ''}`}>
            <div className="jf-dayhead">
              <div>
                <div className="jf-dn">
                  <span>
                    Day {cur + 1} of {count}
                  </span>
                  {isCustomDay && <span className="jf-tag">CUSTOM</span>}
                  {curMiqaats.length > 0 && (
                    <button
                      type="button"
                      className="jf-miqaat-tag"
                      onClick={() =>
                        setMiqaatPopup({
                          events: curMiqaats,
                          dayName: curDayInfo?.dayName || '',
                          fatemiDate: curFatemiDate,
                        })
                      }
                    >
                      <Sparkles size={9} style={{ verticalAlign: 'middle', marginRight: 3 }} />
                      Miqaat
                    </button>
                  )}
                </div>
                <div className="jf-hj">
                  {curDayInfo?.dateObj.toLocaleDateString('en-US', { weekday: 'long' })} ·{' '}
                  {curDayInfo?.dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} ·{' '}
                  {curMode === 'juz' ? 'Juz-wise' : 'Surah-wise'}
                  {curDay.showAll ? ' · all juz' : ''}
                </div>
                {curFatemiDate && (
                  <div className="jf-fatemi" dir="rtl" lang="ar">
                    {curFatemiDate}
                  </div>
                )}
              </div>
              <div className="jf-acts">
                <button
                  type="button"
                  className="jf-ibtn"
                  aria-label="Copy"
                  onClick={() => {
                    setCopySel([...SECTIONS]);
                    setSheet('copy');
                  }}
                >
                  ⧉
                </button>
                <button type="button" className="jf-ibtn" aria-label="Customize" onClick={openCustom}>
                  ✎
                </button>
              </div>
            </div>

            {/* Guided Step Tracker (Murajah → Jadeed → Juzhali) */}
            <div className="jf-step-bar" aria-label="Section order">
              {[
                { key: 'murajah', num: 1, done: murajahDone, locked: false },
                { key: 'jadeed', num: 2, done: jadeedDone, locked: jadeedLocked },
                { key: 'juzhali', num: 3, done: juzhaliDone, locked: juzhaliLocked },
              ].map((st) => {
                const isAlert = !st.done && !st.locked && (reqAlertDay === cur || countDone(cur) > 0);
                return (
                  <button
                    key={st.key}
                    type="button"
                    className={`jf-step-pill${st.done ? ' done' : st.locked ? ' locked' : isAlert ? ' alert' : ' pending'}`}
                    onClick={() => {
                      if (st.locked) {
                        focusMissingSection(cur, !murajahDone ? 'murajah' : 'jadeed');
                        return;
                      }
                      const el = sectionRefs.current?.[st.key];
                      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }}
                  >
                    <span className="jf-step-dot">
                      {st.done ? (
                        <Check size={9} strokeWidth={3.2} />
                      ) : st.locked ? (
                        <Lock size={9} strokeWidth={2.5} />
                      ) : (
                        st.num
                      )}
                    </span>
                    <span>{LABEL[st.key]}</span>
                  </button>
                );
              })}
            </div>

            {/* Dashed Gold Clipboard Paste Bar */}
            {clip && (
              <div className="jf-pastebar">
                <div>
                  <small>COPIED{clip.fromDay ? ` · DAY ${clip.fromDay}` : ''}</small>
                  <b>{clip.label || LABEL[clip.k]}</b>
                </div>
                <div className="jf-pbtns">
                  <button
                    type="button"
                    className="jf-pastebtn"
                    onClick={() => {
                      const keysToPaste = Array.isArray(clip.keys)
                        ? clip.keys
                        : clip.k === 'all'
                          ? [...SECTIONS]
                          : [clip.k];
                      mutateDay(cur, (d) => {
                        if (clip.k === 'all' && !Array.isArray(clip.keys)) {
                          d.sec = clone(clip.data);
                        } else {
                          keysToPaste.forEach((secKey) => {
                            if (clip.data?.[secKey]) {
                              d.sec[secKey] = clone(clip.data[secKey]);
                            }
                          });
                        }
                      });
                      const pastedLabel = clip.label || LABEL[clip.k];
                      showToast(`${pastedLabel} pasted to Day ${cur + 1}`);
                    }}
                  >
                    Paste here
                  </button>
                  <button
                    type="button"
                    className="jf-clear"
                    aria-label="Clear clipboard"
                    onClick={() => {
                      setClip(null);
                      showToast('Clipboard cleared');
                    }}
                  >
                    ✕
                  </button>
                </div>
              </div>
            )}

            {/* Murajah Section */}
            <section
              ref={(el) => { sectionRefs.current.murajah = el; }}
              className={`jf-sec${curDay.sec.murajah.on ? '' : ' off'}${!murajahDone ? ' req-pending' : ''}${reqAlertDay === cur && !murajahDone ? ' req-alert' : ''}`}
            >
              <div className="jf-sec-head">
                <span className={`jf-badge${curDay.sec.murajah.on ? '' : ' no'}`}>
                  {curDay.sec.murajah.on ? LETTER.murajah : <Ban size={14} strokeWidth={2.3} />}
                </span>
                <h3>
                  {LABEL.murajah}
                  {!murajahDone && (
                    <span className={`jf-req-badge${reqAlertDay === cur ? ' pulse' : ''}`}>
                      <AlertCircle size={10} strokeWidth={2.6} />
                      Required · Step 1
                    </span>
                  )}
                </h3>
                {renderSectionActions('murajah', false)}
              </div>
              {!curDay.sec.murajah.on ? (
                renderNoCard('murajah')
              ) : curMode === 'juz' ? (
                (() => {
                  const allowed = [...avJuzSet(cur)].sort((a, b) => a - b);
                  const sel = [...(curDay.sec.murajah.juzs || [])].sort((a, b) => a - b);
                  // Keep any legacy saved juz visible even if outside default allowed range
                  const displayList = [...new Set([...allowed, ...sel])].sort((a, b) => a - b);
                  const pages = sel.reduce((a, j) => a + juzPages(j), 0);
                  return (
                    <>
                      <div className="jf-jgrid">
                        {displayList.map((j) => {
                          const isSel = sel.includes(j);
                          const otherDays = selectedUsage.juzOther.get(j);
                          return (
                            <button
                              key={j}
                              type="button"
                              className={`jf-jz${isSel ? ' sel' : otherDays ? ' prev-day' : ''}`}
                              title={
                                isSel
                                  ? `Juz ${j} selected for Day ${cur + 1}`
                                  : otherDays
                                    ? `Juz ${j} already selected on Day ${otherDays.join(', ')}`
                                    : `Select Juz ${j}`
                              }
                              onClick={() =>
                                mutateDay(cur, (d) => {
                                  const arr = d.sec.murajah.juzs || [];
                                  d.sec.murajah.juzs = arr.includes(j)
                                    ? arr.filter((x) => x !== j)
                                    : [...arr, j].sort((a, b) => a - b);
                                })
                              }
                            >
                              {j}
                              {isSel && (
                                <span className="jf-jz-tick" aria-hidden="true">
                                  <Check size={9} strokeWidth={3.2} />
                                </span>
                              )}
                              {!isSel && otherDays && (
                                <span className="jf-jz-tick other" aria-hidden="true">
                                  D{otherDays[0]}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                      <div className="jf-jsum">
                        <span>{sel.length ? 'Selected' : 'Tap juz to add'}</span>
                        {sel.length > 0 && `Juz ${sel.join(', ')} · ${pages} pages`}
                      </div>
                    </>
                  );
                })()
              ) : (
                <div className="jf-range">
                  <button
                    type="button"
                    className={`jf-pick${curDay.sec.murajah.from == null ? ' empty' : ''}`}
                    onClick={() => openPicker('murajah', 'from')}
                  >
                    <span className="jf-lab">FROM</span>
                    <span className="jf-val">
                      {curDay.sec.murajah.from == null ? 'Choose' : SURAHS[curDay.sec.murajah.from][0]}
                    </span>
                  </button>
                  <div className="jf-arrow">→</div>
                  <button
                    type="button"
                    className={`jf-pick${curDay.sec.murajah.to == null ? ' empty' : ''}`}
                    onClick={() => openPicker('murajah', 'to')}
                  >
                    <span className="jf-lab">TILL</span>
                    <span className="jf-val">
                      {curDay.sec.murajah.to == null ? 'Choose' : SURAHS[curDay.sec.murajah.to][0]}
                    </span>
                  </button>
                </div>
              )}
            </section>

            {/* Jadeed Section */}
            <section
              ref={(el) => { sectionRefs.current.jadeed = el; }}
              className={`jf-sec${curDay.sec.jadeed.on ? '' : ' off'}${jadeedLocked ? ' is-locked' : ''}${!jadeedLocked && !jadeedDone ? ' req-pending' : ''}${reqAlertDay === cur && !jadeedDone ? ' req-alert' : ''}`}
            >
              <div className="jf-sec-head">
                <span className={`jf-badge${jadeedLocked ? ' lock' : curDay.sec.jadeed.on ? '' : ' no'}`}>
                  {jadeedLocked ? <Lock size={13} strokeWidth={2.4} /> : curDay.sec.jadeed.on ? LETTER.jadeed : <Ban size={14} strokeWidth={2.3} />}
                </span>
                <h3>
                  {LABEL.jadeed}
                  {jadeedLocked ? (
                    <span className="jf-lock-badge">
                      <Lock size={9} strokeWidth={2.6} />
                      Locked
                    </span>
                  ) : !jadeedDone ? (
                    <span className={`jf-req-badge${reqAlertDay === cur ? ' pulse' : ''}`}>
                      <AlertCircle size={10} strokeWidth={2.6} />
                      Required · Step 2
                    </span>
                  ) : null}
                </h3>
                {renderSectionActions('jadeed', jadeedLocked)}
              </div>
              {jadeedLocked ? (
                renderLockedCard('jadeed', 'Complete Murajah (or tap NO) first to unlock Jadeed.')
              ) : !curDay.sec.jadeed.on ? (
                renderNoCard('jadeed')
              ) : (
                <>
                  {(() => {
                    // Show next Jadeed anchor for BOTH New Nizam AND Old Nizam / Juz-wise / Surah-wise
                    const hint = prNow?.juzF
                      ? { surah: SURAHS[prNow.s - 1][0], ayah: prNow.a, juzLabel: ` · Juz ${prNow.juzF}` }
                      : cur === 0 && initialJadeedStart
                        ? {
                            surah: SURAHS[initialJadeedStart.s - 1][0],
                            ayah: initialJadeedStart.a,
                            juzLabel: ` · Juz ${juzOfAyah(initialJadeedStart.s, initialJadeedStart.a)}`,
                          }
                        : null;
                    if (!hint) return null;
                    return (
                      <div className="jf-link">
                        Next Jadeed: <strong>{hint.surah}</strong> · from ayah {hint.ayah}
                        {hint.juzLabel}
                      </div>
                    );
                  })()}
                  <button
                    type="button"
                    className={`jf-pick${curDay.sec.jadeed.surah == null ? ' empty' : ''}`}
                    onClick={() => openPicker('jadeed', 'surah')}
                  >
                    <span className="jf-lab">SURAH</span>
                    <span className="jf-val">
                      {curDay.sec.jadeed.surah == null ? 'Choose' : SURAHS[curDay.sec.jadeed.surah][0]}
                    </span>
                  </button>
                  {curDay.sec.jadeed.surah != null ? (
                    (() => {
                      const v = curDay.sec.jadeed;
                      const N = N_AYAT[v.surah];
                      const sA = jadeedFrom(cur);
                      const fromN = prNow && prNow.juzF && prNow.s === v.surah + 1 ? prNow.a : 1;
                      const hi = dailyLines
                        ? Math.min(N, sA + Math.max(1, Math.floor(dailyLines * AYAT_PER_LINE)) - 1)
                        : N;
                      const lo = dailyLines ? sA : 1;
                      // If a legacy saved ayah falls outside today's suggested line window, keep full range reachable!
                      const finalLo = v.to != null && v.to < lo ? 1 : lo;
                      const finalHi = v.to != null && v.to > hi ? Math.min(N, v.to) : hi;
                      const nums = [];
                      for (let n = finalLo; n <= finalHi; n++) nums.push(n);
                      return (
                        <>
                          <div className="jf-jsum">
                            <span>{dailyLines ? `Today ${dailyLines} lines · ayah ${finalLo}–${finalHi}` : 'Till ayah'}</span>
                            {v.to != null ? `${v.to} of ${N}` : 'Tap the last ayah'}
                          </div>
                          <div className="jf-agrid">
                            {nums.map((n) => (
                              <button
                                key={n}
                                type="button"
                                className={`jf-ab${n === v.to ? ' sel' : ''}`}
                                disabled={n < fromN && n !== v.to}
                                onClick={() =>
                                  mutateDay(cur, (d) => {
                                    d.sec.jadeed.to = d.sec.jadeed.to === n ? null : n;
                                  })
                                }
                              >
                                {n}
                              </button>
                            ))}
                          </div>
                        </>
                      );
                    })()
                  ) : (
                    <div className="jf-hint">Choose a surah, then tap the till ayah.</div>
                  )}
                </>
              )}
            </section>

            {/* Juzhali Section */}
            <section
              ref={(el) => { sectionRefs.current.juzhali = el; }}
              className={`jf-sec${curDay.sec.juzhali.on ? '' : ' off'}${juzhaliLocked ? ' is-locked' : ''}${!juzhaliLocked && !juzhaliDone ? ' req-pending' : ''}${reqAlertDay === cur && !juzhaliDone ? ' req-alert' : ''}`}
            >
              <div className="jf-sec-head">
                <span className={`jf-badge${juzhaliLocked ? ' lock' : curDay.sec.juzhali.on ? '' : ' no'}`}>
                  {juzhaliLocked ? <Lock size={13} strokeWidth={2.4} /> : curDay.sec.juzhali.on ? LETTER.juzhali : <Ban size={14} strokeWidth={2.3} />}
                </span>
                <h3>
                  {LABEL.juzhali}
                  {juzhaliLocked ? (
                    <span className="jf-lock-badge">
                      <Lock size={9} strokeWidth={2.6} />
                      Locked
                    </span>
                  ) : !juzhaliDone ? (
                    <span className={`jf-req-badge${reqAlertDay === cur ? ' pulse' : ''}`}>
                      <AlertCircle size={10} strokeWidth={2.6} />
                      Required · Step 3
                    </span>
                  ) : null}
                </h3>
                {renderSectionActions('juzhali', juzhaliLocked)}
              </div>
              {juzhaliLocked ? (
                renderLockedCard(
                  'juzhali',
                  !murajahDone
                    ? 'Complete Murajah and Jadeed first to unlock Juzhali.'
                    : 'Complete Jadeed (or tap NO) first to unlock Juzhali.'
                )
              ) : !curDay.sec.juzhali.on ? (
                renderNoCard('juzhali')
              ) : curMode === 'juz' ? (
                (() => {
                  const jr = juzhaliPageRange(cur);
                  const lp = linkPage(cur);
                  const pf = curDay.sec.juzhali.pFrom ?? lp;
                  const auto = curDay.sec.juzhali.pFrom == null && lp != null;
                  return (
                    <>
                      {jr && (
                        <div className="jf-link">
                          From Jadeed (page {jr.jadeedPage}): showing 10 pages{' '}
                          {jr.isLastFiveJuz ? 'after' : 'before'} ({jr.start}–{jr.end})
                        </div>
                      )}
                      <div className="jf-range">
                        <button
                          type="button"
                          className={`jf-pick${pf == null ? ' empty' : ''}`}
                          onClick={() => openPicker('juzhali', 'from')}
                        >
                          <span className="jf-lab">FROM PAGE</span>
                          <span className="jf-val">{pf == null ? 'Choose' : `Page ${pf}`}</span>
                          {auto && <span className="jf-auto">AUTO</span>}
                        </button>
                        <div className="jf-arrow">→</div>
                        <button
                          type="button"
                          className={`jf-pick${curDay.sec.juzhali.pTo == null ? ' empty' : ''}`}
                          onClick={() => openPicker('juzhali', 'to')}
                        >
                          <span className="jf-lab">TILL PAGE</span>
                          <span className="jf-val">
                            {curDay.sec.juzhali.pTo == null ? 'Choose' : `Page ${curDay.sec.juzhali.pTo}`}
                          </span>
                        </button>
                      </div>
                    </>
                  );
                })()
              ) : (
                (() => {
                  const ls = linkSurah(cur);
                  const f = curDay.sec.juzhali.from ?? ls;
                  const auto = curDay.sec.juzhali.from == null && ls != null;
                  const tL = linkTill(cur);
                  const tAuto = curDay.sec.juzhali.to ?? tL;
                  const tLinked = curDay.sec.juzhali.to == null && tL != null;
                  return (
                    <>
                      {auto && (() => {
                        const nz = childCfg.nizam === 'new' ? getNewNizamJuzhaliInfo(curDay.sec.jadeed.surah) : null;
                        return (
                          <div className="jf-link">
                            {nz?.isPrevJuz ? (
                              <>
                                From Jadeed ({SURAHS[curDay.sec.jadeed.surah][0]} · Juz {nz.curJ}): showing all{' '}
                                <strong>Juz {nz.targetJ}</strong> surahs
                              </>
                            ) : (
                              <>
                                From Jadeed: {childCfg.nizam === 'new' ? 'starts at' : 'starts after'}{' '}
                                {SURAHS[childCfg.nizam === 'new' ? ls : ls - 1][0]}
                                {childCfg.nizam === 'new' && curDay.sec.jadeed.to
                                  ? ` · after ayah ${curDay.sec.jadeed.to}`
                                  : ''}
                              </>
                            )}
                          </div>
                        );
                      })()}
                      <div className="jf-range">
                        <button
                          type="button"
                          className={`jf-pick${f == null ? ' empty' : ''}`}
                          onClick={() => openPicker('juzhali', 'from')}
                        >
                          <span className="jf-lab">FROM</span>
                          <span className="jf-val">{f == null ? 'Choose' : SURAHS[f][0]}</span>
                          {auto && <span className="jf-auto">AUTO</span>}
                        </button>
                        <div className="jf-arrow">→</div>
                        <button
                          type="button"
                          className={`jf-pick${tAuto == null ? ' empty' : ''}`}
                          onClick={() => openPicker('juzhali', 'to')}
                        >
                          <span className="jf-lab">TILL</span>
                          <span className="jf-val">{tAuto == null ? 'Choose' : SURAHS[tAuto][0]}</span>
                          {tLinked && <span className="jf-auto">AUTO</span>}
                        </button>
                      </div>
                    </>
                  );
                })()
              )}
            </section>
          </main>

          {/* Premium Pages Estimate & All-Days Summary Card */}
          <section className="jf-status">
            <div className="jf-st-head">
              <span>PAGES TO DO · THIS DAY</span>
              <b>{fmt(dayTotalPages)} pages</b>
            </div>
            {dayRows.map((r) => (
              <div className="jf-st-row" key={r.k}>
                <span>{LABEL[r.k]}</span>
                {r.on ? (
                  <span className="jf-pg">{fmt(r.p)} pages</span>
                ) : (
                  <span className="jf-st-no">
                    <Ban size={11} strokeWidth={2.4} /> NO
                  </span>
                )}
              </div>
            ))}
            <div className="jf-premium">
              <small>ALL {count} DAYS · TOTAL</small>
              <div className="jf-big">
                <strong>{fmt(allTotals.total)}</strong>
                <span>pages</span>
              </div>
              <div className="jf-pgrid">
                <div className="jf-pcell">
                  <b>{fmt(allTotals.murajah)}</b>
                  <span>Murajah</span>
                </div>
                <div className="jf-pcell">
                  <b>{fmt(allTotals.jadeed)}</b>
                  <span>Jadeed</span>
                </div>
                <div className="jf-pcell">
                  <b>{fmt(allTotals.juzhali)}</b>
                  <span>Juzhali</span>
                </div>
              </div>
            </div>
            <div className="jf-note">
              Pages are estimates. Juz pages use the Mushaf page layout. Surah pages are estimated at about 10 ayat per page (15 lines per page).
            </div>
          </section>
        </>
      )}

      {/* Sticky Bottom Prev / Next Bar */}
      <div className="jf-bar">
        <button
          type="button"
          className="jf-btn ghost round"
          aria-label="Previous day"
          disabled={cur === 0}
          onClick={() => setCur((c) => Math.max(0, c - 1))}
        >
          ‹
        </button>
        <button
          type="button"
          className={`jf-btn primary${missingOnCur.length > 0 ? ' has-missing' : ''}`}
          onClick={() => {
            if (cur < count - 1) {
              const miss = validateDay(cur);
              if (miss) {
                focusMissingSection(cur, miss);
                return;
              }
              setCur((c) => c + 1);
            } else {
              for (let i = 0; i < count; i++) {
                const miss = validateDay(i);
                if (miss) {
                  setCur(i);
                  focusMissingSection(i, miss);
                  return;
                }
              }
              persistToBackend(false);
            }
          }}
        >
          {cur === count - 1
            ? missingOnCur.length > 0
              ? `Fill ${LABEL[missingOnCur[0]]} first`
              : 'Save & Finish ✓'
            : missingOnCur.length > 0
              ? `Fill ${LABEL[missingOnCur[0]]} first`
              : 'Next day →'}
        </button>
      </div>

      {/* Bottom Sheet Scrim */}
      <div className={`jf-scrim${sheet ? ' open' : ''}`} onClick={() => setSheet(null)} />

      {/* Surah / Page Picker Sheet */}
      <div className={`jf-sheet${sheet === 'pick' ? ' open' : ''}`} role="dialog" aria-modal="true">
        <div className="jf-grip" />
        <div className="jf-sheet-head">
          <h4>
            {picking?.sec === 'juzhali' && curMode === 'juz'
              ? picking.f === 'from'
                ? 'From page'
                : 'Till page'
              : picking?.sec === 'jadeed'
                ? 'Choose surah'
                : picking?.f === 'from'
                  ? 'From surah'
                  : 'Till surah'}
          </h4>
          <button type="button" className="jf-close" aria-label="Close" onClick={() => setSheet(null)}>
            ✕
          </button>
        </div>
        {!pickerContent?.pageMode && (
          <div className="jf-search">
            <span style={{ color: 'var(--jf-muted)' }}>⌕</span>
            <input
              type="search"
              placeholder="Search surah or number"
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
            />
          </div>
        )}
        <div className="jf-list">
          {pickerContent?.pageMode ? (
            pickerContent.blocks.map(({ j, cells }) => (
              <div key={j}>
                <div className="jf-jhead">JUZ {j}</div>
                <div className="jf-pgrid2">
                  {cells.map(({ p, sel, isLink, dis }) => (
                    <button
                      key={p}
                      type="button"
                      className={`jf-pb${sel ? ' sel' : ''}${isLink ? ' link' : ''}`}
                      disabled={dis}
                      onClick={() => {
                        mutateDay(cur, (d) => {
                          if (picking.f === 'from') {
                            d.sec.juzhali.pFrom = p;
                            if (d.sec.juzhali.pTo != null && d.sec.juzhali.pTo < p) d.sec.juzhali.pTo = p;
                          } else {
                            const jr = juzhaliPageRange(cur);
                            const rawPf = d.sec.juzhali.pFrom;
                            const validPf =
                              rawPf != null && (!jr || (rawPf >= jr.start && rawPf <= jr.end))
                                ? rawPf
                                : linkPage(cur);
                            const eff = validPf ?? p;
                            if (p < eff) {
                              showToast('Till page must be after the from page');
                              return;
                            }
                            if (jr && (rawPf == null || rawPf < jr.start || rawPf > jr.end)) {
                              d.sec.juzhali.pFrom = eff;
                            }
                            d.sec.juzhali.pTo = p;
                          }
                        });
                        setSheet(null);
                      }}
                    >
                      {p}
                      {sel && (
                        <span className="jf-jz-tick" aria-hidden="true">
                          <Check size={9} strokeWidth={3.2} />
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            ))
          ) : pickerContent?.list?.length > 0 ? (
            pickerContent.list.map(({ x, i }) => {
              const isCurrentSel = i === pickerContent.selIdx;
              const isTodayOther = !isCurrentSel && selectedUsage.surahToday.has(i);
              const otherDays = selectedUsage.surahOther.get(i);
              return (
              <button
                key={i}
                type="button"
                className={`jf-item${isCurrentSel ? ' sel' : isTodayOther ? ' already-day' : ''}`}
                disabled={i < pickerContent.minIdx}
                onClick={() => {
                  mutateDay(cur, (d) => {
                    if (picking.sec === 'jadeed') {
                      d.sec.jadeed.surah = i;
                      d.sec.jadeed.to = null;
                    } else if (picking.sec === 'murajah') {
                      if (picking.f === 'from') {
                        d.sec.murajah.from = i;
                      } else {
                        d.sec.murajah.to = i;
                        if (d.sec.murajah.from == null) d.sec.murajah.from = i;
                      }
                    } else {
                      if (picking.f === 'from') {
                        d.sec.juzhali.from = i;
                        if (d.sec.juzhali.to != null && d.sec.juzhali.to < i) d.sec.juzhali.to = i;
                      } else {
                        const eff = d.sec.juzhali.from ?? linkSurah(cur) ?? i;
                        if (i < eff) {
                          showToast('Till surah must be after the from surah');
                          return;
                        }
                        d.sec.juzhali.to = i;
                      }
                    }
                  });
                  setSheet(null);
                }}
              >
                <span className="jf-n">{i + 1}</span>
                <span className="jf-nm">{x[0]}</span>
                <span className="jf-item-right">
                  {isCurrentSel ? (
                    <span className="jf-sel-tag strong">
                      <Check size={10} strokeWidth={3.2} />
                      Selected
                    </span>
                  ) : isTodayOther ? (
                    <span className="jf-sel-tag">
                      <Check size={10} strokeWidth={3.2} />
                      Day {cur + 1}
                    </span>
                  ) : otherDays ? (
                    <span className="jf-sel-tag">
                      <Check size={10} strokeWidth={3.2} />
                      {formatDaysTag(otherDays)}
                    </span>
                  ) : null}
                  <span className="jf-ay2">
                    {surahJuzText(i)} · {x[1]} ayat
                  </span>
                </span>
              </button>
              );
            })
          ) : (
            <p className="jf-offnote" style={{ padding: 16 }}>
              No surah available in the current juz range
            </p>
          )}
        </div>
      </div>

      {/* Child Settings Bottom Sheet */}
      <div className={`jf-sheet${sheet === 'settings' && draft ? ' open' : ''}`} role="dialog" aria-modal="true">
        {draft && (
          <>
            <div className="jf-grip" />
            <div className="jf-sheet-head">
              <h4>Child settings · {studentDisplayName}</h4>
              <button type="button" className="jf-close" aria-label="Close" onClick={() => setSheet(null)}>
                ✕
              </button>
            </div>
            <div className="jf-set">
              <div className="jf-step-title">
                <span>1 · Current Juz (Wusool)</span>
              </div>
              <div className="jf-jgrid" style={{ marginBottom: 16 }}>
                {Array.from({ length: 30 }, (_, i) => i + 1).map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={`jf-jz${draft.juz === n ? ' sel' : ''}`}
                    onClick={() =>
                      setDraft((d) => {
                        const stillInJuz =
                          d.jadeedStartSurah != null &&
                          juzOfAyah(d.jadeedStartSurah + 1, 1) <= n &&
                          juzOfAyah(d.jadeedStartSurah + 1, N_AYAT[d.jadeedStartSurah]) >= n;
                        return {
                          ...d,
                          juz: n,
                          jadeedStartSurah: stillInJuz ? d.jadeedStartSurah : null,
                          jadeedStartAyah: stillInJuz ? d.jadeedStartAyah : null,
                        };
                      })
                    }
                  >
                    {n}
                  </button>
                ))}
              </div>

              <div className="jf-step-title">
                <span>2 · Current Jadeed already done</span>
                {draft.jadeedStartSurah != null && (
                  <button
                    type="button"
                    className="jf-link-clear"
                    onClick={() => setDraft((d) => ({ ...d, jadeedStartSurah: null, jadeedStartAyah: null }))}
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="jf-jadeed-init-box">
                <select
                  className="jf-select"
                  value={draft.jadeedStartSurah != null ? String(draft.jadeedStartSurah) : ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDraft((d) => ({
                      ...d,
                      jadeedStartSurah: val === '' ? null : Number(val),
                      jadeedStartAyah: val === '' ? null : 0,
                    }));
                  }}
                >
                  <option value="">Optional: select Juz {draft.juz} surah</option>
                  {SURAHS.map((s, idx) => ({ s, idx }))
                    .filter(
                      ({ idx }) =>
                        juzOfAyah(idx + 1, 1) <= draft.juz &&
                        juzOfAyah(idx + 1, N_AYAT[idx]) >= draft.juz
                    )
                    .map(({ s, idx }) => (
                      <option key={`cj-${idx}`} value={String(idx)}>
                        {idx + 1}. {s[0]} ({s[1]} ayat)
                      </option>
                    ))}
                </select>
                {draft.jadeedStartSurah != null && (() => {
                  const maxAyat = N_AYAT[draft.jadeedStartSurah];
                  const previewInit = getInitialJadeedStart({
                    ...draft,
                    jadeedStartAyah: draft.jadeedStartAyah === '' ? 0 : draft.jadeedStartAyah,
                  });
                  return (
                    <div className="jf-field" style={{ marginTop: 10, marginBottom: 0 }}>
                      <label>
                        Ayah done already
                        <span className="jf-field-sub">
                          of {maxAyat} ayat
                          {previewInit
                            ? ` · Day 1 starts: ${SURAHS[previewInit.s - 1][0]} ayah ${previewInit.a}`
                            : ' · Juz 26–30 completed'}
                        </span>
                      </label>
                      <input
                        type="number"
                        className="jf-num-input"
                        min={0}
                        max={maxAyat}
                        inputMode="numeric"
                        placeholder="0"
                        value={draft.jadeedStartAyah === '' ? '' : draft.jadeedStartAyah != null ? String(draft.jadeedStartAyah) : ''}
                        onChange={(e) => {
                          const raw = e.target.value;
                          if (raw === '') {
                            setDraft((d) => ({ ...d, jadeedStartAyah: '' }));
                            return;
                          }
                          const parsed = parseInt(raw, 10);
                          if (!Number.isFinite(parsed)) return;
                          const n = Math.max(0, Math.min(maxAyat, parsed));
                          setDraft((d) => ({ ...d, jadeedStartAyah: n }));
                        }}
                        onBlur={() => {
                          setDraft((d) => {
                            if (d.jadeedStartSurah == null) return d;
                            const max = N_AYAT[d.jadeedStartSurah];
                            const n = Math.max(0, Math.min(max, parseInt(d.jadeedStartAyah, 10) || 0));
                            return { ...d, jadeedStartAyah: n };
                          });
                        }}
                      />
                    </div>
                  );
                })()}
              </div>

              <div className="jf-step-title">
                <span>3 · Nizam</span>
              </div>
              <div className="jf-modes">
                <button
                  type="button"
                  className={`jf-mode${draft.nizam === 'old' ? ' sel' : ''}`}
                  onClick={() => setDraft((d) => ({ ...d, nizam: 'old' }))}
                >
                  <span className="jf-ic">O</span>
                  <b>Old Nizam</b>
                  <small>Juz 30 by default, plus juz 1 to current</small>
                </button>
                <button
                  type="button"
                  className={`jf-mode${draft.nizam === 'new' ? ' sel' : ''}`}
                  onClick={() => setDraft((d) => ({ ...d, nizam: 'new' }))}
                >
                  <span className="jf-ic">N</span>
                  <b>New Nizam</b>
                  <small>Juz 26–30 by default, plus juz 1 to current</small>
                </button>
              </div>

              <div className="jf-step-title">
                <span>4 · Jadwal type</span>
              </div>
              <div className="jf-modes">
                <button
                  type="button"
                  className={`jf-mode${draft.mode === 'juz' ? ' sel' : ''}`}
                  onClick={() => setDraft((d) => ({ ...d, mode: 'juz' }))}
                >
                  <span className="jf-ic">J</span>
                  <b>Juz-wise</b>
                  <small>Juz chips for each allowed juz</small>
                </button>
                <button
                  type="button"
                  className={`jf-mode${draft.mode === 'surah' ? ' sel' : ''}`}
                  onClick={() => setDraft((d) => ({ ...d, mode: 'surah' }))}
                >
                  <span className="jf-ic">S</span>
                  <b>Surah-wise</b>
                  <small>Pick surahs in the same range</small>
                </button>
              </div>

              <div className="jf-step-title">
                <span>5 · Daily measure</span>
              </div>
              {draft.mode === 'surah' ? (
                <>
                  <div className="jf-jgrid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
                    {[4, 5, 8].map((n) => (
                      <button
                        key={n}
                        type="button"
                        className={`jf-jz${draft.satar === n ? ' sel' : ''}`}
                        onClick={() => setDraft((d) => ({ ...d, satar: n }))}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                  <div className="jf-field" style={{ marginTop: 10 }}>
                    <label>
                      Custom satar / day
                      <span className="jf-field-sub">Type any number (1–30 lines)</span>
                    </label>
                    <div className="jf-stepper">
                      <button
                        type="button"
                        className="jf-stepper-btn"
                        onClick={() => setDraft((d) => ({ ...d, satar: Math.max(1, (Number(d.satar) || 1) - 1) }))}
                      >
                        −
                      </button>
                      <input
                        type="number"
                        className="jf-num-input"
                        min={1}
                        max={30}
                        inputMode="numeric"
                        value={draft.satar === '' ? '' : draft.satar != null ? String(draft.satar) : ''}
                        onChange={(e) => {
                          const v = e.target.value;
                          if (v === '') {
                            setDraft((d) => ({ ...d, satar: '' }));
                            return;
                          }
                          const parsed = parseInt(v, 10);
                          if (!Number.isFinite(parsed)) return;
                          setDraft((d) => ({ ...d, satar: Math.max(1, Math.min(30, parsed)) }));
                        }}
                        onBlur={() => {
                          setDraft((d) => ({
                            ...d,
                            satar: Math.max(1, Math.min(30, parseInt(d.satar, 10) || 5)),
                          }));
                        }}
                      />
                      <button
                        type="button"
                        className="jf-stepper-btn"
                        onClick={() => setDraft((d) => ({ ...d, satar: Math.min(30, (Number(d.satar) || 1) + 1) }))}
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <p className="jf-hint">Satar is one line. 15 lines make one page.</p>
                </>
              ) : (
                <>
                  <div className="jf-modes">
                    {[
                      ['pages', 'Page per day', '15 lines per page', 'P'],
                      ['satar', 'Satar per day', 'Preset or custom lines', 'S'],
                      ['both', 'Both', 'Pages and satar', 'B'],
                    ].map(([m, l, desc, ic]) => (
                      <button
                        key={m}
                        type="button"
                        className={`jf-mode${draft.mmode === m ? ' sel' : ''}`}
                        onClick={() => setDraft((d) => ({ ...d, mmode: m }))}
                      >
                        <span className="jf-ic">{ic}</span>
                        <b>{l}</b>
                        <small>{desc}</small>
                      </button>
                    ))}
                  </div>
                  {(draft.mmode === 'pages' || draft.mmode === 'both') && (
                    <div className="jf-field">
                      <label>Pages per day</label>
                      <div className="jf-stepper">
                        <button
                          type="button"
                          className="jf-stepper-btn"
                          onClick={() => setDraft((d) => ({ ...d, pagesDay: Math.max(1, d.pagesDay - 1) }))}
                        >
                          −
                        </button>
                        <b>{draft.pagesDay}</b>
                        <button
                          type="button"
                          className="jf-stepper-btn"
                          onClick={() => setDraft((d) => ({ ...d, pagesDay: Math.min(5, d.pagesDay + 1) }))}
                        >
                          +
                        </button>
                      </div>
                    </div>
                  )}
                  {(draft.mmode === 'satar' || draft.mmode === 'both') && (
                    <>
                      <div className="jf-jgrid" style={{ gridTemplateColumns: 'repeat(3, 1fr)', marginBottom: 10 }}>
                        {[4, 5, 8].map((n) => (
                          <button
                            key={n}
                            type="button"
                            className={`jf-jz${draft.satar === n ? ' sel' : ''}`}
                            onClick={() => setDraft((d) => ({ ...d, satar: n }))}
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                      <div className="jf-field">
                        <label>
                          Custom satar / day
                          <span className="jf-field-sub">Type any number (1–30 lines)</span>
                        </label>
                        <div className="jf-stepper">
                          <button
                            type="button"
                            className="jf-stepper-btn"
                            onClick={() => setDraft((d) => ({ ...d, satar: Math.max(1, (Number(d.satar) || 1) - 1) }))}
                          >
                            −
                          </button>
                          <input
                            type="number"
                            className="jf-num-input"
                            min={1}
                            max={30}
                            inputMode="numeric"
                            value={draft.satar === '' ? '' : draft.satar != null ? String(draft.satar) : ''}
                            onChange={(e) => {
                              const v = e.target.value;
                              if (v === '') {
                                setDraft((d) => ({ ...d, satar: '' }));
                                return;
                              }
                              const parsed = parseInt(v, 10);
                              if (!Number.isFinite(parsed)) return;
                              setDraft((d) => ({ ...d, satar: Math.max(1, Math.min(30, parsed)) }));
                            }}
                            onBlur={() => {
                              setDraft((d) => ({
                                ...d,
                                satar: Math.max(1, Math.min(30, parseInt(d.satar, 10) || 5)),
                              }));
                            }}
                          />
                          <button
                            type="button"
                            className="jf-stepper-btn"
                            onClick={() => setDraft((d) => ({ ...d, satar: Math.min(30, (Number(d.satar) || 1) + 1) }))}
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </>
              )}

            </div>
            <div className="jf-sheet-footer">
              <button
                type="button"
                className="jf-btn primary"
                onClick={() => {
                  const cleanSatar = Math.max(1, Math.min(30, parseInt(draft.satar, 10) || 5));
                  const cleanSurah =
                    draft.jadeedStartSurah != null && Number.isFinite(Number(draft.jadeedStartSurah))
                      ? Number(draft.jadeedStartSurah)
                      : null;
                  const cleanAyah =
                    cleanSurah != null
                      ? Math.max(0, Math.min(N_AYAT[cleanSurah], parseInt(draft.jadeedStartAyah, 10) || 0))
                      : null;
                  const nextCfg = {
                    ...draft,
                    satar: cleanSatar,
                    jadeedStartSurah: cleanSurah,
                    jadeedStartAyah: cleanAyah,
                  };
                  const init = getInitialJadeedStart(nextCfg);
                  let nextDays = days;
                  if (init && days[0] && days[0].sec.jadeed.surah == null && days[0].sec.jadeed.on) {
                    nextDays = clone(days);
                    nextDays[0].sec.jadeed.surah = init.s - 1;
                    setDays(nextDays);
                  }
                  setChildCfg(nextCfg);
                  editVersionRef.current += 1;
                  setDirty(true);
                  setSheet(null);
                  if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
                  const immediatePayload = buildSchedulePayload(nextCfg, nextDays);
                  persistToBackend(false, selectedStudentId, immediatePayload);
                }}
              >
                Save settings
              </button>
            </div>
          </>
        )}
      </div>

      {/* Customize Day Sheet */}
      <div className={`jf-sheet${sheet === 'custom' && customDraft ? ' open' : ''}`} role="dialog" aria-modal="true">
        {customDraft && (
          <>
            <div className="jf-grip" />
            <div className="jf-sheet-head">
              <h4>Customize Day {cur + 1}</h4>
              <button type="button" className="jf-close" aria-label="Close" onClick={() => setSheet(null)}>
                ✕
              </button>
            </div>
            <div className="jf-set">
              <div className="jf-step-title">
                <span>This day’s jadwal type</span>
              </div>
              {[
                [null, `Child default · ${childCfg.mode === 'juz' ? 'Juz-wise' : 'Surah-wise'}`, 'Use the type set for this child', '•'],
                ['juz', 'Juz-wise', 'Juz chips for this day', 'J'],
                ['surah', 'Surah-wise', 'Surah lists for this day', 'S'],
              ].map(([m, label, desc, ic]) => (
                <button
                  key={String(m)}
                  type="button"
                  className={`jf-opt${customDraft.mode === m ? ' sel' : ''}`}
                  onClick={() => setCustomDraft((d) => ({ ...d, mode: m }))}
                >
                  <span className="jf-badge">{ic}</span>
                  <span>
                    <b>{label}</b>
                    <small>{desc}</small>
                  </span>
                </button>
              ))}
              <div className="jf-toggle-row">
                <div>
                  <b>Show all 30 juz &amp; surahs</b>
                  <small>Off: only juz allowed for this child’s current juz</small>
                </div>
                <button
                  type="button"
                  className={`jf-switch${customDraft.showAll ? ' on' : ''}`}
                  aria-label="Show all"
                  onClick={() => setCustomDraft((d) => ({ ...d, showAll: !d.showAll }))}
                >
                  <i />
                </button>
              </div>
              <button
                type="button"
                className="jf-btn primary"
                onClick={() => {
                  mutateDay(cur, (d) => {
                    d.mode = customDraft.mode;
                    d.showAll = customDraft.showAll;
                  });
                  setSheet(null);
                  showToast(`Day ${cur + 1} customized`);
                }}
              >
                Apply to Day {cur + 1}
              </button>
              <button
                type="button"
                className="jf-btn ghost"
                style={{ marginTop: 10 }}
                onClick={() => {
                  mutateDay(cur, (d) => {
                    d.mode = null;
                    d.showAll = false;
                  });
                  setSheet(null);
                  showToast('Day reset to child default');
                }}
              >
                Reset this day
              </button>
            </div>
          </>
        )}
      </div>

      {/* Smart Multi-Select Copy Menu Sheet */}
      <div className={`jf-sheet${sheet === 'copy' ? ' open' : ''}`} role="dialog" aria-modal="true">
        <div className="jf-grip" />
        <div className="jf-sheet-head">
          <h4>Copy from Day {cur + 1}</h4>
          <button type="button" className="jf-close" aria-label="Close" onClick={() => setSheet(null)}>
            ✕
          </button>
        </div>
        <div className="jf-set">
          <div className="jf-copy-hint">Select one or more sections to copy together:</div>
          <div className="jf-copy-presets">
            {[
              { id: 'all', label: 'All 3', keys: ['murajah', 'jadeed', 'juzhali'] },
              { id: 'mj', label: 'Murajah + Juzhali', keys: ['murajah', 'juzhali'] },
              { id: 'mjd', label: 'Murajah + Jadeed', keys: ['murajah', 'jadeed'] },
              { id: 'jj', label: 'Jadeed + Juzhali', keys: ['jadeed', 'juzhali'] },
            ].map((p) => {
              const isMatch =
                copySel.length === p.keys.length && p.keys.every((k) => copySel.includes(k));
              return (
                <button
                  key={p.id}
                  type="button"
                  className={`jf-copy-chip${isMatch ? ' on' : ''}`}
                  onClick={() => setCopySel([...p.keys])}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          {SECTIONS.map((k) => {
            const checked = copySel.includes(k);
            return (
              <button
                key={k}
                type="button"
                role="checkbox"
                aria-checked={checked}
                className={`jf-opt jf-copy-opt${checked ? ' sel' : ''}`}
                onClick={() => {
                  setCopySel((prev) =>
                    prev.includes(k)
                      ? prev.filter((x) => x !== k)
                      : SECTIONS.filter((s) => s === k || prev.includes(s))
                  );
                }}
              >
                <span className="jf-badge">{LETTER[k]}</span>
                <span className="jf-copy-opt-body">
                  <b>{LABEL[k]}</b>
                  <small>{copySummary(k, curDay.sec[k])}</small>
                </span>
                <span className={`jf-copy-check${checked ? ' on' : ''}`} aria-hidden="true">
                  {checked && <Check size={13} strokeWidth={3.2} />}
                </span>
              </button>
            );
          })}

          {(() => {
            const ordered = SECTIONS.filter((s) => copySel.includes(s));
            const copyLabel =
              ordered.length === 3
                ? 'All 3 sections'
                : ordered.map((k) => LABEL[k]).join(' + ');
            return (
              <button
                type="button"
                className="jf-btn primary"
                style={{ marginTop: 8 }}
                disabled={ordered.length === 0}
                onClick={() => {
                  const data = {};
                  ordered.forEach((k) => {
                    data[k] = clone(curDay.sec[k]);
                  });
                  setClip({
                    k: ordered.length === 3 ? 'all' : ordered.length === 1 ? ordered[0] : 'multi',
                    keys: ordered,
                    label: copyLabel,
                    fromDay: cur + 1,
                    data,
                  });
                  setSheet(null);
                  showToast(`${copyLabel} copied from Day ${cur + 1}`);
                }}
              >
                {ordered.length === 0 ? 'Select at least 1 section' : `Copy ${copyLabel}`}
              </button>
            );
          })()}

          {clip && (
            <button
              type="button"
              className="jf-btn ghost"
              style={{ marginTop: 10 }}
              onClick={() => {
                setClip(null);
                setSheet(null);
                showToast('Clipboard cleared');
              }}
            >
              Clear clipboard
            </button>
          )}
        </div>
      </div>

      {/* Repeat 6-Day Cycle Sheet */}
      <div className={`jf-sheet${sheet === 'repeat' ? ' open' : ''}`} role="dialog" aria-modal="true">
        <div className="jf-grip" />
        <div className="jf-sheet-head">
          <h4>Repeat cycle</h4>
          <button type="button" className="jf-close" aria-label="Close" onClick={() => setSheet(null)}>
            ✕
          </button>
        </div>
        <div className="jf-set">
          <p className="jf-offnote" style={{ fontSize: 14, marginBottom: 16, lineHeight: 1.5 }}>
            Days {cur - CYCLE + 1}–{cur} will be copied into Days {cur + 1}–{Math.min(cur + CYCLE, count)}. The sections and day settings in those days will be replaced.
          </p>
          <button
            type="button"
            className="jf-btn primary"
            onClick={() => {
              setDays((prev) => {
                const next = clone(prev);
                for (let k = 0; k < CYCLE; k++) {
                  const target = cur + k;
                  if (target < count) next[target] = clone(next[cur - CYCLE + k] || mkDay());
                }
                return next;
              });
              editVersionRef.current += 1;
              setDirty(true);
              setSheet(null);
              showToast(`Cycle repeated into Days ${cur + 1}–${Math.min(cur + CYCLE, count)}`);
            }}
          >
            Repeat ↻
          </button>
          <button type="button" className="jf-btn ghost" style={{ marginTop: 10 }} onClick={() => setSheet(null)}>
            Cancel
          </button>
        </div>
      </div>

      {/* Premium Searchable Student Picker Sheet */}
      <div className={`jf-sheet${sheet === 'student' ? ' open' : ''}`} role="dialog" aria-modal="true">
        <div className="jf-grip" />
        <div className="jf-sheet-head">
          <h4>Select Student ({students.length})</h4>
          <button type="button" className="jf-close" aria-label="Close" onClick={() => setSheet(null)}>
            ✕
          </button>
        </div>
        <div className="jf-search">
          <Search size={16} style={{ color: 'var(--jf-muted)', flex: 'none' }} />
          <input
            type="search"
            placeholder="Search student name, ITS, or juz…"
            value={studentSearchQ}
            onChange={(e) => setStudentSearchQ(e.target.value)}
          />
          {studentSearchQ && (
            <button
              type="button"
              className="jf-search-clear"
              aria-label="Clear search"
              onClick={() => setStudentSearchQ('')}
            >
              ✕
            </button>
          )}
        </div>
        <div className="jf-list" role="listbox">
          {filteredStudents.length > 0 ? (
            filteredStudents.map((stu) => {
              const sid = String(stu.student_id || stu.id);
              const nm = stu.full_name || stu.name || 'Student';
              const isOn = sid === String(selectedStudentId);
              const wJuz =
                parseJuzNumber(stu?.latestResult?.wusool_juz) ||
                parseJuzNumber(stu?.wusool_juz) ||
                parseJuzNumber(stu?.juz);
              const itsNum = stu.its || stu.its_id || stu.student_id || '';
              return (
                <button
                  key={sid}
                  type="button"
                  role="option"
                  aria-selected={isOn}
                  className={`jf-stu-opt${isOn ? ' sel' : ''}`}
                  onClick={() => handleSelectStudent(sid)}
                >
                  <span className="jf-stu-opt-av">{nm.charAt(0).toUpperCase()}</span>
                  <span className="jf-stu-opt-info">
                    <b>{nm}</b>
                    <small>
                      {isOn
                        ? `Current Juz ${childCfg.juz} · ${childCfg.nizam === 'old' ? 'Old' : 'New'} · ${childCfg.mode === 'juz' ? 'Juz-wise' : 'Surah-wise'}`
                        : wJuz
                          ? `Wusool Juz ${wJuz}`
                          : 'Ready to fill'}
                      {itsNum ? ` · ID ${itsNum}` : ''}
                    </small>
                  </span>
                  {isOn ? (
                    <span className="jf-stu-opt-check">
                      <Check size={15} strokeWidth={2.8} />
                    </span>
                  ) : wJuz ? (
                    <span className="jf-stu-opt-badge">Juz {wJuz}</span>
                  ) : null}
                </button>
              );
            })
          ) : (
            <p className="jf-offnote" style={{ padding: '24px 16px', textAlign: 'center' }}>
              No students match “{studentSearchQ}”
            </p>
          )}
        </div>
      </div>

      {/* Toast */}
      <div className={`jf-toast${toastMsg ? ' show' : ''}`}>{toastMsg}</div>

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
}
