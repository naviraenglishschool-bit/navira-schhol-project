import React, { useState } from 'react';
import { CalendarDays, CheckCircle2, Clock, Send, XCircle } from 'lucide-react';
import { LeaveRequest, LeaveType } from '../types';
import { getTodayDateStr } from '../utils/dateAndTime';

interface LeaveRequestsTabProps {
  leaves: LeaveRequest[];
  onSubmitLeave: (form: {
    leaveType: LeaveType;
    startDate: string;
    endDate: string;
    reason: string;
  }) => Promise<void>;
}

export const LeaveRequestsTab: React.FC<LeaveRequestsTabProps> = ({
  leaves,
  onSubmitLeave,
}) => {
  const today = getTodayDateStr();
  const [leaveType, setLeaveType] = useState<LeaveType>('casual');
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 3) return;
    setSubmitting(true);
    try {
      await onSubmitLeave({ leaveType, startDate, endDate, reason });
      setReason('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
        <div className="flex items-center gap-2.5 mb-4">
          <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center">
            <CalendarDays className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Apply for Leave
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Reviewed by Principal &amp; School Owner
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Leave Category
            </label>
            <select
              value={leaveType}
              onChange={(e) => setLeaveType(e.target.value as LeaveType)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            >
              <option value="casual">Casual Leave</option>
              <option value="sick">Medical / Sick Leave</option>
              <option value="earned">Earned Leave</option>
              <option value="duty">Official On-Duty</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                From Date
              </label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  if (e.target.value > endDate) setEndDate(e.target.value);
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                To Date
              </label>
              <input
                type="date"
                required
                min={startDate}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Reason
            </label>
            <textarea
              rows={3}
              required
              minLength={3}
              maxLength={300}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain your leave request briefly..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[44px] py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>{submitting ? 'Submitting...' : 'Submit Leave Application'}</span>
          </button>
        </form>
      </div>

      <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
        <h3 className="text-base font-semibold text-slate-900 dark:text-white mb-4">
          My Leave History ({leaves.length})
        </h3>

        {leaves.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No leave applications submitted yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {leaves.map((l) => (
              <div key={l.id} className="py-4 first:pt-0 last:pb-0 space-y-1.5">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white capitalize">
                    {l.leaveType} Leave ·{' '}
                    <span className="font-mono-nums font-normal text-xs text-slate-500 dark:text-slate-400">
                      {l.startDate} to {l.endDate}
                    </span>
                  </p>
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-semibold capitalize ${
                      l.status === 'approved'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : l.status === 'rejected'
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {l.status === 'approved' ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : l.status === 'rejected' ? (
                      <XCircle className="w-3.5 h-3.5" />
                    ) : (
                      <Clock className="w-3.5 h-3.5" />
                    )}
                    <span>{l.status}</span>
                  </span>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-400">{l.reason}</p>
                {l.reviewNote && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Review Note: {l.reviewNote}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
