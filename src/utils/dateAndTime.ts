import { AttendanceRecord, SchoolSettings } from '../types';

export function getTodayDateStr(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getMonthKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getCurrentHHMM(date = new Date()): string {
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export function hhmmToMinutes(hhmm: string): number {
  const parts = hhmm.split(':');
  if (parts.length !== 2) return 0;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function formatTime12h(hhmm: string): string {
  if (!hhmm || !hhmm.includes(':')) return '--:--';
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const period = h >= 12 ? 'PM' : 'AM';
  const displayH = h % 12 === 0 ? 12 : h % 12;
  return `${String(displayH).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
}

export function formatDuration(minutes: number): string {
  if (!minutes || minutes <= 0) return '0h 00m';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export function formatDateWithDay(dateStr: string): { date: string; day: string } {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const day = dt.toLocaleDateString('en-IN', { weekday: 'short' });
  return { date: dateStr, day };
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, 1);
  return dt.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

export function getRecentMonths(count = 6): string[] {
  const result: string[] = [];
  const now = new Date();
  for (let i = 0; i < count; i++) {
    const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
    result.push(getMonthKey(dt));
  }
  return result;
}

export function getMonthDateBounds(monthKey: string): { start: string; end: string } {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) {
    const now = new Date();
    const first = new Date(now.getFullYear(), now.getMonth(), 1);
    const last = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return { start: getTodayDateStr(first), end: getTodayDateStr(last) };
  }
  const first = new Date(y, m - 1, 1);
  const last = new Date(y, m, 0);
  return {
    start: getTodayDateStr(first),
    end: getTodayDateStr(last),
  };
}

export function getDaysInMonthUpToToday(monthKey: string): string[] {
  const { start, end } = getMonthDateBounds(monthKey);
  const today = getTodayDateStr();
  if (start > today) return [];
  const cutoff = end < today ? end : today;

  const [sy, sm, sd] = start.split('-').map(Number);
  const [cy, cm, cd] = cutoff.split('-').map(Number);
  const cursor = new Date(sy, sm - 1, sd);
  const endDate = new Date(cy, cm - 1, cd);

  const days: string[] = [];
  while (cursor <= endDate) {
    days.push(getTodayDateStr(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}

export const WEEKDAY_OPTIONS: { index: number; label: string }[] = [
  { index: 0, label: 'Sunday' },
  { index: 1, label: 'Monday' },
  { index: 2, label: 'Tuesday' },
  { index: 3, label: 'Wednesday' },
  { index: 4, label: 'Thursday' },
  { index: 5, label: 'Friday' },
  { index: 6, label: 'Saturday' },
];

export function parseWeeklyOffDays(raw?: string | null): Set<number> {
  if (raw === undefined || raw === null) {
    return new Set([0]); // Default: Sunday off
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return new Set();
  }
  const set = new Set<number>();
  trimmed.split(',').forEach((part) => {
    const n = Number(part.trim());
    if (Number.isInteger(n) && n >= 0 && n <= 6) {
      set.add(n);
    }
  });
  return set;
}

export function serializeWeeklyOffDays(days: Set<number>): string {
  return Array.from(days)
    .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6)
    .sort((a, b) => a - b)
    .join(',');
}

export function isWeeklyOffDate(dateStr: string, weeklyOffDays?: string | null): boolean {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return parseWeeklyOffDays(weeklyOffDays).has(dt.getDay());
}

const HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isValidHHMM(val?: string | null): val is string {
  return typeof val === 'string' && HHMM_REGEX.test(val);
}

export function getEffectiveSchedule(
  settings: SchoolSettings,
  person?: { fixedEntryTime?: string; fixedExitTime?: string } | null,
): SchoolSettings & { hasCustomFixedTime: boolean } {
  const hasCustomEntry = isValidHHMM(person?.fixedEntryTime);
  const hasCustomExit = isValidHHMM(person?.fixedExitTime);
  return {
    ...settings,
    shiftStartTime: hasCustomEntry ? person!.fixedEntryTime! : settings.shiftStartTime,
    shiftEndTime: hasCustomExit ? person!.fixedExitTime! : settings.shiftEndTime,
    // Fixed per-person schedules are exact (0m grace) unless global settings are used directly
    graceMinutes: hasCustomEntry ? 0 : Math.max(0, settings.graceMinutes ?? 0),
    hasCustomFixedTime: hasCustomEntry || hasCustomExit,
  };
}

export function calculatePunchInMetrics(
  inTime: string,
  settings: SchoolSettings,
): { lateByMinutes: number; status: 'present' | 'late' } {
  const inMin = hhmmToMinutes(inTime);
  const startMin = hhmmToMinutes(settings.shiftStartTime);
  const grace = Math.max(0, settings.graceMinutes ?? 0);
  const diff = Math.max(0, inMin - startMin);
  if (diff > grace) {
    return { lateByMinutes: diff, status: 'late' };
  }
  return { lateByMinutes: 0, status: 'present' };
}

export function calculatePunchOutMetrics(
  inTime: string,
  outTime: string,
  settings: SchoolSettings,
): { durationMinutes: number; earlyExitMinutes: number } {
  const inMin = hhmmToMinutes(inTime);
  const outMin = hhmmToMinutes(outTime);
  const endMin = hhmmToMinutes(settings.shiftEndTime);
  const durationMinutes = Math.max(0, outMin - inMin);
  const earlyExitMinutes = Math.max(0, endMin - outMin);
  return { durationMinutes, earlyExitMinutes };
}

export function calculateLiveWorkingMinutes(
  inTime: string,
  nowHHMM?: string,
): number {
  if (!isValidHHMM(inTime)) return 0;
  const inMin = hhmmToMinutes(inTime);
  const nowMin = hhmmToMinutes(nowHHMM || getCurrentHHMM());
  return Math.max(0, nowMin - inMin);
}

export function minutesToHHMM(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function getLateCutoffHHMM(settings: SchoolSettings): string {
  const startMin = hhmmToMinutes(settings.shiftStartTime);
  const grace = Math.max(0, settings.graceMinutes ?? 0);
  return minutesToHHMM(startMin + grace);
}

export function calculateMissedEntryMetrics(
  settings: SchoolSettings,
  nowHHMM?: string,
): { isPastEntryCutoff: boolean; lateByMinutes: number; cutoffHHMM: string } {
  const current = nowHHMM || getCurrentHHMM();
  const nowMin = hhmmToMinutes(current);
  const startMin = hhmmToMinutes(settings.shiftStartTime);
  const grace = Math.max(0, settings.graceMinutes ?? 0);
  const diff = Math.max(0, nowMin - startMin);
  const isPastEntryCutoff = diff > grace;
  return {
    isPastEntryCutoff,
    lateByMinutes: isPastEntryCutoff ? diff : 0,
    cutoffHHMM: minutesToHHMM(startMin + grace),
  };
}

export function sanitizeStr(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

export function sanitizeEmpId(val: string): string {
  return val
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 24);
}

export function exportAttendanceToCSV(records: AttendanceRecord[], filename: string) {
  const headers = [
    'Date',
    'Emp ID',
    'Name',
    'Role',
    'Department',
    'Clock In',
    'Clock Out',
    'Duration',
    'Status',
    'Late By (min)',
    'Early Exit (min)',
    'Location',
    'Notes',
  ];

  const escapeCell = (v: string | number) => {
    const str = String(v ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = records.map((r) => [
    r.date,
    r.empId,
    r.staffName,
    r.role,
    r.department,
    r.inTime ? formatTime12h(r.inTime) : '',
    r.outTime ? formatTime12h(r.outTime) : '',
    formatDuration(r.durationMinutes),
    r.status,
    r.lateByMinutes,
    r.earlyExitMinutes,
    r.locationText,
    r.notes,
  ]);

  const csvContent =
    '\uFEFF' + [headers, ...rows].map((row) => row.map(escapeCell).join(',')).join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export interface OwnerFullReportRow {
  empNo: string;
  portalLoginId: string;
  fullName: string;
  role: string;
  department: string;
  designation: string;
  rfidCard: string;
  phone: string;
  email: string;
  comingTime: string;
  goingTime: string;
  duration: string;
  attendanceStatus: string;
  notes: string;
}

export function exportOwnerFullReportToCSV(
  rows: OwnerFullReportRow[],
  dateStr: string,
  filename: string,
) {
  const headers = [
    'Date',
    'Emp No.',
    'Login ID',
    'Full Name',
    'Role',
    'Department',
    'Designation',
    'RFID Card',
    'Phone',
    'Email',
    'Time of Coming (IN)',
    'Time of Going (OUT)',
    'Duration',
    'Coming / Not Coming Status',
    'Notes',
  ];

  const escapeCell = (v: string | number) => {
    const str = String(v ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const dataRows = rows.map((r) => [
    dateStr,
    r.empNo,
    r.portalLoginId,
    r.fullName,
    r.role,
    r.department,
    r.designation,
    r.rfidCard,
    r.phone,
    r.email,
    r.comingTime,
    r.goingTime,
    r.duration,
    r.attendanceStatus,
    r.notes,
  ]);

  const csvContent =
    '\uFEFF' + [headers, ...dataRows].map((row) => row.map(escapeCell).join(',')).join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export interface OwnerSummaryReportRow {
  empNo: string;
  fullName: string;
  role: string;
  department: string;
  totalDays: number;
  presentDays: number;
  lateDays: number;
  halfDays: number;
  absentDays: number;
  leaveDays: number;
  totalLateMinutes: number;
  totalWorkingHours: string;
}

export function exportOwnerSummaryReportToCSV(
  rows: OwnerSummaryReportRow[],
  rangeLabel: string,
  filename: string,
) {
  const headers = [
    'Period',
    'Emp No.',
    'Full Name',
    'Role',
    'Department',
    'Days Recorded',
    'Present (On Time)',
    'Late',
    'Half Day',
    'Absent',
    'Leave',
    'Total Late (min)',
    'Total Working Hours',
  ];

  const escapeCell = (v: string | number) => {
    const str = String(v ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const dataRows = rows.map((r) => [
    rangeLabel,
    r.empNo,
    r.fullName,
    r.role,
    r.department,
    r.totalDays,
    r.presentDays,
    r.lateDays,
    r.halfDays,
    r.absentDays,
    r.leaveDays,
    r.totalLateMinutes,
    r.totalWorkingHours,
  ]);

  const csvContent =
    '\uFEFF' + [headers, ...dataRows].map((row) => row.map(escapeCell).join(',')).join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Formats a human-readable punch method badge that preserves mixed IN/OUT methods
 * (e.g. Selfie IN · RFID OUT or RFID IN · Selfie OUT) using existing record fields.
 */
export function formatPunchMethodLabel(record: {
  punchMethod?: 'selfie' | 'manual' | 'rfid' | string;
  selfieVerified?: boolean;
  notes?: string;
}): string {
  const baseMethod = (record.punchMethod || 'manual').toUpperCase();
  const notes = record.notes || '';
  const hasRfidExit = /Exit:\s*RFID/i.test(notes) || /RFID Card Out/i.test(notes);
  const hasSelfieExit = /Exit:\s*SELFIE/i.test(notes);

  if (hasRfidExit) {
    const inLabel = record.selfieVerified
      ? 'SELFIE'
      : baseMethod === 'SELFIE'
        ? 'SELFIE'
        : baseMethod === 'MANUAL'
          ? 'MANUAL'
          : 'RFID';
    if (inLabel !== 'RFID') {
      return `${inLabel} IN · RFID OUT`;
    }
    return 'RFID';
  }

  if (hasSelfieExit) {
    if (baseMethod !== 'SELFIE') {
      return `${baseMethod} IN · SELFIE OUT`;
    }
    return 'SELFIE';
  }

  return baseMethod;
}

/**
 * Returns a concise human-readable device + browser name from the current browser
 * (e.g. "Android Phone (SM-A525F) · Chrome", "iPhone · Safari", "Windows PC · Edge").
 */
export function getDeviceDisplayName(): string {
  if (typeof navigator === 'undefined') return 'Unknown Device';
  const ua = navigator.userAgent || '';

  let device = 'Desktop';
  if (/iPad/i.test(ua) || (/Macintosh/i.test(ua) && (navigator.maxTouchPoints || 0) > 1)) {
    device = 'iPad';
  } else if (/iPhone/i.test(ua)) {
    device = 'iPhone';
  } else if (/Android/i.test(ua)) {
    const isTablet = !/Mobile/i.test(ua);
    const modelMatch = ua.match(/Android\s+[\d.]+;\s*([^;)]+?)(?:\s+Build\/|\))/i);
    const rawModel = modelMatch?.[1]?.trim() || '';
    const cleanModel =
      rawModel && rawModel.toLowerCase() !== 'wv' && rawModel.toLowerCase() !== 'k'
        ? ` (${rawModel.slice(0, 32)})`
        : '';
    device = `${isTablet ? 'Android Tablet' : 'Android Phone'}${cleanModel}`;
  } else if (/Windows/i.test(ua)) {
    device = 'Windows PC';
  } else if (/Macintosh|Mac OS X/i.test(ua)) {
    device = 'Mac';
  } else if (/CrOS/i.test(ua)) {
    device = 'Chromebook';
  } else if (/Linux/i.test(ua)) {
    device = 'Linux PC';
  }

  let browser = 'Browser';
  if (/EdgA?\/|EdgiOS\//i.test(ua)) {
    browser = 'Edge';
  } else if (/OPR\/|Opera/i.test(ua)) {
    browser = 'Opera';
  } else if (/SamsungBrowser\//i.test(ua)) {
    browser = 'Samsung Browser';
  } else if (/Firefox\/|FxiOS\//i.test(ua)) {
    browser = 'Firefox';
  } else if (/Chrome\/|CriOS\//i.test(ua)) {
    browser = 'Chrome';
  } else if (/Safari\//i.test(ua)) {
    browser = 'Safari';
  }

  return `${device} · ${browser}`.slice(0, 120);
}
