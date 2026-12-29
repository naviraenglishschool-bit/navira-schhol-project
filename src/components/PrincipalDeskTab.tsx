import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BellPlus,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  FileSpreadsheet,
  MessageCircle,
  Printer,
  Save,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {
  AttendanceRecord,
  AttendanceStatus,
  LeaveRequest,
  Notice,
  ROLE_LABELS,
  ROLE_SHORT_LABELS,
  RosterMember,
  SchoolSettings,
  UserProfile,
  UserRole,
} from '../types';
import {
  calculateLiveWorkingMinutes,
  calculateMissedEntryMetrics,
  calculatePunchInMetrics,
  calculatePunchOutMetrics,
  exportAttendanceToCSV,
  formatDuration,
  formatPunchMethodLabel,
  formatTime12h,
  getCurrentHHMM,
  getEffectiveSchedule,
  getLateCutoffHHMM,
  getMonthDateBounds,
  getMonthKey,
  getTodayDateStr,
} from '../utils/dateAndTime';
import { staffPhotoKey } from '../services/schoolData';
import {
  buildWhatsAppShareUrl,
  formatAttendanceWhatsAppMessage,
  formatDailyRegisterWhatsAppSummary,
} from '../utils/whatsapp';
import { TimesheetTab } from './TimesheetTab';

interface PrincipalDeskTabProps {
  currentUser: UserProfile;
  settings: SchoolSettings;
  allUsers: UserProfile[];
  rosterMembers: RosterMember[];
  allAttendance: AttendanceRecord[];
  allLeaves: LeaveRequest[];
  notices: Notice[];
  onRfidPunch: (member: RosterMember) => Promise<{ action: 'in' | 'out'; time: string; memberName: string }>;
  onManualMark: (
    targetUser: {
      uid: string;
      empId: string;
      fullName: string;
      role: UserRole;
      department: string;
      fixedEntryTime?: string;
      fixedExitTime?: string;
    },
    payload: {
      date: string;
      inTime: string;
      outTime: string;
      status: AttendanceStatus;
      notes: string;
      existingRecordId?: string;
    },
  ) => Promise<void>;
  onReviewLeave: (
    leaveId: string,
    status: 'approved' | 'rejected',
    reviewNote: string,
  ) => Promise<void>;
  onCreateNotice: (form: {
    title: string;
    body: string;
    audience: 'all' | 'teacher' | 'staff' | 'driver' | 'principal';
    priority: 'normal' | 'urgent';
  }) => Promise<void>;
  onDeleteNotice: (noticeId: string) => Promise<void>;
  onSaveRosterMember?: (member: {
    id?: string;
    empNo: string;
    portalLoginId?: string;
    authUid?: string;
    fullName: string;
    role: UserRole;
    department: string;
    designation?: string;
    subjectOrRoute?: string;
    busNumber?: string;
    phone?: string;
    rfidCard: string;
    linkedEmail: string;
    fixedEntryTime?: string;
    fixedExitTime?: string;
    status: 'active' | 'inactive';
  }) => Promise<void>;
  onSaveFixedSchedule?: (
    members: RosterMember[],
    fixedEntryTime: string,
    fixedExitTime: string,
  ) => Promise<void>;
  onLoadAttendanceRange?: (startDate: string, endDate: string) => Promise<AttendanceRecord[]>;
  staffPhotos?: Record<string, string>;
}

