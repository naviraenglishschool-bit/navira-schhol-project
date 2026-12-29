import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bus,
  Eye,
  EyeOff,
  GraduationCap,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Smartphone,
  Sun,
  Users,
} from 'lucide-react';
import { SCHOOL_LOGO_URL } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface LoginViewProps {
  onSignInGoogle: () => Promise<void>;
  onSignInWithId: (idOrEmail: string, password: string) => Promise<void>;
  onOpenKiosk?: () => void;
  onBackToWebsite?: () => void;
  loading: boolean;
  errorMessage: string | null;
  darkMode: boolean;
  onToggleDark: () => void;
}

export const LoginView: React.FC<LoginViewProps> = ({
  onSignInGoogle,
  onSignInWithId,
  onOpenKiosk,
  onBackToWebsite,
  loading,
  errorMessage,
  darkMode,
  onToggleDark,
}) => {
  const [logoError, setLogoError] = useState(false);
  const [loginIdOrEmail, setLoginIdOrEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const handleIdLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginIdOrEmail.trim() || !password) return;
    await onSignInWithId(loginIdOrEmail, password);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="w-full max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          {onBackToWebsite && (
            <button
              type="button"
              onClick={onBackToWebsite}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Website</span>
            </button>
          )}
          <div className="text-lg font-bold tracking-tight whitespace-nowrap shrink-0">
            Navira English School
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <PWAInstallButton variant="header" />
          <button
            type="button"
            onClick={onToggleDark}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Toggle color theme"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-6 py-8 lg:py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        {/* Left Institutional Overview (Desktop Presence) */}
        <section className="lg:col-span-6 space-y-6 order-2 lg:order-1">
          <p className="text-xs font-medium tracking-wide text-teal-700 dark:text-teal-400">
            Gariya Balua, Purnea · Enter To Learn
          </p>
          <h1
            className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight"
            style={{ textWrap: 'balance' }}
          >
            Unified Staff, Teacher &amp; Campus Attendance Portal
          </h1>
          <p className="text-base text-slate-600 dark:text-slate-400 max-w-xl leading-relaxed">
            Built for Navira English School personnel to punch daily selfie and RFID attendance,
            carry official digital ID cards, track coming and going times, and manage school
            operations from one place.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center mb-3">
                <GraduationCap className="w-5 h-5" />
              </div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Teachers &amp; Staff
              </h2>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Selfie IN/OUT punch, monthly timesheets, leave requests, and daily class or duty logs.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 flex items-center justify-center mb-3">
                <Bus className="w-5 h-5" />
              </div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                School Bus Drivers
              </h2>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Morning pickup and afternoon drop trip logs, vehicle ID cards, and shift attendance.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-400 flex items-center justify-center mb-3">
                <Users className="w-5 h-5" />
              </div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Principal Desk
              </h2>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Smart RFID terminal punch, daily attendance register, leave approvals, and school notices.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-400 flex items-center justify-center mb-3">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Owner Access Control
              </h2>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Full Coming/Going/Not Coming overview, ID &amp; Password issuing, and master exports.
              </p>
            </div>
          </div>
        </section>

        {/* Right Sign-In Card */}
        <section className="lg:col-span-6 order-1 lg:order-2 flex justify-center">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 shadow-sm">
            <div className="flex flex-col items-center text-center">
              <div className="w-28 h-28 rounded-3xl bg-slate-950 p-2.5 flex items-center justify-center shadow-md overflow-hidden">
                {!logoError ? (
                  <img
                    src={SCHOOL_LOGO_URL}
                    alt="Navira English School Crest"
                    referrerPolicy="no-referrer"
                    onError={() => setLogoError(true)}
                    className="w-full h-full object-contain rounded-2xl"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-amber-300 font-bold text-2xl">
                    NES
                  </div>
                )}
              </div>

              <h2 className="mt-4 text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                NAVIRA ENGLISH SCHOOL
              </h2>
              <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                SMART RFID &amp; STAFF ATTENDANCE SYSTEM
              </p>
            </div>

            <div className="mt-6 space-y-4">
              {errorMessage && (
                <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                  {errorMessage}
                </div>
              )}

              {/* Employee ID / Email + Password Sign-In Form */}
              <form onSubmit={handleIdLogin} className="space-y-3.5">
                <div>
                  <label className="block text-[11px] font-bold tracking-wider text-slate-600 dark:text-slate-400 uppercase mb-1.5">
                    Login ID / Employee No. / Email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={loginIdOrEmail}
                      onChange={(e) => setLoginIdOrEmail(e.target.value)}
                      placeholder="e.g. NES-01, 01 or your email"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold tracking-wider text-slate-600 dark:text-slate-400 uppercase mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[46px] px-5 py-3 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <span>{loading ? 'Signing in...' : 'SIGN IN TO PORTAL'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
                <span className="shrink mx-3 text-[11px] font-medium text-slate-400 uppercase">
                  or
                </span>
                <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
              </div>

              <button
                type="button"
                onClick={onSignInGoogle}
                disabled={loading}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-60 text-slate-800 dark:text-slate-200 font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <span>Continue with Google (Owner &amp; Gmail)</span>
              </button>

              {onOpenKiosk && (
                <button
                  type="button"
                  onClick={onOpenKiosk}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Smartphone className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                  <span>Open Gate Tablet Kiosk</span>
                </button>
              )}

              <div className="pt-1 text-center space-y-1">
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Owner · Principal · Teachers · Staff · Drivers
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-500">
                  Encrypted Session · Official Navira English School Portal
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};
