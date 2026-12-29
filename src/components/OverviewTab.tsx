import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CalendarClock,
  Camera,
  CheckCircle2,
  Clock,
  CreditCard,
  FileSpreadsheet,
  MapPin,
  MessageCircle,
  Shield,
} from 'lucide-react';
import {
  AttendanceRecord,
  LeaveRequest,
  Notice,
  PortalTab,
  ROLE_LABELS,
  SchoolSettings,
  UserProfile,
  WorkLog,
} from '../types';
import {
  calculateLiveWorkingMinutes,
  calculateMissedEntryMetrics,
  formatDuration,
  formatTime12h,
  getCurrentHHMM,
  getEffectiveSchedule,
  getMonthKey,
  getTodayDateStr,
} from '../utils/dateAndTime';
import {
  buildWhatsAppShareUrl,
  canShareFiles,
  createStampedSelfieCard,
  formatAttendanceWhatsAppMessage,
} from '../utils/whatsapp';

interface OverviewTabProps {
  profile: UserProfile;
  settings: SchoolSettings;
  myAttendance: AttendanceRecord[];
  myLeaves: LeaveRequest[];
  myWorkLogs: WorkLog[];
  notices: Notice[];
  onNavigate: (tab: PortalTab) => void;
  onExportCSV: () => void;
}

