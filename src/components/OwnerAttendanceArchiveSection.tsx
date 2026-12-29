import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  LayoutGrid,
  Printer,
  RefreshCw,
  Save,
  Search,
  Users,
} from 'lucide-react';
import {
  AttendanceRecord,
  AttendanceStatus,
  LeaveRequest,
  ROLE_LABELS,
  RosterMember,
  SchoolHoliday,
  UserRole,
} from '../types';
import {
  exportAttendanceToCSV,
  exportOwnerSummaryReportToCSV,
  formatDateWithDay,
  formatDuration,
  formatPunchMethodLabel,
  formatTime12h,
  getMonthDateBounds,
  getMonthKey,
  getTodayDateStr,
  OwnerSummaryReportRow,
} from '../utils/dateAndTime';
import { TimesheetTab } from './TimesheetTab';

interface OwnerAttendanceArchiveSectionProps {
  selectedDate: string;
  recentAttendance: AttendanceRecord[];
  personnel: RosterMember[];
  leaves?: LeaveRequest[];
  holidays?: SchoolHoliday[];
  weeklyOffDays?: string;
  onLoadDateRange: (startDate: string, endDate: string) => Promise<AttendanceRecord[]>;
  onLoadAllSaved: () => Promise<AttendanceRecord[]>;
  onSaveDaySnapshot: (
    dateStr: string,
  ) => Promise<{ savedAbsent: number; savedLeave: number; alreadyRecorded: number }>;
}

function getMonthBounds(offsetMonths = 0): { start: string; end: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + offsetMonths;
  const first = new Date(y, m, 1);
  const last = new Date(y, m + 1, 0);
  return {
    start: getTodayDateStr(first),
    end: getTodayDateStr(last),
  };
}

function getLastNDaysBounds(days: number): { start: string; end: string } {
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - (days - 1));
  return {
    start: getTodayDateStr(start),
    end: getTodayDateStr(end),
  };
}

