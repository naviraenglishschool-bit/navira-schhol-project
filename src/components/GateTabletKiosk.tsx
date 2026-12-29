import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  KeyRound,
  Maximize2,
  Minimize2,
  RefreshCw,
  Search,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ROLE_SHORT_LABELS,
  RosterMember,
  SCHOOL_LOGO_URL,
  SchoolSettings,
  UserProfile,
} from '../types';
import {
  calculatePunchInMetrics,
  calculatePunchOutMetrics,
  formatTime12h,
  getCurrentHHMM,
  getEffectiveSchedule,
  getTodayDateStr,
  hhmmToMinutes,
} from '../utils/dateAndTime';

export interface QueuedKioskPunch {
  id: string;
  empNo: string;
  fullName: string;
  role: RosterMember['role'];
  rfidCard: string;
  action: 'in' | 'out';
  time: string;
  date: string;
}

export const KIOSK_QUEUE_STORAGE_KEY = 'nes_kiosk_pending_punches';
export const KIOSK_ROSTER_CACHE_KEY = 'nes_kiosk_roster_cache';
const SOUND_STORAGE_KEY = 'nes_kiosk_sound_on';
const READER_KEY_STORAGE_KEY = 'nes_kiosk_reader_key';
const PIN_LOCK_STORAGE_KEY = 'nes_kiosk_pin_lock';

function generateAutoReaderKey(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let code = '';
  for (let i = 0; i < bytes.length; i++) {
    code += chars[bytes[i] % chars.length];
  }
  return `NES-${code}`;
}

export function loadQueuedKioskPunches(): QueuedKioskPunch[] {
  try {
    const raw = localStorage.getItem(KIOSK_QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveQueuedKioskPunches(queue: QueuedKioskPunch[]) {
  try {
    if (queue.length === 0) {
      localStorage.removeItem(KIOSK_QUEUE_STORAGE_KEY);
    } else {
      localStorage.setItem(KIOSK_QUEUE_STORAGE_KEY, JSON.stringify(queue));
    }
  } catch {
    // ignore storage errors
  }
}

interface GateTabletKioskProps {
  schoolName: string;
  campusLocation?: string;
  settings: SchoolSettings;
  rosterMembers: RosterMember[];
  allUsers: UserProfile[];
  canPunchLive: boolean;
  onRfidPunch?: (member: RosterMember) => Promise<{
    action: 'in' | 'out';
    time: string;
    memberName: string;
    inMethod?: 'selfie' | 'manual' | 'rfid';
    inTime?: string;
  }>;
  onClose: () => void;
}

function toTitleCaseName(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
}

function getGreetingForNow(action: 'in' | 'out', date: Date = new Date()): string {
  const hour = date.getHours();
  if (action === 'out') {
    if (hour < 12) return 'Good Bye';
    if (hour < 17) return 'Good Afternoon';
    return 'Good Evening';
  }
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

function speakKioskGreeting(text: string) {
  try {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-IN';
    utterance.rate = 0.96;
    utterance.pitch = 1.0;
    utterance.volume = 1.0;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore speech synthesis errors on restricted browsers
  }
}

function buildArrivalStatus(
  action: 'in' | 'out',
  timeHHMM: string,
  settings: SchoolSettings,
  member: RosterMember,
): { spoken: string; badge: string; tone: 'emerald' | 'amber' | 'sky' } {
  const effective = getEffectiveSchedule(settings, {
    fixedEntryTime: member.fixedEntryTime,
    fixedExitTime: member.fixedExitTime,
  });

  if (action === 'in') {
    const { lateByMinutes } = calculatePunchInMetrics(timeHHMM, effective);
    const inMins = hhmmToMinutes(timeHHMM);
    const startMins = hhmmToMinutes(effective.shiftStartTime);

    if (lateByMinutes > 0) {
      return {
        spoken: `You are late by ${lateByMinutes} ${lateByMinutes === 1 ? 'minute' : 'minutes'}.`,
        badge: `Late (+${lateByMinutes}m)`,
        tone: 'amber',
      };
    }
    if (inMins < startMins) {
      const earlyMins = startMins - inMins;
      return {
        spoken: `You came early by ${earlyMins} ${earlyMins === 1 ? 'minute' : 'minutes'}.`,
        badge: `Came Early (${earlyMins}m)`,
        tone: 'emerald',
      };
    }
    return {
      spoken: 'You are on time.',
      badge: 'On Time',
      tone: 'emerald',
    };
  }

  const { earlyExitMinutes } = calculatePunchOutMetrics(effective.shiftStartTime, timeHHMM, effective);
  if (earlyExitMinutes > 0) {
    return {
      spoken: `You are leaving early by ${earlyExitMinutes} ${earlyExitMinutes === 1 ? 'minute' : 'minutes'}.`,
      badge: `Early Exit (-${earlyExitMinutes}m)`,
      tone: 'amber',
    };
  }
  return {
    spoken: 'Thank you for today.',
    badge: 'Shift Complete',
    tone: 'sky',
  };
}

interface ScanFeedback {
  kind: 'in' | 'out' | 'error';
  title: string;
  subtitle: string;
  greeting?: string;
  statusBadge?: string;
  statusTone?: 'emerald' | 'amber' | 'sky';
  cardCode: string;
  roleLabel?: string;
  empId?: string;
  time12h?: string;
  methodSummary?: string;
}

function playKioskTone(kind: 'in' | 'out' | 'error') {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    const now = ctx.currentTime;
    if (kind === 'in') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.setValueAtTime(880, now + 0.09);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.start(now);
      osc.stop(now + 0.29);
    } else if (kind === 'out') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(784, now);
      osc.frequency.setValueAtTime(523.25, now + 0.1);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.start(now);
      osc.stop(now + 0.31);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.setValueAtTime(180, now + 0.12);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.start(now);
      osc.stop(now + 0.33);
    }
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 500);
  } catch {
    // Web Audio may be blocked before first user gesture
  }
}

