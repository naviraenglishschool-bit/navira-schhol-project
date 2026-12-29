import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AttendanceRecord,
  LeaveRequest,
  ROLE_LABELS,
  SchoolHoliday,
  SchoolSettings,
  UserRole,
} from '../types';
import {
  formatDateWithDay,
  formatDuration,
  formatMonthLabel,
  formatTime12h,
  getDaysInMonthUpToToday,
  getEffectiveSchedule,
  getTodayDateStr,
  hhmmToMinutes,
  parseWeeklyOffDays,
} from './dateAndTime';

export interface ReportEmployeeTarget {
  empId: string;
  fullName: string;
  role: UserRole;
  department: string;
  designation?: string;
  fixedEntryTime?: string;
  fixedExitTime?: string;
}

export type MonthlyRowStatus =
  | 'present'
  | 'late'
  | 'half_day'
  | 'absent'
  | 'leave'
  | 'holiday';

export interface MonthlyReportDayRow {
  date: string;
  day: string;
  inTime: string;
  outTime: string;
  workingMinutes: number;
  lateMinutes: number;
  overtimeMinutes: number;
  status: MonthlyRowStatus;
  statusLabel: string;
  notes: string;
  isSunday: boolean;
  isRecorded: boolean;
}

export interface EmployeeMonthlyReport {
  monthKey: string;
  monthLabel: string;
  employee: ReportEmployeeTarget;
  shiftLabel: string;
  shiftMinutes: number;
  workingDays: number;
  presentDays: number;
  absentDays: number;
  lateArrivals: number;
  leaveDays: number;
  halfDays: number;
  totalMinutes: number;
  totalLateMinutes: number;
  totalOvertimeMinutes: number;
  avgDailyMinutes: number;
  attendancePercent: number;
  rows: MonthlyReportDayRow[];
}

function getDayOfWeekIndex(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return dt.getDay();
}

function collectApprovedLeaveDates(
  leaves: LeaveRequest[],
  empId: string,
  monthKey: string,
): Set<string> {
  const set = new Set<string>();
  const targetEmp = empId.trim().toUpperCase();

  for (const l of leaves) {
    if (l.status !== 'approved') continue;
    if ((l.empId || '').trim().toUpperCase() !== targetEmp) continue;
    if (!l.startDate || !l.endDate) continue;

    const [sy, sm, sd] = l.startDate.split('-').map(Number);
    const [ey, em, ed] = l.endDate.split('-').map(Number);
    const cursor = new Date(sy, (sm || 1) - 1, sd || 1);
    const endDt = new Date(ey, (em || 1) - 1, ed || 1);
    let guard = 0;
    while (cursor <= endDt && guard < 120) {
      const dStr = getTodayDateStr(cursor);
      if (dStr.slice(0, 7) === monthKey) {
        set.add(dStr);
      }
      cursor.setDate(cursor.getDate() + 1);
      guard += 1;
    }
  }
  return set;
}

