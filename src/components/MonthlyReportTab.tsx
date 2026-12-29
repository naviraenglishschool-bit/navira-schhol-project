import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  ChevronDown,
  FileDown,
  FileSpreadsheet,
  FileText,
  Loader2,
  RefreshCw,
  Users,
} from 'lucide-react';
import {
  AttendanceRecord,
  LeaveRequest,
  ROLE_SHORT_LABELS,
  SchoolHoliday,
  SchoolSettings,
  UserRole,
} from '../types';
import {
  formatDuration,
  formatMonthLabel,
  formatTime12h,
  getMonthDateBounds,
  getMonthKey,
} from '../utils/dateAndTime';
import {
  buildEmployeeMonthlyReport,
  exportAllStaffMonthlyExcel,
  exportAllStaffMonthlyPDF,
  exportMonthlyReportToExcel,
  exportMonthlyReportToPDF,
  MonthlyRowStatus,
  ReportEmployeeTarget,
} from '../utils/reportExport';

interface MonthlyReportTabProps {
  schoolName: string;
  settings: SchoolSettings;
  employees: ReportEmployeeTarget[];
  canSelectAnyEmployee: boolean;
  defaultEmpId: string;
  initialRecords: AttendanceRecord[];
  leaves: LeaveRequest[];
  holidays?: SchoolHoliday[];
  onLoadAttendanceRange?: (startDate: string, endDate: string) => Promise<AttendanceRecord[]>;
  onRefreshPersonal?: () => Promise<void>;
}

const STATUS_STYLES: Record<MonthlyRowStatus, string> = {
  present:
    'text-emerald-700 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-950/60',
  late:
    'text-amber-700 bg-amber-50 dark:text-amber-300 dark:bg-amber-950/60',
  half_day:
    'text-sky-700 bg-sky-50 dark:text-sky-300 dark:bg-sky-950/60',
  absent:
    'text-rose-700 bg-rose-50 dark:text-rose-300 dark:bg-rose-950/60',
  leave:
    'text-indigo-700 bg-indigo-50 dark:text-indigo-300 dark:bg-indigo-950/60',
  holiday:
    'text-slate-500 bg-slate-100 dark:text-slate-400 dark:bg-slate-800/70',
};

const ALL_EMPLOYEES_VALUE = '__ALL__';

const ROLE_ORDER: Record<UserRole, number> = {
  principal: 0,
  teacher: 1,
  staff: 2,
  driver: 3,
  owner: 4,
};