function formatClockParts(now: Date) {
  let hours = now.getHours();
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');
  const meridiem = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  const hh = String(hours).padStart(2, '0');
  const fullDate = now.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  return { hhmm: `${hh}:${minutes}`, secMeridiem: `:${seconds} ${meridiem}`, fullDate };
}

function normalizeCard(value: string): string {
  return value.trim().replace(/\s+/g, '').toUpperCase();
}

export const GateTabletKiosk: React.FC<GateTabletKioskProps> = ({
  schoolName,
  campusLocation,
  settings,
  rosterMembers,
  allUsers,
  canPunchLive,
  onRfidPunch,
  onClose,
}) => {
  const [now, setNow] = useState(() => new Date());
  const [logoError, setLogoError] = useState(false);
  const [soundOn, setSoundOn] = useState<boolean>(() => {
    const saved = localStorage.getItem(SOUND_STORAGE_KEY);
    return saved !== 'false';
  });

  // Automatically create and save a reader key on first launch
  const [readerKey, setReaderKey] = useState<string>(() => {
    const existing = localStorage.getItem(READER_KEY_STORAGE_KEY);
    if (existing && existing.trim().length >= 4) return existing.trim();
    const generated = generateAutoReaderKey();
    localStorage.setItem(READER_KEY_STORAGE_KEY, generated);
    return generated;
  });
  const [pinLockEnabled, setPinLockEnabled] = useState<boolean>(
    () => localStorage.getItem(PIN_LOCK_STORAGE_KEY) === 'true',
  );
  const [isFullscreen, setIsFullscreen] = useState<boolean>(
    () => Boolean(document.fullscreenElement),
  );

  const [processing, setProcessing] = useState(false);
  const [feedback, setFeedback] = useState<ScanFeedback | null>(null);
  const [lastScanText, setLastScanText] = useState<string>('');
  const [queuedCount, setQueuedCount] = useState<number>(() => loadQueuedKioskPunches().length);

  // Manual tap / test modal
  const [tapModalOpen, setTapModalOpen] = useState(false);
  const [manualCardInput, setManualCardInput] = useState('');
  const [memberSearch, setMemberSearch] = useState('');

  // Reader key modal & admin exit PIN check
  const [keyModalOpen, setKeyModalOpen] = useState(false);
  const [keyInput, setKeyInput] = useState('');
  const [keyNotice, setKeyNotice] = useState<string | null>(null);

  const [pinPromptOpen, setPinPromptOpen] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  const feedbackTimerRef = useRef<number | null>(null);
  const wedgeBufferRef = useRef<string>('');
  const wedgeLastTimeRef = useRef<number>(0);

  // Ensure reader key stays persisted if cleared externally
  useEffect(() => {
    if (!readerKey) {
      const generated = generateAutoReaderKey();
      localStorage.setItem(READER_KEY_STORAGE_KEY, generated);
      setReaderKey(generated);
    }
  }, [readerKey]);

  // Tick live clock every second
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Track fullscreen changes
  useEffect(() => {
    const handleFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  // Cleanup feedback timer on unmount
  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  const showFeedback = useCallback((next: ScanFeedback, durationMs = 4200) => {
    setFeedback(next);
    if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedback(null);
    }, durationMs);
  }, []);

  // Merge provided roster with cached roster (excluding Management/Owner NES-001)
  const activeRoster = useMemo(() => {
    const isOwnerMgmt = (role?: RosterMember['role'], empNo?: string) =>
      role === 'owner' || (empNo || '').trim().toUpperCase() === 'NES-001';
    const byEmp = new Map<string, RosterMember>();
    try {
      const cachedRaw = localStorage.getItem(KIOSK_ROSTER_CACHE_KEY);
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw) as RosterMember[];
        if (Array.isArray(cached)) {
          cached
            .filter((m) => m.status === 'active' && !isOwnerMgmt(m.role, m.empNo))
            .forEach((m) => {
              if (m.empNo) byEmp.set(m.empNo.trim().toUpperCase(), m);
            });
        }
      }
    } catch {
      // ignore invalid cache
    }
    rosterMembers
      .filter((m) => m.status === 'active' && !isOwnerMgmt(m.role, m.empNo))
      .forEach((m) => {
        byEmp.set(m.empNo.trim().toUpperCase(), m);
      });
    allUsers
      .filter((u) => u.status === 'active' && !isOwnerMgmt(u.role, u.empId))
      .forEach((u) => {
        const key = u.empId.trim().toUpperCase();
        const prev = byEmp.get(key);
        if (prev) {
          if (!prev.rfidCard && u.rfidCard) {
            byEmp.set(key, { ...prev, rfidCard: u.rfidCard, authUid: prev.authUid || u.uid });
          } else if (!prev.authUid) {
            byEmp.set(key, { ...prev, authUid: u.uid });
          }
        }
      });
    return Array.from(byEmp.values()).sort((a, b) =>
      a.empNo.localeCompare(b.empNo, undefined, { numeric: true }),
    );
  }, [rosterMembers, allUsers]);

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return activeRoster;
    return activeRoster.filter(
      (m) =>
        m.fullName.toLowerCase().includes(q) ||
        m.empNo.toLowerCase().includes(q) ||
        (m.rfidCard || '').toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q),
    );
  }, [activeRoster, memberSearch]);

  const findMemberByCard = useCallback(
    (rawCode: string): RosterMember | null => {
      const cleaned = normalizeCard(rawCode);
      if (!cleaned) return null;
      const numericClean = cleaned.replace(/^0+/, '');
      return (
        activeRoster.find((m) => {
          const rfid = normalizeCard(m.rfidCard || '');
          const empNo = normalizeCard(m.empNo || '');
          const portalId = normalizeCard(m.portalLoginId || '');
          if (
            rfid &&
            (rfid === cleaned || (numericClean && rfid.replace(/^0+/, '') === numericClean))
          ) {
            return true;
          }
          return empNo === cleaned || portalId === cleaned;
        }) || null
      );
    },
    [activeRoster],
  );

  const queueOfflinePunch = useCallback(
    (member: RosterMember, cardDisplay: string) => {
      const today = getTodayDateStr();
      const time = getCurrentHHMM();
      const current = loadQueuedKioskPunches();
      const alreadyToday = current.some(
        (p) => p.empNo.toUpperCase() === member.empNo.toUpperCase() && p.date === today,
      );
      const action: 'in' | 'out' = alreadyToday ? 'out' : 'in';
      const entry: QueuedKioskPunch = {
        id: `kp_${member.empNo}_${Date.now()}`,
        empNo: member.empNo,
        fullName: member.fullName,
        role: member.role,
        rfidCard: cardDisplay,
        action,
        time,
        date: today,
      };
      const updated = [...current, entry];
      saveQueuedKioskPunches(updated);
      setQueuedCount(updated.length);

      const formattedTime = formatTime12h(time);
      const niceName = toTitleCaseName(member.fullName);
      const greetingPrefix = getGreetingForNow(action);
      const greetingLine = `${greetingPrefix}, ${niceName}`;
      const arrival = buildArrivalStatus(action, time, settings, member);
      const spokenMessage = `${greetingLine}. ${action === 'in' ? 'Entry' : 'Exit'} done at ${formattedTime}. ${arrival.spoken}`;
      if (soundOn) {
        playKioskTone(action);
        window.setTimeout(() => speakKioskGreeting(spokenMessage), 220);
      }
      setLastScanText(`${member.fullName} · ${action.toUpperCase()} (${formattedTime})`);
      showFeedback(
        {
          kind: action,
          title: action === 'in' ? `Entry Done · ${formattedTime}` : `Exit Done · ${formattedTime}`,
          subtitle: member.fullName,
          greeting: `${greetingLine}!`,
          statusBadge: arrival.badge,
          statusTone: arrival.tone,
          cardCode: cardDisplay,
          roleLabel: ROLE_SHORT_LABELS[member.role] || member.role,
          empId: member.empNo,
          time12h: formattedTime,
        },
        5800,
      );
    },
    [soundOn, showFeedback, settings],
  );

  const executePunch = useCallback(
    async (member: RosterMember, cardDisplay: string) => {
      if (!canPunchLive || !onRfidPunch) {
        queueOfflinePunch(member, cardDisplay);
        return;
      }

      setProcessing(true);
      try {
        const res = await onRfidPunch(member);
        const formattedTime = formatTime12h(res.time);
        const actionLabel = res.action === 'in' ? 'ENTRY' : 'EXIT';
        const niceName = toTitleCaseName(member.fullName);
        const greetingPrefix = getGreetingForNow(res.action);
        const greetingLine = `${greetingPrefix}, ${niceName}`;
        const arrival = buildArrivalStatus(res.action, res.time, settings, member);
        const spokenMessage = `${greetingLine}. ${res.action === 'in' ? 'Entry' : 'Exit'} done at ${formattedTime}. ${arrival.spoken}`;
        if (soundOn) {
          playKioskTone(res.action);
          window.setTimeout(() => speakKioskGreeting(spokenMessage), 220);
        }
        const inMethodLabel =
          res.inMethod === 'selfie'
            ? 'Selfie'
            : res.inMethod === 'manual'
              ? 'Manual'
              : 'RFID';
        const methodSummary =
          res.action === 'out' && res.inTime
            ? `Entry: ${inMethodLabel} (${formatTime12h(res.inTime)})  →  Exit: RFID (${formattedTime})`
            : undefined;
        setLastScanText(`${member.fullName} · ${actionLabel} (${formattedTime})`);
        showFeedback(
          {
            kind: res.action,
            title:
              res.action === 'in'
                ? `Entry Done · ${formattedTime}`
                : `Exit Done · ${formattedTime}`,
            subtitle: member.fullName,
            greeting: `${greetingLine}!`,
            statusBadge: arrival.badge,
            statusTone: arrival.tone,
            cardCode: cardDisplay,
            roleLabel: ROLE_SHORT_LABELS[member.role] || member.role,
            empId: member.empNo,
            time12h: formattedTime,
            methodSummary,
          },
          5800,
        );
      } catch (err) {
        if (soundOn) playKioskTone('error');
        showFeedback({
          kind: 'error',
          title: 'Could Not Save Punch',
          subtitle: err instanceof Error ? err.message : 'Please try scanning again.',
          cardCode: cardDisplay,
        });
      } finally {
        setProcessing(false);
      }
    },
    [canPunchLive, onRfidPunch, queueOfflinePunch, soundOn, showFeedback, settings],
  );

  const processCardScan = useCallback(
    async (rawCode: string) => {
      const cleaned = normalizeCard(rawCode);
      if (!cleaned || processing) return;

      const matched = findMemberByCard(cleaned);
      if (!matched) {
        if (soundOn) playKioskTone('error');
        showFeedback({
          kind: 'error',
          title: 'Unknown RFID Card',
          subtitle: `No active Principal, Teacher, Staff, or Driver matches card "${cleaned}".`,
          cardCode: cleaned,
        });
        return;
      }
      await executePunch(matched, matched.rfidCard || cleaned);
    },
    [processing, soundOn, showFeedback, findMemberByCard, executePunch],
  );

  // Global USB / Bluetooth RFID Keyboard-Wedge Listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (tapModalOpen || keyModalOpen || pinPromptOpen) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const ts = Date.now();
      if (ts - wedgeLastTimeRef.current > 250) {
        wedgeBufferRef.current = '';
      }
      wedgeLastTimeRef.current = ts;

      if (e.key === 'Enter') {
        const scanned = wedgeBufferRef.current.trim();
        wedgeBufferRef.current = '';
        if (scanned.length >= 2) {
          e.preventDefault();
          void processCardScan(scanned);
        }
        return;
      }

      if (e.key.length === 1 && /^[a-zA-Z0-9_-]$/.test(e.key)) {
        wedgeBufferRef.current = (wedgeBufferRef.current + e.key).slice(0, 32);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [tapModalOpen, keyModalOpen, pinPromptOpen, processCardScan]);

  const toggleSound = () => {
    setSoundOn((prev) => {
      const next = !prev;
      localStorage.setItem(SOUND_STORAGE_KEY, String(next));
      if (next) playKioskTone('in');
      return next;
    });
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore if fullscreen blocked inside iframe
    }
  };

  const handleAdminClick = () => {
    if (pinLockEnabled && readerKey) {
      setPinInput('');
      setPinError(null);
      setPinPromptOpen(true);
    } else {
      onClose();
    }
  };

  const handleSaveReaderKey = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = keyInput.trim();
    const nextKey = cleaned.length >= 4 ? cleaned.slice(0, 16) : generateAutoReaderKey();
    localStorage.setItem(READER_KEY_STORAGE_KEY, nextKey);
    localStorage.setItem(PIN_LOCK_STORAGE_KEY, String(pinLockEnabled));
    setReaderKey(nextKey);
    setKeyInput(nextKey);
    setKeyNotice('Reader key saved automatically for this terminal.');
    window.setTimeout(() => setKeyModalOpen(false), 650);
  };

  const handleRegenerateKey = () => {
    const nextKey = generateAutoReaderKey();
    localStorage.setItem(READER_KEY_STORAGE_KEY, nextKey);
    setReaderKey(nextKey);
    setKeyInput(nextKey);
    setKeyNotice('New reader key generated.');
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = manualCardInput.trim();
    if (!code) return;
    setManualCardInput('');
    setTapModalOpen(false);
    await processCardScan(code);
  };

  const handleVerifyPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput.trim() === readerKey) {
      setPinPromptOpen(false);
      onClose();
    } else {
      setPinError('Incorrect reader key. Try again.');
    }
  };

  const { hhmm, secMeridiem, fullDate } = formatClockParts(now);

  const statusBadge = processing
    ? {
        cls: 'bg-amber-950/90 border-amber-500/50 text-amber-300',
        dot: 'bg-amber-400 animate-pulse',
        text: 'PROCESSING CARD...',
      }
    : feedback?.kind === 'error'
      ? {
          cls: 'bg-rose-950/90 border-rose-500/50 text-rose-300',
          dot: 'bg-rose-400',
          text: 'CARD NOT MATCHED',
        }
      : {
          cls: 'bg-emerald-950/90 border-emerald-500/50 text-emerald-300',
          dot: 'bg-emerald-400',
          text: 'RFID SCANNER READY',
        };

  const displaySchoolName = (schoolName || 'NAVIRA ENGLISH SCHOOL').toUpperCase();
  const displayAddress = campusLocation || 'Garhia Balua, Ward No. 04, Purnia, Bihar';

  return (
    <div
      className="fixed inset-0 z-[100] flex flex-col bg-[#091121] text-white select-none overflow-hidden"
      style={{
        backgroundImage:
          'radial-gradient(circle at 50% 48%, #10203a 0%, #091121 56%, #070d19 100%)',
      }}
    >
      {/* Top Gate Terminal Header */}
      <header className="w-full px-4 sm:px-6 py-3 bg-[#0c1628]/95 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-full overflow-hidden shrink-0 bg-slate-900 ring-1 ring-amber-400/45 flex items-center justify-center">
            {!logoError ? (
              <img
                src={SCHOOL_LOGO_URL}
                alt={schoolName}
                referrerPolicy="no-referrer"
                onError={() => setLogoError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-xs font-bold text-amber-300">NES</span>
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm sm:text-base font-bold tracking-wider text-white truncate">
                {displaySchoolName}
              </span>
              <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700/80 text-[10px] font-bold tracking-wider text-slate-300 uppercase whitespace-nowrap">
                Gate Terminal
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-400 truncate">
              {displayAddress}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <span className="hidden xl:inline-flex items-center px-3 py-1.5 rounded-lg bg-slate-900/90 border border-slate-700/80 text-xs font-medium text-slate-200 whitespace-nowrap">
            {fullDate}
          </span>

          <span
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-[11px] sm:text-xs font-bold tracking-wide whitespace-nowrap ${statusBadge.cls}`}
          >
            <span className={`w-2 h-2 rounded-full ${statusBadge.dot}`} />
            <span>{statusBadge.text}</span>
          </span>

          <button
            type="button"
            onClick={toggleSound}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700/90 text-xs font-semibold text-slate-200 whitespace-nowrap transition-colors cursor-pointer"
          >
            {soundOn ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-slate-400" />
            )}
            <span>Sound: {soundOn ? 'ON' : 'OFF'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setKeyInput(readerKey);
              setKeyNotice(null);
              setKeyModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700/90 text-xs font-semibold text-slate-200 whitespace-nowrap transition-colors cursor-pointer"
          >
            <span>Reader key set</span>
          </button>

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700/90 text-xs font-semibold text-slate-200 whitespace-nowrap transition-colors cursor-pointer"
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Exit Full</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Fullscreen</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleAdminClick}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-slate-600/80 text-xs font-semibold text-white whitespace-nowrap transition-colors cursor-pointer"
          >
            <span>Admin</span>
          </button>
        </div>
      </header>

      {/* Center Live Clock + Tap Card Terminal */}
      <main className="flex-1 flex flex-col items-center justify-center px-6 py-8 text-center">
        <div className="flex items-baseline justify-center font-sans tabular-nums">
          <span className="text-6xl sm:text-8xl lg:text-[116px] font-bold tracking-tight text-white leading-none">
            {hhmm}
          </span>
          <span className="text-2xl sm:text-4xl lg:text-[40px] font-medium text-slate-200/90 leading-none ml-2">
            {secMeridiem}
          </span>
        </div>

        <p className="mt-3 text-base sm:text-lg text-slate-300 font-normal">
          {fullDate}
        </p>

        {/* Center RFID Tap Card Area / Live Feedback Card */}
        {feedback ? (
          <div
            className={`mt-9 w-full max-w-md rounded-2xl border px-6 py-6 text-center transition-all ${
              feedback.kind === 'in'
                ? 'bg-emerald-950/85 border-emerald-500/60 shadow-[0_0_50px_rgba(16,185,129,0.22)]'
                : feedback.kind === 'out'
                  ? 'bg-sky-950/85 border-sky-500/60 shadow-[0_0_50px_rgba(14,165,233,0.22)]'
                  : 'bg-rose-950/85 border-rose-500/60 shadow-[0_0_45px_rgba(244,63,94,0.22)]'
            }`}
          >
            <div className="flex justify-center mb-3">
              {feedback.kind === 'in' || feedback.kind === 'out' ? (
                <CheckCircle2
                  className={`w-12 h-12 ${
                    feedback.kind === 'in' ? 'text-emerald-400' : 'text-sky-400'
                  }`}
                />
              ) : (
                <AlertTriangle className="w-12 h-12 text-rose-400" />
              )}
            </div>
            <p
              className={`text-xs font-bold tracking-[0.16em] uppercase ${
                feedback.kind === 'in'
                  ? 'text-emerald-300'
                  : feedback.kind === 'out'
                    ? 'text-sky-300'
                    : 'text-rose-300'
              }`}
            >
              {feedback.title}
            </p>
            {feedback.greeting ? (
              <>
                <h2 className="mt-1.5 text-2xl sm:text-3xl font-bold text-white break-words">
                  {feedback.greeting}
                </h2>
                <p className="mt-1 text-sm font-semibold text-slate-300 uppercase tracking-wide">
                  {feedback.subtitle}
                </p>
                {feedback.statusBadge && (
                  <span
                    className={`mt-2.5 inline-block px-3 py-1 rounded-full text-xs font-bold border ${
                      feedback.statusTone === 'amber'
                        ? 'bg-amber-950/80 border-amber-500/50 text-amber-300'
                        : feedback.statusTone === 'sky'
                          ? 'bg-sky-950/80 border-sky-500/50 text-sky-300'
                          : 'bg-emerald-950/80 border-emerald-500/50 text-emerald-300'
                    }`}
                  >
                    {feedback.statusBadge}
                  </span>
                )}
              </>
            ) : (
              <h2 className="mt-1.5 text-2xl font-bold text-white break-words">
                {feedback.subtitle}
              </h2>
            )}
            {(feedback.empId || feedback.roleLabel || feedback.time12h) && (
              <p className="mt-2 text-sm text-slate-200 font-medium">
                {[
                  feedback.empId ? `ID: ${feedback.empId}` : null,
                  feedback.roleLabel || null,
                  feedback.time12h || null,
                ]
                  .filter(Boolean)
                  .join('  ·  ')}
              </p>
            )}
            {feedback.methodSummary && (
              <p className="mt-2.5 inline-block px-3 py-1 rounded-lg bg-slate-900/90 border border-slate-700/80 text-xs font-semibold text-sky-200">
                {feedback.methodSummary}
              </p>
            )}
            <p className="mt-2 text-xs text-slate-400 font-mono-nums">
              Card: {feedback.cardCode}
            </p>
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={() => {
                setMemberSearch('');
                setManualCardInput('');
                setTapModalOpen(true);
              }}
              disabled={processing}
              aria-label="Tap or enter RFID card"
              className="mt-10 w-28 h-28 sm:w-32 sm:h-32 rounded-2xl bg-[#102344] hover:bg-[#152d57] border border-blue-500/55 hover:border-blue-400 shadow-[0_0_48px_rgba(37,99,235,0.22)] flex flex-col items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer disabled:opacity-60"
            >
              <CreditCard className="w-6 h-6 text-slate-100" />
              <span className="text-[11px] font-bold tracking-[0.16em] text-white leading-tight uppercase">
                RFID
                <br />
                TAP CARD
              </span>
            </button>

            <h1 className="mt-7 text-xl sm:text-2xl font-bold text-white tracking-tight">
              Please Tap Your RFID Card
            </h1>
            <p className="mt-1.5 text-sm text-slate-400 max-w-md">
              First scan per person each day is Entry; later scans are Exit.
            </p>
          </>
        )}
      </main>

      {/* Bottom Status Strip */}
      <footer className="w-full px-5 py-2.5 bg-[#070f1d] border-t border-slate-800/70 flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs text-slate-400">
        <div className="flex items-center gap-3 min-w-0">
          <span>Smart Attendance Engine Active</span>
          {lastScanText && (
            <span className="hidden sm:inline text-emerald-400/90 truncate">
              · Last: {lastScanText}
            </span>
          )}
          {!canPunchLive && queuedCount > 0 && (
            <span className="text-sky-300/90">
              · {queuedCount} queued to sync
            </span>
          )}
        </div>
        <div className="flex items-center gap-4 whitespace-nowrap">
          <span className="truncate max-w-[260px] sm:max-w-none">{displayAddress}</span>
          <span>Phone: 799 244 4354</span>
        </div>
      </footer>

      {/* Tap / Manual RFID Input Modal */}
      {tapModalOpen && (
        <div className="fixed inset-0 z-[110] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-[#0e1a2f] border border-slate-700 text-white overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <CreditCard className="w-5 h-5 text-blue-400" />
                <h2 className="text-base font-bold">Scan or Enter RFID Card</h2>
              </div>
              <button
                type="button"
                onClick={() => setTapModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <form onSubmit={handleManualSubmit} className="flex gap-2">
                <input
                  type="text"
                  autoFocus
                  value={manualCardInput}
                  onChange={(e) => setManualCardInput(e.target.value)}
                  placeholder="Tap card or type RFID / Emp ID (e.g. 0005930741)"
                  className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#081121] border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                />
                <button
                  type="submit"
                  className="px-4 min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-700 text-sm font-semibold text-white cursor-pointer whitespace-nowrap"
                >
                  Punch
                </button>
              </form>

              <div className="space-y-2.5">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    placeholder="Or pick Principal, Teacher, Staff, or Driver..."
                    className="w-full min-h-[38px] pl-9 pr-3 rounded-xl bg-[#081121] border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div className="max-h-60 overflow-y-auto divide-y divide-slate-800/80 border border-slate-800 rounded-xl">
                  {filteredMembers.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setTapModalOpen(false);
                        void executePunch(m, m.rfidCard || m.empNo);
                      }}
                      className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-slate-800/70 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white truncate">
                          {m.fullName}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          ID {m.empNo} · {ROLE_SHORT_LABELS[m.role] || m.role}
                        </p>
                      </div>
                      <span className="text-[11px] font-mono-nums text-blue-300 shrink-0">
                        {m.rfidCard || 'No card'}
                      </span>
                    </button>
                  ))}
                  {filteredMembers.length === 0 && (
                    <p className="p-4 text-center text-xs text-slate-400">
                      No matching member found.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Auto-Configured Reader Key Modal */}
      {keyModalOpen && (
        <div className="fixed inset-0 z-[110] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-[#0e1a2f] border border-slate-700 text-white shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-emerald-400" />
                <h2 className="text-sm font-bold">Kiosk Reader Key</h2>
              </div>
              <button
                type="button"
                onClick={() => setKeyModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveReaderKey} className="p-5 space-y-3">
              <p className="text-xs text-slate-400 leading-relaxed">
                This terminal automatically created a unique reader key. You can regenerate it or require it before opening Admin.
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={keyInput}
                  onChange={(e) => setKeyInput(e.target.value)}
                  className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-[#081121] border border-slate-700 font-mono-nums text-sm text-white focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={handleRegenerateKey}
                  title="Generate new key"
                  className="min-h-[42px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>
              <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer select-none pt-1">
                <input
                  type="checkbox"
                  checked={pinLockEnabled}
                  onChange={(e) => setPinLockEnabled(e.target.checked)}
                  className="w-4 h-4 rounded accent-emerald-500"
                />
                <span>Require this key to exit to Admin</span>
              </label>
              {keyNotice && <p className="text-xs text-emerald-300">{keyNotice}</p>}
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setKeyModalOpen(false)}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white cursor-pointer"
                >
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Admin Exit PIN Prompt (only when lock enabled) */}
      {pinPromptOpen && (
        <div className="fixed inset-0 z-[110] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-xs rounded-2xl bg-[#0e1a2f] border border-slate-700 text-white shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-bold">Enter Reader Key</h2>
              <button
                type="button"
                onClick={() => setPinPromptOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleVerifyPin} className="p-5 space-y-3">
              <input
                type="password"
                autoFocus
                value={pinInput}
                onChange={(e) => {
                  setPinInput(e.target.value);
                  setPinError(null);
                }}
                placeholder="Enter key to open Admin"
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#081121] border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
              />
              {pinError && <p className="text-xs text-rose-300">{pinError}</p>}
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPinPromptOpen(false)}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white cursor-pointer"
                >
                  Unlock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
