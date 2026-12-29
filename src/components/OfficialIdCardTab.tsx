import React, { useEffect, useState } from 'react';
import { CheckCircle2, Edit3, KeyRound, Lock, Printer, Save, ShieldCheck } from 'lucide-react';
import {
  ROLE_LABELS,
  SCHOOL_LOGO_URL,
  SchoolSettings,
  UserPrivateContact,
  UserProfile,
} from '../types';
import { changeOwnPortalPassword, isPasswordProviderUser } from '../firebase';

interface OfficialIdCardTabProps {
  profile: UserProfile;
  contact: UserPrivateContact | null;
  settings: SchoolSettings;
  userEmail: string;
  ownerPhotoUrl?: string;
  onUpdateOwnDetails: (updates: {
    fullName: string;
    bloodGroup: string;
    phone: string;
    address: string;
  }) => Promise<void>;
}

export const OfficialIdCardTab: React.FC<OfficialIdCardTabProps> = ({
  profile,
  contact,
  settings,
  userEmail,
  ownerPhotoUrl,
  onUpdateOwnDetails,
}) => {
  const [editing, setEditing] = useState(false);
  const [fullName, setFullName] = useState(profile.fullName);
  const [bloodGroup, setBloodGroup] = useState(profile.bloodGroup || 'O+');
  const [phone, setPhone] = useState(contact?.phone || '');
  const [address, setAddress] = useState(contact?.address || 'Gariya Balua, Purnea');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editing) {
      setFullName(profile.fullName);
      setBloodGroup(profile.bloodGroup || 'O+');
      setPhone(contact?.phone || '');
      setAddress(contact?.address || 'Gariya Balua, Purnea');
    }
  }, [editing, profile.fullName, profile.bloodGroup, contact?.phone, contact?.address]);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const canChangePassword = isPasswordProviderUser();

  const initials = profile.fullName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onUpdateOwnDetails({ fullName, bloodGroup, phone, address });
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordMsg(null);
    setPasswordError(null);
    if (newPassword.length < 6) {
      setPasswordError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }
    setChangingPassword(true);
    try {
      await changeOwnPortalPassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordMsg('Portal password updated successfully.');
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setChangingPassword(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Official Digital ID Card */}
      <div className="lg:col-span-6 flex justify-center">
        <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-sm">
          {/* Card Header Band */}
          <div className="bg-slate-950 text-white px-5 py-4 flex items-center gap-3">
            <img
              src={SCHOOL_LOGO_URL}
              alt="Navira English School Logo"
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-xl object-cover shrink-0 bg-slate-900"
            />
            <div className="min-w-0">
              <h2 className="text-sm font-bold tracking-wide truncate">
                NAVIRA ENGLISH SCHOOL
              </h2>
              <p className="text-[11px] text-amber-300 font-medium truncate">
                {settings.campusLocation} · {settings.motto}
              </p>
            </div>
          </div>

          {/* Photo & Identity */}
          <div className="p-6 text-center">
            <div className="mx-auto w-24 h-24 rounded-2xl border-2 border-teal-700 overflow-hidden bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
              {ownerPhotoUrl || profile.photoUrl ? (
                <img
                  src={ownerPhotoUrl || profile.photoUrl}
                  alt={profile.fullName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-2xl font-bold text-teal-800 dark:text-teal-300">
                  {initials}
                </span>
              )}
            </div>
            {!ownerPhotoUrl && !profile.photoUrl && (
              <p className="mt-1.5 text-[10px] text-slate-400 dark:text-slate-500">
                Official photo added by Owner
              </p>
            )}

            <h3 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">
              {profile.fullName}
            </h3>
            <p className="mt-0.5 text-sm font-semibold text-teal-700 dark:text-teal-400">
              {ROLE_LABELS[profile.role]}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {profile.designation}
            </p>

            {/* Structured ID Details */}
            <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 text-left space-y-2.5 text-xs">
              <div className="flex justify-between gap-3">
                <span className="text-slate-500 dark:text-slate-400">Employee ID</span>
                <span className="font-mono-nums font-semibold text-slate-900 dark:text-white">
                  {profile.empId}
                </span>
              </div>
              {profile.portalLoginId && (
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500 dark:text-slate-400">Portal Login ID</span>
                  <span className="font-mono-nums font-semibold text-teal-700 dark:text-teal-400">
                    {profile.portalLoginId}
                  </span>
                </div>
              )}
              {profile.rfidCard && (
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500 dark:text-slate-400">RFID Card</span>
                  <span className="font-mono-nums font-semibold text-slate-900 dark:text-white">
                    {profile.rfidCard}
                  </span>
                </div>
              )}
              <div className="flex justify-between gap-3">
                <span className="text-slate-500 dark:text-slate-400">Department</span>
                <span className="font-medium text-slate-900 dark:text-white">
                  {profile.department}
                </span>
              </div>
              {profile.subjectOrRoute && (
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500 dark:text-slate-400">
                    {profile.role === 'driver' ? 'Route' : 'Assignment'}
                  </span>
                  <span className="font-medium text-slate-900 dark:text-white text-right">
                    {profile.subjectOrRoute}
                  </span>
                </div>
              )}
              {profile.busNumber && (
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500 dark:text-slate-400">Vehicle No.</span>
                  <span className="font-mono-nums font-medium text-slate-900 dark:text-white">
                    {profile.busNumber}
                  </span>
                </div>
              )}
              <div className="flex justify-between gap-3">
                <span className="text-slate-500 dark:text-slate-400">Blood Group</span>
                <span className="font-semibold text-rose-600 dark:text-rose-400">
                  {profile.bloodGroup || 'N/A'}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-slate-500 dark:text-slate-400">Phone</span>
                <span className="font-mono-nums font-medium text-slate-900 dark:text-white">
                  {contact?.phone || 'Not set'}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-slate-500 dark:text-slate-400">Session</span>
                <span className="font-mono-nums font-medium text-slate-900 dark:text-white">
                  {settings.academicYear}
                </span>
              </div>
            </div>

            {/* Verification Barcode Strip */}
            <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                <ShieldCheck className="w-4 h-4" />
                <span>Verified Personnel</span>
              </div>
              <div className="flex items-end gap-0.5 h-6" aria-hidden="true">
                {[3, 1, 4, 2, 1, 3, 2, 4, 1, 2, 3, 1, 4, 2].map((w, idx) => (
                  <span
                    key={idx}
                    className="bg-slate-900 dark:bg-slate-200 inline-block h-full"
                    style={{ width: `${w}px` }}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Actions & Personal Contact Update */}
      <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5 no-print">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              ID Card Actions &amp; Details
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {userEmail}
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Print / Save PDF</span>
          </button>
        </div>

        {!editing ? (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 space-y-2 text-sm">
              <p className="text-xs text-slate-500 dark:text-slate-400">Registered Address</p>
              <p className="text-slate-800 dark:text-slate-200">
                {contact?.address || 'Gariya Balua, Purnea'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setEditing(true)}
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
            >
              <Edit3 className="w-4 h-4" />
              <span>Edit Personal Contact Info</span>
            </button>
          </div>
        ) : (
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Full Name
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Blood Group
                </label>
                <input
                  type="text"
                  maxLength={10}
                  value={bloodGroup}
                  onChange={(e) => setBloodGroup(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Phone Number
                </label>
                <input
                  type="tel"
                  maxLength={24}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Address
              </label>
              <input
                type="text"
                maxLength={200}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <div className="flex gap-3">
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Saving...' : 'Save Changes'}</span>
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Portal Login ID & Self-Service Password Update */}
        <div className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <KeyRound className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <span>Portal Login ID &amp; Password</span>
            </h4>
            {profile.portalLoginId && (
              <span className="text-xs font-mono-nums font-bold text-teal-700 dark:text-teal-400">
                ID: {profile.portalLoginId}
              </span>
            )}
          </div>

          {canChangePassword ? (
            <form onSubmit={handleChangePassword} className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Current password"
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password (6+ chars)"
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm new password"
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                />
              </div>

              {passwordMsg && (
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{passwordMsg}</span>
                </p>
              )}
              {passwordError && (
                <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                  {passwordError}
                </p>
              )}

              <button
                type="submit"
                disabled={changingPassword}
                className="min-h-[38px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 disabled:opacity-60 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{changingPassword ? 'Updating...' : 'Update My Password'}</span>
              </button>
            </form>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Signed in via Google ({userEmail}). You can also use your Portal Login ID (
              <strong className="font-mono-nums">{profile.portalLoginId || profile.empId}</strong>)
              once an ID &amp; Password is created by the Owner.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
