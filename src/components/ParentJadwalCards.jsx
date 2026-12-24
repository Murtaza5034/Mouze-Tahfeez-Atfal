import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Camera, Play, Loader2, Award, X, Lock, RotateCcw } from 'lucide-react';
import { supabase } from '../supabaseClient';
import { useFatemiCalendar, summarizeMiqaats } from '../fatemiCalendarApi';
import { SURAH_NAMES_EN } from '../quranPageMap';
import MiqaatPopup from '../MiqaatPopup';
import './ParentJadwalCards.css';

const DAY_NAMES_UPPER = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
const ENGLISH_HIJRI_MONTHS = [
  'Muharram', 'Safar', 'Rabi al-Awwal', 'Rabi al-Aakhar',
  'Jumada al-Ula', 'Jumada al-Ukhra', 'Rajab', 'Shabaan',
  'Ramadan', 'Shawwal', 'Zil Qaadah', 'Zil Hajjah'
];

const NO_VALUE = 'NO';
const MARKS_PER_ITEM = 10;
const DAY_MAX_MARKS = 40; // Juz/Murajah (10) + Juz Hali (10) + Jadeed (10) + Upload Proof (10)
const MAX_VIDEO_BYTES = 25 * 1024 * 1024; // 25 MB safety limit for video uploads
const PROGRESS_STORAGE_PREFIX = 'mauze_jadwal_progress_v2';
const PROGRESS_TABLE = 'jadwal_daily_progress';
const LESSON_KEYS = ['juz', 'juzhali', 'jadeed'];

// 7 unique transparent 3D gemstone PNGs — one distinct jewel for every day of the week
const DAY_GEMS = {
  SATURDAY:   { name: 'Emerald',    src: '/assets/gems/gem-week1-emerald.png',   glow: 'rgba(16, 185, 129, 0.52)',  spark: '#34d399' },
  SUNDAY:     { name: 'Ruby',       src: '/assets/gems/gem-week2-ruby.png',      glow: 'rgba(244, 63, 94, 0.52)',   spark: '#fb7185' },
  MONDAY:     { name: 'Sapphire',   src: '/assets/gems/gem-week3-sapphire.png',  glow: 'rgba(59, 130, 246, 0.52)',  spark: '#60a5fa' },
  TUESDAY:    { name: 'Diamond',    src: '/assets/gems/gem-week4-diamond.png',   glow: 'rgba(56, 189, 248, 0.55)',  spark: '#7dd3fc' },
  WEDNESDAY:  { name: 'Amethyst',   src: '/assets/gems/gem-day-amethyst.png',    glow: 'rgba(168, 85, 247, 0.52)',  spark: '#c084fc' },
  THURSDAY:   { name: 'Citrine',    src: '/assets/gems/gem-day-citrine.png',     glow: 'rgba(245, 158, 11, 0.55)',  spark: '#fbbf24' },
  FRIDAY:     { name: 'Aquamarine', src: '/assets/gems/gem-day-aquamarine.png',  glow: 'rgba(34, 211, 238, 0.52)',  spark: '#67e8f9' },
};

const FALLBACK_GEM_LIST = Object.values(DAY_GEMS);

const getDayGem = (dayName, idx = 0) => {
  const key = String(dayName || '').toUpperCase();
  if (DAY_GEMS[key]) return DAY_GEMS[key];
  return FALLBACK_GEM_LIST[idx % FALLBACK_GEM_LIST.length];
};

const GemImg = ({ gem, alt = '' }) => (
  <img
    src={gem.src}
    alt={alt}
    className="qj-gem-img"
    draggable={false}
    style={{ filter: `drop-shadow(0 4px 8px ${gem.glow})` }}
  />
);

// Local timezone YYYY-MM-DD formatter (prevents UTC shift after midnight)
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

/**
 * Weekly 7-day cycle: Saturday → Sunday → Monday → Tuesday → Wednesday → Thursday → Friday.
 * Rolls over automatically right at Saturday 00:00:00 local time.
 */
const getSatToFriWeekRange = (now = new Date()) => {
  const today = now.getDay(); // 0=Sun .. 6=Sat
  const daysSinceSat = (today + 1) % 7; // Sat=0, Sun=1 .. Fri=6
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
    days.push({
      date: toLocalISO(cursor),
      dateObj: new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate()),
      dayName: DAY_NAMES_UPPER[cursor.getDay()],
    });
    cursor.setDate(cursor.getDate() + 1);
  }
  if (days.length > 19) {
    days.pop();
  }
  return days;
};

const getFallbackHijriEnglish = (dateObj) => {
  try {
    const parts = new Intl.DateTimeFormat('en-u-ca-islamic-tbla-nu-latn', {
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
    }).formatToParts(dateObj);
    let d = parseInt(parts.find((p) => p.type === 'day')?.value || '0', 10);
    let m = parseInt(parts.find((p) => p.type === 'month')?.value || '0', 10);
    let y = parseInt(parts.find((p) => p.type === 'year')?.value || '0', 10);
    if (!d || !m || !y) return '';
    d += 1;
    const monthLengths = [30, 29, 30, 29, 30, 29, 30, 29, 30, 29, 30, 29];
    const isLeapYear = (y * 11 + 14) % 30 < 11;
    const currentMonthLen = m === 12 ? (isLeapYear ? 30 : 29) : monthLengths[m - 1];
    if (d > currentMonthLen) {
      d = 1;
      m += 1;
      if (m > 12) {
        m = 1;
        y += 1;
      }
    }
    return `${d} ${ENGLISH_HIJRI_MONTHS[m - 1] || ''} ${y} AH`;
  } catch {
    return '';
  }
};

const formatHijriDisplay = (hijriObj, dateObj) => {
  if (hijriObj?.date) {
    const parts = String(hijriObj.date).split('-');
    if (parts.length === 3) {
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10);
      const d = parseInt(parts[2], 10);
      if (!isNaN(y) && !isNaN(m) && !isNaN(d) && ENGLISH_HIJRI_MONTHS[m - 1]) {
        return `${d} ${ENGLISH_HIJRI_MONTHS[m - 1]} ${y} AH`;
      }
    }
  }
  if (hijriObj?.date_english) {
    return String(hijriObj.date_english).replace(/\s*AH\s*$/i, '') + ' AH';
  }
  return getFallbackHijriEnglish(dateObj);
};