export const OwnerAttendanceArchiveSection: React.FC<OwnerAttendanceArchiveSectionProps> = ({
  selectedDate,
  recentAttendance,
  personnel,
  leaves = [],
  holidays = [],
  weeklyOffDays,
  onLoadDateRange,
  onLoadAllSaved,
  onSaveDaySnapshot,
}) => {
  const currentMonth = useMemo(() => getMonthBounds(0), []);
  const [fromDate, setFromDate] = useState(currentMonth.start);
  const [toDate, setToDate] = useState(getTodayDateStr());
  const [activeRangeLabel, setActiveRangeLabel] = useState('Recent Saved Records');
  const [loadedRecords, setLoadedRecords] = useState<AttendanceRecord[] | null>(null);
  const [loadingArchive, setLoadingArchive] = useState(false);
  const [savingSnapshot, setSavingSnapshot] = useState(false);
  const [archiveMsg, setArchiveMsg] = useState<string | null>(null);
  const [archiveError, setArchiveError] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<'summary' | 'daily' | 'timesheet'>('summary');
  const [timesheetMonth, setTimesheetMonth] = useState(() => getMonthKey());
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | AttendanceStatus>('all');
  const [personFilter, setPersonFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const sourceRecords = loadedRecords ?? recentAttendance;

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sourceRecords
      .filter((r) => {
        if (roleFilter !== 'all' && r.role !== roleFilter) return false;
        if (statusFilter !== 'all' && r.status !== statusFilter) return false;
        if (personFilter !== 'all' && r.empId.toUpperCase() !== personFilter.toUpperCase()) {
          return false;
        }
        if (!q) return true;
        return (
          r.staffName.toLowerCase().includes(q) ||
          r.empId.toLowerCase().includes(q) ||
          r.department.toLowerCase().includes(q) ||
          r.date.includes(q) ||
          (r.notes || '').toLowerCase().includes(q)
        );
      })
      .sort(
        (a, b) =>
          b.date.localeCompare(a.date) ||
          a.empId.localeCompare(b.empId, undefined, { numeric: true }),
      );
  }, [sourceRecords, roleFilter, statusFilter, personFilter, searchQuery]);

  const summaryRows = useMemo<OwnerSummaryReportRow[]>(() => {
    const map = new Map<
      string,
      {
        empNo: string;
        fullName: string;
        role: UserRole;
        department: string;
        totalDays: number;
        presentDays: number;
        lateDays: number;
        halfDays: number;
        absentDays: number;
        leaveDays: number;
        totalLateMinutes: number;
        totalDurationMinutes: number;
      }
    >();

    // Seed with active personnel when no status/person filter hides empty rows
    const rosterByEmp = new Map<string, RosterMember>();
    personnel.forEach((p) => {
      rosterByEmp.set(p.empNo.toUpperCase(), p);
    });

    filteredRecords.forEach((r) => {
      const key = r.empId.toUpperCase();
      const existing = map.get(key) || {
        empNo: r.empId,
        fullName: rosterByEmp.get(key)?.fullName || r.staffName,
        role: r.role,
        department: r.department,
        totalDays: 0,
        presentDays: 0,
        lateDays: 0,
        halfDays: 0,
        absentDays: 0,
        leaveDays: 0,
        totalLateMinutes: 0,
        totalDurationMinutes: 0,
      };
      existing.totalDays += 1;
      if (r.status === 'present') existing.presentDays += 1;
      else if (r.status === 'late') existing.lateDays += 1;
      else if (r.status === 'half_day') existing.halfDays += 1;
      else if (r.status === 'absent') existing.absentDays += 1;
      else if (r.status === 'leave') existing.leaveDays += 1;
      existing.totalLateMinutes += r.lateByMinutes || 0;
      existing.totalDurationMinutes += r.durationMinutes || 0;
      map.set(key, existing);
    });

    return Array.from(map.values())
      .sort((a, b) => a.empNo.localeCompare(b.empNo, undefined, { numeric: true }))
      .map((item) => ({
        empNo: item.empNo,
        fullName: item.fullName,
        role: ROLE_LABELS[item.role] || item.role,
        department: item.department,
        totalDays: item.totalDays,
        presentDays: item.presentDays,
        lateDays: item.lateDays,
        halfDays: item.halfDays,
        absentDays: item.absentDays,
        leaveDays: item.leaveDays,
        totalLateMinutes: item.totalLateMinutes,
        totalWorkingHours: formatDuration(item.totalDurationMinutes),
      }));
  }, [filteredRecords, personnel]);

  const archiveStats = useMemo(() => {
    const uniqueDays = new Set<string>();
    const uniquePeople = new Set<string>();
    let totalWorkMins = 0;
    let totalPresentOrLate = 0;
    let totalAbsent = 0;
    filteredRecords.forEach((r) => {
      uniqueDays.add(r.date);
      uniquePeople.add(r.empId.toUpperCase());
      totalWorkMins += r.durationMinutes || 0;
      if (r.status === 'present' || r.status === 'late' || r.status === 'half_day') {
        totalPresentOrLate += 1;
      } else if (r.status === 'absent') {
        totalAbsent += 1;
      }
    });
    return {
      records: filteredRecords.length,
      uniqueDays: uniqueDays.size,
      uniquePeople: uniquePeople.size,
      totalPresentOrLate,
      totalAbsent,
      totalWorkingHours: formatDuration(totalWorkMins),
    };
  }, [filteredRecords]);

  const runRangeLoad = async (start: string, end: string, label: string) => {
    setLoadingArchive(true);
    setArchiveError(null);
    setArchiveMsg(null);
    try {
      const rows = await onLoadDateRange(start, end);
      setLoadedRecords(rows);
      setFromDate(start);
      setToDate(end);
      setActiveRangeLabel(label);
      setArchiveMsg(`Loaded ${rows.length} saved attendance record(s) for ${label}.`);
    } catch (err) {
      setArchiveError(err instanceof Error ? err.message : 'Unable to load attendance archive.');
    } finally {
      setLoadingArchive(false);
    }
  };

  const handleLoadAllSaved = async () => {
    setLoadingArchive(true);
    setArchiveError(null);
    setArchiveMsg(null);
    try {
      const rows = await onLoadAllSaved();
      setLoadedRecords(rows);
      setActiveRangeLabel('All Saved History');
      setArchiveMsg(`Loaded ${rows.length} total saved attendance record(s) from the database.`);
    } catch (err) {
      setArchiveError(err instanceof Error ? err.message : 'Unable to load full attendance history.');
    } finally {
      setLoadingArchive(false);
    }
  };

  const handleSaveSnapshot = async () => {
    setSavingSnapshot(true);
    setArchiveError(null);
    setArchiveMsg(null);
    try {
      const res = await onSaveDaySnapshot(selectedDate);
      const totalSaved = res.savedAbsent + res.savedLeave;
      setArchiveMsg(
        totalSaved > 0
          ? `Saved complete daily register for ${selectedDate}: ${res.savedAbsent} marked Absent, ${res.savedLeave} marked Leave (${res.alreadyRecorded} already saved).`
          : `Complete register for ${selectedDate} is already saved (${res.alreadyRecorded} staff/teachers recorded).`,
      );
      if (loadedRecords !== null) {
        const refreshed = await onLoadDateRange(fromDate, toDate);
        setLoadedRecords(refreshed);
      }
    } catch (err) {
      setArchiveError(err instanceof Error ? err.message : 'Unable to save daily register snapshot.');
    } finally {
      setSavingSnapshot(false);
    }
  };

  const handleExportSummary = () => {
    const safeTag = activeRangeLabel.replace(/[^a-zA-Z0-9_-]+/g, '_');
    exportOwnerSummaryReportToCSV(
      summaryRows,
      activeRangeLabel,
      `Navira_Summary_Register_${safeTag}.csv`,
    );
  };

  const handleExportDaily = () => {
    const safeTag = activeRangeLabel.replace(/[^a-zA-Z0-9_-]+/g, '_');
    exportAttendanceToCSV(filteredRecords, `Navira_Full_Daily_Data_${safeTag}.csv`);
  };

  return (
    <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
            <Database className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Saved Everyday Data &amp; Full Attendance Archive
              </h3>
              <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-400 font-mono-nums">
                {activeRangeLabel}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Every daily entry and exit for teachers, staff, principal, and drivers is stored permanently. Load any month or date range whenever you need the full report.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            disabled={savingSnapshot}
            onClick={handleSaveSnapshot}
            className="min-h-[38px] px-3.5 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            title={`Save absent/leave entries for ${selectedDate} so the entire day is permanently stored`}
          >
            <Save className="w-3.5 h-3.5" />
            <span>
              {savingSnapshot ? 'Saving Day...' : `Save Full Day (${selectedDate})`}
            </span>
          </button>
          <button
            type="button"
            onClick={handleExportSummary}
            disabled={summaryRows.length === 0}
            className="min-h-[38px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Summary Excel</span>
          </button>
          <button
            type="button"
            onClick={handleExportDaily}
            disabled={filteredRecords.length === 0}
            className="min-h-[38px] px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Full Daily Excel</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[38px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>PDF</span>
          </button>
        </div>
      </div>

      {/* Quick Range Loaders + Custom Date Range */}
      <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-end justify-between gap-4 no-print">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loadingArchive}
            onClick={() => {
              const b = getMonthBounds(0);
              void runRangeLoad(b.start, b.end, `This Month (${b.start.slice(0, 7)})`);
            }}
            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-teal-600 text-xs font-semibold cursor-pointer"
          >
            This Month
          </button>
          <button
            type="button"
            disabled={loadingArchive}
            onClick={() => {
              const b = getMonthBounds(-1);
              void runRangeLoad(b.start, b.end, `Last Month (${b.start.slice(0, 7)})`);
            }}
            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-teal-600 text-xs font-semibold cursor-pointer"
          >
            Last Month
          </button>
          <button
            type="button"
            disabled={loadingArchive}
            onClick={() => {
              const b = getLastNDaysBounds(30);
              void runRangeLoad(b.start, b.end, `Last 30 Days`);
            }}
            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-teal-600 text-xs font-semibold cursor-pointer"
          >
            Last 30 Days
          </button>
          <button
            type="button"
            disabled={loadingArchive}
            onClick={() => void handleLoadAllSaved()}
            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-60 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingArchive ? 'animate-spin' : ''}`} />
            <span>{loadingArchive ? 'Loading...' : 'Load All Saved Data'}</span>
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runRangeLoad(fromDate, toDate, `${fromDate} to ${toDate}`);
          }}
          className="flex flex-wrap items-end gap-2"
        >
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              From Date
            </label>
            <input
              type="date"
              required
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="min-h-[36px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              To Date
            </label>
            <input
              type="date"
              required
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="min-h-[36px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono-nums"
            />
          </div>
          <button
            type="submit"
            disabled={loadingArchive}
            className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
          >
            Load Range
          </button>
        </form>
      </div>

      {/* Feedback Messages */}
      {archiveMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs font-medium text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{archiveMsg}</span>
        </div>
      )}
      {archiveError && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{archiveError}</span>
        </div>
      )}

      {/* Archive KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Saved Records</p>
          <p className="mt-1 text-xl font-bold font-mono-nums text-slate-900 dark:text-white">
            {archiveStats.records}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono-nums">
            {archiveStats.uniqueDays} Days · {archiveStats.uniquePeople} Staff
          </p>
        </div>
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Present / Late Entries
          </p>
          <p className="mt-1 text-xl font-bold font-mono-nums text-emerald-700 dark:text-emerald-400">
            {archiveStats.totalPresentOrLate}
          </p>
        </div>
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Absent Entries Saved
          </p>
          <p className="mt-1 text-xl font-bold font-mono-nums text-rose-600 dark:text-rose-400">
            {archiveStats.totalAbsent}
          </p>
        </div>
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Total Working Hours
          </p>
          <p className="mt-1 text-xl font-bold font-mono-nums text-teal-700 dark:text-teal-400">
            {archiveStats.totalWorkingHours}
          </p>
        </div>
      </div>

      {/* Filters + View Switcher */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, ID, date..."
              className="pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs min-w-[190px]"
            />
          </div>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as 'all' | UserRole)}
            className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-medium"
          >
            <option value="all">All Roles</option>
            <option value="teacher">Teachers</option>
            <option value="staff">Staff</option>
            <option value="driver">Drivers</option>
            <option value="principal">Principal</option>
            <option value="owner">Owner</option>
          </select>
          <select
            value={personFilter}
            onChange={(e) => setPersonFilter(e.target.value)}
            className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-medium max-w-[200px]"
          >
            <option value="all">All Personnel</option>
            {personnel.map((m) => (
              <option key={m.id} value={m.empNo}>
                #{m.empNo} · {m.fullName}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | AttendanceStatus)}
            className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-medium"
          >
            <option value="all">All Status</option>
            <option value="present">Present (On Time)</option>
            <option value="late">Late</option>
            <option value="half_day">Half Day</option>
            <option value="absent">Absent</option>
            <option value="leave">Leave</option>
          </select>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-xl shrink-0 overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => setViewMode('summary')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              viewMode === 'summary'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Person Summary</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setViewMode('timesheet');
              if (personFilter === 'all' && personnel.length > 0) {
                setPersonFilter(personnel[0].empNo);
              }
              const bounds = getMonthDateBounds(timesheetMonth);
              void runRangeLoad(bounds.start, bounds.end, `Month (${timesheetMonth})`);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              viewMode === 'timesheet'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Timesheet Cards</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('daily')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              viewMode === 'daily'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            <span>Day-by-Day Full Data ({filteredRecords.length})</span>
          </button>
        </div>
      </div>

      {/* Table Views */}
      {viewMode === 'summary' ? (
        summaryRows.length === 0 ? (
          <p className="py-8 text-sm text-slate-500 dark:text-slate-400 text-center">
            No attendance records found for this range. Click <strong>Load All Saved Data</strong> or change the date filter above.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                  <th className="py-2.5 pr-4 font-semibold">Emp &amp; Name</th>
                  <th className="py-2.5 pr-4 font-semibold">Role / Dept</th>
                  <th className="py-2.5 pr-3 font-semibold text-center">Days</th>
                  <th className="py-2.5 pr-3 font-semibold text-center">Present</th>
                  <th className="py-2.5 pr-3 font-semibold text-center">Late</th>
                  <th className="py-2.5 pr-3 font-semibold text-center">Half</th>
                  <th className="py-2.5 pr-3 font-semibold text-center">Absent</th>
                  <th className="py-2.5 pr-3 font-semibold text-center">Leave</th>
                  <th className="py-2.5 pr-4 font-semibold text-right">Working Hours</th>
                  <th className="py-2.5 font-semibold text-right no-print">History</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {summaryRows.map((row) => (
                  <tr key={row.empNo} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 pr-4">
                      <span className="font-mono-nums text-xs font-bold text-teal-700 dark:text-teal-400 mr-1.5">
                        #{row.empNo}
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {row.fullName}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-600 dark:text-slate-400">
                      {row.role} · {row.department}
                    </td>
                    <td className="py-3 pr-3 text-center font-mono-nums font-semibold">
                      {row.totalDays}
                    </td>
                    <td className="py-3 pr-3 text-center font-mono-nums font-semibold text-emerald-700 dark:text-emerald-400">
                      {row.presentDays}
                    </td>
                    <td className="py-3 pr-3 text-center font-mono-nums font-semibold text-amber-600 dark:text-amber-400">
                      {row.lateDays}
                      {row.totalLateMinutes > 0 && (
                        <span className="block text-[10px] text-slate-500">
                          +{row.totalLateMinutes}m
                        </span>
                      )}
                    </td>
                    <td className="py-3 pr-3 text-center font-mono-nums text-slate-600 dark:text-slate-400">
                      {row.halfDays}
                    </td>
                    <td className="py-3 pr-3 text-center font-mono-nums font-semibold text-rose-600 dark:text-rose-400">
                      {row.absentDays}
                    </td>
                    <td className="py-3 pr-3 text-center font-mono-nums text-indigo-600 dark:text-indigo-400">
                      {row.leaveDays}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono-nums text-xs font-bold text-slate-900 dark:text-white">
                      {row.totalWorkingHours}
                    </td>
                    <td className="py-3 text-right no-print">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setPersonFilter(row.empNo);
                            setViewMode('timesheet');
                          }}
                          className="min-h-[30px] px-2.5 py-1 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Timesheet
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPersonFilter(row.empNo);
                            setViewMode('daily');
                          }}
                          className="min-h-[30px] px-2.5 py-1 rounded-lg border border-teal-300 dark:border-teal-800 text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/50 text-[11px] font-semibold cursor-pointer"
                        >
                          Rows
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : viewMode === 'timesheet' ? (
        (() => {
          const staffOptions = personnel.map((m) => ({
            empId: m.empNo,
            fullName: m.fullName,
            role: m.role,
            department: m.department,
          }));
          const activeEmpId =
            personFilter !== 'all'
              ? personFilter
              : staffOptions[0]?.empId || '';
          const activeStaff = staffOptions.find(
            (s) => s.empId.toUpperCase() === activeEmpId.toUpperCase(),
          );
          if (!activeStaff) {
            return (
              <p className="py-8 text-sm text-slate-500 dark:text-slate-400 text-center">
                No staff or teachers available to display.
              </p>
            );
          }
          return (
            <TimesheetTab
              embedded
              title="Individual Daily Attendance Timesheet"
              records={sourceRecords}
              leaves={leaves}
              holidays={holidays}
              weeklyOffDays={weeklyOffDays}
              staffName={activeStaff.fullName}
              empId={activeStaff.empId}
              staffRole={activeStaff.role}
              staffOptions={staffOptions}
              selectedEmpId={activeStaff.empId}
              onSelectEmpId={(nextEmp) => setPersonFilter(nextEmp)}
              selectedMonth={timesheetMonth}
              onMonthChange={(nextMonth) => {
                setTimesheetMonth(nextMonth);
                const bounds = getMonthDateBounds(nextMonth);
                void runRangeLoad(bounds.start, bounds.end, `Month (${nextMonth})`);
              }}
              loading={loadingArchive}
            />
          );
        })()
      ) : filteredRecords.length === 0 ? (
        <p className="py-8 text-sm text-slate-500 dark:text-slate-400 text-center">
          No daily attendance entries match the current filters.
        </p>
      ) : (
        <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead className="sticky top-0 bg-white dark:bg-slate-900 z-10">
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                <th className="py-2.5 pr-4 font-semibold">Date</th>
                <th className="py-2.5 pr-4 font-semibold">Emp &amp; Name</th>
                <th className="py-2.5 pr-4 font-semibold">Entry (IN)</th>
                <th className="py-2.5 pr-4 font-semibold">Exit (OUT)</th>
                <th className="py-2.5 pr-4 font-semibold">Working Hours</th>
                <th className="py-2.5 pr-4 font-semibold">Method &amp; Location</th>
                <th className="py-2.5 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {filteredRecords.map((r) => {
                const { date, day } = formatDateWithDay(r.date);
                return (
                  <tr key={r.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 pr-4 whitespace-nowrap font-mono-nums">
                      <span className="font-semibold text-slate-900 dark:text-white">{date}</span>
                      <span className="text-slate-500 ml-1.5">{day}</span>
                    </td>
                    <td className="py-2.5 pr-4">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        <span className="font-mono-nums text-teal-700 dark:text-teal-400 mr-1">
                          #{r.empId}
                        </span>
                        {r.staffName}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {ROLE_LABELS[r.role]} · {r.department}
                      </p>
                    </td>
                    <td className="py-2.5 pr-4 font-mono-nums font-semibold text-teal-700 dark:text-teal-400">
                      {r.inTime ? formatTime12h(r.inTime) : '--:--'}
                      {r.lateByMinutes > 0 && (
                        <span className="block text-[10px] text-amber-600 dark:text-amber-400">
                          LATE +{r.lateByMinutes}m
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-4 font-mono-nums font-semibold text-indigo-700 dark:text-indigo-400">
                      {r.outTime ? formatTime12h(r.outTime) : r.inTime ? 'On Campus' : '--:--'}
                      {r.earlyExitMinutes > 0 && (
                        <span className="block text-[10px] text-slate-500">
                          Early -{r.earlyExitMinutes}m
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-4 font-mono-nums font-semibold text-slate-900 dark:text-white">
                      {r.inTime && r.outTime ? formatDuration(r.durationMinutes) : '0h 00m'}
                    </td>
                    <td className="py-2.5 pr-4 text-[11px] text-slate-600 dark:text-slate-400 max-w-[230px]">
                      <p className="font-semibold uppercase text-slate-700 dark:text-slate-300">
                        {formatPunchMethodLabel(r)}
                      </p>
                      {r.locationText && (
                        <p className="break-words text-slate-600 dark:text-slate-300" title={r.locationText}>
                          {r.locationText}
                        </p>
                      )}
                      {r.notes && r.notes !== r.locationText && (
                        <p className="break-words text-[10px] text-slate-500 dark:text-slate-400 mt-0.5" title={r.notes}>
                          {r.notes}
                        </p>
                      )}
                      {!r.locationText && !r.notes && <p>--</p>}
                    </td>
                    <td className="py-2.5 font-semibold capitalize">
                      <span
                        className={
                          r.status === 'present'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : r.status === 'late'
                              ? 'text-amber-600 dark:text-amber-400'
                              : r.status === 'absent'
                                ? 'text-rose-600 dark:text-rose-400'
                                : r.status === 'leave'
                                  ? 'text-indigo-600 dark:text-indigo-400'
                                  : 'text-slate-700 dark:text-slate-300'
                        }
                      >
                        {r.status.replace('_', ' ')}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
