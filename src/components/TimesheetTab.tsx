import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Loader2,
  MessageCircle,
  Printer,
  User,
} from 'lucide-react';
import { AttendanceRecord, LeaveRequest, ROLE_SHORT_LABELS, SchoolHoliday, UserRole } from '../types';
import {
  exportAttendanceToCSV,
  formatDateWithDay,
  formatDuration,
  formatMonthLabel,
  formatTime12h,
  getDaysInMonthUpToToday,
  getMonthKey,
  getTodayDateStr,
  isWeeklyOffDate,
} from '../utils/dateAndTime';
import {
  buildWhatsAppShareUrl,
  formatAttendanceWhatsAppMessage,
} from '../utils/whatsapp';

export interface TimesheetStaffOption {
  empId: string;
  fullName: string;
  role: UserRole;
  department?: string;
}

interface TimesheetTabProps {
  records: AttendanceRecord[];
  leaves?: LeaveRequest[];
  holidays?: SchoolHoliday[];
  weeklyOffDays?: string;
  staffName: string;
  empId: string;
  staffRole?: UserRole;
  schoolName?: string;
  title?: string;
  subtitle?: string;
  staffOptions?: TimesheetStaffOption[];
  selectedEmpId?: string;
  onSelectEmpId?: (empId: string) => void;
  selectedMonth?: string;
  onMonthChange?: (monthKey: string) => void;
  loading?: boolean;
  embedded?: boolean;
}

type FilterMode = 'all' | 'present' | 'early' | 'late' | 'absent' | 'leave';

