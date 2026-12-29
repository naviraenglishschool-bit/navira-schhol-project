import React, { useState } from 'react';
import { User } from 'firebase/auth';
import { CheckCircle2, Clock, LogOut, ShieldAlert } from 'lucide-react';
import {
  InviteRecord,
  ROLE_LABELS,
  SCHOOL_LOGO_URL,
  UserProfile,
  UserRole,
} from '../types';

interface OnboardingViewProps {
  firebaseUser: User;
  invite: InviteRecord | null;
  existingProfile: UserProfile | null;
  onSubmitOnboarding: (form: {
    fullName: string;
    role: Exclude<UserRole, 'owner'>;
    department: string;
    designation: string;
    subjectOrRoute: string;
    busNumber: string;
    bloodGroup: string;
    phone: string;
    address: string;
  }) => Promise<void>;
  onRefreshStatus: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export const OnboardingView: React.FC<OnboardingViewProps> = ({
  firebaseUser,
  invite,
  existingProfile,
  onSubmitOnboarding,
  onRefreshStatus,
  onSignOut,
}) => {
  const [fullName, setFullName] = useState(
    invite?.fullName || firebaseUser.displayName || '',
  );
  const [role, setRole] = useState<Exclude<UserRole, 'owner'>>(
    invite && invite.role !== 'owner' ? invite.role : 'teacher',
  );
  const [department, setDepartment] = useState(
    invite?.department || (role === 'driver' ? 'Transport' : role === 'teacher' ? 'Academics' : 'Administration'),
  );
  const [designation, setDesignation] = useState(
    invite?.designation || (role === 'driver' ? 'School Bus Driver' : role === 'teacher' ? 'Assistant Teacher' : 'Office Staff'),
  );
  const [subjectOrRoute, setSubjectOrRoute] = useState(invite?.subjectOrRoute || '');
  const [busNumber, setBusNumber] = useState(invite?.busNumber || '');
  const [bloodGroup, setBloodGroup] = useState('O+');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('Gariya Balua, Purnea');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (existingProfile && existingProfile.status === 'pending') {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 text-center shadow-sm">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center mb-4">
            <Clock className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Approval Pending
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Your access request for <strong>{ROLE_LABELS[existingProfile.role]}</strong> ({existingProfile.empId}) has been sent to the School Owner &amp; Principal.
          </p>
          <p className="mt-2 text-xs text-slate-500">
            Signed in as {firebaseUser.email}
          </p>
          <div className="mt-6 flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={onRefreshStatus}
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium transition-colors"
            >
              Check Approval
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center justify-center gap-2"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (existingProfile && existingProfile.status === 'suspended') {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 text-center shadow-sm">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center mb-4">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Account Suspended
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Access for {existingProfile.fullName} ({existingProfile.empId}) is currently paused. Please contact the Navira English School Owner or Principal.
          </p>
          <button
            type="button"
            onClick={onSignOut}
            className="mt-6 w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (fullName.trim().length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }
    setSubmitting(true);
    try {
      await onSubmitOnboarding({
        fullName,
        role,
        department,
        designation,
        subjectOrRoute,
        busNumber,
        bloodGroup,
        phone,
        address,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete registration.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4 sm:p-6">
      <div className="max-w-lg w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-sm">
        <div className="flex items-center justify-between gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <img
              src={SCHOOL_LOGO_URL}
              alt="Navira English School"
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-xl object-cover"
            />
            <div>
              <h1 className="text-lg font-bold text-slate-900 dark:text-white">
                {invite ? 'Activate Your School Profile' : 'Request School Portal Access'}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {firebaseUser.email}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Sign Out
          </button>
        </div>

        {invite && (
          <div className="mt-4 p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-start gap-2.5 text-xs text-emerald-800 dark:text-emerald-300">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Pre-approved invitation found for <strong>{ROLE_LABELS[invite.role]}</strong> ({invite.empId}). Confirm your details below for instant activation.
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Full Name
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                placeholder="Enter full name"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                School Role
              </label>
              <select
                value={role}
                disabled={!!invite}
                onChange={(e) => {
                  const r = e.target.value as Exclude<UserRole, 'owner'>;
                  setRole(r);
                  if (!invite) {
                    setDepartment(
                      r === 'teacher'
                        ? 'Academics'
                        : r === 'driver'
                          ? 'Transport'
                          : r === 'principal'
                            ? 'Administration'
                            : 'Campus Support',
                    );
                    setDesignation(
                      r === 'teacher'
                        ? 'Subject Teacher'
                        : r === 'driver'
                          ? 'School Bus Driver'
                          : r === 'principal'
                            ? 'School Principal'
                            : 'Administrative Staff',
                    );
                  }
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600 disabled:opacity-70"
              >
                <option value="teacher">Teacher</option>
                <option value="staff">School Staff</option>
                <option value="driver">Bus Driver</option>
                <option value="principal">Principal</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Department
              </label>
              <input
                type="text"
                required
                maxLength={60}
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Designation
              </label>
              <input
                type="text"
                required
                maxLength={60}
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                {role === 'driver' ? 'Bus Route' : role === 'teacher' ? 'Subjects / Classes' : 'Assigned Duty'}
              </label>
              <input
                type="text"
                maxLength={100}
                value={subjectOrRoute}
                onChange={(e) => setSubjectOrRoute(e.target.value)}
                placeholder={role === 'driver' ? 'e.g. Gariya Balua - Purnea' : 'e.g. English · Class 4-8'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
            {role === 'driver' ? (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Bus / Vehicle Number
                </label>
                <input
                  type="text"
                  maxLength={40}
                  value={busNumber}
                  onChange={(e) => setBusNumber(e.target.value)}
                  placeholder="e.g. BR-11-PA-2041"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Blood Group (for ID Card)
                </label>
                <input
                  type="text"
                  maxLength={10}
                  value={bloodGroup}
                  onChange={(e) => setBloodGroup(e.target.value)}
                  placeholder="e.g. B+"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Mobile Number
              </label>
              <input
                type="tel"
                maxLength={24}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98XXXXXXXX"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Residential Address
              </label>
              <input
                type="text"
                maxLength={200}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[48px] py-3 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            {submitting
              ? 'Submitting...'
              : invite
                ? 'Activate Portal Account'
                : 'Submit Access Request'}
          </button>
        </form>
      </div>
    </div>
  );
};