// Formatters converting teacher-saved values into clean, readable strings
const formatJuzSummary = (row) => {
  if (!row) return { text: 'Not set', state: 'empty' };
  const raw = ['juz1', 'juz2', 'juz3', 'juz4']
    .map((k) => String(row[k] || '').trim())
    .filter(Boolean);
  if (raw.length === 0) return { text: 'Not set', state: 'empty' };
  const nonNo = raw.filter((v) => v.toUpperCase() !== NO_VALUE);
  if (nonNo.length === 0) return { text: 'NO', state: 'no' };

  const nums = nonNo.map((v) => {
    const m = v.match(/^(?:juz\s*)?(\d+)$/i);
    return m ? m[1] : null;
  });
  if (nums.every(Boolean)) {
    if (nums.length === 1) return { text: `Juz\u00A0${nums[0]}`, state: 'ok' };
    return { text: `Juz\u00A0${nums.join(' · ')}`, state: 'ok' };
  }

  const cleaned = nonNo.map((v) => {
    if (/^\d+$/.test(v)) return `Juz\u00A0${v}`;
    if (/^juz\s*\d+/i.test(v)) return v.replace(/^juz\s*/i, 'Juz\u00A0');
    return v;
  });
  return { text: cleaned.join(' · '), state: 'ok' };
};

const getValSizeClass = (text, state) => {
  if (state === 'empty') return ' qj-val-empty';
  if (state === 'no') return ' qj-val-no';
  const len = String(text || '').length;
  if (len > 38) return ' qj-val-xs';
  if (len > 26) return ' qj-val-sm';
  if (len > 16) return ' qj-val-md';
  return '';
};

const formatMurajahDisplay = (val) => {
  const clean = String(val || '').trim();
  if (!clean) return { text: 'Not set', state: 'empty' };
  if (clean.toUpperCase() === NO_VALUE) return { text: 'NO', state: 'no' };
  if (/\s+til\s+/i.test(clean)) {
    const parts = clean.split(/\s+til\s+/i).map((s) => s.trim());
    return { text: `${parts[0]} – ${parts[1] || parts[0]}`, state: 'ok' };
  }
  return { text: clean, state: 'ok' };
};

const formatJuzhaliDisplay = (val) => {
  const clean = String(val || '').trim();
  if (!clean) return { text: 'Not set', state: 'empty' };
  if (clean.toUpperCase() === NO_VALUE) return { text: 'NO', state: 'no' };
  if (/\s+til\s+/i.test(clean)) {
    const parts = clean.split(/\s+til\s+/i).map((s) => s.trim());
    return { text: `${parts[0]} – ${parts[1] || parts[0]}`, state: 'ok' };
  }
  if (/^\d+\s*:\s*\d+$/.test(clean)) {
    const [from, to] = clean.split(':').map((s) => s.trim());
    return { text: `Pages ${from}–${to}`, state: 'ok' };
  }
  if (/^\d+$/.test(clean)) {
    return { text: `Page ${clean}`, state: 'ok' };
  }
  return { text: clean, state: 'ok' };
};

const formatJadeedDisplay = (val) => {
  const clean = String(val || '').trim();
  if (!clean) return { text: 'Not set', state: 'empty' };
  if (clean.toUpperCase() === NO_VALUE) return { text: 'NO', state: 'no' };
  const parts = clean.split(':');
  if (parts.length === 2 && /^\d+$/.test(parts[0].trim()) && parts[1].trim()) {
    const surahNum = parseInt(parts[0].trim(), 10);
    const ayahPart = parts[1].trim();
    const surahName = SURAH_NAMES_EN[surahNum - 1] || `Surah ${surahNum}`;
    return {
      text: ayahPart.includes('-') ? `${surahName} ${ayahPart.replace('-', '–')}` : `${surahName} · Ayah ${ayahPart}`,
      state: 'ok',
    };
  }
  return { text: clean, state: 'ok' };
};

const weekdayFormatter = new Intl.DateTimeFormat('en-GB', { weekday: 'long' });
const dateFormatter = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const shortDateFormatter = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });

const EMPTY_PROGRESS = { gems: {}, proofs: {} };

const normalizeProgress = (raw) => {
  if (!raw || typeof raw !== 'object') return { gems: {}, proofs: {} };
  const gems = raw.gems && typeof raw.gems === 'object' ? { ...raw.gems } : {};
  const proofs = raw.proofs && typeof raw.proofs === 'object' ? { ...raw.proofs } : {};
  return { gems, proofs };
};

const loadLocalProgress = (storageKey) => {
  try {
    const raw = localStorage.getItem(storageKey);
    return normalizeProgress(raw ? JSON.parse(raw) : null);
  } catch {
    return EMPTY_PROGRESS;
  }
};

const saveLocalProgress = (storageKey, data) => {
  try {
    localStorage.setItem(storageKey, JSON.stringify(data));
  } catch {
    // ignore storage quota errors (DB still persists!)
  }
};

// Pure score calculator across the entire active cycle
const computeTotals = (progress, validDatesSet) => {
  let gemCount = 0;
  let uploadCount = 0;
  const gems = progress?.gems || {};
  const proofs = progress?.proofs || {};

  Object.entries(gems).forEach(([key, val]) => {
    if (!val) return;
    const datePart = key.split('::')[0];
    if (!validDatesSet || validDatesSet.has(datePart)) {
      gemCount += 1;
    }
  });

  Object.entries(proofs).forEach(([dateKey, proof]) => {
    if (!proof || !proof.url) return;
    if (!validDatesSet || validDatesSet.has(dateKey)) {
      uploadCount += 1;
    }
  });

  const gemMarks = gemCount * MARKS_PER_ITEM;
  const uploadMarks = uploadCount * MARKS_PER_ITEM;
  return {
    gemCount,
    uploadCount,
    gemMarks,
    uploadMarks,
    totalMarks: gemMarks + uploadMarks,
  };
};