export const MonthlyReportTab: React.FC<MonthlyReportTabProps> = ({
  schoolName,
  settings,
  employees,
  canSelectAnyEmployee,
  defaultEmpId,
  initialRecords,
  leaves,
  holidays = [],
  onLoadAttendanceRange,
  onRefreshPersonal,
}) => {
  const [selectedMonth, setSelectedMonth] = useState(() => getMonthKey());
  const [selectedEmpId, setSelectedEmpId] = useState(() => defaultEmpId);
  const [rangeRecords, setRangeRecords] = useState<AttendanceRecord[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const lastLoadedMonthRef = useRef<string>('');

  const sortedEmployees = useMemo(() => {
    return [...employees].sort((a, b) => {
      const rankDiff = (ROLE_ORDER[a.role] ?? 9) - (ROLE_ORDER[b.role] ?? 9);
      if (rankDiff !== 0) return rankDiff;
      return a.empId.localeCompare(b.empId, undefined, { numeric: true });
    });
  }, [employees]);

  const isAllSelected =
    canSelectAnyEmployee && sortedEmployees.length > 1 && selectedEmpId === ALL_EMPLOYEES_VALUE;

  // Keep selectedEmpId valid whenever employee list updates
  useEffect(() => {
    if (sortedEmployees.length === 0) return;
    if (canSelectAnyEmployee && sortedEmployees.length > 1 && selectedEmpId === ALL_EMPLOYEES_VALUE) {
      return;
    }
    const exists = sortedEmployees.some(
      (e) => e.empId.toUpperCase() === selectedEmpId.toUpperCase(),
    );
    if (!exists) {
      const preferred = sortedEmployees.find(
        (e) => e.empId.toUpperCase() === defaultEmpId.toUpperCase(),
      );
      setSelectedEmpId(preferred?.empId || sortedEmployees[0].empId);
    }
  }, [sortedEmployees, selectedEmpId, defaultEmpId, canSelectAnyEmployee]);

  const activeEmployee = useMemo(() => {
    if (isAllSelected) return null;
    return (
      sortedEmployees.find((e) => e.empId.toUpperCase() === selectedEmpId.toUpperCase()) ||
      sortedEmployees[0] ||
      null
    );
  }, [sortedEmployees, selectedEmpId, isAllSelected]);

  const fetchMonthData = useCallback(
    async (monthKey: string, force = false) => {
      if (!force && lastLoadedMonthRef.current === monthKey) return;
      if (!onLoadAttendanceRange && !onRefreshPersonal) return;

      setLoading(true);
      setErrorMsg(null);
      try {
        if (onLoadAttendanceRange) {
          const { start, end } = getMonthDateBounds(monthKey);
          const rows = await onLoadAttendanceRange(start, end);
          setRangeRecords(rows);
        } else if (onRefreshPersonal) {
          await onRefreshPersonal();
        }
        lastLoadedMonthRef.current = monthKey;
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Could not load attendance records for the selected month.',
        );
      } finally {
        setLoading(false);
      }
    },
    [onLoadAttendanceRange, onRefreshPersonal],
  );

  useEffect(() => {
    if (canSelectAnyEmployee && onLoadAttendanceRange) {
      void fetchMonthData(selectedMonth, false);
    }
  }, [canSelectAnyEmployee, onLoadAttendanceRange, selectedMonth, fetchMonthData]);

  // Merge live initialRecords with freshly fetched month range records
  const mergedRecords = useMemo(() => {
    const byId = new Map<string, AttendanceRecord>();
    initialRecords.forEach((r) => byId.set(r.id, r));
    (rangeRecords || []).forEach((r) => byId.set(r.id, r));
    return Array.from(byId.values());
  }, [initialRecords, rangeRecords]);

  const report = useMemo(() => {
    if (!activeEmployee) return null;
    return buildEmployeeMonthlyReport({
      employee: activeEmployee,
      monthKey: selectedMonth,
      records: mergedRecords,
      leaves,
      holidays,
      settings,
    });
  }, [activeEmployee, selectedMonth, mergedRecords, leaves, holidays, settings]);

  const roleSummaryText = useMemo(() => {
    const counts = { principal: 0, teacher: 0, staff: 0, driver: 0, owner: 0 };
    for (const emp of sortedEmployees) {
      counts[emp.role] = (counts[emp.role] || 0) + 1;
    }
    const parts: string[] = [];
    if (counts.principal > 0) parts.push(`${counts.principal} Principal`);
    if (counts.teacher > 0) parts.push(`${counts.teacher} ${counts.teacher === 1 ? 'Teacher' : 'Teachers'}`);
    if (counts.staff > 0) parts.push(`${counts.staff} Staff`);
    if (counts.driver > 0) parts.push(`${counts.driver} ${counts.driver === 1 ? 'Driver' : 'Drivers'}`);
    if (counts.owner > 0) parts.push(`${counts.owner} Owner`);
    return parts.join(' · ');
  }, [sortedEmployees]);

  const allReports = useMemo(() => {
    if (!canSelectAnyEmployee) return [];
    return sortedEmployees.map((emp) =>
      buildEmployeeMonthlyReport({
        employee: emp,
        monthKey: selectedMonth,
        records: mergedRecords,
        leaves,
        holidays,
        settings,
      }),
    );
  }, [canSelectAnyEmployee, sortedEmployees, selectedMonth, mergedRecords, leaves, holidays, settings]);

  const allTotals = useMemo(() => {
    let workingDays = 0;
    let presentDays = 0;
    let absentDays = 0;
    let lateArrivals = 0;
    let leaveDays = 0;
    let totalMinutes = 0;
    let totalOvertimeMinutes = 0;
    for (const rep of allReports) {
      workingDays += rep.workingDays;
      presentDays += rep.presentDays;
      absentDays += rep.absentDays;
      lateArrivals += rep.lateArrivals;
      leaveDays += rep.leaveDays;
      totalMinutes += rep.totalMinutes;
      totalOvertimeMinutes += rep.totalOvertimeMinutes;
    }
    const attendancePercent =
      workingDays > 0 ? Math.min(100, Math.round((presentDays / workingDays) * 100)) : 0;
    return {
      workingDays,
      presentDays,
      absentDays,
      lateArrivals,
      leaveDays,
      totalMinutes,
      totalOvertimeMinutes,
      attendancePercent,
    };
  }, [allReports]);

  const handleRefresh = async () => {
    setExportNotice(null);
    await fetchMonthData(selectedMonth, true);
  };

  const handleExportAllExcel = () => {
    if (sortedEmployees.length === 0) return;
    const exportList =
      allReports.length > 0
        ? allReports
        : sortedEmployees.map((emp) =>
            buildEmployeeMonthlyReport({
              employee: emp,
              monthKey: selectedMonth,
              records: mergedRecords,
              leaves,
              holidays,
              settings,
            }),
          );
    exportAllStaffMonthlyExcel({
      schoolName,
      monthKey: selectedMonth,
      monthLabel: formatMonthLabel(selectedMonth),
      reports: exportList,
    });
    setExportNotice(
      `Downloaded 1 complete Excel workbook for all ${exportList.length} members (${roleSummaryText || 'Principal, Teachers, Staff & Drivers'}).`,
    );
  };

  const handleExportAllPDF = () => {
    if (sortedEmployees.length === 0) return;
    const exportList =
      allReports.length > 0
        ? allReports
        : sortedEmployees.map((emp) =>
            buildEmployeeMonthlyReport({
              employee: emp,
              monthKey: selectedMonth,
              records: mergedRecords,
              leaves,
              holidays,
              settings,
            }),
          );
    exportAllStaffMonthlyPDF({
      schoolName,
      monthKey: selectedMonth,
      monthLabel: formatMonthLabel(selectedMonth),
      reports: exportList,
    });
    setExportNotice(
      `Downloaded 1 complete PDF document for all ${exportList.length} members (${roleSummaryText || 'Principal, Teachers, Staff & Drivers'}).`,
    );
  };

  const handleExportExcel = () => {
    if (isAllSelected) {
      handleExportAllExcel();
      return;
    }
    if (!report) return;
    exportMonthlyReportToExcel({
      schoolName,
      report,
      allStaffReports: canSelectAnyEmployee ? allReports : undefined,
    });
    setExportNotice(
      canSelectAnyEmployee && allReports.length > 1
        ? `Downloaded Excel workbook for ${report.employee.fullName} (includes All Staff Summary sheet).`
        : `Downloaded Excel report for ${report.employee.fullName}.`,
    );
  };

  const handleExportPDF = () => {
    if (isAllSelected) {
      handleExportAllPDF();
      return;
    }
    if (!report) return;
    exportMonthlyReportToPDF({
      schoolName,
      report,
    });
    setExportNotice(`Downloaded PDF report for ${report.employee.fullName}.`);
  };

  return (
    <div className="space-y-5">
      {/* Top Header Card */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
                Employee Monthly Attendance Report
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                Individual timesheet, hours breakdown, overtime, and monthly attendance percentage
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleRefresh()}
              disabled={loading}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 text-sm font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              <span>{loading ? 'Refreshing...' : 'Refresh'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportExcel}
              disabled={isAllSelected ? sortedEmployees.length === 0 : !report}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-950 disabled:opacity-50 text-sm font-semibold text-emerald-800 dark:text-emerald-300 inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Export Excel</span>
            </button>

            <button
              type="button"
              onClick={handleExportPDF}
              disabled={isAllSelected ? sortedEmployees.length === 0 : !report}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-950 disabled:opacity-50 text-sm font-semibold text-rose-700 dark:text-rose-300 inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <FileDown className="w-4 h-4" />
              <span>Export PDF</span>
            </button>
          </div>
        </div>

        {canSelectAnyEmployee && sortedEmployees.length > 1 && (
          <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              <Users className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <span>
                Download all <strong className="text-slate-900 dark:text-white">{employees.length} members</strong> ({roleSummaryText || 'Principal, Teachers, Staff & Drivers'}) for {formatMonthLabel(selectedMonth)} in 1 file
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleExportAllExcel}
                disabled={loading}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>All Data Excel</span>
              </button>

              <button
                type="button"
                onClick={handleExportAllPDF}
                disabled={loading}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white dark:text-slate-900 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>All Data PDF</span>
              </button>
            </div>
          </div>
        )}

        {exportNotice && (
          <p className="mt-3 text-xs font-medium text-emerald-700 dark:text-emerald-400">
            {exportNotice}
          </p>
        )}
        {errorMsg && (
          <div className="mt-3 flex items-start gap-2 text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/60 rounded-xl px-3.5 py-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}
      </section>

      {/* Selector Bar Card */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-9 min-w-0">
            <label
              htmlFor="monthly-report-employee"
              className="block text-[11px] font-semibold tracking-wider text-slate-500 dark:text-slate-400 mb-2"
            >
              Select Employee
            </label>
            {canSelectAnyEmployee ? (
              <div className="relative">
                <select
                  id="monthly-report-employee"
                  value={isAllSelected ? ALL_EMPLOYEES_VALUE : activeEmployee?.empId || ''}
                  onChange={(e) => {
                    setSelectedEmpId(e.target.value);
                    setExportNotice(null);
                  }}
                  className="w-full min-h-[46px] pl-4 pr-10 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-semibold text-slate-900 dark:text-white appearance-none focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-600 cursor-pointer"
                >
                  {sortedEmployees.length > 1 && (
                    <option value={ALL_EMPLOYEES_VALUE}>
                      All ({sortedEmployees.length}) — {roleSummaryText || 'Principal, Teachers, Staff & Drivers'}
                    </option>
                  )}
                  {sortedEmployees.map((emp) => (
                    <option key={emp.empId} value={emp.empId}>
                      {emp.fullName} ({emp.empId}) — {ROLE_SHORT_LABELS[emp.role] || emp.role}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-500 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" />
              </div>
            ) : (
              <div className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-semibold text-slate-900 dark:text-white flex items-center">
                {activeEmployee
                  ? `${activeEmployee.fullName} (${activeEmployee.empId}) — ${ROLE_SHORT_LABELS[activeEmployee.role]}`
                  : 'No profile found'}
              </div>
            )}
          </div>

          <div className="md:col-span-3 min-w-0">
            <label
              htmlFor="monthly-report-month"
              className="block text-[11px] font-semibold tracking-wider text-slate-500 dark:text-slate-400 mb-2"
            >
              Select Month
            </label>
            <div className="relative flex items-center justify-between min-h-[46px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-emerald-600 transition-colors cursor-pointer">
              <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                {formatMonthLabel(selectedMonth)}
              </span>
              <Calendar className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 ml-2" />
              <input
                id="monthly-report-month"
                type="month"
                value={selectedMonth}
                max={getMonthKey()}
                onChange={(e) => {
                  if (e.target.value) {
                    setSelectedMonth(e.target.value);
                    setExportNotice(null);
                  }
                }}
                aria-label="Select report month"
                className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 6 KPI Summary Cards */}
      {(isAllSelected || report) && (
        <section
          aria-label="Monthly attendance summary"
          className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5"
        >
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-5 text-center">
            <p className="text-[11px] font-semibold tracking-wide text-slate-500 dark:text-slate-400">
              Working Days
            </p>
            <p className="mt-2 text-2xl sm:text-[26px] font-bold font-mono-nums text-slate-900 dark:text-white">
              {isAllSelected ? allTotals.workingDays : report!.workingDays}
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/70 dark:bg-emerald-950/35 px-4 py-5 text-center">
            <p className="text-[11px] font-semibold tracking-wide text-emerald-700 dark:text-emerald-400">
              Present Days
            </p>
            <p className="mt-2 text-2xl sm:text-[26px] font-bold font-mono-nums text-emerald-700 dark:text-emerald-300">
              {isAllSelected ? allTotals.presentDays : report!.presentDays}
            </p>
          </div>

          <div className="rounded-2xl border border-rose-200 dark:border-rose-900/70 bg-rose-50/70 dark:bg-rose-950/35 px-4 py-5 text-center">
            <p className="text-[11px] font-semibold tracking-wide text-rose-700 dark:text-rose-400">
              Absent Days
            </p>
            <p className="mt-2 text-2xl sm:text-[26px] font-bold font-mono-nums text-rose-700 dark:text-rose-300">
              {isAllSelected ? allTotals.absentDays : report!.absentDays}
            </p>
          </div>

          <div className="rounded-2xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/70 dark:bg-amber-950/35 px-4 py-5 text-center">
            <p className="text-[11px] font-semibold tracking-wide text-amber-700 dark:text-amber-400">
              Late Arrivals
            </p>
            <p className="mt-2 text-2xl sm:text-[26px] font-bold font-mono-nums text-amber-700 dark:text-amber-300">
              {isAllSelected ? allTotals.lateArrivals : report!.lateArrivals}
            </p>
          </div>

          <div className="rounded-2xl border border-indigo-200 dark:border-indigo-900/70 bg-indigo-50/70 dark:bg-indigo-950/35 px-4 py-5 text-center">
            <p className="text-[11px] font-semibold tracking-wide text-indigo-700 dark:text-indigo-400">
              Total Hours
            </p>
            <p className="mt-2 text-2xl sm:text-[26px] font-bold font-mono-nums text-indigo-800 dark:text-indigo-300">
              {formatDuration(isAllSelected ? allTotals.totalMinutes : report!.totalMinutes)}
            </p>
          </div>

          <div className="rounded-2xl bg-emerald-700 dark:bg-emerald-600 px-4 py-5 text-center text-white">
            <p className="text-[11px] font-semibold tracking-wide text-emerald-100">
              Attendance %
            </p>
            <p className="mt-2 text-2xl sm:text-[26px] font-bold font-mono-nums text-white">
              {isAllSelected ? allTotals.attendancePercent : report!.attendancePercent}%
            </p>
          </div>
        </section>
      )}

      {/* Daily Punch Timesheet / All Members Summary Table Card */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        {isAllSelected ? (
          <>
            <div className="px-5 sm:px-6 py-5 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span>All Members Monthly Summary ({selectedMonth})</span>
                  {loading && (
                    <Loader2 className="w-4 h-4 animate-spin text-emerald-600 dark:text-emerald-400" />
                  )}
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  {sortedEmployees.length} total ({roleSummaryText || 'Principal, Teachers, Staff & Drivers'}) · Click any row to view their daily punches
                </p>
              </div>
              <div className="text-xs sm:text-sm shrink-0">
                <span className="text-slate-500 dark:text-slate-400">Total Overtime: </span>
                <span className="font-bold font-mono-nums text-slate-900 dark:text-white">
                  {formatDuration(allTotals.totalOvertimeMinutes)}
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[820px]">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 text-[11px] font-semibold tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="py-3.5 pl-6 pr-4">EMP ID</th>
                    <th className="py-3.5 px-4">NAME</th>
                    <th className="py-3.5 px-4">ROLE</th>
                    <th className="py-3.5 px-3 text-center">WORK DAYS</th>
                    <th className="py-3.5 px-3 text-center">PRESENT</th>
                    <th className="py-3.5 px-3 text-center">ABSENT</th>
                    <th className="py-3.5 px-3 text-center">LATE</th>
                    <th className="py-3.5 px-3 text-center">LEAVE</th>
                    <th className="py-3.5 px-4 text-right">TOTAL HRS</th>
                    <th className="py-3.5 px-4 text-right">OVERTIME</th>
                    <th className="py-3.5 pl-4 pr-6 text-center">ATT. %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                  {allReports.map((rep) => (
                    <tr
                      key={rep.employee.empId}
                      onClick={() => {
                        setSelectedEmpId(rep.employee.empId);
                        setExportNotice(null);
                      }}
                      className="hover:bg-emerald-50/40 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
                    >
                      <td className="py-3.5 pl-6 pr-4 font-mono-nums font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                        {rep.employee.empId}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <p className="font-semibold text-slate-900 dark:text-white">
                          {rep.employee.fullName}
                        </p>
                        {rep.employee.department && (
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {rep.employee.department}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {ROLE_SHORT_LABELS[rep.employee.role] || rep.employee.role}
                      </td>
                      <td className="py-3.5 px-3 text-center font-mono-nums text-slate-700 dark:text-slate-200">
                        {rep.workingDays}
                      </td>
                      <td className="py-3.5 px-3 text-center font-mono-nums font-semibold text-emerald-700 dark:text-emerald-400">
                        {rep.presentDays}
                      </td>
                      <td className="py-3.5 px-3 text-center font-mono-nums text-rose-700 dark:text-rose-400">
                        {rep.absentDays}
                      </td>
                      <td className="py-3.5 px-3 text-center font-mono-nums text-amber-700 dark:text-amber-400">
                        {rep.lateArrivals}
                      </td>
                      <td className="py-3.5 px-3 text-center font-mono-nums text-indigo-700 dark:text-indigo-400">
                        {rep.leaveDays}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-nums font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                        {formatDuration(rep.totalMinutes)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {rep.totalOvertimeMinutes > 0 ? formatDuration(rep.totalOvertimeMinutes) : '--'}
                      </td>
                      <td className="py-3.5 pl-4 pr-6 text-center whitespace-nowrap">
                        <span className="inline-block px-2.5 py-1 rounded-md text-xs font-bold font-mono-nums text-emerald-700 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-950/60">
                          {rep.attendancePercent}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/70 text-xs font-bold text-slate-900 dark:text-white">
                    <td className="py-3.5 pl-6 pr-4">TOTAL</td>
                    <td className="py-3.5 px-4" colSpan={2}>
                      {allReports.length} Members
                    </td>
                    <td className="py-3.5 px-3 text-center font-mono-nums">{allTotals.workingDays}</td>
                    <td className="py-3.5 px-3 text-center font-mono-nums text-emerald-700 dark:text-emerald-400">
                      {allTotals.presentDays}
                    </td>
                    <td className="py-3.5 px-3 text-center font-mono-nums text-rose-700 dark:text-rose-400">
                      {allTotals.absentDays}
                    </td>
                    <td className="py-3.5 px-3 text-center font-mono-nums text-amber-700 dark:text-amber-400">
                      {allTotals.lateArrivals}
                    </td>
                    <td className="py-3.5 px-3 text-center font-mono-nums text-indigo-700 dark:text-indigo-400">
                      {allTotals.leaveDays}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-nums">
                      {formatDuration(allTotals.totalMinutes)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-nums">
                      {allTotals.totalOvertimeMinutes > 0
                        ? formatDuration(allTotals.totalOvertimeMinutes)
                        : '--'}
                    </td>
                    <td className="py-3.5 pl-4 pr-6 text-center font-mono-nums text-emerald-700 dark:text-emerald-400">
                      {allTotals.attendancePercent}%
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </>
        ) : (
          <>
        {report && (
          <div className="px-5 sm:px-6 py-5 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span>Daily Punch Timesheet ({report.monthKey})</span>
                {loading && (
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-600 dark:text-emerald-400" />
                )}
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  {report.employee.fullName}
                </span>
                <span aria-hidden="true">·</span>
                <span>{report.shiftLabel}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {ROLE_SHORT_LABELS[report.employee.role]}
                  {report.employee.department ? ` / ${report.employee.department}` : ''}
                </span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm shrink-0">
              <div>
                <span className="text-slate-500 dark:text-slate-400">Avg Daily Hours: </span>
                <span className="font-bold font-mono-nums text-slate-900 dark:text-white">
                  {formatDuration(report.avgDailyMinutes)}
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">Overtime: </span>
                <span className="font-bold font-mono-nums text-slate-900 dark:text-white">
                  {formatDuration(report.totalOvertimeMinutes)}
                </span>
              </div>
            </div>
          </div>
        )}

        {!report ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No employee records available yet.
          </div>
        ) : report.rows.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No attendance days available for {report.monthLabel}. Select a current or previous month above.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[760px]">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 text-[11px] font-semibold tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-3.5 pl-6 pr-4">DATE</th>
                  <th className="py-3.5 px-4">DAY</th>
                  <th className="py-3.5 px-4">IN TIME</th>
                  <th className="py-3.5 px-4">OUT TIME</th>
                  <th className="py-3.5 px-4 text-right">WORKING HOURS</th>
                  <th className="py-3.5 px-4 text-center">LATE ARRIVAL</th>
                  <th className="py-3.5 px-4 text-center">OVERTIME</th>
                  <th className="py-3.5 pl-4 pr-6 text-center">STATUS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {report.rows.map((row) => (
                  <tr
                    key={row.date}
                    className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors ${
                      row.status === 'holiday' ? 'bg-slate-50/40 dark:bg-slate-950/30' : ''
                    }`}
                  >
                    <td className="py-3.5 pl-6 pr-4 font-mono-nums font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                      {row.date}
                    </td>
                    <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {row.day}
                    </td>
                    <td className="py-3.5 px-4 font-mono-nums font-medium text-teal-700 dark:text-teal-400 whitespace-nowrap">
                      {row.inTime ? formatTime12h(row.inTime) : '--:--'}
                    </td>
                    <td className="py-3.5 px-4 font-mono-nums font-medium text-indigo-700 dark:text-indigo-400 whitespace-nowrap">
                      {row.outTime ? formatTime12h(row.outTime) : '--:--'}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-nums font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                      {formatDuration(row.workingMinutes)}
                    </td>
                    <td className="py-3.5 px-4 text-center font-mono-nums font-medium text-amber-700 dark:text-amber-400 whitespace-nowrap">
                      {row.lateMinutes > 0 ? `+${row.lateMinutes}m` : '--'}
                    </td>
                    <td className="py-3.5 px-4 text-center font-mono-nums font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {row.overtimeMinutes > 0 ? formatDuration(row.overtimeMinutes) : '--'}
                    </td>
                    <td className="py-3.5 pl-4 pr-6 text-center whitespace-nowrap">
                      <span
                        className={`inline-block px-2.5 py-1 rounded-md text-xs font-semibold ${
                          row.statusLabel === 'Holiday'
                            ? 'text-purple-700 bg-purple-50 dark:text-purple-300 dark:bg-purple-950/60'
                            : STATUS_STYLES[row.status]
                        }`}
                      >
                        {row.statusLabel}
                      </span>
                      {row.statusLabel === 'Holiday' && row.notes && (
                        <span className="block text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 max-w-[140px] truncate mx-auto">
                          {row.notes}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/70 text-xs font-bold text-slate-900 dark:text-white">
                  <td className="py-3.5 pl-6 pr-4">TOTAL</td>
                  <td className="py-3.5 px-4 font-mono-nums text-slate-600 dark:text-slate-300">
                    {report.workingDays} Working
                  </td>
                  <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400 font-medium">
                    Present: {report.presentDays}
                  </td>
                  <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400 font-medium">
                    Absent: {report.absentDays}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono-nums">
                    {formatDuration(report.totalMinutes)}
                  </td>
                  <td className="py-3.5 px-4 text-center font-mono-nums text-amber-700 dark:text-amber-400">
                    {report.totalLateMinutes > 0 ? `${report.totalLateMinutes}m` : '--'}
                  </td>
                  <td className="py-3.5 px-4 text-center font-mono-nums">
                    {report.totalOvertimeMinutes > 0
                      ? formatDuration(report.totalOvertimeMinutes)
                      : '--'}
                  </td>
                  <td className="py-3.5 pl-4 pr-6 text-center font-mono-nums text-emerald-700 dark:text-emerald-400">
                    {report.attendancePercent}%
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
          </>
        )}
      </section>
    </div>
  );
};