export const PrincipalDeskTab: React.FC<PrincipalDeskTabProps> = ({
  settings,
  allUsers,
  rosterMembers,
  allAttendance,
  allLeaves,
  notices,
  onRfidPunch,
  onManualMark,
  onReviewLeave,
  onCreateNotice,
  onDeleteNotice,
  onSaveRosterMember,
  onSaveFixedSchedule,
  onLoadAttendanceRange,
  staffPhotos = {},
}) => {
  const [selectedDate, setSelectedDate] = useState(getTodayDateStr());
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [rosterSearch, setRosterSearch] = useState('');
  const [timesheetEmpId, setTimesheetEmpId] = useState('');
  const [timesheetMonth, setTimesheetMonth] = useState(() => getMonthKey());
  const [timesheetMonthRecords, setTimesheetMonthRecords] = useState<AttendanceRecord[] | null>(
    null,
  );
  const [timesheetLoading, setTimesheetLoading] = useState(false);

  // RFID Quick Punch state
  const [rfidInput, setRfidInput] = useState('');
  const [rfidPunching, setRfidPunching] = useState(false);
  const [rfidMessage, setRfidMessage] = useState<string | null>(null);
  const [rfidError, setRfidError] = useState<string | null>(null);

  // Manual attendance form state
  const [markTargetKey, setMarkTargetKey] = useState('');
  const [markInTime, setMarkInTime] = useState(settings.shiftStartTime);
  const [markOutTime, setMarkOutTime] = useState(settings.shiftEndTime);
  const [markStatus, setMarkStatus] = useState<AttendanceStatus>('present');
  const [markNotes, setMarkNotes] = useState('');
  const [marking, setMarking] = useState(false);
  const [markFeedback, setMarkFeedback] = useState<string | null>(null);
  const [markError, setMarkError] = useState<string | null>(null);
  const [nowHHMM, setNowHHMM] = useState(() => getCurrentHHMM());

  // Set Time Modal for individual staff in Principal Desk
  const [timeModalTarget, setTimeModalTarget] = useState<{
    member: RosterMember;
    effectiveUid: string;
    existingRecordId?: string;
  } | null>(null);
  const [modalDate, setModalDate] = useState(getTodayDateStr());
  const [modalInTime, setModalInTime] = useState(settings.shiftStartTime);
  const [modalOutTime, setModalOutTime] = useState('');
  const [modalStatus, setModalStatus] = useState<AttendanceStatus>('present');
  const [modalNotes, setModalNotes] = useState('');
  const [savingModalTime, setSavingModalTime] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  useEffect(() => {
    setMarkInTime(settings.shiftStartTime);
    setMarkOutTime(settings.shiftEndTime);
  }, [settings.shiftStartTime, settings.shiftEndTime]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowHHMM(getCurrentHHMM());
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  // Notice form state
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [noticeAudience, setNoticeAudience] = useState<
    'all' | 'teacher' | 'staff' | 'driver' | 'principal'
  >('all');
  const [noticePriority, setNoticePriority] = useState<'normal' | 'urgent'>('normal');
  const [postingNotice, setPostingNotice] = useState(false);

  // Add Teacher / Staff / Driver form state (Principal)
  const [newEmpNo, setNewEmpNo] = useState('');
  const [newFullName, setNewFullName] = useState('');
  const [newRole, setNewRole] = useState<'teacher' | 'staff' | 'driver'>('teacher');
  const [newDepartment, setNewDepartment] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newRfid, setNewRfid] = useState('');
  const [newEntryTime, setNewEntryTime] = useState('');
  const [newExitTime, setNewExitTime] = useState('');
  const [savingNewMember, setSavingNewMember] = useState(false);
  const [addMemberMsg, setAddMemberMsg] = useState<string | null>(null);
  const [addMemberErr, setAddMemberErr] = useState<string | null>(null);

  // Change Entry / Out Time (Fixed Schedule) state (Principal)
  const [schedTarget, setSchedTarget] = useState('role:teacher');
  const [schedEntry, setSchedEntry] = useState(settings.shiftStartTime);
  const [schedExit, setSchedExit] = useState(settings.shiftEndTime);
  const [savingSched, setSavingSched] = useState(false);
  const [schedMsg, setSchedMsg] = useState<string | null>(null);
  const [schedErr, setSchedErr] = useState<string | null>(null);

  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});

  // Unified selectable staff list combining 12-member Roster + any signed-in Users not yet on roster
  const selectableTargets = useMemo(() => {
    const list: {
      uid: string;
      empId: string;
      fullName: string;
      role: UserRole;
      department: string;
      rfidCard: string;
      fixedEntryTime?: string;
      fixedExitTime?: string;
    }[] = [];

    const isOwnerMgmt = (role?: UserRole, empId?: string) =>
      role === 'owner' || (empId || '').trim().toUpperCase() === 'NES-001';
    const seenEmpIds = new Set<string>();
    rosterMembers.forEach((m) => {
      if (m.status === 'active' && !isOwnerMgmt(m.role, m.empNo)) {
        seenEmpIds.add(m.empNo.toUpperCase());
        list.push({
          uid: m.id,
          empId: m.empNo,
          fullName: m.fullName,
          role: m.role,
          department: m.department,
          rfidCard: m.rfidCard,
          fixedEntryTime: m.fixedEntryTime,
          fixedExitTime: m.fixedExitTime,
        });
      }
    });

    allUsers.forEach((u) => {
      if (
        u.status === 'active' &&
        !isOwnerMgmt(u.role, u.empId) &&
        !seenEmpIds.has(u.empId.toUpperCase())
      ) {
        list.push({
          uid: u.uid,
          empId: u.empId,
          fullName: u.fullName,
          role: u.role,
          department: u.department,
          rfidCard: u.rfidCard || '',
          fixedEntryTime: u.fixedEntryTime,
          fixedExitTime: u.fixedExitTime,
        });
      }
    });

    return list;
  }, [rosterMembers, allUsers]);

  const onLoadRangeRef = React.useRef(onLoadAttendanceRange);
  onLoadRangeRef.current = onLoadAttendanceRange;

  useEffect(() => {
    if (!timesheetEmpId && selectableTargets.length > 0) {
      setTimesheetEmpId(selectableTargets[0].empId);
    }
  }, [timesheetEmpId, selectableTargets]);

  useEffect(() => {
    const loader = onLoadRangeRef.current;
    if (!loader) return;
    let active = true;
    setTimesheetLoading(true);
    const bounds = getMonthDateBounds(timesheetMonth);
    loader(bounds.start, bounds.end)
      .then((rows) => {
        if (active) setTimesheetMonthRecords(rows);
      })
      .catch(() => {
        // Keep fallback records visible if range load fails
      })
      .finally(() => {
        if (active) setTimesheetLoading(false);
      });
    return () => {
      active = false;
    };
  }, [timesheetMonth]);

  const manageableRoster = useMemo(
    () =>
      rosterMembers.filter(
        (m) =>
          m.status === 'active' &&
          m.role !== 'owner' &&
          m.role !== 'principal' &&
          m.empNo.trim().toUpperCase() !== 'NES-001',
      ),
    [rosterMembers],
  );

  const filteredRoster = useMemo(() => {
    const q = rosterSearch.trim().toLowerCase();
    return rosterMembers.filter((m) => {
      if (m.role === 'owner' || m.empNo.trim().toUpperCase() === 'NES-001') {
        return false;
      }
      if (roleFilter !== 'all' && m.role !== roleFilter) return false;
      if (!q) return true;
      return (
        m.fullName.toLowerCase().includes(q) ||
        m.department.toLowerCase().includes(q) ||
        m.empNo.toLowerCase().includes(q) ||
        m.rfidCard.toLowerCase().includes(q)
      );
    });
  }, [rosterMembers, roleFilter, rosterSearch]);

  const todayStr = getTodayDateStr();
  const missedEntryCheck = useMemo(
    () => calculateMissedEntryMetrics(settings, nowHHMM),
    [settings, nowHHMM],
  );

  const todayPunchMap = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    allAttendance.forEach((r) => {
      if (r.date === todayStr) {
        map.set(r.empId.toUpperCase(), r);
        map.set(r.uid, r);
      }
    });
    return map;
  }, [allAttendance, todayStr]);

  const dateAttendance = useMemo(() => {
    return allAttendance.filter((r) => {
      if (r.date !== selectedDate) return false;
      if (roleFilter !== 'all' && r.role !== roleFilter) return false;
      return true;
    });
  }, [allAttendance, selectedDate, roleFilter]);

  const pendingLeaves = useMemo(
    () => allLeaves.filter((l) => l.status === 'pending'),
    [allLeaves],
  );

  const presentTodayCount = useMemo(
    () =>
      allAttendance.filter(
        (r) =>
          r.date === selectedDate &&
          (r.status === 'present' || r.status === 'late'),
      ).length,
    [allAttendance, selectedDate],
  );

  const lateNoEntryCount = useMemo(() => {
    if (selectedDate !== todayStr) return 0;
    return rosterMembers.filter((m) => {
      if (m.status !== 'active') return false;
      const memberMissed = calculateMissedEntryMetrics(
        getEffectiveSchedule(settings, m),
        nowHHMM,
      );
      if (!memberMissed.isPastEntryCutoff) return false;
      const rec =
        todayPunchMap.get(m.empNo.toUpperCase()) ||
        todayPunchMap.get(m.id) ||
        (m.authUid ? todayPunchMap.get(m.authUid) : undefined);
      return !rec || (!rec.inTime && rec.status !== 'absent' && rec.status !== 'leave');
    }).length;
  }, [selectedDate, todayStr, rosterMembers, settings, nowHHMM, todayPunchMap]);

  const lateTodayCount = useMemo(() => {
    const punchedLate = allAttendance.filter(
      (r) => r.date === selectedDate && (r.lateByMinutes > 0 || r.status === 'late'),
    ).length;
    return punchedLate + lateNoEntryCount;
  }, [allAttendance, selectedDate, lateNoEntryCount]);

  const handleRfidSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRfidError(null);
    setRfidMessage(null);
    const code = rfidInput.trim();
    if (!code) return;
    const upperCode = code.toUpperCase();
    const match = rosterMembers.find(
      (m) =>
        m.rfidCard === code ||
        m.empNo.toUpperCase() === upperCode ||
        m.empNo.toUpperCase() === upperCode.padStart(2, '0'),
    );
    if (!match) {
      setRfidError(`No employee found matching RFID Card or Employee No. "${code}".`);
      return;
    }
    setRfidPunching(true);
    try {
      const res = await onRfidPunch(match);
      setRfidMessage(
        `${res.memberName} (${match.empNo}) punched ${res.action.toUpperCase()} at ${formatTime12h(res.time)}.`,
      );
      setRfidInput('');
    } catch (err) {
      setRfidError(err instanceof Error ? err.message : 'Unable to record RFID punch.');
    } finally {
      setRfidPunching(false);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = selectableTargets.find((u) => u.uid === markTargetKey);
    if (!target) return;
    setMarking(true);
    setMarkFeedback(null);
    setMarkError(null);
    try {
      const existingRec = allAttendance.find(
        (r) => r.date === selectedDate && (r.empId === target.empId || r.uid === target.uid),
      );
      await onManualMark(target, {
        date: selectedDate,
        inTime: markStatus === 'absent' || markStatus === 'leave' ? '' : markInTime,
        outTime: markStatus === 'absent' || markStatus === 'leave' ? '' : markOutTime,
        status: markStatus,
        notes: markNotes,
        existingRecordId: existingRec?.id,
      });
      setMarkNotes('');
      setMarkFeedback(`Saved attendance time for ${target.fullName} on ${selectedDate}.`);
    } catch (err) {
      setMarkError(err instanceof Error ? err.message : 'Unable to save attendance time.');
    } finally {
      setMarking(false);
    }
  };

  const handleOpenPrincipalTimeModal = (member: RosterMember, todayRec?: AttendanceRecord) => {
    const memberSchedule = getEffectiveSchedule(settings, member);
    const memberMissed = calculateMissedEntryMetrics(memberSchedule, nowHHMM);
    setModalError(null);
    setTimeModalTarget({
      member,
      effectiveUid: member.authUid || member.id,
      existingRecordId: todayRec?.id,
    });
    setModalDate(selectedDate);
    setModalInTime(todayRec?.inTime || memberSchedule.shiftStartTime);
    setModalOutTime(todayRec?.outTime || '');
    setModalStatus(todayRec?.status || (memberMissed.isPastEntryCutoff ? 'late' : 'present'));
    setModalNotes(todayRec?.notes || '');
  };

  const handleSavePrincipalModalTime = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!timeModalTarget) return;
    setSavingModalTime(true);
    setModalError(null);
    try {
      const isOff = modalStatus === 'absent' || modalStatus === 'leave';
      await onManualMark(
        {
          uid: timeModalTarget.effectiveUid,
          empId: timeModalTarget.member.empNo,
          fullName: timeModalTarget.member.fullName,
          role: timeModalTarget.member.role,
          department: timeModalTarget.member.department,
          fixedEntryTime: timeModalTarget.member.fixedEntryTime,
          fixedExitTime: timeModalTarget.member.fixedExitTime,
        },
        {
          date: modalDate,
          inTime: isOff ? '' : modalInTime,
          outTime: isOff ? '' : modalOutTime,
          status: modalStatus,
          notes:
            modalNotes.trim() ||
            (isOff ? `Marked ${modalStatus} by Principal` : 'Entry & Out Time set by Principal'),
          existingRecordId: timeModalTarget.existingRecordId,
        },
      );
      setRfidMessage(
        isOff
          ? `Updated ${timeModalTarget.member.fullName} to ${modalStatus.toUpperCase()} on ${modalDate}.`
          : `Saved Entry ${modalInTime ? formatTime12h(modalInTime) : '--'}${
              modalOutTime ? ` & Out ${formatTime12h(modalOutTime)}` : ''
            } for ${timeModalTarget.member.fullName}.`,
      );
      setTimeModalTarget(null);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Unable to save Entry & Out time.');
    } finally {
      setSavingModalTime(false);
    }
  };

  const handleNoticeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (noticeTitle.trim().length < 2 || noticeBody.trim().length < 4) return;
    setPostingNotice(true);
    try {
      await onCreateNotice({
        title: noticeTitle,
        body: noticeBody,
        audience: noticeAudience,
        priority: noticePriority,
      });
      setNoticeTitle('');
      setNoticeBody('');
    } finally {
      setPostingNotice(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Overview */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">School Roster</p>
          <p className="mt-1 text-2xl font-bold font-mono-nums text-slate-900 dark:text-white">
            {selectableTargets.length}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Present ({selectedDate})</p>
          <p className="mt-1 text-2xl font-bold font-mono-nums text-emerald-700 dark:text-emerald-400">
            {presentTodayCount}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Late (Punched + No Entry)</p>
          <p className="mt-1 text-2xl font-bold font-mono-nums text-amber-600 dark:text-amber-400">
            {lateTodayCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono-nums">
            Entry {formatTime12h(settings.shiftStartTime)} · Out {formatTime12h(settings.shiftEndTime)}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Pending Leaves</p>
          <p className="mt-1 text-2xl font-bold font-mono-nums text-rose-600 dark:text-rose-400">
            {pendingLeaves.length}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono-nums">
            Late after {formatTime12h(getLateCutoffHHMM(settings))}
          </p>
        </div>
      </section>

      {/* RFID Card Scanner / Terminal Bar */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 no-print">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Smart RFID Card Quick Punch
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Scan or type an RFID Card number (e.g. 0006070152) or Employee No. (01–12) to punch IN or OUT.
              </p>
            </div>
          </div>

          <form onSubmit={handleRfidSubmit} className="flex flex-1 max-w-md gap-2">
            <input
              type="text"
              value={rfidInput}
              onChange={(e) => setRfidInput(e.target.value)}
              placeholder="Scan RFID Card or Emp No..."
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono-nums"
            />
            <button
              type="submit"
              disabled={rfidPunching || !rfidInput.trim()}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              {rfidPunching ? 'Punching...' : 'RFID Punch'}
            </button>
          </form>
        </div>

        {rfidMessage && (
          <p className="mt-3 text-xs font-medium text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{rfidMessage}</span>
          </p>
        )}
        {rfidError && (
          <p className="mt-3 text-xs font-medium text-rose-600 dark:text-rose-400">
            {rfidError}
          </p>
        )}
      </section>

      {/* Master Staff & RFID Directory */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Staff, Teachers, Principal &amp; Drivers ({filteredRoster.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Navira English School employee roster with RFID Card assignments
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 no-print">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={rosterSearch}
                onChange={(e) => setRosterSearch(e.target.value)}
                placeholder="Search name, dept, RFID..."
                className="pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
              />
            </div>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'all' | UserRole)}
              className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-medium"
            >
              <option value="all">All Roles</option>
              <option value="principal">Principal</option>
              <option value="teacher">Teachers</option>
              <option value="staff">Staff</option>
              <option value="driver">Drivers</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                <th className="py-2.5 pr-4 font-medium">Name</th>
                <th className="py-2.5 pr-4 font-medium">Department</th>
                <th className="py-2.5 pr-4 font-medium">Employee No.</th>
                <th className="py-2.5 pr-4 font-medium">RFID Card</th>
                <th className="py-2.5 font-medium text-right no-print">Today Punch</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredRoster.map((member) => {
                const todayRec =
                  todayPunchMap.get(member.empNo.toUpperCase()) ||
                  todayPunchMap.get(member.id) ||
                  (member.authUid ? todayPunchMap.get(member.authUid) : undefined);
                const punchedIn = !!(todayRec && todayRec.inTime);
                const punchedOut = !!(todayRec && todayRec.outTime);
                const memberSchedule = getEffectiveSchedule(settings, member);
                const memberMissed = calculateMissedEntryMetrics(memberSchedule, nowHHMM);
                const liveWorkMins =
                  punchedIn && !punchedOut
                    ? calculateLiveWorkingMinutes(todayRec!.inTime, nowHHMM)
                    : todayRec?.durationMinutes || 0;

                return (
                  <tr
                    key={member.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                  >
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-2.5">
                        {(() => {
                          const pUrl = staffPhotos[staffPhotoKey(member.empNo)];
                          const ini = (member.fullName || 'S')
                            .split(' ')
                            .filter(Boolean)
                            .slice(0, 2)
                            .map((s) => s[0])
                            .join('')
                            .toUpperCase();
                          return (
                            <div className="w-9 h-9 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                              {pUrl ? (
                                <img
                                  src={pUrl}
                                  alt={member.fullName}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <span className="text-[11px] font-bold text-teal-800 dark:text-teal-300">
                                  {ini}
                                </span>
                              )}
                            </div>
                          );
                        })()}
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {member.fullName}
                          </p>
                          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 uppercase">
                            {ROLE_SHORT_LABELS[member.role]}
                            {memberSchedule.hasCustomFixedTime && (
                              <span className="ml-1.5 normal-case font-mono-nums text-teal-700 dark:text-teal-400">
                                · Fixed {formatTime12h(memberSchedule.shiftStartTime)} –{' '}
                                {formatTime12h(memberSchedule.shiftEndTime)}
                              </span>
                            )}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-700 dark:text-slate-300">
                      {member.department}
                    </td>
                    <td className="py-3 pr-4 font-mono-nums text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {member.empNo}
                    </td>
                    <td className="py-3 pr-4">
                      <span className="inline-block px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-mono-nums text-xs text-slate-700 dark:text-slate-200">
                        {member.rfidCard || 'N/A'}
                      </span>
                    </td>
                    <td className="py-3 text-right no-print">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        {!punchedIn &&
                          todayRec?.status !== 'absent' &&
                          todayRec?.status !== 'leave' &&
                          memberMissed.isPastEntryCutoff && (
                            <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400 mr-1">
                              LATE — No Entry (+{memberMissed.lateByMinutes}m)
                            </span>
                          )}
                        <button
                          type="button"
                          onClick={() => handleOpenPrincipalTimeModal(member, todayRec)}
                          className="min-h-[34px] px-2.5 py-1 rounded-lg border border-teal-300 dark:border-teal-800 text-xs font-semibold text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/50 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Clock className="w-3 h-3" />
                          <span>Set Time</span>
                        </button>
                        {todayRec && (
                          <a
                            href={buildWhatsAppShareUrl(
                              formatAttendanceWhatsAppMessage({
                                schoolName: settings.schoolName,
                                profile: {
                                  fullName: member.fullName,
                                  empId: member.empNo,
                                  role: member.role,
                                  department: member.department,
                                },
                                record: todayRec,
                                eventType: todayRec.outTime ? 'out' : 'in',
                                settings,
                              }),
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[34px] min-w-[34px] px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-950 inline-flex items-center justify-center"
                            title={`Share ${member.fullName}'s attendance & GPS to WhatsApp`}
                            aria-label={`Share ${member.fullName}'s attendance to WhatsApp`}
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                          </a>
                        )}
                        {punchedOut ? (
                          <div className="text-right font-mono-nums">
                            <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 block">
                              {formatTime12h(todayRec!.inTime)} – {formatTime12h(todayRec!.outTime)}
                            </span>
                            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                              Working: {formatDuration(todayRec!.durationMinutes)}
                              {todayRec!.lateByMinutes > 0
                                ? ` · LATE +${todayRec!.lateByMinutes}m`
                                : ''}
                            </span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={async () => {
                              setRfidError(null);
                              try {
                                const res = await onRfidPunch(member);
                                setRfidMessage(
                                  `${res.memberName} (${member.empNo}) punched ${res.action.toUpperCase()} at ${formatTime12h(res.time)}.`,
                                );
                              } catch (err) {
                                setRfidError(
                                  err instanceof Error ? err.message : 'Unable to punch attendance.',
                                );
                              }
                            }}
                            className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                              punchedIn
                                ? 'bg-amber-600 hover:bg-amber-700 text-white'
                                : 'bg-teal-700 hover:bg-teal-800 text-white'
                            }`}
                          >
                            {punchedIn
                              ? `Punch OUT (IN ${formatTime12h(todayRec!.inTime)} · ${formatDuration(liveWorkMins)})`
                              : 'Punch IN'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* School Daily Register & Manual Marking */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                School Attendance Register
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Daily punches across Teachers, Staff, Principal, and Drivers
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 no-print">
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-medium"
              />
              <a
                href={buildWhatsAppShareUrl(
                  formatDailyRegisterWhatsAppSummary({
                    schoolName: settings.schoolName,
                    dateStr: selectedDate,
                    records: dateAttendance,
                    totalRoster: selectableTargets.length,
                  }),
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp Summary</span>
              </a>
              <button
                type="button"
                onClick={() =>
                  exportAttendanceToCSV(
                    dateAttendance,
                    `Navira_Register_${selectedDate}.csv`,
                  )
                }
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Excel</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>PDF</span>
              </button>
            </div>
          </div>

          {dateAttendance.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              No attendance punches recorded on {selectedDate} for this filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pr-4 font-medium">Personnel</th>
                    <th className="py-2.5 pr-4 font-medium">Role</th>
                    <th className="py-2.5 pr-4 font-medium">IN</th>
                    <th className="py-2.5 pr-4 font-medium">OUT</th>
                    <th className="py-2.5 pr-4 font-medium">Working Hours</th>
                    <th className="py-2.5 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {dateAttendance.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 pr-4">
                        <p className="font-medium text-slate-900 dark:text-white">
                          {r.staffName}
                        </p>
                        <p className="text-xs font-mono-nums text-slate-500">
                          Emp #{r.empId} · {formatPunchMethodLabel(r)}
                        </p>
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-600 dark:text-slate-300">
                        {ROLE_SHORT_LABELS[r.role]}
                      </td>
                      <td className="py-3 pr-4 font-mono-nums text-xs text-teal-700 dark:text-teal-400">
                        {r.inTime ? formatTime12h(r.inTime) : '--:--'}
                      </td>
                      <td className="py-3 pr-4 font-mono-nums text-xs text-slate-700 dark:text-slate-300">
                        {r.outTime ? formatTime12h(r.outTime) : '--:--'}
                      </td>
                      <td className="py-3 pr-4 font-mono-nums text-xs text-slate-700 dark:text-slate-300">
                        {formatDuration(r.durationMinutes)}
                      </td>
                      <td className="py-3 text-right">
                        <span
                          className={`text-xs font-semibold capitalize ${
                            r.status === 'late'
                              ? 'text-amber-600 dark:text-amber-400'
                              : r.status === 'absent'
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {r.status}
                          {r.lateByMinutes > 0 ? ` (+${r.lateByMinutes}m)` : ''}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Manual Attendance Override Form */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 no-print">
          <div className="flex items-center gap-2 mb-4">
            <UserCheck className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Mark / Adjust Attendance
            </h3>
          </div>

          <form onSubmit={handleManualSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Select Staff Member
              </label>
              <select
                required
                value={markTargetKey}
                onChange={(e) => {
                  const key = e.target.value;
                  setMarkTargetKey(key);
                  const chosen = selectableTargets.find((u) => u.uid === key);
                  if (chosen) {
                    const sched = getEffectiveSchedule(settings, chosen);
                    setMarkInTime(sched.shiftStartTime);
                    setMarkOutTime(sched.shiftEndTime);
                  }
                }}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              >
                <option value="">Choose member...</option>
                {selectableTargets.map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.empId} · {u.fullName} ({ROLE_SHORT_LABELS[u.role]})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Status ({selectedDate})
              </label>
              <select
                value={markStatus}
                onChange={(e) => setMarkStatus(e.target.value as AttendanceStatus)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              >
                <option value="present">Present</option>
                <option value="late">Late</option>
                <option value="half_day">Half Day</option>
                <option value="leave">Approved Leave</option>
                <option value="absent">Absent</option>
              </select>
            </div>

            {markStatus !== 'absent' && markStatus !== 'leave' && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Entry Time (IN)
                    </label>
                    <input
                      type="time"
                      value={markInTime}
                      onChange={(e) => setMarkInTime(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Out Time (OUT)
                    </label>
                    <input
                      type="time"
                      value={markOutTime}
                      onChange={(e) => setMarkOutTime(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono-nums"
                    />
                  </div>
                </div>
                {markInTime && (() => {
                  const selectedTarget = selectableTargets.find((u) => u.uid === markTargetKey);
                  const targetSchedule = getEffectiveSchedule(settings, selectedTarget);
                  const preview = calculatePunchInMetrics(markInTime, targetSchedule);
                  const previewOut = markOutTime
                    ? calculatePunchOutMetrics(markInTime, markOutTime, targetSchedule)
                    : null;
                  const willBeLate =
                    markStatus === 'late' ||
                    (markStatus === 'present' && preview.status === 'late');
                  return (
                    <p
                      className={`text-[11px] font-semibold ${
                        willBeLate
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {willBeLate
                        ? `LATE: +${preview.lateByMinutes}m past ${formatTime12h(targetSchedule.shiftStartTime)}`
                        : 'On Time Entry'}
                      {previewOut
                        ? ` · Working Hours: ${formatDuration(previewOut.durationMinutes)}`
                        : ''}
                    </p>
                  );
                })()}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Remark
              </label>
              <input
                type="text"
                maxLength={240}
                value={markNotes}
                onChange={(e) => setMarkNotes(e.target.value)}
                placeholder="Reason for manual update..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>

            {markFeedback && (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                {markFeedback}
              </p>
            )}
            {markError && (
              <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                {markError}
              </p>
            )}

            <button
              type="submit"
              disabled={marking || !markTargetKey}
              className="w-full min-h-[44px] py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {marking ? 'Saving...' : 'Save Attendance Record'}
            </button>
          </form>
        </div>
      </section>

      {/* Teacher, Staff & Driver Monthly Timesheet Card View */}
      {selectableTargets.length > 0 && (() => {
        const staffOptions = selectableTargets.map((t) => ({
          empId: t.empId,
          fullName: t.fullName,
          role: t.role,
          department: t.department,
        }));
        const activeTarget =
          staffOptions.find((s) => s.empId.toUpperCase() === timesheetEmpId.toUpperCase()) ||
          staffOptions[0];
        const mergedTimesheetRecords = (() => {
          const byId = new Map<string, AttendanceRecord>();
          (timesheetMonthRecords ?? []).forEach((r) => byId.set(r.id, r));
          allAttendance.forEach((r) => byId.set(r.id, r));
          return Array.from(byId.values());
        })();
        return (
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6">
            <TimesheetTab
              embedded
              title="Teacher, Staff & Driver Timesheet"
              records={mergedTimesheetRecords}
              leaves={allLeaves}
              staffName={activeTarget.fullName}
              empId={activeTarget.empId}
              staffRole={activeTarget.role}
              schoolName={settings.schoolName}
              staffOptions={staffOptions}
              selectedEmpId={activeTarget.empId}
              onSelectEmpId={(nextEmp) => setTimesheetEmpId(nextEmp)}
              selectedMonth={timesheetMonth}
              onMonthChange={(nextMonth) => setTimesheetMonth(nextMonth)}
              loading={timesheetLoading}
            />
          </section>
        );
      })()}

      {/* Pending Leaves & Circular Publishing */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start no-print">
        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white mb-4">
            Pending Leave Approvals ({pendingLeaves.length})
          </h3>

          {pendingLeaves.length === 0 ? (
            <p className="py-6 text-sm text-slate-500 dark:text-slate-400 text-center">
              All leave requests are reviewed.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {pendingLeaves.map((leave) => (
                <div key={leave.id} className="py-4 first:pt-0 last:pb-0 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {leave.staffName}{' '}
                        <span className="text-xs font-normal text-slate-500">
                          ({leave.empId} · {ROLE_SHORT_LABELS[leave.role]})
                        </span>
                      </p>
                      <p className="text-xs font-mono-nums text-slate-500 dark:text-slate-400 capitalize">
                        {leave.leaveType} · {leave.startDate} to {leave.endDate}
                      </p>
                    </div>
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    {leave.reason}
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      maxLength={200}
                      value={reviewNotes[leave.id] || ''}
                      onChange={(e) =>
                        setReviewNotes((prev) => ({
                          ...prev,
                          [leave.id]: e.target.value,
                        }))
                      }
                      placeholder="Optional approval note..."
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onReviewLeave(
                            leave.id,
                            'approved',
                            reviewNotes[leave.id] || 'Approved',
                          )
                        }
                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Approve</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onReviewLeave(
                            leave.id,
                            'rejected',
                            reviewNotes[leave.id] || 'Declined',
                          )
                        }
                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
          <div className="flex items-center gap-2">
            <BellPlus className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Publish School Circular
            </h3>
          </div>

          <form onSubmit={handleNoticeSubmit} className="space-y-3">
            <input
              type="text"
              required
              maxLength={120}
              value={noticeTitle}
              onChange={(e) => setNoticeTitle(e.target.value)}
              placeholder="Circular heading (e.g., Winter Assembly Schedule)"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={noticeAudience}
                onChange={(e) =>
                  setNoticeAudience(
                    e.target.value as 'all' | 'teacher' | 'staff' | 'driver' | 'principal',
                  )
                }
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-medium"
              >
                <option value="all">Audience: Everyone</option>
                <option value="teacher">Teachers Only</option>
                <option value="staff">Staff Only</option>
                <option value="driver">Drivers Only</option>
              </select>
              <select
                value={noticePriority}
                onChange={(e) =>
                  setNoticePriority(e.target.value as 'normal' | 'urgent')
                }
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-medium"
              >
                <option value="normal">Priority: Normal</option>
                <option value="urgent">Priority: Urgent</option>
              </select>
            </div>
            <textarea
              rows={3}
              required
              maxLength={800}
              value={noticeBody}
              onChange={(e) => setNoticeBody(e.target.value)}
              placeholder="Write official school notice..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            />
            <button
              type="submit"
              disabled={postingNotice}
              className="w-full min-h-[44px] py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
            >
              {postingNotice ? 'Publishing...' : 'Publish Circular'}
            </button>
          </form>

          {notices.length > 0 && (
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Active Circulars
              </p>
              {notices.slice(0, 4).map((n) => (
                <div
                  key={n.id}
                  className="flex items-center justify-between gap-2 text-xs py-1.5"
                >
                  <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                    {n.title}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteNotice(n.id)}
                    className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                    aria-label="Delete circular"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Principal Admin Controls: Add Teacher/Staff/Driver & Change Fixed Coming/Out Time */}
      {(onSaveRosterMember || onSaveFixedSchedule) && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 no-print">
          {onSaveRosterMember && (
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
                  <UserPlus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Add Teacher, Staff or Driver
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Register new school personnel with RFID card and optional fixed entry/out time
                  </p>
                </div>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setAddMemberMsg(null);
                  setAddMemberErr(null);
                  const cleanEmp = newEmpNo.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
                  if (cleanEmp.length < 2) {
                    setAddMemberErr('Enter a valid Employee No. (e.g. 13 or T-13).');
                    return;
                  }
                  if (newFullName.trim().length < 2) {
                    setAddMemberErr('Enter full name.');
                    return;
                  }
                  setSavingNewMember(true);
                  try {
                    await onSaveRosterMember({
                      empNo: cleanEmp,
                      fullName: newFullName.trim().toUpperCase(),
                      role: newRole,
                      department: (newDepartment.trim() || newRole).toUpperCase(),
                      phone: newPhone.trim(),
                      rfidCard: newRfid.trim(),
                      linkedEmail: '',
                      fixedEntryTime: newEntryTime,
                      fixedExitTime: newExitTime,
                      status: 'active',
                    });
                    setAddMemberMsg(`Added ${newFullName.trim().toUpperCase()} (${cleanEmp}).`);
                    setNewEmpNo('');
                    setNewFullName('');
                    setNewDepartment('');
                    setNewPhone('');
                    setNewRfid('');
                    setNewEntryTime('');
                    setNewExitTime('');
                  } catch (err) {
                    setAddMemberErr(
                      err instanceof Error ? err.message : 'Could not add employee.',
                    );
                  } finally {
                    setSavingNewMember(false);
                  }
                }}
                className="space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Emp No. *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={24}
                      value={newEmpNo}
                      onChange={(e) => setNewEmpNo(e.target.value)}
                      placeholder="e.g. 13"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono-nums"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={newFullName}
                      onChange={(e) => setNewFullName(e.target.value)}
                      placeholder="e.g. RAHUL KUMAR"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Role *
                    </label>
                    <select
                      value={newRole}
                      onChange={(e) =>
                        setNewRole(e.target.value as 'teacher' | 'staff' | 'driver')
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                    >
                      <option value="teacher">Teacher</option>
                      <option value="staff">Staff</option>
                      <option value="driver">Driver</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Department / Subject
                    </label>
                    <input
                      type="text"
                      maxLength={60}
                      value={newDepartment}
                      onChange={(e) => setNewDepartment(e.target.value)}
                      placeholder="e.g. SCIENCE"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      RFID Card No.
                    </label>
                    <input
                      type="text"
                      maxLength={24}
                      value={newRfid}
                      onChange={(e) => setNewRfid(e.target.value)}
                      placeholder="Optional"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono-nums"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Phone
                    </label>
                    <input
                      type="tel"
                      maxLength={24}
                      value={newPhone}
                      onChange={(e) => setNewPhone(e.target.value)}
                      placeholder="Optional"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Fixed Entry Time
                    </label>
                    <input
                      type="time"
                      value={newEntryTime}
                      onChange={(e) => setNewEntryTime(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Fixed Out Time
                    </label>
                    <input
                      type="time"
                      value={newExitTime}
                      onChange={(e) => setNewExitTime(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono-nums"
                    />
                  </div>
                </div>

                {addMemberMsg && (
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    {addMemberMsg}
                  </p>
                )}
                {addMemberErr && (
                  <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                    {addMemberErr}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={savingNewMember}
                  className="min-h-[42px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{savingNewMember ? 'Adding...' : 'Add to School Roster'}</span>
                </button>
              </form>
            </div>
          )}

          {onSaveFixedSchedule && (
            <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Change Entry &amp; Out Time
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Update fixed coming &amp; going schedule for Teachers, Staff, or Drivers
                  </p>
                </div>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setSchedMsg(null);
                  setSchedErr(null);
                  let targets: RosterMember[] = [];
                  if (schedTarget === 'role:all') {
                    targets = manageableRoster;
                  } else if (schedTarget.startsWith('role:')) {
                    const roleKey = schedTarget.replace('role:', '') as UserRole;
                    targets = manageableRoster.filter((m) => m.role === roleKey);
                  } else {
                    const found = manageableRoster.find((m) => m.empNo === schedTarget);
                    if (found) targets = [found];
                  }
                  if (targets.length === 0) {
                    setSchedErr('No matching Teachers, Staff, or Drivers found.');
                    return;
                  }
                  setSavingSched(true);
                  try {
                    await onSaveFixedSchedule(targets, schedEntry, schedExit);
                    setSchedMsg(
                      `Updated fixed schedule (${formatTime12h(schedEntry || settings.shiftStartTime)} – ${formatTime12h(schedExit || settings.shiftEndTime)}) for ${targets.length} member(s).`,
                    );
                  } catch (err) {
                    setSchedErr(
                      err instanceof Error ? err.message : 'Could not update schedule.',
                    );
                  } finally {
                    setSavingSched(false);
                  }
                }}
                className="space-y-3"
              >
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Apply To
                  </label>
                  <select
                    value={schedTarget}
                    onChange={(e) => setSchedTarget(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                  >
                    <option value="role:all">All Teachers, Staff &amp; Drivers ({manageableRoster.length})</option>
                    <option value="role:teacher">All Teachers</option>
                    <option value="role:staff">All Staff</option>
                    <option value="role:driver">All Drivers</option>
                    {manageableRoster.map((m) => (
                      <option key={m.empNo} value={m.empNo}>
                        {m.fullName} ({m.empNo}) — {ROLE_SHORT_LABELS[m.role]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-teal-700 dark:text-teal-400 mb-1">
                      Coming (Entry) Time
                    </label>
                    <input
                      type="time"
                      required
                      value={schedEntry}
                      onChange={(e) => setSchedEntry(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono-nums font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-indigo-700 dark:text-indigo-400 mb-1">
                      Going (Out) Time
                    </label>
                    <input
                      type="time"
                      required
                      value={schedExit}
                      onChange={(e) => setSchedExit(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono-nums font-semibold"
                    />
                  </div>
                </div>

                {schedMsg && (
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    {schedMsg}
                  </p>
                )}
                {schedErr && (
                  <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                    {schedErr}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={savingSched}
                  className="w-full min-h-[42px] px-4 py-2.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{savingSched ? 'Updating...' : 'Save Coming & Out Time'}</span>
                </button>
              </form>
            </div>
          )}
        </section>
      )}

      {/* Set Entry Time & Out Time Modal */}
      {timeModalTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs no-print">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div>
                <p className="text-xs font-mono-nums font-bold text-teal-700 dark:text-teal-400">
                  Employee #{timeModalTarget.member.empNo} · {ROLE_LABELS[timeModalTarget.member.role]}
                </p>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  Set Entry Time &amp; Out Time
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {timeModalTarget.member.fullName} · Fixed Schedule:{' '}
                  {formatTime12h(getEffectiveSchedule(settings, timeModalTarget.member).shiftStartTime)}{' '}
                  –{' '}
                  {formatTime12h(getEffectiveSchedule(settings, timeModalTarget.member).shiftEndTime)}{' '}
                  (Grace {getEffectiveSchedule(settings, timeModalTarget.member).graceMinutes}m)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTimeModalTarget(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Close time modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSavePrincipalModalTime} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    required
                    value={modalDate}
                    onChange={(e) => setModalDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Attendance Status
                  </label>
                  <select
                    value={modalStatus}
                    onChange={(e) => setModalStatus(e.target.value as AttendanceStatus)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                  >
                    <option value="present">Present (Auto-Late if past cutoff)</option>
                    <option value="late">Late</option>
                    <option value="half_day">Half Day</option>
                    <option value="leave">Approved Leave</option>
                    <option value="absent">Not Coming (Absent)</option>
                  </select>
                </div>
              </div>

              {modalStatus !== 'absent' && modalStatus !== 'leave' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                          Entry Time (IN)
                        </label>
                        <button
                          type="button"
                          onClick={() => setModalInTime(getCurrentHHMM())}
                          className="text-[11px] font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                        >
                          Now
                        </button>
                      </div>
                      <input
                        type="time"
                        required
                        value={modalInTime}
                        onChange={(e) => setModalInTime(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono-nums font-bold"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setModalInTime(
                            getEffectiveSchedule(settings, timeModalTarget.member).shiftStartTime,
                          )
                        }
                        className="mt-1 text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                      >
                        Use Fixed Entry (
                        {formatTime12h(
                          getEffectiveSchedule(settings, timeModalTarget.member).shiftStartTime,
                        )}
                        )
                      </button>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-semibold text-indigo-700 dark:text-indigo-400">
                          Out Time (OUT)
                        </label>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setModalOutTime(getCurrentHHMM())}
                            className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-400 hover:underline cursor-pointer"
                          >
                            Now
                          </button>
                          {modalOutTime && (
                            <button
                              type="button"
                              onClick={() => setModalOutTime('')}
                              className="text-[11px] text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                      </div>
                      <input
                        type="time"
                        value={modalOutTime}
                        onChange={(e) => setModalOutTime(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono-nums font-bold"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setModalOutTime(
                            getEffectiveSchedule(settings, timeModalTarget.member).shiftEndTime,
                          )
                        }
                        className="mt-1 text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                      >
                        Use Fixed Out (
                        {formatTime12h(
                          getEffectiveSchedule(settings, timeModalTarget.member).shiftEndTime,
                        )}
                        )
                      </button>
                    </div>
                  </div>

                  {modalInTime && (() => {
                    const targetSchedule = getEffectiveSchedule(settings, timeModalTarget.member);
                    const previewIn = calculatePunchInMetrics(modalInTime, targetSchedule);
                    const previewOut = modalOutTime
                      ? calculatePunchOutMetrics(modalInTime, modalOutTime, targetSchedule)
                      : null;
                    const willBeLate =
                      modalStatus === 'late' ||
                      (modalStatus === 'present' && previewIn.status === 'late');
                    return (
                      <div
                        className={`p-3 rounded-xl text-xs font-medium flex flex-wrap items-center justify-between gap-2 ${
                          willBeLate
                            ? 'bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                            : 'bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                        }`}
                      >
                        <span>
                          {willBeLate
                            ? `LATE: +${previewIn.lateByMinutes}m past Fixed Entry (${formatTime12h(targetSchedule.shiftStartTime)})`
                            : 'On Time Entry'}
                        </span>
                        {previewOut && (
                          <span className="font-mono-nums font-semibold">
                            Working Hours: {formatDuration(previewOut.durationMinutes)}
                            {previewOut.earlyExitMinutes > 0
                              ? ` (Early Out -${previewOut.earlyExitMinutes}m)`
                              : ''}
                          </span>
                        )}
                      </div>
                    );
                  })()}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Remark / Note (Optional)
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={modalNotes}
                  onChange={(e) => setModalNotes(e.target.value)}
                  placeholder="e.g. Gate entry log / half-day permission"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>

              {modalError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{modalError}</span>
                </div>
              )}

              <div className="pt-2 flex gap-2.5">
                <button
                  type="submit"
                  disabled={savingModalTime}
                  className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{savingModalTime ? 'Saving...' : 'Save Entry & Out Time'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTimeModalTarget(null)}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
