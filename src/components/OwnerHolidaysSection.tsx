import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CalendarCheck2,
  CheckCircle2,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  FIELD_LIMITS,
  HolidayCategory,
  SchoolHoliday,
} from '../types';
import {
  getTodayDateStr,
  parseWeeklyOffDays,
  serializeWeeklyOffDays,
  WEEKDAY_OPTIONS,
} from '../utils/dateAndTime';

interface OwnerHolidaysSectionProps {
  weeklyOffDays?: string;
  onSaveWeeklyOffDays: (nextWeeklyOff: string) => Promise<void>;
  holidays: SchoolHoliday[];
  onAddHolidays: (payload: {
    startDate: string;
    endDate: string;
    name: string;
    category: HolidayCategory;
    description: string;
  }) => Promise<{ savedCount: number; dates: string[] }>;
  onDeleteHoliday: (holidayId: string) => Promise<void>;
}

const SHORT_CATEGORY_LABELS: Record<HolidayCategory, string> = {
  national: 'National',
  festival: 'Festival',
  school: 'School',
  weather: 'Weather',
};

const CATEGORY_TEXT_STYLES: Record<HolidayCategory, string> = {
  national: 'text-emerald-700 dark:text-emerald-400',
  festival: 'text-purple-700 dark:text-purple-400',
  school: 'text-teal-700 dark:text-teal-400',
  weather: 'text-amber-700 dark:text-amber-400',
};