export function buildEmployeeMonthlyReport(params: {
  employee: ReportEmployeeTarget;
  monthKey: string;
  records: AttendanceRecord[];
  leaves: LeaveRequest[];
  holidays?: SchoolHoliday[];
  settings: SchoolSettings;
}): EmployeeMonthlyReport {
  const { employee, monthKey, records, leaves, holidays = [], settings } = params;
  const targetEmp = employee.empId.trim().toUpperCase();
  const weeklyOffSet = parseWeeklyOffDays(settings.weeklyOffDays);

  const holidayByDate = new Map<string, SchoolHoliday>();
  for (const h of holidays) {
    if (h.date && h.date.slice(0, 7) === monthKey) {
      holidayByDate.set(h.date, h);
    }
  }

  const effective = getEffectiveSchedule(settings, {
    fixedEntryTime: employee.fixedEntryTime,
    fixedExitTime: employee.fixedExitTime,
  });

  const rawShiftMinutes =
    hhmmToMinutes(effective.shiftEndTime) - hhmmToMinutes(effective.shiftStartTime);
  const shiftMinutes = rawShiftMinutes > 0 ? rawShiftMinutes : 480;
  const shiftLabel = `${formatTime12h(effective.shiftStartTime)} – ${formatTime12h(effective.shiftEndTime)} · ${formatDuration(shiftMinutes)} Shift`;

  const monthRecordsByDate = new Map<string, AttendanceRecord>();
  for (const r of records) {
    const recMonth = r.monthKey || r.date.slice(0, 7);
    if (recMonth !== monthKey) continue;
    if ((r.empId || '').trim().toUpperCase() !== targetEmp) continue;
    const prev = monthRecordsByDate.get(r.date);
    if (!prev || (!prev.inTime && r.inTime)) {
      monthRecordsByDate.set(r.date, r);
    }
  }

  const leaveDates = collectApprovedLeaveDates(leaves, employee.empId, monthKey);
  const calendarDays = getDaysInMonthUpToToday(monthKey);
  const allDates = new Set<string>(calendarDays);
  monthRecordsByDate.forEach((_, dateStr) => allDates.add(dateStr));

  const sortedDates = Array.from(allDates).sort((a, b) => a.localeCompare(b));

  let workingDays = 0;
  let presentDays = 0;
  let absentDays = 0;
  let lateArrivals = 0;
  let leaveDays = 0;
  let halfDays = 0;
  let totalMinutes = 0;
  let totalLateMinutes = 0;
  let totalOvertimeMinutes = 0;
  let daysWithHours = 0;

  const rows: MonthlyReportDayRow[] = sortedDates.map((dateStr) => {
    const { date, day } = formatDateWithDay(dateStr);
    const weeklyOff = weeklyOffSet.has(getDayOfWeekIndex(dateStr));
    const schoolHoliday = holidayByDate.get(dateStr);
    const isNonWorking = weeklyOff || Boolean(schoolHoliday);
    const rec = monthRecordsByDate.get(dateStr);
    const onApprovedLeave = leaveDates.has(dateStr);

    if (rec && (rec.inTime || rec.status !== 'absent')) {
      const hasWorkedStatus =
        rec.status === 'present' || rec.status === 'late' || rec.status === 'half_day';
      const isLeave = rec.status === 'leave';

      const workingMinutes = Math.max(0, rec.durationMinutes || 0);
      const lateMinutes = Math.max(0, rec.lateByMinutes || 0);
      const overtimeMinutes =
        hasWorkedStatus && workingMinutes > shiftMinutes
          ? workingMinutes - shiftMinutes
          : 0;

      if (!isNonWorking) workingDays += 1;

      if (isLeave) {
        leaveDays += 1;
      } else if (hasWorkedStatus || Boolean(rec.inTime)) {
        presentDays += 1;
        if (rec.status === 'half_day') halfDays += 1;
        if (isNonWorking) workingDays += 1;
      } else {
        absentDays += 1;
      }

      if (lateMinutes > 0 || rec.status === 'late') {
        lateArrivals += 1;
      }

      totalMinutes += workingMinutes;
      totalLateMinutes += lateMinutes;
      totalOvertimeMinutes += overtimeMinutes;
      if (workingMinutes > 0) daysWithHours += 1;

      const status: MonthlyRowStatus = isLeave
        ? 'leave'
        : rec.status === 'late'
          ? 'late'
          : rec.status === 'half_day'
            ? 'half_day'
            : rec.status === 'present' || rec.inTime
              ? 'present'
              : 'absent';

      const statusLabel =
        status === 'present'
          ? 'Present'
          : status === 'late'
            ? 'Late'
            : status === 'half_day'
              ? 'Half Day'
              : status === 'leave'
                ? 'Leave'
                : 'Absent';

      return {
        date,
        day,
        inTime: rec.inTime || '',
        outTime: rec.outTime || '',
        workingMinutes,
        lateMinutes,
        overtimeMinutes,
        status,
        statusLabel,
        notes: rec.notes || '',
        isSunday: weeklyOff,
        isRecorded: true,
      };
    }

    if (schoolHoliday) {
      return {
        date,
        day,
        inTime: '',
        outTime: '',
        workingMinutes: 0,
        lateMinutes: 0,
        overtimeMinutes: 0,
        status: 'holiday',
        statusLabel: 'Holiday',
        notes: schoolHoliday.name,
        isSunday: weeklyOff,
        isRecorded: false,
      };
    }

    if (onApprovedLeave) {
      if (!weeklyOff) workingDays += 1;
      leaveDays += 1;
      return {
        date,
        day,
        inTime: '',
        outTime: '',
        workingMinutes: 0,
        lateMinutes: 0,
        overtimeMinutes: 0,
        status: 'leave',
        statusLabel: 'Leave',
        notes: 'Approved Leave',
        isSunday: weeklyOff,
        isRecorded: false,
      };
    }

    if (weeklyOff) {
      return {
        date,
        day,
        inTime: '',
        outTime: '',
        workingMinutes: 0,
        lateMinutes: 0,
        overtimeMinutes: 0,
        status: 'holiday',
        statusLabel: 'Weekly Off',
        notes: '',
        isSunday: true,
        isRecorded: false,
      };
    }

    workingDays += 1;
    absentDays += 1;
    return {
      date,
      day,
      inTime: '',
      outTime: '',
      workingMinutes: 0,
      lateMinutes: 0,
      overtimeMinutes: 0,
      status: 'absent',
      statusLabel: 'Absent',
      notes: '',
      isSunday: false,
      isRecorded: false,
    };
  });

  const avgDailyMinutes = daysWithHours > 0 ? Math.round(totalMinutes / daysWithHours) : 0;
  const attendancePercent =
    workingDays > 0 ? Math.min(100, Math.round((presentDays / workingDays) * 100)) : 0;

  return {
    monthKey,
    monthLabel: formatMonthLabel(monthKey),
    employee,
    shiftLabel,
    shiftMinutes,
    workingDays,
    presentDays,
    absentDays,
    lateArrivals,
    leaveDays,
    halfDays,
    totalMinutes,
    totalLateMinutes,
    totalOvertimeMinutes,
    avgDailyMinutes,
    attendancePercent,
    rows,
  };
}

function safeFileSegment(value: string): string {
  return value.trim().replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'Report';
}