export const TimesheetTab: React.FC<TimesheetTabProps> = ({
  records,
  leaves = [],
  holidays = [],
  weeklyOffDays,
  staffName,
  empId,
  staffRole = 'teacher',
  schoolName = 'Navira English School',
  title = 'Daily Attendance Timesheet',
  subtitle,
  staffOptions,
  selectedEmpId,
  onSelectEmpId,
  selectedMonth: controlledMonth,
  onMonthChange,
  loading = false,
  embedded = false,
}) => {
  const [internalMonth, setInternalMonth] = useState(() => getMonthKey());
  const selectedMonth = controlledMonth || internalMonth;
  const [filter, setFilter] = useState<FilterMode>('all');
  const todayStr = getTodayDateStr();

  const handleMonthSelect = (nextMonth: string) => {
    if (!nextMonth) return;
    if (!controlledMonth) {
      setInternalMonth(nextMonth);
    }
    onMonthChange?.(nextMonth);
  };

  const activeEmpId = (selectedEmpId || empId).toUpperCase();
  const activeOption = staffOptions?.find((s) => s.empId.toUpperCase() === activeEmpId);
  const displayName = activeOption?.fullName || staffName;
  const displayEmpId = activeOption?.empId || empId;
  const displayRole = activeOption?.role || staffRole;
  const displayDept = activeOption?.department || '';

  const monthRecordsByDate = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const r of records) {
      const recordMonth = r.monthKey || r.date.slice(0, 7);
      if (recordMonth !== selectedMonth) continue;
      if (staffOptions && r.empId.toUpperCase() !== activeEmpId) continue;
      const existing = map.get(r.date);
      // Prefer a record with an actual punch/time over an empty placeholder
      if (!existing || (!existing.inTime && r.inTime)) {
        map.set(r.date, r);
      }
    }
    return map;
  }, [records, selectedMonth, staffOptions, activeEmpId]);

  const approvedLeaveDates = useMemo(() => {
    const set = new Set<string>();
    for (const l of leaves) {
      if (l.status !== 'approved') continue;
      if (staffOptions && l.empId.toUpperCase() !== activeEmpId) continue;
      const start = l.startDate;
      const end = l.endDate;
      if (!start || !end) continue;
      const [sy, sm, sd] = start.split('-').map(Number);
      const [ey, em, ed] = end.split('-').map(Number);
      const cursor = new Date(sy, (sm || 1) - 1, sd || 1);
      const endDt = new Date(ey, (em || 1) - 1, ed || 1);
      let guard = 0;
      while (cursor <= endDt && guard < 120) {
        const dStr = getTodayDateStr(cursor);
        if (dStr.slice(0, 7) === selectedMonth) {
          set.add(dStr);
        }
        cursor.setDate(cursor.getDate() + 1);
        guard += 1;
      }
    }
    return set;
  }, [leaves, selectedMonth, staffOptions, activeEmpId]);

  const holidayByDate = useMemo(() => {
    const map = new Map<string, SchoolHoliday>();
    for (const h of holidays) {
      if (h.date && h.date.slice(0, 7) === selectedMonth) {
        map.set(h.date, h);
      }
    }
    return map;
  }, [holidays, selectedMonth]);

  // Build complete daily rows for every calendar day of the month up to today
  const fullMonthRows = useMemo<AttendanceRecord[]>(() => {
    const calendarDays = getDaysInMonthUpToToday(selectedMonth);
    const allDates = new Set<string>(calendarDays);
    monthRecordsByDate.forEach((_, dateKey) => allDates.add(dateKey));

    return Array.from(allDates)
      .sort((a, b) => a.localeCompare(b))
      .map((dateStr) => {
        const existing = monthRecordsByDate.get(dateStr);
        if (existing) return existing;

        const holiday = holidayByDate.get(dateStr);
        if (holiday) {
          return {
            id: `holiday_${displayEmpId}_${dateStr}`,
            uid: '',
            empId: displayEmpId,
            staffName: displayName,
            role: displayRole,
            department: displayDept,
            date: dateStr,
            monthKey: selectedMonth,
            inTime: '',
            outTime: '',
            durationMinutes: 0,
            lateByMinutes: 0,
            earlyExitMinutes: 0,
            status: 'leave',
            punchMethod: 'manual',
            selfieVerified: false,
            locationText: 'School Holiday',
            notes: `Holiday: ${holiday.name}`,
            markedBy: '',
          };
        }

        const isOnLeave = approvedLeaveDates.has(dateStr);
        if (!isOnLeave && isWeeklyOffDate(dateStr, weeklyOffDays)) {
          return {
            id: `holiday_weeklyoff_${displayEmpId}_${dateStr}`,
            uid: '',
            empId: displayEmpId,
            staffName: displayName,
            role: displayRole,
            department: displayDept,
            date: dateStr,
            monthKey: selectedMonth,
            inTime: '',
            outTime: '',
            durationMinutes: 0,
            lateByMinutes: 0,
            earlyExitMinutes: 0,
            status: 'leave',
            punchMethod: 'manual',
            selfieVerified: false,
            locationText: 'Weekly Off',
            notes: 'Weekly Off',
            markedBy: '',
          };
        }

        return {
          id: `virtual_${displayEmpId}_${dateStr}`,
          uid: '',
          empId: displayEmpId,
          staffName: displayName,
          role: displayRole,
          department: displayDept,
          date: dateStr,
          monthKey: selectedMonth,
          inTime: '',
          outTime: '',
          durationMinutes: 0,
          lateByMinutes: 0,
          earlyExitMinutes: 0,
          status: isOnLeave ? 'leave' : 'absent',
          punchMethod: 'manual',
          selfieVerified: false,
          locationText: '',
          notes: isOnLeave ? 'Approved Leave' : '',
          markedBy: '',
        };
      });
  }, [
    selectedMonth,
    monthRecordsByDate,
    holidayByDate,
    weeklyOffDays,
    approvedLeaveDates,
    displayEmpId,
    displayName,
    displayRole,
    displayDept,
  ]);

  const counts = useMemo(() => {
    const present = fullMonthRows.filter(
      (r) => r.status === 'present' || r.status === 'late' || r.status === 'half_day',
    ).length;
    const early = fullMonthRows.filter((r) => r.earlyExitMinutes > 0).length;
    const late = fullMonthRows.filter(
      (r) => r.lateByMinutes > 0 || r.status === 'late',
    ).length;
    const absent = fullMonthRows.filter((r) => r.status === 'absent').length;
    const leave = fullMonthRows.filter(
      (r) => r.status === 'leave' && !r.id.startsWith('holiday_'),
    ).length;
    return {
      all: fullMonthRows.length,
      present,
      early,
      late,
      absent,
      leave,
    };
  }, [fullMonthRows]);

  const filteredRecords = useMemo(() => {
    if (filter === 'present') {
      return fullMonthRows.filter(
        (r) => r.status === 'present' || r.status === 'late' || r.status === 'half_day',
      );
    }
    if (filter === 'early') {
      return fullMonthRows.filter((r) => r.earlyExitMinutes > 0);
    }
    if (filter === 'late') {
      return fullMonthRows.filter(
        (r) => r.lateByMinutes > 0 || r.status === 'late',
      );
    }
    if (filter === 'absent') {
      return fullMonthRows.filter((r) => r.status === 'absent');
    }
    if (filter === 'leave') {
      return fullMonthRows.filter(
        (r) => r.status === 'leave' && !r.id.startsWith('holiday_'),
      );
    }
    return fullMonthRows;
  }, [fullMonthRows, filter]);

  const totalWorkingMinutes = useMemo(
    () => fullMonthRows.reduce((sum, r) => sum + (r.durationMinutes || 0), 0),
    [fullMonthRows],
  );

  const filterTabs: { id: FilterMode; label: string }[] = [
    { id: 'all', label: 'All Days' },
    { id: 'present', label: `Present (${counts.present})` },
    { id: 'early', label: `Early (${counts.early})` },
    { id: 'late', label: `Late IN (${counts.late})` },
    { id: 'absent', label: `Absent (${counts.absent})` },
    ...(counts.leave > 0 ? [{ id: 'leave' as FilterMode, label: `Leave (${counts.leave})` }] : []),
  ];

  const resolvedSubtitle =
    subtitle ||
    (staffOptions
      ? `${displayName} (#${displayEmpId} · ${ROLE_SHORT_LABELS[displayRole]}) daily clock-in, clock-out, and working hours record`
      : 'Personal daily clock-in, clock-out, and working hours record');

  return (
    <div className="space-y-4">
      {/* Header & Controls Card */}
      <div
        className={
          embedded
            ? 'space-y-4'
            : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4'
        }
      >
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                {title}
              </h2>
              {loading && (
                <Loader2 className="w-4 h-4 animate-spin text-teal-700 dark:text-teal-400" />
              )}
            </div>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              {resolvedSubtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 no-print shrink-0">
            <button
              type="button"
              onClick={() =>
                exportAttendanceToCSV(
                  filteredRecords,
                  `Navira_${displayEmpId}_Timesheet_${selectedMonth}.csv`,
                )
              }
              disabled={filteredRecords.length === 0}
              className="min-h-[38px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Export Excel</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[38px] px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>PDF Report</span>
            </button>
          </div>
        </div>

        {/* Month Pill + Optional Staff Picker + Total Hours */}
        <div className="flex flex-wrap items-center gap-3 no-print">
          {staffOptions && staffOptions.length > 0 && onSelectEmpId && (
            <div className="relative flex items-center min-w-[210px] max-w-full sm:max-w-[300px]">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
              <select
                value={activeOption?.empId || displayEmpId}
                onChange={(e) => onSelectEmpId(e.target.value)}
                aria-label="Select teacher, staff, or driver"
                className="w-full min-h-[42px] pl-9 pr-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-semibold text-slate-900 dark:text-slate-100 cursor-pointer"
              >
                {staffOptions.map((s) => (
                  <option key={s.empId} value={s.empId}>
                    #{s.empId} · {s.fullName} ({ROLE_SHORT_LABELS[s.role]})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Month Selector matching clean rounded pill style */}
          <label className="relative inline-flex items-center gap-3 min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-teal-600 transition-colors cursor-pointer">
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {formatMonthLabel(selectedMonth)}
            </span>
            <Calendar className="w-4 h-4 text-slate-600 dark:text-slate-400 shrink-0" />
            <input
              type="month"
              value={selectedMonth}
              max={getMonthKey()}
              onChange={(e) => handleMonthSelect(e.target.value)}
              aria-label="Select timesheet month"
              className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
            />
          </label>

          <div className="ml-auto hidden sm:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>Month Hours:</span>
            <span className="font-mono-nums font-bold text-slate-900 dark:text-white">
              {formatDuration(totalWorkingMinutes)}
            </span>
          </div>
        </div>

        {/* Horizontal Scrollable Underline Filter Tabs */}
        <div className="border-b border-slate-200 dark:border-slate-800 -mx-1 px-1 flex items-center gap-5 overflow-x-auto no-print">
          {filterTabs.map((tab) => {
            const isActive = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`relative pb-3 pt-1 text-sm whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? 'font-bold text-slate-900 dark:text-white'
                    : 'font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <span>{tab.label}</span>
                {isActive && (
                  <span className="absolute left-0 right-0 bottom-0 h-0.5 rounded-full bg-teal-700 dark:bg-teal-400" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Print Header */}
      {!embedded && (
        <div className="hidden print-only mb-4">
          <h3 className="text-lg font-bold">
            Navira English School — Timesheet ({formatMonthLabel(selectedMonth)})
          </h3>
          <p className="text-sm">
            {displayName} ({displayEmpId} · {ROLE_SHORT_LABELS[displayRole]})
          </p>
        </div>
      )}

      {/* Daily Attendance Cards */}
      {loading && filteredRecords.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center">
          <Loader2 className="w-7 h-7 mx-auto animate-spin text-teal-700 mb-3" />
          <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
            Loading attendance records for {formatMonthLabel(selectedMonth)}...
          </p>
        </div>
      ) : filteredRecords.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center">
          <Clock className="w-8 h-8 mx-auto text-slate-400 mb-3" />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            No {filter === 'all' ? '' : `${filter} `}entries for {formatMonthLabel(selectedMonth)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Try switching to All Days or selecting another month above.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filteredRecords.map((record) => {
            const { date, day } = formatDateWithDay(record.date);
            const isActiveToday = Boolean(record.inTime && !record.outTime && record.date === todayStr);

            let badgeClasses =
              'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-400 dark:border-emerald-900/60';
            let badgeText = 'Present';

            const isHolidayCard = record.id.startsWith('holiday_');
            const isWeeklyOffCard = record.id.startsWith('holiday_weeklyoff_');

            if (isWeeklyOffCard) {
              badgeClasses =
                'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800/70 dark:text-slate-300 dark:border-slate-700';
              badgeText = 'Weekly Off';
            } else if (isHolidayCard) {
              badgeClasses =
                'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-900/60';
              badgeText = 'Holiday';
            } else if (record.status === 'late') {
              badgeClasses =
                'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900/60';
              badgeText = 'Late';
            } else if (record.status === 'absent') {
              badgeClasses =
                'bg-rose-50 text-rose-600 border-rose-200 dark:bg-rose-950/50 dark:text-rose-400 dark:border-rose-900/60';
              badgeText = 'Absent';
            } else if (record.status === 'leave') {
              badgeClasses =
                'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-900/60';
              badgeText = 'Leave';
            } else if (record.status === 'half_day') {
              badgeClasses =
                'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-900/60';
              badgeText = 'Half Day';
            }

            const isRecordedDay =
              !record.id.startsWith('virtual_') &&
              !isHolidayCard &&
              Boolean(record.inTime || record.status === 'leave');
            const hasExtraMeta =
              record.lateByMinutes > 0 ||
              record.earlyExitMinutes > 0 ||
              (record.status === 'present' && record.inTime) ||
              Boolean(record.notes) ||
              isRecordedDay;

            return (
              <div
                key={record.id}
                className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3"
              >
                {/* Top Date + Status Pill */}
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm sm:text-[15px] font-bold font-mono-nums text-slate-900 dark:text-white">
                    {date}{' '}
                    <span className="font-sans font-normal text-slate-500 dark:text-slate-400">
                      ({day})
                    </span>
                  </p>
                  <span
                    className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold leading-5 shrink-0 ${badgeClasses}`}
                  >
                    {badgeText}
                  </span>
                </div>

                {/* Inner 3-Column IN / OUT / DURATION Summary Box */}
                <div className="px-3.5 py-3 rounded-xl bg-slate-50/90 dark:bg-slate-950/70 border border-slate-100 dark:border-slate-800/80 grid grid-cols-3 gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      IN
                    </p>
                    <p className="mt-1 text-sm font-bold font-mono-nums text-teal-700 dark:text-teal-400 truncate">
                      {record.inTime ? formatTime12h(record.inTime) : '--:--'}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      OUT
                    </p>
                    <p className="mt-1 text-sm font-bold font-mono-nums text-indigo-700 dark:text-indigo-400 truncate">
                      {record.outTime
                        ? formatTime12h(record.outTime)
                        : isActiveToday
                          ? 'Active'
                          : '--:--'}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      DURATION
                    </p>
                    <p className="mt-1 text-sm font-bold font-mono-nums text-slate-900 dark:text-slate-100 truncate">
                      {formatDuration(record.durationMinutes)}
                    </p>
                  </div>
                </div>

                {/* Optional Extra Details (kept clean on empty Absent cards) */}
                {hasExtraMeta && (
                  <div className="flex items-end justify-between gap-2 pt-0.5">
                    <div className="space-y-1 text-xs min-w-0">
                      {record.lateByMinutes > 0 && (
                        <p className="flex items-center gap-1.5 text-amber-700 dark:text-amber-400 font-semibold">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>Late by {record.lateByMinutes}m</span>
                        </p>
                      )}
                      {record.earlyExitMinutes > 0 && (
                        <p className="flex items-center gap-1.5 text-rose-600 dark:text-rose-400 font-medium">
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          <span>Early Exit by {record.earlyExitMinutes}m</span>
                        </p>
                      )}
                      {record.lateByMinutes === 0 && record.status === 'present' && record.inTime && (
                        <p className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {record.selfieVerified ? 'Selfie Verified · On Time' : 'On Time Attendance'}
                          </span>
                        </p>
                      )}
                      {record.notes && (
                        <p className="text-slate-500 dark:text-slate-400 truncate">
                          Note: {record.notes}
                        </p>
                      )}
                    </div>
                    {isRecordedDay && (
                      <a
                        href={buildWhatsAppShareUrl(
                          formatAttendanceWhatsAppMessage({
                            schoolName,
                            profile: {
                              fullName: displayName,
                              empId: displayEmpId,
                              role: displayRole,
                              department: displayDept,
                            },
                            record,
                            eventType: record.outTime ? 'out' : 'in',
                          }),
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="no-print inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-950 text-[11px] font-semibold shrink-0"
                        title="Share this day's attendance & GPS to WhatsApp"
                      >
                        <MessageCircle className="w-3 h-3" />
                        <span>WhatsApp</span>
                      </a>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