export const OverviewTab: React.FC<OverviewTabProps> = ({
  profile,
  settings,
  myAttendance,
  myLeaves,
  myWorkLogs,
  notices,
  onNavigate,
  onExportCSV,
}) => {
  const todayStr = getTodayDateStr();
  const currentMonth = getMonthKey();
  const [nowHHMM, setNowHHMM] = useState(() => getCurrentHHMM());
  const [sharingWa, setSharingWa] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowHHMM(getCurrentHHMM());
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  const effectiveSchedule = useMemo(
    () => getEffectiveSchedule(settings, profile),
    [settings, profile],
  );

  const missedEntry = useMemo(
    () => calculateMissedEntryMetrics(effectiveSchedule, nowHHMM),
    [effectiveSchedule, nowHHMM],
  );

  const todayRecord = useMemo(
    () => myAttendance.find((r) => r.date === todayStr) || null,
    [myAttendance, todayStr],
  );

  const hasPunchedInToday = !!(
    todayRecord &&
    todayRecord.inTime &&
    todayRecord.status !== 'absent' &&
    todayRecord.status !== 'leave'
  );
  const isOnLeaveToday = todayRecord?.status === 'leave';

  const liveWorkingMinutes = useMemo(() => {
    if (!hasPunchedInToday || !todayRecord) return 0;
    if (todayRecord.inTime && !todayRecord.outTime) {
      return calculateLiveWorkingMinutes(todayRecord.inTime, nowHHMM);
    }
    return todayRecord.durationMinutes || 0;
  }, [hasPunchedInToday, todayRecord, nowHHMM]);

  const monthStats = useMemo(() => {
    const records = myAttendance.filter((r) => r.monthKey === currentMonth);
    const presentDays = records.filter(
      (r) => r.status === 'present' || r.status === 'late',
    ).length;
    const lateDays = records.filter((r) => r.lateByMinutes > 0).length;
    const totalMinutes = records.reduce((acc, r) => acc + (r.durationMinutes || 0), 0);
    return {
      totalDays: records.length,
      presentDays,
      lateDays,
      totalMinutes,
    };
  }, [myAttendance, currentMonth]);

  const relevantNotices = useMemo(
    () =>
      notices.filter(
        (n) => n.audience === 'all' || n.audience === profile.role,
      ),
    [notices, profile.role],
  );

  const pendingLeavesCount = myLeaves.filter((l) => l.status === 'pending').length;

  return (
    <div className="space-y-6">
      {/* Today's Attendance Hero & Shift Card */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {todayStr} · Fixed Entry {formatTime12h(effectiveSchedule.shiftStartTime)} – Fixed Exit{' '}
                {formatTime12h(effectiveSchedule.shiftEndTime)}
                {effectiveSchedule.hasCustomFixedTime ? ' · Personal Schedule' : ''}
              </p>
              <span className="text-xs font-medium text-teal-700 dark:text-teal-400">
                {ROLE_LABELS[profile.role]}
              </span>
            </div>

            <h2 className="mt-2 text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              Welcome, {profile.fullName}
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {profile.empId} · {profile.department}
              {profile.subjectOrRoute ? ` · ${profile.subjectOrRoute}` : ''}
            </p>
          </div>

          {profile.role !== 'owner' && !hasPunchedInToday && !isOnLeaveToday && missedEntry.isPastEntryCutoff && (
            <div className="mt-4 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs font-medium text-amber-800 dark:text-amber-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>
                No entry recorded by {formatTime12h(missedEntry.cutoffHHMM)} — status is{' '}
                <strong>LATE (+{missedEntry.lateByMinutes}m)</strong>. Punch IN now.
              </span>
            </div>
          )}

          {profile.role === 'owner' ? (
            <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Management account — personal selfie and attendance tracking are disabled for{' '}
                <strong className="text-slate-900 dark:text-white">{profile.empId}</strong>. Use the shortcuts below to manage Principal, Teachers, Staff, and Drivers.
              </p>
            </div>
          ) : (
            <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800 grid grid-cols-3 gap-4">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Entry (IN)</p>
                <p className="mt-1 text-base sm:text-lg font-semibold font-mono-nums text-teal-700 dark:text-teal-400">
                  {hasPunchedInToday && todayRecord?.inTime
                    ? formatTime12h(todayRecord.inTime)
                    : isOnLeaveToday
                      ? 'On Leave'
                      : missedEntry.isPastEntryCutoff
                        ? 'LATE (No Entry)'
                        : 'Not Punched'}
                </p>
                {hasPunchedInToday && todayRecord && (todayRecord.lateByMinutes > 0 || todayRecord.status === 'late') && (
                  <p className="mt-0.5 text-[11px] font-bold text-amber-600 dark:text-amber-400">
                    LATE (+{todayRecord.lateByMinutes}m)
                  </p>
                )}
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Exit (OUT)</p>
                <p className="mt-1 text-base sm:text-lg font-semibold font-mono-nums text-slate-900 dark:text-slate-100">
                  {todayRecord?.outTime
                    ? formatTime12h(todayRecord.outTime)
                    : hasPunchedInToday
                      ? 'On Campus'
                      : '--:--'}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Working Hours</p>
                <p className="mt-1 text-base sm:text-lg font-semibold font-mono-nums text-slate-900 dark:text-slate-100">
                  {hasPunchedInToday ? formatDuration(liveWorkingMinutes) : '0h 00m'}
                </p>
                {hasPunchedInToday && !todayRecord?.outTime && (
                  <p className="mt-0.5 text-[11px] font-medium text-teal-700 dark:text-teal-400">
                    Live hours
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-3">
            {profile.role === 'owner' ? (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('owner')}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Shield className="w-4 h-4" />
                  <span>Owner Access Control</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('report')}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>Monthly Report</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('punch')}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>
                  {!hasPunchedInToday && !isOnLeaveToday
                    ? 'Punch IN with Selfie'
                    : hasPunchedInToday && !todayRecord?.outTime
                      ? 'Punch OUT with Selfie'
                      : 'View Today Punch'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('idcard')}
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <CreditCard className="w-4 h-4" />
              <span>Official ID Card</span>
            </button>
            {hasPunchedInToday && todayRecord && (() => {
              const eventType: 'in' | 'out' = todayRecord.outTime ? 'out' : 'in';
              const waMessage = formatAttendanceWhatsAppMessage({
                schoolName: settings.schoolName,
                profile,
                record: todayRecord,
                eventType,
                settings,
              });
              const savedSelfie =
                typeof window !== 'undefined'
                  ? localStorage.getItem(`nes_selfie_${profile.uid}_${todayStr}_${eventType}`) ||
                    localStorage.getItem(`nes_selfie_${profile.uid}_${todayStr}_in`) ||
                    localStorage.getItem(`nes_selfie_${profile.uid}_${todayStr}`)
                  : null;
              const hasNativeShare =
                typeof navigator !== 'undefined' && typeof navigator.share === 'function';

              if (savedSelfie && hasNativeShare) {
                return (
                  <button
                    type="button"
                    disabled={sharingWa}
                    onClick={async () => {
                      setSharingWa(true);
                      try {
                        const { file } = await createStampedSelfieCard({
                          selfieDataUrl: savedSelfie,
                          schoolName: settings.schoolName,
                          profile,
                          record: todayRecord,
                          eventType,
                        });
                        if (canShareFiles(file)) {
                          await navigator.share({
                            files: [file],
                            title: `${settings.schoolName} Attendance`,
                            text: waMessage,
                          });
                        } else {
                          await navigator.share({
                            title: `${settings.schoolName} Attendance`,
                            text: waMessage,
                          });
                        }
                      } catch {
                        // user cancelled or browser blocked share
                      } finally {
                        setSharingWa(false);
                      }
                    }}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>{sharingWa ? 'Preparing Photo...' : 'Send Photo to WhatsApp'}</span>
                  </button>
                );
              }

              return (
                <a
                  href={buildWhatsAppShareUrl(waMessage)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Send to WhatsApp</span>
                </a>
              );
            })()}
          </div>
        </div>

        {/* Monthly Attendance Summary (or Management Overview for Owner) */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              {profile.role === 'owner' ? 'School Management Console' : 'This Month at a Glance'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {settings.campusLocation} · Academic Year {settings.academicYear}
            </p>
          </div>

          {profile.role === 'owner' ? (
            <>
              <div className="my-5 space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between">
                  <span>Personal Attendance</span>
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Not Tracked ({profile.empId})
                  </span>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between">
                  <span>Active Circulars</span>
                  <span className="font-bold font-mono-nums text-slate-900 dark:text-white">
                    {relevantNotices.length}
                  </span>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 flex items-center justify-between">
                  <span>Staff Categories</span>
                  <span className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                    Principal · Teachers · Staff · Drivers
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('report')}
                  className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                >
                  Open Monthly Reports
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('owner')}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>Access Control</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="my-5 grid grid-cols-2 gap-4">
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Present Days</p>
                  <p className="mt-1 text-2xl font-bold font-mono-nums text-slate-900 dark:text-white">
                    {monthStats.presentDays}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Late Check-Ins</p>
                  <p className="mt-1 text-2xl font-bold font-mono-nums text-amber-600 dark:text-amber-400">
                    {monthStats.lateDays}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Logged Hours</p>
                  <p className="mt-1 text-xl font-bold font-mono-nums text-slate-900 dark:text-white">
                    {formatDuration(monthStats.totalMinutes)}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Pending Leaves</p>
                  <p className="mt-1 text-2xl font-bold font-mono-nums text-slate-900 dark:text-white">
                    {pendingLeavesCount}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('timesheet')}
                  className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                >
                  Open Full Timesheet
                </button>
                <button
                  type="button"
                  onClick={onExportCSV}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Export Excel</span>
                </button>
              </div>
            </>
          )}
        </div>
      </section>

      {/* Quick Role Actions & School Circulars */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* School Circulars */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                School Notices &amp; Circulars
              </h3>
            </div>
            {(profile.role === 'owner' || profile.role === 'principal') && (
              <button
                type="button"
                onClick={() => onNavigate('principal')}
                className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
              >
                Post Notice
              </button>
            )}
          </div>

          {relevantNotices.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No school circulars posted yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {relevantNotices.slice(0, 5).map((notice) => (
                <div key={notice.id} className="py-3.5 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {notice.title}
                    </h4>
                    <span
                      className={`text-xs font-medium shrink-0 ${
                        notice.priority === 'urgent'
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {notice.priority === 'urgent' ? 'Urgent' : 'Circular'}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {notice.body}
                  </p>
                  <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-500">
                    Posted by {notice.postedByName} ({notice.postedByRole}) · Audience:{' '}
                    {notice.audience}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Role Activity & Quick Shortcuts */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Daily Operations Shortcuts
          </h3>

          <div className="space-y-2.5">
            {profile.role !== 'owner' && (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('worklog')}
                  className="w-full min-h-[56px] px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
                      <CalendarClock className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        {profile.role === 'driver'
                          ? 'Bus Route & Trip Log'
                          : profile.role === 'teacher'
                            ? 'Class & Period Log'
                            : 'Campus Duty Log'}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {myWorkLogs.length} entries recorded
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-medium text-teal-700 dark:text-teal-400">Open</span>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('leaves')}
                  className="w-full min-h-[56px] px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0">
                      <Clock className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        Leave Applications
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {myLeaves.length} total · {pendingLeavesCount} pending
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-medium text-teal-700 dark:text-teal-400">Open</span>
                </button>
              </>
            )}

            {(profile.role === 'principal' || profile.role === 'owner') && (
              <button
                type="button"
                onClick={() => onNavigate('principal')}
                className="w-full min-h-[56px] px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      Principal Attendance Register
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Review staff punches &amp; leaves
                    </p>
                  </div>
                </div>
                <span className="text-xs font-medium text-teal-700 dark:text-teal-400">Open</span>
              </button>
            )}

            {profile.role === 'owner' && (
              <button
                type="button"
                onClick={() => onNavigate('owner')}
                className="w-full min-h-[56px] px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 flex items-center justify-center shrink-0">
                    <Shield className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      Owner Access &amp; School Control
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Manage roles, invites &amp; shift rules
                    </p>
                  </div>
                </div>
                <span className="text-xs font-medium text-teal-700 dark:text-teal-400">Open</span>
              </button>
            )}
          </div>

          <div className="pt-2 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <MapPin className="w-3.5 h-3.5 shrink-0" />
            <span>{settings.campusLocation}</span>
          </div>
        </div>
      </section>
    </div>
  );
};