export function exportMonthlyReportToExcel(params: {
  schoolName: string;
  report: EmployeeMonthlyReport;
  allStaffReports?: EmployeeMonthlyReport[];
}) {
  const { schoolName, report, allStaffReports } = params;
  const workbook = XLSX.utils.book_new();

  const sheetRows: (string | number)[][] = [
    [`${schoolName} — Employee Monthly Attendance Report`],
    [`Report Period: ${report.monthLabel} (${report.monthKey})`],
    [],
    ['Employee Name', report.employee.fullName, 'Employee ID', report.employee.empId],
    [
      'Role',
      ROLE_LABELS[report.employee.role] || report.employee.role,
      'Department',
      report.employee.department,
    ],
    ['Shift Schedule', report.shiftLabel, 'Generated On', getTodayDateStr()],
    [],
    [
      'Working Days',
      'Present Days',
      'Absent Days',
      'Late Arrivals',
      'Leave Days',
      'Total Hours',
      'Avg Daily Hours',
      'Attendance %',
    ],
    [
      report.workingDays,
      report.presentDays,
      report.absentDays,
      report.lateArrivals,
      report.leaveDays,
      formatDuration(report.totalMinutes),
      formatDuration(report.avgDailyMinutes),
      `${report.attendancePercent}%`,
    ],
    [],
    [
      'DATE',
      'DAY',
      'IN TIME',
      'OUT TIME',
      'WORKING HOURS',
      'LATE ARRIVAL',
      'OVERTIME',
      'STATUS',
      'NOTES',
    ],
  ];

  for (const r of report.rows) {
    sheetRows.push([
      r.date,
      r.day,
      r.inTime ? formatTime12h(r.inTime) : '--:--',
      r.outTime ? formatTime12h(r.outTime) : '--:--',
      formatDuration(r.workingMinutes),
      r.lateMinutes > 0 ? `${r.lateMinutes}m` : '--',
      r.overtimeMinutes > 0 ? formatDuration(r.overtimeMinutes) : '--',
      r.statusLabel,
      r.notes,
    ]);
  }

  sheetRows.push([
    'TOTAL',
    `${report.workingDays} Working`,
    '',
    '',
    formatDuration(report.totalMinutes),
    report.totalLateMinutes > 0 ? `${report.totalLateMinutes}m` : '--',
    report.totalOvertimeMinutes > 0 ? formatDuration(report.totalOvertimeMinutes) : '--',
    `${report.attendancePercent}%`,
    `Present: ${report.presentDays} · Absent: ${report.absentDays}`,
  ]);

  const ws = XLSX.utils.aoa_to_sheet(sheetRows);
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 8 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 8 } },
  ];
  ws['!cols'] = [
    { wch: 14 },
    { wch: 12 },
    { wch: 13 },
    { wch: 13 },
    { wch: 16 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 28 },
  ];

  XLSX.utils.book_append_sheet(workbook, ws, 'Monthly Report');

  // Optional Sheet 2 for Owner/Principal: All Staff Monthly Summary in one workbook
  if (allStaffReports && allStaffReports.length > 0) {
    const summaryRows: (string | number)[][] = [
      [`${schoolName} — All Staff Monthly Summary (${report.monthLabel})`],
      [],
      [
        'Emp ID',
        'Full Name',
        'Role',
        'Department',
        'Working Days',
        'Present Days',
        'Absent Days',
        'Late Arrivals',
        'Leave Days',
        'Total Hours',
        'Avg Daily Hours',
        'Overtime',
        'Attendance %',
      ],
    ];
    for (const rep of allStaffReports) {
      summaryRows.push([
        rep.employee.empId,
        rep.employee.fullName,
        ROLE_LABELS[rep.employee.role] || rep.employee.role,
        rep.employee.department,
        rep.workingDays,
        rep.presentDays,
        rep.absentDays,
        rep.lateArrivals,
        rep.leaveDays,
        formatDuration(rep.totalMinutes),
        formatDuration(rep.avgDailyMinutes),
        rep.totalOvertimeMinutes > 0 ? formatDuration(rep.totalOvertimeMinutes) : '0h 00m',
        `${rep.attendancePercent}%`,
      ]);
    }
    const summarySheet = XLSX.utils.aoa_to_sheet(summaryRows);
    summarySheet['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 12 } }];
    summarySheet['!cols'] = [
      { wch: 12 },
      { wch: 24 },
      { wch: 14 },
      { wch: 18 },
      { wch: 13 },
      { wch: 13 },
      { wch: 13 },
      { wch: 13 },
      { wch: 11 },
      { wch: 14 },
      { wch: 15 },
      { wch: 12 },
      { wch: 14 },
    ];
    XLSX.utils.book_append_sheet(workbook, summarySheet, 'All Staff Summary');
  }

  const fileName = `${safeFileSegment(schoolName)}_${safeFileSegment(report.employee.empId)}_${report.monthKey}_Report.xlsx`;
  XLSX.writeFile(workbook, fileName);
}