export default function ParentJadwalCards({
  studentId,
  studentName,
  jadwalSettings: propJadwalSettings,
  isDarkMode = false,
  isKibar = false,
  reduceAnimations = false,
}) {
  // Re-evaluate automatically at local midnight (Saturday 12:00 AM flips all 7 cards live)
  const [todayTick, setTodayTick] = useState(() => toLocalISO(new Date()));

  useEffect(() => {
    const scheduleNextMidnight = () => {
      const now = new Date();
      const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
      const ms = Math.max(1000, next.getTime() - now.getTime());
      return window.setTimeout(() => {
        setTodayTick(toLocalISO(new Date()));
        timerRef.current = scheduleNextMidnight();
      }, ms);
    };
    const timerRef = { current: scheduleNextMidnight() };
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        const nowIso = toLocalISO(new Date());
        setTodayTick((prev) => (prev === nowIso ? prev : nowIso));
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  // Live jadwal_settings (linked directly to Admin Weekly / Vacation Jadwal from–till setting)
  const [liveSettings, setLiveSettings] = useState(() => {
    const s = Array.isArray(propJadwalSettings) ? propJadwalSettings[0] : propJadwalSettings;
    return s && Object.keys(s).length > 0 ? s : null;
  });

  useEffect(() => {
    const s = Array.isArray(propJadwalSettings) ? propJadwalSettings[0] : propJadwalSettings;
    if (s && Object.keys(s).length > 0) {
      setLiveSettings(s);
    }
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
        if (active && res.data) {
          setLiveSettings(res.data);
        }
      } catch (e) {
        console.warn('ParentJadwalCards settings fetch failed:', e);
      }
    };
    fetchSettings();

    const channel = supabase
      .channel(`parent-home-jadwal-settings-${settingsTable}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: settingsTable, filter: 'id=eq.1' },
        (payload) => {
          if (!active) return;
          if (payload?.new && Object.keys(payload.new).length > 0) {
            setLiveSettings(payload.new);
          } else {
            fetchSettings();
          }
        }
      )
      .subscribe();

    const onVisible = () => {
      if (document.visibilityState === 'visible') fetchSettings();
    };
    const onFocus = () => fetchSettings();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onFocus);
    const pollTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') fetchSettings();
    }, 15000);

    return () => {
      active = false;
      supabase.removeChannel(channel);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onFocus);
      window.clearInterval(pollTimer);
    };
  }, [settingsTable, isKibar]);

  const effectiveSettings =
    liveSettings || (Array.isArray(propJadwalSettings) ? propJadwalSettings[0] : propJadwalSettings) || {};
  const isMiqaatMode =
    effectiveSettings.jadwal_type === 'miqaat' &&
    Boolean(effectiveSettings.jadwal_week_start) &&
    Boolean(effectiveSettings.jadwal_week_end);

  const range = useMemo(() => {
    if (isMiqaatMode) {
      const built = buildDaysFromRange(effectiveSettings.jadwal_week_start, effectiveSettings.jadwal_week_end);
      if (built && built.length > 0) {
        return {
          mode: 'miqaat',
          weekStart: built[0].date,
          weekEnd: built[built.length - 1].date,
          days: built,
          cycleKey: `miqaat_${effectiveSettings.jadwal_week_start}_${effectiveSettings.jadwal_week_end}`,
        };
      }
    }
    const todayDate = parseLocalDate(todayTick) || new Date();
    const wk = getSatToFriWeekRange(todayDate);
    const built = buildDaysFromRange(wk.weekStart, wk.weekEnd) || [];
    return {
      mode: 'weekly',
      weekStart: wk.weekStart,
      weekEnd: wk.weekEnd,
      days: built,
      cycleKey: `weekly_${wk.weekStart}`,
    };
  }, [isMiqaatMode, effectiveSettings.jadwal_week_start, effectiveSettings.jadwal_week_end, todayTick]);

  const validDatesSet = useMemo(() => new Set(range.days.map((d) => d.date)), [range.days]);
  const maxCycleMarks = Math.max(DAY_MAX_MARKS, range.days.length * DAY_MAX_MARKS);

  // Fatemi Hijri calendar & Miqaat events
  const { fatemiData } = useFatemiCalendar(range.weekStart, range.weekEnd);

  // Child's Jadwal filled by teacher (from `jadawal` table + realtime updates)
  const [scheduleData, setScheduleData] = useState({});
  const [jadwalMode, setJadwalMode] = useState('juz-wise');
  const [loading, setLoading] = useState(true);

  const fetchChildJadwal = useCallback(async () => {
    if (!studentId) {
      setScheduleData({});
      setLoading(false);
      return;
    }
    try {
      const { data, error } = await supabase
        .from('jadawal')
        .select('schedule_data')
        .eq('student_id', String(studentId))
        .maybeSingle();

      if (error && error.code !== 'PGRST116') {
        console.warn('ParentJadwalCards fetch error:', error);
      } else if (data?.schedule_data) {
        setJadwalMode(data.schedule_data._mode || 'juz-wise');
        setScheduleData(data.schedule_data);
      } else {
        setScheduleData({});
        setJadwalMode('juz-wise');
      }
    } catch (e) {
      console.warn('ParentJadwalCards error:', e);
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useEffect(() => {
    setLoading(true);
    fetchChildJadwal();
  }, [fetchChildJadwal]);

  useEffect(() => {
    if (!studentId) return undefined;
    const sid = String(studentId);
    const channel = supabase
      .channel(`parent-home-jadwal-data-${sid}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'jadawal', filter: `student_id=eq.${sid}` },
        () => {
          fetchChildJadwal();
        }
      )
      .subscribe();

    const onVisible = () => {
      if (document.visibilityState === 'visible') fetchChildJadwal();
    };
    const onFocus = () => fetchChildJadwal();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onFocus);
    const pollTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') fetchChildJadwal();
    }, 15000);

    return () => {
      supabase.removeChannel(channel);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onFocus);
      window.clearInterval(pollTimer);
    };
  }, [studentId, fetchChildJadwal]);

  // Persistent Progress (3 lesson gems/day + photo/video proof/day)
  // Saved locally for instant UX AND synced to Oracle PostgreSQL `jadwal_daily_progress`
  const storageKey = `${PROGRESS_STORAGE_PREFIX}_${String(studentId || 'guest')}_${range.cycleKey}`;
  const dbDocId = `${String(studentId || 'guest')}_${range.cycleKey}`;
  const [progress, setProgress] = useState(() => loadLocalProgress(storageKey));
  const [doneGems, setDoneGems] = useState(() => loadLocalProgress(storageKey).gems);
  const [flyingHidden, setFlyingHidden] = useState({});
  const [uploadingDay, setUploadingDay] = useState({});
  const [uploadErrors, setUploadErrors] = useState({});
  const [lightboxProof, setLightboxProof] = useState(null);

  const initialTotals = useMemo(
    () => computeTotals(loadLocalProgress(storageKey), validDatesSet),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [storageKey]
  );
  const [displayTotal, setDisplayTotal] = useState(initialTotals.totalMarks);
  const [pulsingCardIdx, setPulsingCardIdx] = useState(null);

  // Persist helper (local + Oracle DB)
  const persistProgress = useCallback(
    async (nextProgress) => {
      const stamped = { ...nextProgress, _updatedAt: Date.now() };
      saveLocalProgress(storageKey, stamped);
      if (!studentId) return;
      try {
        await supabase.from(PROGRESS_TABLE).upsert(
          {
            id: dbDocId,
            student_id: String(studentId),
            cycle_key: range.cycleKey,
            progress_data: stamped,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'id' }
        );
      } catch (err) {
        console.warn('Progress DB sync skipped:', err?.message || err);
      }
    },
    [storageKey, dbDocId, studentId, range.cycleKey]
  );

  // Load local immediately, then sync with Oracle DB record on student/cycle change
  useEffect(() => {
    const localRaw = (() => {
      try {
        return JSON.parse(localStorage.getItem(storageKey) || 'null');
      } catch {
        return null;
      }
    })();
    const local = normalizeProgress(localRaw);
    const localTs = Number(localRaw?._updatedAt || 0);
    setProgress(local);
    setDoneGems(local.gems);
    setFlyingHidden({});
    setUploadErrors({});
    setDisplayTotal(computeTotals(local, validDatesSet).totalMarks);

    if (!studentId) return undefined;
    let active = true;
    (async () => {
      try {
        const { data, error } = await supabase
          .from(PROGRESS_TABLE)
          .select('progress_data')
          .eq('id', dbDocId)
          .maybeSingle();
        if (!active || error || !data?.progress_data) return;
        const remoteTs = Number(data.progress_data?._updatedAt || 0);
        const remote = normalizeProgress(data.progress_data);
        const chosen =
          remoteTs >= localTs ? remote : local;
        setProgress(chosen);
        setDoneGems(chosen.gems);
        saveLocalProgress(storageKey, { ...chosen, _updatedAt: Math.max(remoteTs, localTs) });
        setDisplayTotal(computeTotals(chosen, validDatesSet).totalMarks);
      } catch {
        // stay on local seamlessly
      }
    })();

    return () => {
      active = false;
    };
  }, [storageKey, dbDocId, studentId, validDatesSet]);

  const totals = useMemo(() => computeTotals(progress, validDatesSet), [progress, validDatesSet]);
  const cyclePct = Math.min(100, Math.round((totals.totalMarks / maxCycleMarks) * 100));

  // Refs for scroll tracking, animations, file inputs, and cleanup
  const trackRef = useRef(null);
  const cardRefs = useRef([]);
  const fileInputRefs = useRef({});
  const countRafRef = useRef(null);
  const pulseTimerRef = useRef(null);
  const activeNodesRef = useRef(new Set());
  const autoScrolledKeyRef = useRef('');
  const [activeIdx, setActiveIdx] = useState(0);
  const [miqaatPopup, setMiqaatPopup] = useState(null);

  useEffect(() => {
    return () => {
      if (countRafRef.current) cancelAnimationFrame(countRafRef.current);
      if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
      activeNodesRef.current.forEach((node) => {
        try {
          node.remove();
        } catch {
          // ignore
        }
      });
      activeNodesRef.current.clear();
    };
  }, []);

  const getTrackPaddingLeft = useCallback(() => {
    const track = trackRef.current;
    if (!track) return 14;
    const pl = parseFloat(window.getComputedStyle(track).paddingLeft);
    return Number.isFinite(pl) ? pl : 14;
  }, []);

  const updateActiveDot = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    const children = track.children;
    if (!children.length) return;
    const padLeft = getTrackPaddingLeft();
    let best = 0;
    let minDist = Infinity;
    for (let i = 0; i < children.length; i++) {
      const dist = Math.abs(children[i].offsetLeft - padLeft - track.scrollLeft);
      if (dist < minDist) {
        minDist = dist;
        best = i;
      }
    }
    setActiveIdx(best);
  }, [getTrackPaddingLeft]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return undefined;
    let rafId = 0;
    const onScroll = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(updateActiveDot);
    };
    track.addEventListener('scroll', onScroll, { passive: true });
    updateActiveDot();
    return () => {
      track.removeEventListener('scroll', onScroll);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [updateActiveDot, range.days.length]);

  const goToCard = useCallback(
    (idx) => {
      const track = trackRef.current;
      if (!track) return;
      const clamped = Math.max(0, Math.min(range.days.length - 1, idx));
      const el = track.children[clamped];
      if (!el) return;
      track.scrollTo({ left: el.offsetLeft - getTrackPaddingLeft(), behavior: 'smooth' });
    },
    [range.days.length, getTrackPaddingLeft]
  );

  useEffect(() => {
    if (loading || !range.days.length) return;
    const scrollKey = `${range.cycleKey}_${todayTick}`;
    if (autoScrolledKeyRef.current === scrollKey) return;
    autoScrolledKeyRef.current = scrollKey;
    const todayIndex = range.days.findIndex((d) => d.date === todayTick);
    if (todayIndex > 0) {
      window.setTimeout(() => {
        const track = trackRef.current;
        const el = track?.children?.[todayIndex];
        if (track && el) {
          track.scrollTo({ left: el.offsetLeft - getTrackPaddingLeft(), behavior: 'smooth' });
          setActiveIdx(todayIndex);
        }
      }, 120);
    } else {
      const track = trackRef.current;
      if (track) track.scrollTo({ left: 0, behavior: 'auto' });
      setActiveIdx(0);
    }
  }, [loading, range.cycleKey, range.days, todayTick, getTrackPaddingLeft]);

  // Smooth count-up animation for total marks pill
  const animateTotalUp = useCallback((from, to) => {
    if (countRafRef.current) cancelAnimationFrame(countRafRef.current);
    const t0 = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - t0) / 550);
      const val = Math.round(from + (to - from) * (1 - Math.pow(1 - p, 3)));
      setDisplayTotal(val);
      if (p < 1) {
        countRafRef.current = requestAnimationFrame(step);
      }
    };
    countRafRef.current = requestAnimationFrame(step);
  }, []);

  const spawnBurst = useCallback((x, y, sparkColor = '#e8c978') => {
    for (let k = 0; k < 10; k++) {
      const spark = document.createElement('i');
      spark.className = 'qj-spark';
      spark.style.left = `${x - 3}px`;
      spark.style.top = `${y - 3}px`;
      spark.style.background = sparkColor;
      spark.style.boxShadow = `0 0 8px ${sparkColor}`;
      document.body.appendChild(spark);
      activeNodesRef.current.add(spark);
      const angle = (k / 10) * Math.PI * 2;
      const radius = 24 + Math.random() * 16;
      const anim = spark.animate(
        [
          { transform: 'translate(0,0) scale(1)', opacity: 1 },
          {
            transform: `translate(${Math.cos(angle) * radius}px, ${Math.sin(angle) * radius}px) scale(0)`,
            opacity: 0,
          },
        ],
        { duration: 620, easing: 'ease-out' }
      );
      anim.onfinish = () => {
        activeNodesRef.current.delete(spark);
        spark.remove();
      };
    }
  }, []);

  const spawnPlusTenToast = useCallback((x, y, label = '+10') => {
    const toast = document.createElement('div');
    toast.className = 'qj-plus-toast';
    toast.textContent = label;
    toast.style.left = `${x - 20}px`;
    toast.style.top = `${y - 16}px`;
    document.body.appendChild(toast);
    activeNodesRef.current.add(toast);
    const anim = toast.animate(
      [
        { transform: 'translateY(4px) scale(0.75)', opacity: 0 },
        { transform: 'translateY(-18px) scale(1.08)', opacity: 1, offset: 0.3 },
        { transform: 'translateY(-44px) scale(0.95)', opacity: 0 },
      ],
      { duration: 900, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
    );
    anim.onfinish = () => {
      activeNodesRef.current.delete(toast);
      toast.remove();
    };
  }, []);

  // Reusable celebration flight from any source element to card's top-right Total pill
  const launchGemCelebration = useCallback(
    (cardIdx, srcEl, gem, prevTotal, nextTotal, onLand, toastText = '+10') => {
      const cardEl = cardRefs.current[cardIdx];
      const targetEl = cardEl?.querySelector('.qj-pi');
      const prefersReduced =
        reduceAnimations ||
        (typeof window !== 'undefined' &&
          window.matchMedia &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches);

      if (!cardEl || !targetEl || !srcEl || prefersReduced) {
        onLand?.();
        animateTotalUp(prevTotal, nextTotal);
        if (targetEl) {
          const r = targetEl.getBoundingClientRect();
          spawnPlusTenToast(r.left + r.width / 2, r.top, toastText);
        }
        return;
      }

      const srcRect = srcEl.getBoundingClientRect();
      const tgtRect = targetEl.getBoundingClientRect();

      const fly = document.createElement('div');
      fly.className = 'qj-fly';
      const size = Math.max(32, Math.min(44, srcRect.width || 36));
      fly.style.left = `${srcRect.left + srcRect.width / 2 - size / 2}px`;
      fly.style.top = `${srcRect.top + srcRect.height / 2 - size / 2}px`;
      fly.style.width = `${size}px`;
      fly.style.height = `${size}px`;
      const flyImg = document.createElement('img');
      flyImg.src = gem.src;
      flyImg.alt = '';
      flyImg.style.width = '100%';
      flyImg.style.height = '100%';
      flyImg.style.objectFit = 'contain';
      flyImg.style.display = 'block';
      flyImg.style.filter = `drop-shadow(0 8px 14px ${gem.glow})`;
      fly.appendChild(flyImg);
      document.body.appendChild(fly);
      activeNodesRef.current.add(fly);

      const dx = tgtRect.left + tgtRect.width / 2 - (srcRect.left + srcRect.width / 2);
      const dy = tgtRect.top + tgtRect.height / 2 - (srcRect.top + srcRect.height / 2);

      const anim = fly.animate(
        [
          { transform: 'translate(0,0) scale(1) rotate(0deg)', offset: 0 },
          { transform: `translate(${dx * 0.25}px, ${dy * 0.25 - 42}px) scale(1.42) rotate(120deg)`, offset: 0.35 },
          { transform: `translate(${dx * 0.7}px, ${dy * 0.7 - 16}px) scale(1) rotate(260deg)`, offset: 0.75 },
          { transform: `translate(${dx}px, ${dy}px) scale(.52) rotate(360deg)`, opacity: 0.95, offset: 1 },
        ],
        {
          duration: 850,
          easing: 'cubic-bezier(.5,.05,.3,1)',
          fill: 'forwards',
        }
      );

      anim.onfinish = () => {
        activeNodesRef.current.delete(fly);
        fly.remove();
        onLand?.();

        setPulsingCardIdx(null);
        if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
        requestAnimationFrame(() => {
          setPulsingCardIdx(cardIdx);
          pulseTimerRef.current = window.setTimeout(() => setPulsingCardIdx(null), 700);
        });

        animateTotalUp(prevTotal, nextTotal);
        const endRect = targetEl.getBoundingClientRect();
        spawnBurst(endRect.left + endRect.width / 2, endRect.top + endRect.height / 2, gem.spark);
        spawnPlusTenToast(endRect.left + endRect.width / 2, endRect.top - 4, toastText);
      };
    },
    [reduceAnimations, animateTotalUp, spawnBurst, spawnPlusTenToast]
  );

  // Tap an individual lesson gem (Juz/Murajah, Juz Hali, or Jadeed) → +10 marks
  // Blocked automatically once that day passes 12:00 AM local time
  const handleCollectLessonGem = useCallback(
    (dayDate, lessonKey, cardIdx, btnEl, gem) => {
      if (dayDate < todayTick) return;
      const gemKey = `${dayDate}::${lessonKey}`;
      if (progress.gems[gemKey]) return;

      const prevTotal = computeTotals(progress, validDatesSet).totalMarks;
      const nextProgress = {
        ...progress,
        gems: { ...progress.gems, [gemKey]: 1 },
      };
      const nextTotal = prevTotal + MARKS_PER_ITEM;

      setProgress(nextProgress);
      setFlyingHidden((prev) => ({ ...prev, [gemKey]: true }));
      persistProgress(nextProgress);

      launchGemCelebration(
        cardIdx,
        btnEl,
        gem,
        prevTotal,
        nextTotal,
        () => setDoneGems((prev) => ({ ...prev, [gemKey]: 1 })),
        '+10'
      );
    },
    [todayTick, progress, validDatesSet, persistProgress, launchGemCelebration]
  );

  // Upload photo or video proof for a day → awards extra +10 bonus marks!
  const handleProofFileChange = useCallback(
    async (dayDate, cardIdx, gem, event) => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file || dayDate < todayTick) return;

      const isVideo = String(file.type || '').startsWith('video/');
      const isImage = String(file.type || '').startsWith('image/');
      if (!isVideo && !isImage) {
        setUploadErrors((prev) => ({ ...prev, [dayDate]: 'Please choose a photo or video file.' }));
        return;
      }
      if (isVideo && file.size > MAX_VIDEO_BYTES) {
        setUploadErrors((prev) => ({ ...prev, [dayDate]: 'Video must be under 25 MB.' }));
        return;
      }

      setUploadErrors((prev) => ({ ...prev, [dayDate]: '' }));
      setUploadingDay((prev) => ({ ...prev, [dayDate]: true }));

      try {
        const safeName = String(file.name || (isVideo ? 'proof.mp4' : 'proof.jpg')).replace(/[^a-zA-Z0-9._-]/g, '_');
        const filePath = `${String(studentId || 'guest')}/${dayDate}_${Date.now()}_${safeName}`;
        const { data: uploaded, error } = await supabase.storage
          .from('jadwal_proofs')
          .upload(filePath, file, {
            contentType: file.type || (isVideo ? 'video/mp4' : 'image/jpeg'),
            upsert: true,
          });

        if (error || !uploaded?.publicUrl) {
          throw new Error(error?.message || 'Upload failed.');
        }

        const hadProofBefore = Boolean(progress.proofs[dayDate]?.url);
        const prevTotal = computeTotals(progress, validDatesSet).totalMarks;

        const nextProgress = {
          ...progress,
          proofs: {
            ...progress.proofs,
            [dayDate]: {
              url: uploaded.publicUrl,
              mediaId: uploaded.mediaId || null,
              type: isVideo ? 'video' : 'image',
              name: file.name || (isVideo ? 'Video proof' : 'Photo proof'),
              uploadedAt: new Date().toISOString(),
            },
          },
        };
        const nextTotal = hadProofBefore ? prevTotal : prevTotal + MARKS_PER_ITEM;

        setProgress(nextProgress);
        await persistProgress(nextProgress);

        if (!hadProofBefore) {
          const uploadEl = cardRefs.current[cardIdx]?.querySelector('.qj-upload-card');
          launchGemCelebration(cardIdx, uploadEl, gem, prevTotal, nextTotal, null, '+10 BONUS');
        }
      } catch (err) {
        setUploadErrors((prev) => ({ ...prev, [dayDate]: err?.message || 'Could not upload file.' }));
      } finally {
        setUploadingDay((prev) => ({ ...prev, [dayDate]: false }));
      }
    },
    [todayTick, studentId, progress, validDatesSet, persistProgress, launchGemCelebration]
  );

  // Remove uploaded proof (deducts its +10 bonus marks cleanly)
  const handleRemoveProof = useCallback(
    async (dayDate) => {
      if (dayDate < todayTick || !progress.proofs[dayDate]) return;
      const prevTotal = computeTotals(progress, validDatesSet).totalMarks;
      const nextProofs = { ...progress.proofs };
      delete nextProofs[dayDate];
      const nextProgress = { ...progress, proofs: nextProofs };
      const nextTotal = Math.max(0, prevTotal - MARKS_PER_ITEM);

      setProgress(nextProgress);
      animateTotalUp(prevTotal, nextTotal);
      await persistProgress(nextProgress);
    },
    [todayTick, progress, validDatesSet, animateTotalUp, persistProgress]
  );

  // Reset a single day card's gems & proof (keeps all other cards untouched)
  const handleResetDay = useCallback(
    async (dayDate, dayLabel, dayMarks) => {
      if (dayDate < todayTick || dayMarks <= 0) return;
      if (typeof window !== 'undefined' && !window.confirm(`Reset ${dayLabel}'s gems and proof?`)) {
        return;
      }
      const prevTotal = computeTotals(progress, validDatesSet).totalMarks;
      const nextGems = { ...progress.gems };
      const nextDone = { ...doneGems };
      const nextHidden = { ...flyingHidden };
      LESSON_KEYS.forEach((k) => {
        const key = `${dayDate}::${k}`;
        delete nextGems[key];
        delete nextDone[key];
        delete nextHidden[key];
      });
      const nextProofs = { ...progress.proofs };
      delete nextProofs[dayDate];

      const nextProgress = { gems: nextGems, proofs: nextProofs };
      const nextTotal = computeTotals(nextProgress, validDatesSet).totalMarks;

      setProgress(nextProgress);
      setDoneGems(nextDone);
      setFlyingHidden(nextHidden);
      setUploadErrors((prev) => ({ ...prev, [dayDate]: '' }));
      animateTotalUp(prevTotal, nextTotal);
      await persistProgress(nextProgress);
    },
    [todayTick, progress, doneGems, flyingHidden, validDatesSet, animateTotalUp, persistProgress]
  );

  const handleResetCycle = useCallback(async () => {
    if (totals.totalMarks === 0) return;
    if (typeof window !== 'undefined' && !window.confirm('Reset all gems and marks for this cycle?')) {
      return;
    }
    const empty = { gems: {}, proofs: {} };
    setProgress(empty);
    setDoneGems({});
    setFlyingHidden({});
    setUploadErrors({});
    setDisplayTotal(0);
    await persistProgress(empty);
  }, [totals.totalMarks, persistProgress]);

  const dateRangeLabel = useMemo(() => {
    const s = parseLocalDate(range.weekStart);
    const e = parseLocalDate(range.weekEnd);
    if (!s || !e) return '';
    return `${shortDateFormatter.format(s)} – ${shortDateFormatter.format(e)}`;
  }, [range.weekStart, range.weekEnd]);

  const rowsForDay = useCallback(
    (dayObj, idx) => {
      const keyWithIdx = idx >= 6 ? `${dayObj.dayName}_${idx}` : dayObj.dayName;
      const row = scheduleData[keyWithIdx] || scheduleData[dayObj.dayName] || {};
      if (jadwalMode === 'surah-wise') {
        return [
          { key: 'juz', iconSrc: '/assets/jadwal-icons/murajah.png', iconAlt: 'Murajah', label: 'Murajah', ...formatMurajahDisplay(row.murajah) },
          { key: 'juzhali', iconSrc: '/assets/jadwal-icons/juzhali-pages.png', iconAlt: 'Juz Hali pages', label: 'Juz Hali', ...formatJuzhaliDisplay(row.juzhali) },
          { key: 'jadeed', iconSrc: '/assets/jadwal-icons/jadeed-new-page.png', iconAlt: 'Jadeed new page', label: 'Jadeed', ...formatJadeedDisplay(row.jadeed) },
        ];
      }
      return [
        { key: 'juz', iconSrc: '/assets/jadwal-icons/murajah.png', iconAlt: 'Juz recitation', label: 'Juz', ...formatJuzSummary(row) },
        { key: 'juzhali', iconSrc: '/assets/jadwal-icons/juzhali-pages.png', iconAlt: 'Juz Hali pages', label: 'Juz Hali', ...formatJuzhaliDisplay(row.juzhali) },
        { key: 'jadeed', iconSrc: '/assets/jadwal-icons/jadeed-new-page.png', iconAlt: 'Jadeed new page', label: 'Jadeed', ...formatJadeedDisplay(row.jadeed) },
      ];
    },
    [scheduleData, jadwalMode]
  );

  return (
    <section
      className={`qj-wrap${isDarkMode ? ' qj-dark' : ''}${reduceAnimations ? ' qj-reduce-motion' : ''}`}
      aria-label="Quran Jadwal"
    >
      <header className="qj-header">
        <div className="qj-header-top">
          <div className="qj-header-text">
            <div className="qj-eyebrow">
              <small>Quran Jadwal</small>
              {range.mode === 'miqaat' && <span className="qj-mode-pill">Vacation</span>}
            </div>
            <h2 className="qj-title">{range.mode === 'miqaat' ? 'Vacation Jadwal' : 'This Week'}</h2>
          </div>
          <div className="qj-nav">
            <button
              type="button"
              aria-label="Previous day"
              onClick={() => goToCard(activeIdx - 1)}
              disabled={activeIdx <= 0}
            >
              ‹
            </button>
            <button
              type="button"
              aria-label="Next day"
              onClick={() => goToCard(activeIdx + 1)}
              disabled={activeIdx >= range.days.length - 1}
            >
              ›
            </button>
          </div>
        </div>
        {dateRangeLabel && (
          <p className="qj-range-sub">
            <span className="qj-range-meta">
              {dateRangeLabel}
              {range.mode === 'miqaat' ? ` · ${range.days.length} Days` : ' · Sat – Fri'}
            </span>
            {studentName ? ` · ${studentName}` : ''}
            {!loading && (
              <>
                {' '}
                <span className="qj-jadwal-mode-badge">
                  {jadwalMode === 'surah-wise' ? 'Surah Wise' : 'Juz Wise'}
                </span>
              </>
            )}
          </p>
        )}
      </header>

      {/* Premium Total Marks Summary Banner */}
      <div className="qj-summary-bar" aria-live="polite">
        <div className="qj-summary-top">
          <div className="qj-summary-score">
            <span className="qj-summary-lbl">
              <Award size={12} /> Total
            </span>
            <span className="qj-summary-num">{displayTotal}</span>
            <span className="qj-summary-max">/ {maxCycleMarks} marks</span>
          </div>
          <div className="qj-summary-chips">
            <span className="qj-summary-chip">
              Gems <strong>{totals.gemMarks}</strong>
            </span>
            <span className="qj-summary-chip">
              Proofs <strong>{totals.uploadMarks}</strong>
            </span>
          </div>
        </div>
        <div className="qj-summary-progress" role="progressbar" aria-valuenow={cyclePct} aria-valuemin={0} aria-valuemax={100}>
          <div className="qj-summary-fill" style={{ width: `${cyclePct}%` }} />
        </div>
      </div>

      <div className="qj-track" ref={trackRef}>
        {range.days.map((dayObj, idx) => {
          const isToday = dayObj.date === todayTick;
          const isPast = dayObj.date < todayTick;
          const dayApi = fatemiData?.[dayObj.date];
          const hijriText = formatHijriDisplay(dayApi?.hijri, dayObj.dateObj);
          const miqaats = dayApi?.miqaats || [];
          const miqaatSummary = miqaats.length ? summarizeMiqaats(miqaats) : null;
          const lessonRows = rowsForDay(dayObj, idx);
          const dayLabel = weekdayFormatter.format(dayObj.dateObj);
          const dayGem = getDayGem(dayObj.dayName, idx);

          const proof = progress.proofs[dayObj.date];
          const isUploading = Boolean(uploadingDay[dayObj.date]);
          const uploadErr = uploadErrors[dayObj.date];

          const dayGemMarks = LESSON_KEYS.reduce(
            (sum, k) => sum + (progress.gems[`${dayObj.date}::${k}`] ? MARKS_PER_ITEM : 0),
            0
          );
          const dayProofMarks = proof?.url ? MARKS_PER_ITEM : 0;
          const dayMarks = dayGemMarks + dayProofMarks;
          const dayPct = Math.min(100, Math.round((dayMarks / DAY_MAX_MARKS) * 100));
          const isDayComplete = dayMarks >= DAY_MAX_MARKS;

          return (
            <article
              key={dayObj.date}
              ref={(el) => {
                cardRefs.current[idx] = el;
              }}
              className={`qj-card${isToday ? ' qj-card-today' : ''}${isDayComplete ? ' qj-card-complete' : ''}${isPast ? ' qj-card-locked' : ''}`}
            >
              <div className="qj-top">
                <div className="qj-day">{dayLabel}</div>
                <div className={`qj-pill${pulsingCardIdx === idx ? ' qj-pulse' : ''}`}>
                  <span className="qj-pi">
                    <GemImg gem={dayGem} />
                  </span>
                  <div>
                    <small>Marks</small>
                    <b className="qj-num">{displayTotal}</b>
                  </div>
                </div>
              </div>

              <div className="qj-dates">
                {dateFormatter.format(dayObj.dateObj)}
                <div className="qj-hijri">{hijriText}</div>
                {(isToday || isPast || miqaats.length > 0) && (
                  <div className="qj-badges-row">
                    {isToday && <span className="qj-badge">Today</span>}
                    {isPast && (
                      <span className="qj-badge qj-badge-locked">
                        <Lock size={9} /> Closed
                      </span>
                    )}
                    {miqaats.length > 0 && (
                      <button
                        type="button"
                        className="qj-badge qj-badge-miqaat"
                        title={miqaatSummary?.summary || miqaats.map((e) => e.name).join(', ')}
                        onClick={() =>
                          setMiqaatPopup({
                            events: miqaats,
                            dayName: dayObj.dayName,
                            fatemiDate: dayApi?.hijri?.date_arabic || hijriText,
                          })
                        }
                      >
                        ✦ Miqaat
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="qj-rule" />

              {/* Day Score Progress Strip (0 / 40 → 40 / 40) + Per-Card Reset */}
              <div className="qj-day-score-strip">
                <div className="qj-day-score-meta">
                  <span>{isDayComplete ? 'Complete ★' : 'Day Score'}</span>
                  <div className="qj-day-score-right">
                    {dayMarks > 0 && !isPast && (
                      <button
                        type="button"
                        className="qj-day-reset-btn"
                        aria-label={`Reset ${dayLabel} marks`}
                        title={`Reset ${dayLabel}'s marks & proof`}
                        onClick={() => handleResetDay(dayObj.date, dayLabel, dayMarks)}
                      >
                        <RotateCcw size={10} strokeWidth={2.5} aria-hidden="true" />
                        <span>Reset</span>
                      </button>
                    )}
                    <strong className={isDayComplete ? 'qj-score-maxed' : ''}>
                      {dayMarks} / {DAY_MAX_MARKS}
                    </strong>
                  </div>
                </div>
                <div className="qj-day-bar">
                  <div
                    className={`qj-day-bar-fill${isDayComplete ? ' is-full' : ''}`}
                    style={{ width: `${dayPct}%` }}
                  />
                </div>
              </div>

              {/* 3 Lesson Rows — Each With Its Own Collectible Gem (+10 Marks) */}
              {lessonRows.map((row) => {
                const gemKey = `${dayObj.date}::${row.key}`;
                const isCollected = Boolean(doneGems[gemKey]);
                const isFlying = Boolean(flyingHidden[gemKey]) && !isCollected;

                return (
                  <div className="qj-row" key={row.key}>
                    <div className="qj-ic">
                      <img
                        src={row.iconSrc}
                        alt={row.iconAlt}
                        className="qj-ic-img"
                        draggable={false}
                      />
                    </div>
                    <div className="qj-row-body">
                      <div className="qj-lbl">{row.label}</div>
                      {loading ? (
                        <div className="qj-loading-row" aria-label="Loading">
                          <span className="qj-mini-dots" aria-hidden="true">
                            <i />
                            <i />
                            <i />
                          </span>
                          <span className="qj-skel-line" aria-hidden="true" />
                        </div>
                      ) : (
                        <div className={`qj-val${getValSizeClass(row.text, row.state)}`}>{row.text}</div>
                      )}
                    </div>

                    <div className="qj-row-action">
                      {isCollected ? (
                        <>
                          <div className="qj-row-done-badge" aria-label={`${row.label} collected`}>
                            ✓
                          </div>
                          <span className="qj-row-pts is-done">+10</span>
                        </>
                      ) : isPast ? (
                        <>
                          <div className="qj-row-locked-badge" title="This day has ended" aria-label={`${row.label} locked`}>
                            <Lock size={13} />
                          </div>
                          <span className="qj-row-pts is-locked">Closed</span>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            className={`qj-row-gem${isFlying ? ' qj-gone' : ''}`}
                            aria-label={`Collect ${dayGem.name} for ${row.label} (+10 marks)`}
                            onClick={(ev) =>
                              handleCollectLessonGem(dayObj.date, row.key, idx, ev.currentTarget, dayGem)
                            }
                            style={{
                              background: 'transparent',
                              border: 0,
                              boxShadow: 'none',
                              padding: 0,
                              borderRadius: 0,
                            }}
                          >
                            <GemImg gem={dayGem} />
                          </button>
                          <span className="qj-row-pts">+10</span>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Premium Photo / Video Proof Upload Box (+10 Bonus Marks) */}
              <div className="qj-upload-wrap">
                <input
                  ref={(el) => {
                    fileInputRefs.current[dayObj.date] = el;
                  }}
                  type="file"
                  accept="image/*,video/*"
                  style={{ display: 'none' }}
                  onChange={(ev) => handleProofFileChange(dayObj.date, idx, dayGem, ev)}
                />

                <div className={`qj-upload-card${proof?.url ? ' is-uploaded' : ''}`}>
                  {proof?.url ? (
                    <>
                      <button
                        type="button"
                        className="qj-proof-thumb-btn"
                        aria-label="Preview uploaded proof"
                        onClick={() => setLightboxProof(proof)}
                      >
                        {proof.type === 'video' ? (
                          <>
                            <video
                              src={proof.url}
                              className="qj-proof-thumb-vid"
                              muted
                              playsInline
                              preload="metadata"
                            />
                            <span className="qj-proof-play-overlay" aria-hidden="true">
                              <Play size={16} fill="currentColor" />
                            </span>
                          </>
                        ) : (
                          <img src={proof.url} alt="Uploaded proof" className="qj-proof-thumb-img" />
                        )}
                      </button>
                      <div className="qj-upload-text">
                        <b>{proof.type === 'video' ? 'Video uploaded' : 'Photo uploaded'}</b>
                        <span>{proof.name || 'Saved proof'}</span>
                        <div className="qj-proof-links">
                          <button
                            type="button"
                            className="qj-proof-link"
                            onClick={() => setLightboxProof(proof)}
                          >
                            View
                          </button>
                          {!isPast && (
                            <>
                              <button
                                type="button"
                                className="qj-proof-link"
                                disabled={isUploading}
                                onClick={() => fileInputRefs.current[dayObj.date]?.click()}
                              >
                                {isUploading ? 'Uploading…' : 'Change'}
                              </button>
                              <button
                                type="button"
                                className="qj-proof-link is-danger"
                                disabled={isUploading}
                                onClick={() => handleRemoveProof(dayObj.date)}
                              >
                                Remove
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                      <span className="qj-upload-bonus-pill">+10 ✓</span>
                    </>
                  ) : isPast ? (
                    <div className="qj-upload-locked">
                      <span className="qj-upload-icon-circle is-locked" aria-hidden="true">
                        <Lock size={17} />
                      </span>
                      <span className="qj-upload-text">
                        <b>Day closed</b>
                        <span>Marking ended at 12:00 AM</span>
                      </span>
                      <span className="qj-upload-locked-pill">Locked</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="qj-upload-trigger"
                      disabled={isUploading}
                      onClick={() => fileInputRefs.current[dayObj.date]?.click()}
                    >
                      <span className="qj-upload-icon-circle" aria-hidden="true">
                        {isUploading ? <Loader2 size={19} className="qj-spin" /> : <Camera size={19} />}
                      </span>
                      <span className="qj-upload-text">
                        <b>{isUploading ? 'Uploading proof…' : 'Upload photo or video'}</b>
                        <span>{isUploading ? 'Saving securely' : 'Share today’s recitation for bonus'}</span>
                      </span>
                      <span className="qj-upload-bonus-pill">+10</span>
                    </button>
                  )}
                </div>
                {uploadErr && <div className="qj-upload-error">{uploadErr}</div>}
              </div>
            </article>
          );
        })}
      </div>

      {/* Tiny 5px Animated Sliding-Window Pagination Dots */}
      {(() => {
        const total = range.days.length;
        const maxDots = 7;
        let winStart = 0;
        let winEnd = total;
        if (total > maxDots) {
          winStart = Math.max(0, Math.min(total - maxDots, activeIdx - Math.floor(maxDots / 2)));
          winEnd = winStart + maxDots;
        }
        const visibleDays = range.days.slice(winStart, winEnd);
        return (
          <div className="qj-pager">
            <div className="qj-dots" role="tablist" aria-label="Jadwal days">
              {visibleDays.map((d, offset) => {
                const i = winStart + offset;
                const isActive = i === activeIdx;
                const isEdge =
                  total > maxDots &&
                  !isActive &&
                  ((offset === 0 && winStart > 0) ||
                    (offset === visibleDays.length - 1 && winEnd < total));
                return (
                  <button
                    key={d.date}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-label={weekdayFormatter.format(d.dateObj)}
                    className={`qj-dot-hit${isActive ? ' qj-on' : ''}${isEdge ? ' qj-dot-edge' : ''}`}
                    onClick={() => goToCard(i)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      height: '14px',
                      minHeight: '0px',
                      maxHeight: '14px',
                      minWidth: '10px',
                      padding: '0 2.5px',
                      margin: 0,
                      border: 0,
                      background: 'transparent',
                      boxShadow: 'none',
                      lineHeight: 0,
                      flex: '0 0 auto',
                    }}
                  >
                    <i
                      className="qj-dot"
                      aria-hidden="true"
                      style={{
                        display: 'block',
                        width: isActive ? '18px' : '5px',
                        height: '5px',
                        minWidth: isActive ? '18px' : '5px',
                        minHeight: '5px',
                        maxHeight: '5px',
                        borderRadius: '99px',
                      }}
                    />
                  </button>
                );
              })}
            </div>
            {total > maxDots && (
              <span className="qj-page-count" aria-live="polite">
                {activeIdx + 1} / {total}
              </span>
            )}
          </div>
        );
      })()}

      <div className="qj-hint">
        Tap gems &amp; upload proof for +10 marks each
        {totals.totalMarks > 0 && (
          <button type="button" className="qj-reset-all-btn" onClick={handleResetCycle}>
            <RotateCcw size={11} strokeWidth={2.5} aria-hidden="true" />
            <span>Reset All</span>
          </button>
        )}
      </div>

      {/* Lightbox Preview Modal for Uploaded Photo / Video */}
      {lightboxProof && (
        <div
          className="qj-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="Uploaded proof preview"
          onClick={() => setLightboxProof(null)}
        >
          <div className="qj-lightbox-inner" onClick={(e) => e.stopPropagation()}>
            {lightboxProof.type === 'video' ? (
              <video src={lightboxProof.url} controls autoPlay playsInline />
            ) : (
              <img src={lightboxProof.url} alt={lightboxProof.name || 'Uploaded proof'} />
            )}
          </div>
          <button
            type="button"
            className="qj-lightbox-close"
            onClick={() => setLightboxProof(null)}
          >
            <X size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            Close
          </button>
        </div>
      )}

      {miqaatPopup && (
        <MiqaatPopup
          events={miqaatPopup.events}
          dayName={miqaatPopup.dayName}
          fatemiDate={miqaatPopup.fatemiDate}
          onClose={() => setMiqaatPopup(null)}
        />
      )}
    </section>
  );
}