export const OwnerHolidaysSection: React.FC<OwnerHolidaysSectionProps> = ({
  weeklyOffDays,
  onSaveWeeklyOffDays,
  holidays,
  onAddHolidays,
  onDeleteHoliday,
}) => {
  const todayStr = getTodayDateStr();
  const [name, setName] = useState('');
  const [category, setCategory] = useState<HolidayCategory>('school');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [showRange, setShowRange] = useState(false);
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [savingWeeklyOff, setSavingWeeklyOff] = useState(false);
  const [weeklyOffFeedback, setWeeklyOffFeedback] = useState<string | null>(null);
  const [weeklyOffError, setWeeklyOffError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [yearFilter, setYearFilter] = useState<'all' | string>('all');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedDays = useMemo(() => parseWeeklyOffDays(weeklyOffDays), [weeklyOffDays]);

  const availableYears = useMemo(() => {
    const years = new Set<string>([todayStr.slice(0, 4)]);
    holidays.forEach((h) => {
      if (h.date && h.date.length >= 4) {
        years.add(h.date.slice(0, 4));
      }
    });
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [holidays, todayStr]);

  const filteredHolidays = useMemo(() => {
    return holidays
      .filter((h) => yearFilter === 'all' || h.date.startsWith(yearFilter))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [holidays, yearFilter]);

  const handleToggleWeekday = async (dayIndex: number) => {
    setWeeklyOffError(null);
    setWeeklyOffFeedback(null);
    const nextSet = new Set(selectedDays);
    if (nextSet.has(dayIndex)) {
      nextSet.delete(dayIndex);
    } else {
      nextSet.add(dayIndex);
    }
    const serialized = serializeWeeklyOffDays(nextSet);
    setSavingWeeklyOff(true);
    try {
      await onSaveWeeklyOffDays(serialized);
      const activeNames = WEEKDAY_OPTIONS.filter((d) => nextSet.has(d.index)).map(
        (d) => d.label,
      );
      setWeeklyOffFeedback(
        activeNames.length > 0
          ? `Weekly off saved: ${activeNames.join(', ')}.`
          : 'Weekly off cleared (all 7 days treated as working days unless marked as Holiday).',
      );
    } catch (err) {
      setWeeklyOffError(
        err instanceof Error ? err.message : 'Unable to save weekly off days.',
      );
    } finally {
      setSavingWeeklyOff(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);

    if (name.trim().length < FIELD_LIMITS.holidayName.min) {
      setErrorMsg('Please enter a holiday name (at least 2 characters).');
      return;
    }
    if (!startDate) {
      setErrorMsg('Please choose a holiday date.');
      return;
    }

    const resolvedEnd = showRange && endDate && endDate >= startDate ? endDate : startDate;
    setSaving(true);
    try {
      const res = await onAddHolidays({
        startDate,
        endDate: resolvedEnd,
        name: name.trim(),
        category,
        description: description.trim(),
      });
      setFeedback(
        res.savedCount === 1
          ? `Saved "${name.trim()}" on ${res.dates[0]}.`
          : `Saved ${res.savedCount} holiday days for "${name.trim()}" (${res.dates[0]} to ${res.dates[res.dates.length - 1]}).`,
      );
      setName('');
      setStartDate('');
      setEndDate('');
      setDescription('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save school holiday.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (holiday: SchoolHoliday) => {
    setErrorMsg(null);
    setFeedback(null);
    setDeletingId(holiday.id);
    try {
      await onDeleteHoliday(holiday.id);
      setFeedback(`Removed "${holiday.name}" (${holiday.date}).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete holiday.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-5 no-print">
      {/* Card 1: Weekly Off Days */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <CalendarCheck2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0" />
          <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
            Weekly Off Days
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {WEEKDAY_OPTIONS.map((day) => {
            const active = selectedDays.has(day.index);
            return (
              <button
                key={day.index}
                type="button"
                disabled={savingWeeklyOff}
                onClick={() => void handleToggleWeekday(day.index)}
                aria-pressed={active}
                className={`min-h-[42px] px-4 py-2 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 ${
                  active
                    ? 'bg-emerald-700 hover:bg-emerald-800 text-white border border-emerald-700'
                    : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {day.label}
              </button>
            );
          })}
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          Selected days will be marked as &quot;Weekly Off&quot; and excluded from absent calculations.
        </p>

        {weeklyOffFeedback && (
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>{weeklyOffFeedback}</span>
          </p>
        )}
        {weeklyOffError && (
          <p className="text-xs font-medium text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{weeklyOffError}</span>
          </p>
        )}
      </section>

      {/* Card 2: School & Public Holidays */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <Calendar className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                School &amp; Public Holidays
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Add, delete, or update holidays. Re-adding a previously deleted holiday works smoothly without database conflict.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {availableYears.length > 1 && (
              <select
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
                aria-label="Filter holidays by year"
                className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                <option value="all">All Years</option>
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            )}
            <span className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold font-mono-nums text-slate-700 dark:text-slate-200 whitespace-nowrap">
              {filteredHolidays.length} Registered
            </span>
          </div>
        </div>

        {/* Clean Single-Row Add / Update Form matching screenshot */}
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
            <div className={showRange ? 'md:col-span-3' : 'md:col-span-4'}>
              <input
                type="text"
                required
                minLength={FIELD_LIMITS.holidayName.min}
                maxLength={FIELD_LIMITS.holidayName.max}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Holiday Name (e.g. Diwali)"
                aria-label="Holiday name"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white placeholder:text-slate-400"
              />
            </div>

            <div className={showRange ? 'md:col-span-2' : 'md:col-span-3'}>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => {
                  const next = e.target.value;
                  setStartDate(next);
                  if (endDate && endDate < next) {
                    setEndDate(next);
                  }
                }}
                aria-label="Holiday date"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono-nums text-slate-900 dark:text-white"
              />
            </div>

            {showRange && (
              <div className="md:col-span-2">
                <input
                  type="date"
                  min={startDate || undefined}
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  aria-label="Holiday end date"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono-nums text-slate-900 dark:text-white"
                />
              </div>
            )}

            <div className={showRange ? 'md:col-span-2' : 'md:col-span-2'}>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as HolidayCategory)}
                aria-label="Holiday category"
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-medium text-slate-900 dark:text-white cursor-pointer"
              >
                <option value="school">School Holiday</option>
                <option value="national">National Holiday</option>
                <option value="festival">Festival</option>
                <option value="weather">Weather / Emergency</option>
              </select>
            </div>

            <div className="md:col-span-3">
              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white dark:text-slate-900 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>{saving ? 'Saving...' : 'Add / Update Holiday'}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={() => {
                setShowRange((prev) => {
                  const next = !prev;
                  if (!next) setEndDate('');
                  return next;
                });
              }}
              className="text-emerald-700 dark:text-emerald-400 hover:underline font-medium cursor-pointer"
            >
              {showRange ? 'Switch to single day' : '+ Add multi-day vacation range'}
            </button>
            <input
              type="text"
              maxLength={FIELD_LIMITS.holidayDescription.max}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional note (e.g. Campus closed)"
              aria-label="Optional holiday note"
              className="w-full sm:w-72 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-200 placeholder:text-slate-400"
            />
          </div>
        </form>

        {feedback && (
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs font-medium text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}
        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* 3-Column Holiday Card Grid matching screenshot */}
        {filteredHolidays.length === 0 ? (
          <div className="py-8 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-sm text-slate-500 dark:text-slate-400">
            No holidays registered yet. Add a school or public holiday above.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredHolidays.map((h) => (
              <div
                key={h.id}
                className="flex items-center justify-between gap-3 px-4 py-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {h.name}
                  </p>
                  <p className="mt-0.5 text-xs flex items-center gap-1.5 flex-wrap">
                    <span className="font-mono-nums text-slate-500 dark:text-slate-400">
                      {h.date}
                    </span>
                    <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                      •
                    </span>
                    <span className={`font-semibold ${CATEGORY_TEXT_STYLES[h.category]}`}>
                      {SHORT_CATEGORY_LABELS[h.category]}
                    </span>
                  </p>
                </div>

                <button
                  type="button"
                  disabled={deletingId === h.id}
                  onClick={() => void handleDelete(h)}
                  className="min-w-[38px] min-h-[38px] rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:text-rose-400 dark:hover:bg-rose-950/50 disabled:opacity-50 transition-colors shrink-0 cursor-pointer"
                  aria-label={`Delete holiday ${h.name} on ${h.date}`}
                  title="Delete holiday"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