function buildUniqueSheetName(empId: string, fullName: string, used: Set<string>): string {
  const cleaned = `${empId} ${fullName}`
    .replace(/[\\/?*[\]:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const base = cleaned.slice(0, 31) || 'Employee';
  if (!used.has(base.toLowerCase())) {
    used.add(base.toLowerCase());
    return base;
  }
  for (let i = 2; i < 999; i++) {
    const suffix = ` (${i})`;
    const candidate = base.slice(0, 31 - suffix.length) + suffix;
    if (!used.has(candidate.toLowerCase())) {
      used.add(candidate.toLowerCase());
      return candidate;
    }
  }
  return base.slice(0, 28) + '_x';
}

function buildEmployeeSheetRows(
  schoolName: string,
  report: EmployeeMonthlyReport,
): (string | number)[][] {
  const rows: (string | number)[][] = [
    [`${schoolName} — Employee Monthly Attendance Report`],
    [`Report Period: ${report.monthLabel} (${report.monthKey})`],
    [],
    ['Employee Name', report.employee.fullName, 'Employee ID', report.employee.empId],
    [
      'Role',
      ROLE_LABELS[report.employee.role] || report.employee.role,
      'Department',
      report.employee.department,
    ],
    ['Shift Schedule', report.shiftLabel, 'Generated On', getTodayDateStr()],
    [],
    [
      'Working Days',
      'Present Days',
      'Absent Days',
      'Late Arrivals',
      'Leave Days',
      'Total Hours',
      'Avg Daily Hours',
      'Attendance %',
    ],
    [
      report.workingDays,
      report.presentDays,
      report.absentDays,
      report.lateArrivals,
      report.leaveDays,
      formatDuration(report.totalMinutes),
      formatDuration(report.avgDailyMinutes),
      `${report.attendancePercent}%`,
    ],
    [],
    [
      'DATE',
      'DAY',
      'IN TIME',
      'OUT TIME',
      'WORKING HOURS',
      'LATE ARRIVAL',
      'OVERTIME',
      'STATUS',
      'NOTES',
    ],
  ];

  for (const r of report.rows) {
    rows.push([
      r.date,
      r.day,
      r.inTime ? formatTime12h(r.inTime) : '--:--',
      r.outTime ? formatTime12h(r.outTime) : '--:--',
      formatDuration(r.workingMinutes),
      r.lateMinutes > 0 ? `${r.lateMinutes}m` : '--',
      r.overtimeMinutes > 0 ? formatDuration(r.overtimeMinutes) : '--',
      r.statusLabel,
      r.notes,
    ]);
  }

  rows.push([
    'TOTAL',
    `${report.workingDays} Working`,
    '',
    '',
    formatDuration(report.totalMinutes),
    report.totalLateMinutes > 0 ? `${report.totalLateMinutes}m` : '--',
    report.totalOvertimeMinutes > 0 ? formatDuration(report.totalOvertimeMinutes) : '--',
    `${report.attendancePercent}%`,
    `Present: ${report.presentDays} · Absent: ${report.absentDays}`,
  ]);

  return rows;
}

const ROLE_SORT_ORDER: Record<UserRole, number> = {
  principal: 0,
  teacher: 1,
  staff: 2,
  driver: 3,
  owner: 4,
};

function sortReportsByRole(reports: EmployeeMonthlyReport[]): EmployeeMonthlyReport[] {
  return [...reports].sort((a, b) => {
    const rankDiff = (ROLE_SORT_ORDER[a.employee.role] ?? 9) - (ROLE_SORT_ORDER[b.employee.role] ?? 9);
    if (rankDiff !== 0) return rankDiff;
    return a.employee.empId.localeCompare(b.employee.empId, undefined, { numeric: true });
  });
}

function buildRoleBreakdownStats(reports: EmployeeMonthlyReport[]) {
  const counts: Record<UserRole, { count: number; working: number; present: number; absent: number; late: number; leave: number; minutes: number }> = {
    principal: { count: 0, working: 0, present: 0, absent: 0, late: 0, leave: 0, minutes: 0 },
    teacher: { count: 0, working: 0, present: 0, absent: 0, late: 0, leave: 0, minutes: 0 },
    staff: { count: 0, working: 0, present: 0, absent: 0, late: 0, leave: 0, minutes: 0 },
    driver: { count: 0, working: 0, present: 0, absent: 0, late: 0, leave: 0, minutes: 0 },
    owner: { count: 0, working: 0, present: 0, absent: 0, late: 0, leave: 0, minutes: 0 },
  };

  for (const r of reports) {
    const bucket = counts[r.employee.role] || counts.staff;
    bucket.count += 1;
    bucket.working += r.workingDays;
    bucket.present += r.presentDays;
    bucket.absent += r.absentDays;
    bucket.late += r.lateArrivals;
    bucket.leave += r.leaveDays;
    bucket.minutes += r.totalMinutes;
  }

  const labelParts: string[] = [];
  if (counts.principal.count > 0) labelParts.push(`${counts.principal.count} Principal`);
  if (counts.teacher.count > 0) labelParts.push(`${counts.teacher.count} ${counts.teacher.count === 1 ? 'Teacher' : 'Teachers'}`);
  if (counts.staff.count > 0) labelParts.push(`${counts.staff.count} Staff`);
  if (counts.driver.count > 0) labelParts.push(`${counts.driver.count} ${counts.driver.count === 1 ? 'Driver' : 'Drivers'}`);
  if (counts.owner.count > 0) labelParts.push(`${counts.owner.count} Owner`);

  return {
    counts,
    label: labelParts.join(' · '),
  };
}

export function exportAllStaffMonthlyExcel(params: {
  schoolName: string;
  monthKey: string;
  monthLabel: string;
  reports: EmployeeMonthlyReport[];
}) {
  const { schoolName, monthKey, monthLabel } = params;
  const reports = sortReportsByRole(params.reports);
  const roleStats = buildRoleBreakdownStats(reports);
  const workbook = XLSX.utils.book_new();
  const usedNames = new Set<string>(['all staff summary', 'all daily punches']);

  // Sheet 1: All Staff Summary + Grand Total + Role Breakdown
  const summaryRows: (string | number)[][] = [
    [`${schoolName} — Complete Monthly Attendance Report (${monthLabel})`],
    [`Total: ${reports.length} (${roleStats.label || 'All Personnel'})  ·  Period: ${monthKey}  ·  Generated: ${getTodayDateStr()}`],
    [],
    [
      'Emp ID',
      'Full Name',
      'Role',
      'Department',
      'Working Days',
      'Present Days',
      'Absent Days',
      'Late Arrivals',
      'Leave Days',
      'Total Hours',
      'Avg Daily Hours',
      'Overtime',
      'Attendance %',
    ],
  ];

  let sumWorking = 0;
  let sumPresent = 0;
  let sumAbsent = 0;
  let sumLate = 0;
  let sumLeave = 0;
  let sumMinutes = 0;
  let sumOvertime = 0;

  for (const rep of reports) {
    sumWorking += rep.workingDays;
    sumPresent += rep.presentDays;
    sumAbsent += rep.absentDays;
    sumLate += rep.lateArrivals;
    sumLeave += rep.leaveDays;
    sumMinutes += rep.totalMinutes;
    sumOvertime += rep.totalOvertimeMinutes;

    summaryRows.push([
      rep.employee.empId,
      rep.employee.fullName,
      ROLE_LABELS[rep.employee.role] || rep.employee.role,
      rep.employee.department,
      rep.workingDays,
      rep.presentDays,
      rep.absentDays,
      rep.lateArrivals,
      rep.leaveDays,
      formatDuration(rep.totalMinutes),
      formatDuration(rep.avgDailyMinutes),
      rep.totalOvertimeMinutes > 0 ? formatDuration(rep.totalOvertimeMinutes) : '0h 00m',
      `${rep.attendancePercent}%`,
    ]);
  }

  const overallPercent = sumWorking > 0 ? Math.min(100, Math.round((sumPresent / sumWorking) * 100)) : 0;
  summaryRows.push([
    'TOTAL',
    `${reports.length} Employees`,
    '',
    '',
    sumWorking,
    sumPresent,
    sumAbsent,
    sumLate,
    sumLeave,
    formatDuration(sumMinutes),
    '',
    formatDuration(sumOvertime),
    `${overallPercent}%`,
  ]);

  summaryRows.push([]);
  summaryRows.push(['SUMMARY BY ROLE (Principal, Teachers, Staff & Drivers)']);
  summaryRows.push([
    'Role',
    'Count',
    'Working Days',
    'Present Days',
    'Absent Days',
    'Late Arrivals',
    'Leave Days',
    'Total Hours',
    'Attendance %',
  ]);
  for (const roleKey of ['principal', 'teacher', 'staff', 'driver', 'owner'] as UserRole[]) {
    const b = roleStats.counts[roleKey];
    if (b.count === 0) continue;
    const pct = b.working > 0 ? Math.min(100, Math.round((b.present / b.working) * 100)) : 0;
    summaryRows.push([
      ROLE_LABELS[roleKey],
      b.count,
      b.working,
      b.present,
      b.absent,
      b.late,
      b.leave,
      formatDuration(b.minutes),
      `${pct}%`,
    ]);
  }

  const summarySheet = XLSX.utils.aoa_to_sheet(summaryRows);
  summarySheet['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 12 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 12 } },
  ];
  summarySheet['!cols'] = [
    { wch: 12 },
    { wch: 24 },
    { wch: 14 },
    { wch: 18 },
    { wch: 13 },
    { wch: 13 },
    { wch: 13 },
    { wch: 13 },
    { wch: 11 },
    { wch: 14 },
    { wch: 15 },
    { wch: 12 },
    { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(workbook, summarySheet, 'All Staff Summary');

  // Sheet 2: Combined All Daily Punches (filterable master sheet)
  const punchRows: (string | number)[][] = [
    [`${schoolName} — All Daily Punches: ${roleStats.label || 'All Personnel'} (${monthLabel})`],
    [],
    [
      'Emp ID',
      'Full Name',
      'Role',
      'Department',
      'Date',
      'Day',
      'IN Time',
      'OUT Time',
      'Working Hours',
      'Late Arrival',
      'Overtime',
      'Status',
      'Notes',
    ],
  ];

  for (const rep of reports) {
    for (const r of rep.rows) {
      punchRows.push([
        rep.employee.empId,
        rep.employee.fullName,
        ROLE_LABELS[rep.employee.role] || rep.employee.role,
        rep.employee.department,
        r.date,
        r.day,
        r.inTime ? formatTime12h(r.inTime) : '--:--',
        r.outTime ? formatTime12h(r.outTime) : '--:--',
        formatDuration(r.workingMinutes),
        r.lateMinutes > 0 ? `${r.lateMinutes}m` : '--',
        r.overtimeMinutes > 0 ? formatDuration(r.overtimeMinutes) : '--',
        r.statusLabel,
        r.notes,
      ]);
    }
  }

  const punchSheet = XLSX.utils.aoa_to_sheet(punchRows);
  punchSheet['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 12 } }];
  punchSheet['!cols'] = [
    { wch: 12 },
    { wch: 24 },
    { wch: 13 },
    { wch: 18 },
    { wch: 13 },
    { wch: 8 },
    { wch: 12 },
    { wch: 12 },
    { wch: 14 },
    { wch: 12 },
    { wch: 12 },
    { wch: 13 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(workbook, punchSheet, 'All Daily Punches');

  // Individual formatted sheet for each employee
  for (const rep of reports) {
    const empSheet = XLSX.utils.aoa_to_sheet(buildEmployeeSheetRows(schoolName, rep));
    empSheet['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 8 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: 8 } },
    ];
    empSheet['!cols'] = [
      { wch: 14 },
      { wch: 12 },
      { wch: 13 },
      { wch: 13 },
      { wch: 16 },
      { wch: 14 },
      { wch: 14 },
      { wch: 14 },
      { wch: 28 },
    ];
    const sheetName = buildUniqueSheetName(rep.employee.empId, rep.employee.fullName, usedNames);
    XLSX.utils.book_append_sheet(workbook, empSheet, sheetName);
  }

  const fileName = `${safeFileSegment(schoolName)}_ALL_STAFF_${monthKey}_Full_Report.xlsx`;
  XLSX.writeFile(workbook, fileName);
}

function renderEmployeeReportPage(
  doc: jsPDF,
  schoolName: string,
  report: EmployeeMonthlyReport,
) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 36;

  // Header band
  doc.setFillColor(15, 118, 110); // Teal 700
  doc.rect(0, 0, pageWidth, 68, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(schoolName, margin, 30);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(
    `Employee Monthly Attendance Report  ·  ${report.monthLabel} (${report.monthKey})`,
    margin,
    49,
  );

  // Employee details block
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(`${report.employee.fullName} (${report.employee.empId})`, margin, 94);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `${ROLE_LABELS[report.employee.role] || report.employee.role}  ·  ${report.employee.department}  ·  ${report.shiftLabel}`,
    margin,
    110,
  );

  // 6 KPI boxes
  const kpiGap = 8;
  const kpiWidth = (pageWidth - margin * 2 - kpiGap * 5) / 6;
  const kpiY = 126;
  const kpiH = 48;

  const kpis: {
    label: string;
    value: string;
    bg: [number, number, number];
    border: [number, number, number];
    labelColor: [number, number, number];
    valueColor: [number, number, number];
  }[] = [
    {
      label: 'WORKING DAYS',
      value: String(report.workingDays),
      bg: [255, 255, 255],
      border: [226, 232, 240],
      labelColor: [100, 116, 139],
      valueColor: [15, 23, 42],
    },
    {
      label: 'PRESENT',
      value: String(report.presentDays),
      bg: [236, 253, 245],
      border: [167, 243, 208],
      labelColor: [4, 120, 87],
      valueColor: [6, 95, 70],
    },
    {
      label: 'ABSENT',
      value: String(report.absentDays),
      bg: [255, 241, 242],
      border: [254, 205, 211],
      labelColor: [190, 18, 60],
      valueColor: [159, 18, 57],
    },
    {
      label: 'LATE',
      value: String(report.lateArrivals),
      bg: [255, 251, 235],
      border: [253, 230, 138],
      labelColor: [180, 83, 9],
      valueColor: [146, 64, 14],
    },
    {
      label: 'TOTAL HOURS',
      value: formatDuration(report.totalMinutes),
      bg: [238, 242, 255],
      border: [199, 210, 254],
      labelColor: [67, 56, 202],
      valueColor: [49, 46, 129],
    },
    {
      label: 'ATTENDANCE',
      value: `${report.attendancePercent}%`,
      bg: [22, 163, 74],
      border: [22, 163, 74],
      labelColor: [220, 252, 231],
      valueColor: [255, 255, 255],
    },
  ];

  kpis.forEach((k, idx) => {
    const x = margin + idx * (kpiWidth + kpiGap);
    doc.setFillColor(...k.bg);
    doc.setDrawColor(...k.border);
    doc.roundedRect(x, kpiY, kpiWidth, kpiH, 6, 6, 'FD');
    doc.setTextColor(...k.labelColor);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.text(k.label, x + kpiWidth / 2, kpiY + 17, { align: 'center' });
    doc.setTextColor(...k.valueColor);
    doc.setFontSize(13);
    doc.text(k.value, x + kpiWidth / 2, kpiY + 36, { align: 'center' });
  });

  // Sub-metrics line
  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    `Avg Daily Hours: ${formatDuration(report.avgDailyMinutes)}   ·   Overtime: ${formatDuration(report.totalOvertimeMinutes)}   ·   Approved Leave: ${report.leaveDays} day(s)   ·   Generated: ${getTodayDateStr()}`,
    margin,
    191,
  );

  // Daily Punch Timesheet Table
  const body = report.rows.map((r) => [
    r.date,
    r.day,
    r.inTime ? formatTime12h(r.inTime) : '--:--',
    r.outTime ? formatTime12h(r.outTime) : '--:--',
    formatDuration(r.workingMinutes),
    r.lateMinutes > 0 ? `+${r.lateMinutes}m` : '--',
    r.overtimeMinutes > 0 ? formatDuration(r.overtimeMinutes) : '--',
    r.statusLabel,
  ]);

  autoTable(doc, {
    startY: 202,
    margin: { left: margin, right: margin, bottom: 36 },
    head: [['DATE', 'DAY', 'IN TIME', 'OUT TIME', 'WORKING HRS', 'LATE', 'OVERTIME', 'STATUS']],
    body,
    foot: [
      [
        'TOTAL',
        `${report.workingDays}d`,
        '',
        '',
        formatDuration(report.totalMinutes),
        report.totalLateMinutes > 0 ? `${report.totalLateMinutes}m` : '--',
        report.totalOvertimeMinutes > 0 ? formatDuration(report.totalOvertimeMinutes) : '--',
        `${report.attendancePercent}%`,
      ],
    ],
    theme: 'grid',
    styles: {
      fontSize: 8,
      cellPadding: 5,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.5,
      valign: 'middle',
    },
    headStyles: {
      fillColor: [248, 250, 252],
      textColor: [71, 85, 105],
      fontStyle: 'bold',
      fontSize: 7.5,
    },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 8,
    },
    columnStyles: {
      0: { cellWidth: 66 },
      1: { cellWidth: 38 },
      2: { cellWidth: 62 },
      3: { cellWidth: 62 },
      4: { cellWidth: 68, halign: 'right' },
      5: { cellWidth: 50, halign: 'center' },
      6: { cellWidth: 60, halign: 'center' },
      7: { halign: 'center', fontStyle: 'bold' },
    },
    didParseCell(data) {
      if (data.section === 'body' && data.column.index === 7) {
        const val = String(data.cell.raw || '');
        if (val === 'Present') {
          data.cell.styles.textColor = [4, 120, 87];
          data.cell.styles.fillColor = [236, 253, 245];
        } else if (val === 'Absent') {
          data.cell.styles.textColor = [190, 18, 60];
          data.cell.styles.fillColor = [255, 241, 242];
        } else if (val === 'Late') {
          data.cell.styles.textColor = [180, 83, 9];
          data.cell.styles.fillColor = [255, 251, 235];
        } else if (val === 'Leave') {
          data.cell.styles.textColor = [67, 56, 202];
          data.cell.styles.fillColor = [238, 242, 255];
        } else if (val === 'Sunday' || val === 'Weekly Off' || val === 'Holiday') {
          data.cell.styles.textColor = val === 'Holiday' ? [126, 34, 206] : [100, 116, 139];
          data.cell.styles.fillColor = val === 'Holiday' ? [250, 245, 255] : [248, 250, 252];
        }
      }
    },
  });
}

export function exportMonthlyReportToPDF(params: {
  schoolName: string;
  report: EmployeeMonthlyReport;
}) {
  const { schoolName, report } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  renderEmployeeReportPage(doc, schoolName, report);
  const fileName = `${safeFileSegment(schoolName)}_${safeFileSegment(report.employee.empId)}_${report.monthKey}_Report.pdf`;
  doc.save(fileName);
}

export function exportAllStaffMonthlyPDF(params: {
  schoolName: string;
  monthKey: string;
  monthLabel: string;
  reports: EmployeeMonthlyReport[];
}) {
  const { schoolName, monthKey, monthLabel } = params;
  const reports = sortReportsByRole(params.reports);
  const roleStats = buildRoleBreakdownStats(reports);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 36;

  // Page 1: Landscape All Personnel Summary
  doc.setFillColor(15, 118, 110);
  doc.rect(0, 0, pageWidth, 68, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(schoolName, margin, 30);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(
    `Complete Monthly Attendance Report  ·  ${monthLabel} (${monthKey})  ·  ${reports.length} Total (${roleStats.label || 'All Personnel'})`,
    margin,
    50,
  );

  let sumWorking = 0;
  let sumPresent = 0;
  let sumAbsent = 0;
  let sumLate = 0;
  let sumLeave = 0;
  let sumMinutes = 0;
  let sumOvertime = 0;

  const summaryBody = reports.map((rep) => {
    sumWorking += rep.workingDays;
    sumPresent += rep.presentDays;
    sumAbsent += rep.absentDays;
    sumLate += rep.lateArrivals;
    sumLeave += rep.leaveDays;
    sumMinutes += rep.totalMinutes;
    sumOvertime += rep.totalOvertimeMinutes;

    return [
      rep.employee.empId,
      rep.employee.fullName,
      ROLE_LABELS[rep.employee.role] || rep.employee.role,
      rep.employee.department,
      String(rep.workingDays),
      String(rep.presentDays),
      String(rep.absentDays),
      String(rep.lateArrivals),
      String(rep.leaveDays),
      formatDuration(rep.totalMinutes),
      formatDuration(rep.avgDailyMinutes),
      rep.totalOvertimeMinutes > 0 ? formatDuration(rep.totalOvertimeMinutes) : '0h 00m',
      `${rep.attendancePercent}%`,
    ];
  });

  const overallPercent = sumWorking > 0 ? Math.min(100, Math.round((sumPresent / sumWorking) * 100)) : 0;

  autoTable(doc, {
    startY: 88,
    margin: { left: margin, right: margin, bottom: 36 },
    head: [[
      'EMP ID',
      'FULL NAME',
      'ROLE',
      'DEPARTMENT',
      'WORK DAYS',
      'PRESENT',
      'ABSENT',
      'LATE',
      'LEAVE',
      'TOTAL HRS',
      'AVG HRS',
      'OVERTIME',
      'ATT. %',
    ]],
    body: summaryBody,
    foot: [[
      'TOTAL',
      `${reports.length} Staff`,
      '',
      '',
      String(sumWorking),
      String(sumPresent),
      String(sumAbsent),
      String(sumLate),
      String(sumLeave),
      formatDuration(sumMinutes),
      '',
      formatDuration(sumOvertime),
      `${overallPercent}%`,
    ]],
    theme: 'grid',
    styles: {
      fontSize: 8,
      cellPadding: 5,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.5,
      valign: 'middle',
    },
    headStyles: {
      fillColor: [248, 250, 252],
      textColor: [71, 85, 105],
      fontStyle: 'bold',
      fontSize: 7.2,
    },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 8,
    },
    columnStyles: {
      4: { halign: 'center' },
      5: { halign: 'center', textColor: [4, 120, 87], fontStyle: 'bold' },
      6: { halign: 'center', textColor: [190, 18, 60] },
      7: { halign: 'center', textColor: [180, 83, 9] },
      8: { halign: 'center', textColor: [67, 56, 202] },
      9: { halign: 'right', fontStyle: 'bold' },
      10: { halign: 'right' },
      11: { halign: 'right' },
      12: { halign: 'center', fontStyle: 'bold' },
    },
  });

  // Compact Summary by Role table right below the grand total
  const lastY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 260;
  const roleBody = (['principal', 'teacher', 'staff', 'driver', 'owner'] as UserRole[])
    .filter((rk) => roleStats.counts[rk].count > 0)
    .map((rk) => {
      const b = roleStats.counts[rk];
      const pct = b.working > 0 ? Math.min(100, Math.round((b.present / b.working) * 100)) : 0;
      return [
        ROLE_LABELS[rk],
        String(b.count),
        String(b.working),
        String(b.present),
        String(b.absent),
        String(b.late),
        String(b.leave),
        formatDuration(b.minutes),
        `${pct}%`,
      ];
    });

  if (roleBody.length > 0 && lastY < doc.internal.pageSize.getHeight() - 120) {
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('Summary by Role (Principal, Teachers, Staff & Drivers)', margin, lastY + 24);
    autoTable(doc, {
      startY: lastY + 32,
      margin: { left: margin, right: margin, bottom: 36 },
      head: [['ROLE', 'COUNT', 'WORK DAYS', 'PRESENT', 'ABSENT', 'LATE', 'LEAVE', 'TOTAL HRS', 'ATT. %']],
      body: roleBody,
      theme: 'grid',
      styles: {
        fontSize: 7.8,
        cellPadding: 4.5,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.5,
        valign: 'middle',
      },
      headStyles: {
        fillColor: [248, 250, 252],
        textColor: [71, 85, 105],
        fontStyle: 'bold',
        fontSize: 7.2,
      },
      columnStyles: {
        1: { halign: 'center' },
        2: { halign: 'center' },
        3: { halign: 'center', textColor: [4, 120, 87], fontStyle: 'bold' },
        4: { halign: 'center', textColor: [190, 18, 60] },
        5: { halign: 'center', textColor: [180, 83, 9] },
        6: { halign: 'center', textColor: [67, 56, 202] },
        7: { halign: 'right', fontStyle: 'bold' },
        8: { halign: 'center', fontStyle: 'bold' },
      },
    });
  }

  // Following pages: Individual portrait report for each Principal, Teacher, Staff, Driver & Owner
  for (const rep of reports) {
    doc.addPage('a4', 'portrait');
    renderEmployeeReportPage(doc, schoolName, rep);
  }

  const fileName = `${safeFileSegment(schoolName)}_ALL_STAFF_${monthKey}_Full_Report.pdf`;
  doc.save(fileName);
}
