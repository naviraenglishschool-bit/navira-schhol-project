import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Bus,
  CheckCircle2,
  ClipboardCheck,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  UserProfile,
  UserRole,
  WorkLog,
  WorkLogStatus,
  WorkLogType,
} from '../types';
import { getTodayDateStr } from '../utils/dateAndTime';

interface WorkLogTabProps {
  profile: UserProfile;
  effectiveRole: UserRole;
  logs: WorkLog[];
  onCreateLog: (form: {
    date: string;
    logType: WorkLogType;
    title: string;
    metricPrimary: string;
    details: string;
    status: WorkLogStatus;
  }) => Promise<void>;
  onUpdateStatus: (logId: string, status: WorkLogStatus) => Promise<void>;
  onDeleteLog: (logId: string) => Promise<void>;
}

export const WorkLogTab: React.FC<WorkLogTabProps> = ({
  profile,
  effectiveRole,
  logs,
  onCreateLog,
  onUpdateStatus,
  onDeleteLog,
}) => {
  const defaultType: WorkLogType =
    effectiveRole === 'driver'
      ? 'bus_trip'
      : effectiveRole === 'teacher'
        ? 'class_period'
        : 'campus_duty';

  const [date, setDate] = useState(getTodayDateStr());
  const [logType, setLogType] = useState<WorkLogType>(defaultType);
  const [title, setTitle] = useState('');
  const [metricPrimary, setMetricPrimary] = useState('');
  const [details, setDetails] = useState('');
  const [status, setStatus] = useState<WorkLogStatus>('completed');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setLogType(defaultType);
  }, [defaultType]);

  const heading =
    effectiveRole === 'driver'
      ? 'Bus Route & Trip Log'
      : effectiveRole === 'teacher'
        ? 'Class & Period Log'
        : 'Campus Duty Log';

  const titlePlaceholder =
    logType === 'bus_trip'
      ? `${profile.busNumber || 'Bus 1'} · Morning Pickup`
      : logType === 'class_period'
        ? 'Class 6 · English Grammar (Period 2)'
        : 'Morning Gate & Assembly Supervision';

  const metricPlaceholder =
    logType === 'bus_trip'
      ? '28 Students · 14 km'
      : logType === 'class_period'
        ? '34 / 36 Present'
        : 'Completed on schedule';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 2) return;
    setSubmitting(true);
    try {
      await onCreateLog({
        date,
        logType,
        title,
        metricPrimary,
        details,
        status,
      });
      setTitle('');
      setMetricPrimary('');
      setDetails('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Add Work Log Form */}
      <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
        <div className="flex items-center gap-2.5 mb-4">
          <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center">
            {effectiveRole === 'driver' ? (
              <Bus className="w-4 h-4" />
            ) : effectiveRole === 'teacher' ? (
              <BookOpen className="w-4 h-4" />
            ) : (
              <ClipboardCheck className="w-4 h-4" />
            )}
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Log {heading}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Record daily school operations &amp; reports
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Date
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Log Category
              </label>
              <select
                value={logType}
                onChange={(e) => setLogType(e.target.value as WorkLogType)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              >
                <option value="class_period">Class / Period</option>
                <option value="bus_trip">Bus Trip / Route</option>
                <option value="campus_duty">Campus Duty</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {logType === 'bus_trip'
                ? 'Trip / Route Title'
                : logType === 'class_period'
                  ? 'Class & Subject'
                  : 'Duty Title'}
            </label>
            <input
              type="text"
              required
              maxLength={100}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={titlePlaceholder}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {logType === 'bus_trip'
                  ? 'Students / Distance'
                  : logType === 'class_period'
                    ? 'Attendance Count'
                    : 'Summary Metric'}
              </label>
              <input
                type="text"
                maxLength={80}
                value={metricPrimary}
                onChange={(e) => setMetricPrimary(e.target.value)}
                placeholder={metricPlaceholder}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as WorkLogStatus)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              >
                <option value="completed">Completed</option>
                <option value="in_progress">In Progress</option>
                <option value="issue_reported">Issue Reported</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Details / Remarks
            </label>
            <textarea
              rows={3}
              maxLength={350}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Topics covered, route remarks, fuel reading, or campus notes..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[44px] py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{submitting ? 'Saving Entry...' : 'Save Log Entry'}</span>
          </button>
        </form>
      </div>

      {/* Recorded Entries */}
      <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
        <div className="flex items-center justify-between gap-4 mb-4">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            My Recent Entries ({logs.length})
          </h3>
        </div>

        {logs.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No daily entries logged yet. Use the form to record your first entry.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {logs.map((entry) => (
              <div key={entry.id} className="py-4 first:pt-0 last:pb-0 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-mono-nums text-slate-500 dark:text-slate-400">
                      {entry.date} ·{' '}
                      {entry.logType === 'bus_trip'
                        ? 'Bus Trip'
                        : entry.logType === 'class_period'
                          ? 'Class Period'
                          : 'Campus Duty'}
                    </p>
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                      {entry.title}
                    </h4>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-semibold ${
                        entry.status === 'completed'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : entry.status === 'issue_reported'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {entry.status === 'issue_reported' ? (
                        <AlertCircle className="w-3.5 h-3.5" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {entry.status === 'completed'
                          ? 'Completed'
                          : entry.status === 'issue_reported'
                            ? 'Issue'
                            : 'In Progress'}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteLog(entry.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                      aria-label="Delete entry"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {entry.metricPrimary && (
                  <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
                    {entry.metricPrimary}
                  </p>
                )}
                {entry.details && (
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    {entry.details}
                  </p>
                )}

                {entry.status !== 'completed' && (
                  <button
                    type="button"
                    onClick={() => onUpdateStatus(entry.id, 'completed')}
                    className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                  >
                    Mark Completed
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
