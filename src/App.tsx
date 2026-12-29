import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  Archive,
  BookOpen,
  Bus,
  CalendarDays,
  Camera,
  ClipboardCheck,
  Clock,
  CreditCard,
  Eye,
  FileSpreadsheet,
  Globe,
  Home,
  ImagePlus,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Monitor,
  Moon,
  Printer,
  Receipt,
  RefreshCw,
  Shield,
  Smartphone,
  Sun,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { auth, signInWithGoogle, signInWithPortalId, signOutUser } from './firebase';
import {
  AdmissionEnquiry,
  AttendanceRecord,
  AttendanceStatus,
  BOOTSTRAPPED_OWNER_EMAIL,
  FeeReceipt,
  InviteRecord,
  LeaveRequest,
  LeaveType,
  LoginDeviceLog,
  Notice,
  PortalTab,
  PublicSiteConfig,
  ROLE_SHORT_LABELS,
  RosterMember,
  SCHOOL_LOGO_URL,
  SchoolHoliday,
  SchoolSettings,
  SiteGalleryCategory,
  SiteGalleryPost,
  DEFAULT_PUBLIC_SITE_CONFIG,
  UserPrivateContact,
  UserProfile,
  UserRole,
  WorkLog,
  WorkLogStatus,
  WorkLogType,
} from './types';
import {
  addSiteGalleryPost,
  checkInviteForEmail,
  claimInviteOrSubmitRequest,
  createFeeReceipt,
  createFeeReceiptsBulk,
  createNotice,
  createWorkLog,
  DEFAULT_SCHOOL_SETTINGS,
  deleteAdmissionEnquiry,
  deleteAllFeeReceipts,
  deleteFeeReceipt,
  deleteInvite,
  deleteNotice,
  deleteSchoolHoliday,
  deleteSiteGalleryPost,
  deleteStaffPhoto,
  deleteWorkLog,
  ensureOwnerBootstrapped,
  loadAdmissionEnquiries,
  loadAllAttendance,
  loadAllContactsForOwner,
  loadAllInvites,
  loadAllLeaveRequests,
  loadAllStaffPhotos,
  loadAllUsers,
  loadAllWorkLogs,
  loadAttendanceByDateRange,
  loadFeeReceipts,
  loadLoginDeviceLogs,
  loadMyAttendance,
  loadMyLeaveRequests,
  loadMyWorkLogs,
  loadNotices,
  loadPrivateContact,
  loadPublicSiteConfig,
  loadRosterMembers,
  loadRosterMemberSchedule,
  loadSchoolHolidays,
  loadSchoolSettings,
  loadSiteGalleryPosts,
  loadUserProfile,
  manualMarkAttendanceByAdmin,
  permanentlyRemovePersonnel,
  provisionMemberIdAndPassword,
  punchInSelfie,
  punchOutSelfie,
  recordLoginDeviceLog,
  reviewLeaveRequest,
  rfidPunchForMember,
  saveFixedScheduleForMembers,
  saveDayRegisterSnapshot,
  saveInvite,
  savePublicSiteConfig,
  saveRosterMember,
  saveSchoolHolidaysRange,
  saveSchoolSettings,
  saveStaffPhoto,
  saveWeeklyOffDays,
  staffPhotoKey,
  submitLeaveRequest,
  syncDefaultRosterToCloud,
  updateAdmissionEnquiryStatus,
  updateFeeReceiptClass,
  updateFeeReceiptPayment,
  updateFeeReceiptsClassBulk,
  updateOwnContactAndProfile,
  updateSiteGalleryPost,
  updateUserProfileByAdmin,
  updateWorkLogStatus,
} from './services/schoolData';
import { DEFAULT_SCHOOL_ROSTER } from './data/schoolRoster';
import { exportAttendanceToCSV, getMonthKey, getTodayDateStr, isWeeklyOffDate } from './utils/dateAndTime';
import {
  buildEmployeeMonthlyReport,
  exportMonthlyReportToExcel,
  ReportEmployeeTarget,
} from './utils/reportExport';
import { LoginView } from './components/LoginView';
import { PublicSchoolWebsite } from './components/PublicSchoolWebsite';
import { OnboardingView } from './components/PendingApprovalView';
import { OverviewTab } from './components/OverviewTab';
import { SelfiePunchTab } from './components/SelfiePunchTab';
import { OfficialIdCardTab } from './components/OfficialIdCardTab';
import { TimesheetTab } from './components/TimesheetTab';
import { MonthlyReportTab } from './components/MonthlyReportTab';
import { WorkLogTab } from './components/WorkLogTab';
import { LeaveRequestsTab } from './components/LeaveRequestsTab';
import { PrincipalDeskTab } from './components/PrincipalDeskTab';
import { OwnerAccessTab, OwnerSection } from './components/OwnerAccessTab';
import {
  OwnerWebsiteManagerCard,
  WebsiteManagerTab,
} from './components/OwnerWebsiteManagerCard';
import {
  GateTabletKiosk,
  KIOSK_ROSTER_CACHE_KEY,
  loadQueuedKioskPunches,
  saveQueuedKioskPunches,
} from './components/GateTabletKiosk';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    return localStorage.getItem('nes_theme') === 'dark';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem('nes_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('nes_theme', 'light');
    }
  }, [darkMode]);

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [invite, setInvite] = useState<InviteRecord | null>(null);
  const [contact, setContact] = useState<UserPrivateContact | null>(null);
  const [settings, setSettings] = useState<SchoolSettings>(DEFAULT_SCHOOL_SETTINGS);
  const [profileLoading, setProfileLoading] = useState(false);

  const [myAttendance, setMyAttendance] = useState<AttendanceRecord[]>([]);
  const [myLeaves, setMyLeaves] = useState<LeaveRequest[]>([]);
  const [myWorkLogs, setMyWorkLogs] = useState<WorkLog[]>([]);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [holidays, setHolidays] = useState<SchoolHoliday[]>([]);

  // Principal & Owner datasets
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [allContacts, setAllContacts] = useState<Record<string, UserPrivateContact>>({});
  const [rosterMembers, setRosterMembers] = useState<RosterMember[]>(DEFAULT_SCHOOL_ROSTER);
  const [allAttendance, setAllAttendance] = useState<AttendanceRecord[]>([]);
  const [allLeaves, setAllLeaves] = useState<LeaveRequest[]>([]);
  const [allWorkLogs, setAllWorkLogs] = useState<WorkLog[]>([]);
  const [invites, setInvites] = useState<InviteRecord[]>([]);
  const [loginDeviceLogs, setLoginDeviceLogs] = useState<LoginDeviceLog[]>([]);
  const [staffPhotos, setStaffPhotos] = useState<Record<string, string>>({});
  const [admissionEnquiries, setAdmissionEnquiries] = useState<AdmissionEnquiry[]>([]);
  const [siteConfig, setSiteConfig] = useState<PublicSiteConfig>(DEFAULT_PUBLIC_SITE_CONFIG);
  const [galleryPosts, setGalleryPosts] = useState<SiteGalleryPost[]>([]);
  const [feeReceipts, setFeeReceipts] = useState<FeeReceipt[]>([]);

  useEffect(() => {
    let active = true;
    Promise.all([
      loadPublicSiteConfig().catch(() => DEFAULT_PUBLIC_SITE_CONFIG),
      loadSiteGalleryPosts(40).catch(() => [] as SiteGalleryPost[]),
    ]).then(([cfg, posts]) => {
      if (!active) return;
      setSiteConfig(cfg);
      setGalleryPosts(posts);
    });
    return () => {
      active = false;
    };
  }, []);

  const [activeTab, setActiveTab] = useState<PortalTab>('home');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [kioskOpen, setKioskOpen] = useState(false);
  const [showAdminLogin, setShowAdminLogin] = useState(false);
  const [showPublicWebsite, setShowPublicWebsite] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [previewRole, setPreviewRole] = useState<UserRole | null>(null);

  const effectiveRole: UserRole =
    profile?.role === 'owner' && previewRole ? previewRole : profile?.role || 'staff';

  const loadPortalData = useCallback(async (userProfile: UserProfile) => {
    setSyncing(true);
    try {
      const [
        loadedSettings,
        loadedContact,
        loadedAtt,
        loadedLeaves,
        loadedLogs,
        loadedNotices,
        loadedHolidays,
        rosterSchedule,
        loadedStaffPhotos,
        loadedSiteConfig,
        loadedGalleryPosts,
      ] = await Promise.all([
        loadSchoolSettings(),
        loadPrivateContact(userProfile.uid),
        loadMyAttendance(userProfile.uid),
        loadMyLeaveRequests(userProfile.uid),
        loadMyWorkLogs(userProfile.uid),
        loadNotices(),
        loadSchoolHolidays().catch(() => [] as SchoolHoliday[]),
        loadRosterMemberSchedule(userProfile.empId),
        loadAllStaffPhotos().catch(() => ({} as Record<string, string>)),
        loadPublicSiteConfig().catch(() => DEFAULT_PUBLIC_SITE_CONFIG),
        loadSiteGalleryPosts(40).catch(() => [] as SiteGalleryPost[]),
      ]);

      setSettings(loadedSettings);
      setContact(loadedContact);
      setMyAttendance(loadedAtt);
      setMyLeaves(loadedLeaves);
      setMyWorkLogs(loadedLogs);
      setNotices(loadedNotices);
      setHolidays(loadedHolidays);
      setStaffPhotos(loadedStaffPhotos);
      setSiteConfig(loadedSiteConfig);
      setGalleryPosts(loadedGalleryPosts);
      if (rosterSchedule) {
        setProfile((prev) =>
          prev
            ? {
                ...prev,
                fixedEntryTime: rosterSchedule.fixedEntryTime || '',
                fixedExitTime: rosterSchedule.fixedExitTime || '',
              }
            : prev,
        );
      }

      if (userProfile.role === 'owner' || userProfile.role === 'principal') {
        const [usersList, rosterList, attList, leavesList] = await Promise.all([
          loadAllUsers(),
          loadRosterMembers(loadedSettings.removedDefaultEmpNos || ''),
          loadAllAttendance(300),
          loadAllLeaveRequests(),
        ]);
        setAllUsers(usersList);
        setRosterMembers(rosterList);
        setAllAttendance(attList);
        setAllLeaves(leavesList);

        try {
          localStorage.setItem(KIOSK_ROSTER_CACHE_KEY, JSON.stringify(rosterList));
        } catch {
          // ignore cache error
        }

        // Auto-sync any RFID punches captured on the kiosk before sign-in
        const queued = loadQueuedKioskPunches();
        if (queued.length > 0) {
          const remaining = [];
          let syncedAny = false;
          for (const item of queued) {
            const matched = rosterList.find(
              (m) => m.empNo.trim().toUpperCase() === item.empNo.trim().toUpperCase(),
            );
            if (!matched) continue;
            try {
              await rfidPunchForMember(userProfile.uid, matched, loadedSettings, item.date);
              syncedAny = true;
            } catch {
              remaining.push(item);
            }
          }
          saveQueuedKioskPunches(remaining);
          if (syncedAny) {
            const refreshedAtt = await loadAllAttendance(300);
            setAllAttendance(refreshedAtt);
          }
        }

        if (userProfile.role === 'owner') {
          const [invList, logsList, contactsMap, deviceLogsList, enquiriesList, receiptsList] =
            await Promise.all([
              loadAllInvites(),
              loadAllWorkLogs(),
              loadAllContactsForOwner(usersList),
              loadLoginDeviceLogs(250),
              loadAdmissionEnquiries(100),
              loadFeeReceipts(1000),
            ]);
          setInvites(invList);
          setAllWorkLogs(logsList);
          setAllContacts(contactsMap);
          setLoginDeviceLogs(deviceLogsList);
          setAdmissionEnquiries(enquiriesList);
          setFeeReceipts(receiptsList);
        } else {
          setLoginDeviceLogs([]);
          setAdmissionEnquiries([]);
          setFeeReceipts([]);
        }
      }
    } finally {
      setSyncing(false);
    }
  }, []);

  const handleLoadAttendanceRange = useCallback(
    (startDate: string, endDate: string) => loadAttendanceByDateRange(startDate, endDate, 2000),
    [],
  );

  const hydrateUserSession = useCallback(
    async (user: User) => {
      setProfileLoading(true);
      try {
        const email = (user.email || '').trim().toLowerCase();
        let userProf = await loadUserProfile(user.uid);
        if (!userProf && email === BOOTSTRAPPED_OWNER_EMAIL && user.emailVerified) {
          userProf = await ensureOwnerBootstrapped(user);
        }
        if (!userProf && email) {
          const foundInvite = await checkInviteForEmail(email);
          setInvite(foundInvite);
        } else {
          setInvite(null);
        }
        setProfile(userProf);
        if (userProf && userProf.status === 'active') {
          const sessionKey = `nes_login_logged_${userProf.uid}`;
          let alreadyLogged = false;
          try {
            alreadyLogged = sessionStorage.getItem(sessionKey) === '1';
          } catch {
            alreadyLogged = false;
          }
          if (!alreadyLogged) {
            try {
              sessionStorage.setItem(sessionKey, '1');
            } catch {
              // ignore storage error
            }
            void recordLoginDeviceLog({
              uid: userProf.uid,
              empId: userProf.empId,
              staffName: userProf.fullName,
              role: userProf.role,
              eventType: 'portal_login',
              locationText: 'Web Portal Sign-In',
            });
          }
          await loadPortalData(userProf);
        }
      } finally {
        setProfileLoading(false);
      }
    },
    [loadPortalData],
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        await hydrateUserSession(user);
      } else {
        setProfile(null);
        setInvite(null);
        setPreviewRole(null);
      }
    });
    return unsubscribe;
  }, [hydrateUserSession]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Unable to sign in with Google.',
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handlePortalIdSignIn = async (idOrEmail: string, password: string) => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInWithPortalId(idOrEmail, password);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Invalid Employee Login ID or Password.',
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    setDrawerOpen(false);
    try {
      if (profile?.uid) {
        sessionStorage.removeItem(`nes_login_logged_${profile.uid}`);
      }
    } catch {
      // ignore storage errors
    }
    await signOutUser();
  };

  const handleOnboardingSubmit = async (form: {
    fullName: string;
    role: Exclude<UserRole, 'owner'>;
    department: string;
    designation: string;
    subjectOrRoute: string;
    busNumber: string;
    bloodGroup: string;
    phone: string;
    address: string;
  }) => {
    if (!firebaseUser) return;
    const created = await claimInviteOrSubmitRequest(firebaseUser, form, invite);
    setProfile(created);
    if (created.status === 'active') {
      await loadPortalData(created);
    }
  };

  const todayRecord = useMemo(() => {
    const today = getTodayDateStr();
    return myAttendance.find((r) => r.date === today) || null;
  }, [myAttendance]);

  const navItems = useMemo(() => {
    const workLogLabel =
      effectiveRole === 'driver'
        ? 'Bus Route & Trip Log'
        : effectiveRole === 'teacher'
          ? 'Class & Period Log'
          : 'Campus Duty Log';

    const items: { id: PortalTab; label: string; icon: typeof Home }[] = [
      { id: 'home', label: 'Attendance Overview', icon: LayoutDashboard },
      ...(effectiveRole !== 'owner'
        ? [
            { id: 'punch' as PortalTab, label: 'Selfie Attendance Punch', icon: Camera },
            { id: 'timesheet' as PortalTab, label: 'Daily Timesheet', icon: CalendarDays },
          ]
        : []),
      { id: 'idcard', label: 'My Official ID Card', icon: CreditCard },
      { id: 'report', label: 'Monthly Report', icon: FileSpreadsheet },
      ...(effectiveRole !== 'owner'
        ? [
            {
              id: 'worklog' as PortalTab,
              label: workLogLabel,
              icon:
                effectiveRole === 'driver'
                  ? Bus
                  : effectiveRole === 'teacher'
                    ? BookOpen
                    : ClipboardCheck,
            },
            { id: 'leaves' as PortalTab, label: 'Leave Requests', icon: CalendarDays },
          ]
        : []),
    ];

    if (effectiveRole === 'principal' || effectiveRole === 'owner') {
      items.push({ id: 'principal', label: 'Principal Desk', icon: UserCheck });
    }
    if (profile?.role === 'owner') {
      const newEnquiries = admissionEnquiries.filter((e) => e.status === 'new').length;
      items.push(
        { id: 'owner', label: 'Owner Access Control', icon: Shield },
        { id: 'owner_timings', label: 'Timings & Shift Rules', icon: Clock },
        { id: 'owner_credentials', label: 'ID, Password & Invites', icon: KeyRound },
        { id: 'owner_devices', label: 'Active & Recent Devices', icon: Monitor },
        { id: 'owner_archive', label: 'Attendance Archive', icon: Archive },
        { id: 'owner_holidays', label: 'Holidays & Weekly Offs', icon: CalendarDays },
        { id: 'owner_logs', label: 'Role Preview & Work Logs', icon: Eye },
        { id: 'site_fees', label: 'Fee Receipt & Invoice', icon: Receipt },
        { id: 'site_leaders', label: 'Directors & Principals', icon: Users },
        { id: 'site_gallery', label: 'Photos & Gallery', icon: ImagePlus },
        { id: 'site_school', label: 'School & Hero Details', icon: Globe },
        {
          id: 'site_enquiries',
          label: newEnquiries > 0 ? `Enquiries (${newEnquiries}) & Fees` : 'Enquiries & Fees',
          icon: MessageSquare,
        },
      );
    }
    return items;
  }, [effectiveRole, profile?.role, admissionEnquiries]);

  const canSelectAnyReportEmployee =
    effectiveRole === 'owner' || effectiveRole === 'principal';

  const reportEmployees = useMemo<ReportEmployeeTarget[]>(() => {
    if (!profile) return [];
    const isManagementOwner = (role?: UserRole, empId?: string) =>
      role === 'owner' || (empId || '').trim().toUpperCase() === 'NES-001';

    const selfTarget: ReportEmployeeTarget = {
      empId: profile.empId,
      fullName: profile.fullName,
      role: effectiveRole,
      department: profile.department,
      designation: profile.designation,
      fixedEntryTime: profile.fixedEntryTime,
      fixedExitTime: profile.fixedExitTime,
    };
    if (!canSelectAnyReportEmployee) {
      return isManagementOwner(selfTarget.role, selfTarget.empId) ? [] : [selfTarget];
    }

    const byEmp = new Map<string, ReportEmployeeTarget>();
    rosterMembers
      .filter((m) => m.status === 'active' && !isManagementOwner(m.role, m.empNo))
      .forEach((m) => {
        const key = m.empNo.trim().toUpperCase();
        byEmp.set(key, {
          empId: m.empNo,
          fullName: m.fullName,
          role: m.role,
          department: m.department,
          designation: m.designation,
          fixedEntryTime: m.fixedEntryTime,
          fixedExitTime: m.fixedExitTime,
        });
      });

    allUsers
      .filter((u) => u.status === 'active' && !isManagementOwner(u.role, u.empId))
      .forEach((u) => {
        const key = u.empId.trim().toUpperCase();
        const prev = byEmp.get(key);
        byEmp.set(key, {
          empId: u.empId,
          fullName: u.fullName || prev?.fullName || u.empId,
          role: u.role || prev?.role || 'staff',
          department: u.department || prev?.department || '',
          designation: u.designation || prev?.designation,
          fixedEntryTime: u.fixedEntryTime || prev?.fixedEntryTime,
          fixedExitTime: u.fixedExitTime || prev?.fixedExitTime,
        });
      });

    const selfKey = selfTarget.empId.trim().toUpperCase();
    if (!isManagementOwner(selfTarget.role, selfTarget.empId) && !byEmp.has(selfKey)) {
      byEmp.set(selfKey, selfTarget);
    }

    return Array.from(byEmp.values()).sort((a, b) =>
      a.empId.localeCompare(b.empId, undefined, { numeric: true }),
    );
  }, [profile, effectiveRole, canSelectAnyReportEmployee, rosterMembers, allUsers]);

  const handleNavigate = (tab: PortalTab) => {
    setActiveTab(tab);
    setDrawerOpen(false);
  };

  if (!authReady || (firebaseUser && profileLoading && !profile)) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <img
            src={SCHOOL_LOGO_URL}
            alt="Navira English School"
            referrerPolicy="no-referrer"
            className="w-16 h-16 rounded-2xl mx-auto object-cover"
          />
          <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
            Loading Navira English School Portal...
          </p>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <>
        {showAdminLogin ? (
          <LoginView
            onSignInGoogle={handleGoogleSignIn}
            onSignInWithId={handlePortalIdSignIn}
            onOpenKiosk={() => setKioskOpen(true)}
            onBackToWebsite={() => setShowAdminLogin(false)}
            loading={authLoading}
            errorMessage={authError}
            darkMode={darkMode}
            onToggleDark={() => setDarkMode((d) => !d)}
          />
        ) : (
          <PublicSchoolWebsite
            onOpenAdminLogin={() => setShowAdminLogin(true)}
            onOpenKiosk={() => setKioskOpen(true)}
            schoolName={settings.schoolName}
            campusLocation={settings.campusLocation}
            siteConfig={siteConfig}
            galleryPosts={galleryPosts}
          />
        )}
        {kioskOpen && (
          <GateTabletKiosk
            schoolName={settings.schoolName}
            campusLocation={settings.campusLocation}
            settings={settings}
            rosterMembers={rosterMembers}
            allUsers={allUsers}
            canPunchLive={false}
            onClose={() => setKioskOpen(false)}
          />
        )}
        <OfflineIndicator />
      </>
    );
  }

  if (showPublicWebsite && profile && profile.status === 'active') {
    return (
      <>
        <PublicSchoolWebsite
          onOpenAdminLogin={() => setShowPublicWebsite(false)}
          onOpenKiosk={() => {
            setShowPublicWebsite(false);
            setKioskOpen(true);
          }}
          schoolName={settings.schoolName}
          campusLocation={settings.campusLocation}
          siteConfig={siteConfig}
          galleryPosts={galleryPosts}
          isSignedIn
          onBackToPortal={() => setShowPublicWebsite(false)}
        />
        <OfflineIndicator />
      </>
    );
  }

  if (!profile || profile.status !== 'active') {
    return (
      <>
        <OnboardingView
          firebaseUser={firebaseUser}
          invite={invite}
          existingProfile={profile}
          onSubmitOnboarding={handleOnboardingSubmit}
          onRefreshStatus={() => hydrateUserSession(firebaseUser)}
          onSignOut={handleSignOut}
        />
        <OfflineIndicator />
      </>
    );
  }

  const initials = profile.fullName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const SidebarContent = (
    <div className="h-full flex flex-col bg-slate-950 text-white">
      {/* Drawer / Sidebar Header */}
      <div className="px-5 pt-5 pb-4 border-b border-slate-800/80">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={SCHOOL_LOGO_URL}
              alt="Navira English School"
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-xl object-cover shrink-0 bg-slate-900"
            />
            <div className="min-w-0">
              <p className="text-xs font-bold tracking-wide text-white truncate">
                NAVIRA ENGLISH
              </p>
              <p className="text-[11px] text-slate-400 truncate">School Portal</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="lg:hidden p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
            aria-label="Close navigation menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-4 flex items-center justify-between gap-2 text-xs">
          <span className="text-slate-400">Smart Attendance</span>
          <span className="font-semibold text-emerald-400 uppercase tracking-wider">
            {ROLE_SHORT_LABELS[effectiveRole]}
          </span>
        </div>
      </div>

      {/* Navigation Links */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <div>
          <p className="px-3 mb-2 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
            Quick Menu
          </p>
          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  className={`w-full min-h-[44px] flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors text-left cursor-pointer ${
                    active
                      ? 'bg-teal-700 text-white'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div>
          <p className="px-3 mb-2 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
            Downloads &amp; Sync
          </p>
          <div className="space-y-1">
            {effectiveRole !== 'owner' && (
              <button
                type="button"
                onClick={() => {
                  const currentReport = buildEmployeeMonthlyReport({
                    employee: {
                      empId: profile.empId,
                      fullName: profile.fullName,
                      role: effectiveRole,
                      department: profile.department,
                      designation: profile.designation,
                      fixedEntryTime: profile.fixedEntryTime,
                      fixedExitTime: profile.fixedExitTime,
                    },
                    monthKey: getMonthKey(),
                    records: myAttendance,
                    leaves: myLeaves,
                    holidays,
                    settings,
                  });
                  exportMonthlyReportToExcel({
                    schoolName: settings.schoolName,
                    report: currentReport,
                  });
                }}
                className="w-full min-h-[44px] flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors text-left cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 shrink-0" />
                <span className="truncate">Export Excel Timesheet</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                window.setTimeout(() => window.print(), 150);
              }}
              className="w-full min-h-[44px] flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors text-left cursor-pointer"
            >
              <Printer className="w-4 h-4 shrink-0" />
              <span className="truncate">Export PDF Report</span>
            </button>
            {(profile.role === 'owner' || profile.role === 'principal') && (
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  setKioskOpen(true);
                }}
                className="w-full min-h-[44px] flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-200 hover:bg-white/10 hover:text-white transition-colors text-left cursor-pointer"
              >
                <Smartphone className="w-4 h-4 shrink-0" />
                <span className="truncate">Open Gate Tablet Kiosk</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                setShowPublicWebsite(true);
              }}
              className="w-full min-h-[44px] flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors text-left cursor-pointer"
            >
              <Globe className="w-4 h-4 shrink-0" />
              <span className="truncate">View Public Website</span>
            </button>
            <PWAInstallButton variant="sidebar" />
            <button
              type="button"
              onClick={() => loadPortalData(profile)}
              disabled={syncing}
              className="w-full min-h-[44px] flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors text-left cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 shrink-0 ${syncing ? 'animate-spin' : ''}`} />
              <span className="truncate">{syncing ? 'Syncing Data...' : 'Sync Latest Data'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Profile Footer */}
      <div className="p-4 border-t border-slate-800/80">
        <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800 space-y-2.5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-800 overflow-hidden flex items-center justify-center shrink-0">
              {staffPhotos[staffPhotoKey(profile.empId)] || profile.photoUrl ? (
                <img
                  src={staffPhotos[staffPhotoKey(profile.empId)] || profile.photoUrl}
                  alt={profile.fullName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-sm font-bold text-white">{initials}</span>
              )}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white truncate">
                {profile.fullName}
              </p>
              <p className="text-xs text-slate-400 truncate">
                {ROLE_SHORT_LABELS[effectiveRole]}
              </p>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-800 text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-400">Emp ID:</span>
              <span className="font-mono-nums font-medium text-slate-200">
                {profile.empId}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Dept:</span>
              <span className="font-medium text-slate-200 truncate max-w-[130px]">
                {profile.department}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Fixed Sidebar */}
      <aside className="no-print hidden lg:block w-68 shrink-0 sticky top-0 h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile Slide-Out Drawer */}
      {drawerOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative w-76 max-w-[85vw] h-full z-10">{SidebarContent}</div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar (Compact 56px) */}
        <header className="no-print sticky top-0 z-30 h-14 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <img
              src={SCHOOL_LOGO_URL}
              alt="Navira English School"
              referrerPolicy="no-referrer"
              className="lg:hidden w-8 h-8 rounded-lg object-cover shrink-0"
            />
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                {settings.schoolName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {(profile.role === 'owner' || profile.role === 'principal') && (
              <button
                type="button"
                onClick={() => setKioskOpen(true)}
                className="hidden md:inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap transition-colors cursor-pointer"
              >
                <Smartphone className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                <span>Open Gate Tablet Kiosk</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Toggle theme"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <div className="hidden sm:flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800">
              <span className="text-xs font-semibold text-slate-900 dark:text-white">
                {profile.fullName.split(' ')[0]}
              </span>
              <span className="text-xs font-mono-nums text-teal-700 dark:text-teal-400">
                {profile.empId}
              </span>
            </div>

            <button
              type="button"
              onClick={handleSignOut}
              className="min-h-[40px] min-w-[40px] px-2.5 flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-medium transition-colors cursor-pointer"
              aria-label="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Owner Preview Mode Banner */}
        {profile.role === 'owner' && previewRole && (
          <div className="no-print bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-800 px-4 lg:px-8 py-2.5 flex items-center justify-between gap-3 text-xs">
            <span className="font-medium text-amber-900 dark:text-amber-200">
              Owner Preview Mode: Viewing portal as <strong>{ROLE_SHORT_LABELS[previewRole]}</strong>
            </span>
            <button
              type="button"
              onClick={() => {
                setPreviewRole(null);
                setActiveTab('owner');
              }}
              className="px-3 py-1 rounded-lg bg-amber-700 hover:bg-amber-800 text-white font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              Exit Preview
            </button>
          </div>
        )}

        {/* Active Page Viewport */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10">
          {activeTab === 'home' && (
            <OverviewTab
              profile={{ ...profile, role: effectiveRole }}
              settings={settings}
              myAttendance={myAttendance}
              myLeaves={myLeaves}
              myWorkLogs={myWorkLogs}
              notices={notices}
              onNavigate={handleNavigate}
              onExportCSV={() =>
                exportAttendanceToCSV(
                  myAttendance,
                  `Navira_${profile.empId}_Timesheet.csv`,
                )
              }
            />
          )}

          {activeTab === 'punch' && effectiveRole !== 'owner' && (
            <SelfiePunchTab
              profile={profile}
              settings={settings}
              todayRecord={todayRecord}
              onPunchIn={async (locationText, notes) => {
                const created = await punchInSelfie(profile, settings, locationText, notes);
                await loadPortalData(profile);
                return created;
              }}
              onPunchOut={async (record, notes) => {
                const updated = await punchOutSelfie(record, settings, notes, profile);
                await loadPortalData(profile);
                return updated;
              }}
            />
          )}

          {activeTab === 'punch' && effectiveRole === 'owner' && (
            <OverviewTab
              profile={{ ...profile, role: effectiveRole }}
              settings={settings}
              myAttendance={myAttendance}
              myLeaves={myLeaves}
              myWorkLogs={myWorkLogs}
              notices={notices}
              onNavigate={handleNavigate}
              onExportCSV={() =>
                exportAttendanceToCSV(
                  myAttendance,
                  `Navira_${profile.empId}_Timesheet.csv`,
                )
              }
            />
          )}

          {activeTab === 'idcard' && (
            <OfficialIdCardTab
              profile={{ ...profile, role: effectiveRole }}
              contact={contact}
              settings={settings}
              userEmail={firebaseUser.email || ''}
              ownerPhotoUrl={staffPhotos[staffPhotoKey(profile.empId)] || ''}
              onUpdateOwnDetails={async (updates) => {
                await updateOwnContactAndProfile(profile.uid, {
                  ...updates,
                  email: contact?.email || firebaseUser.email || '',
                });
                const refreshed = await loadUserProfile(profile.uid);
                if (refreshed) setProfile(refreshed);
                const refreshedContact = await loadPrivateContact(profile.uid);
                setContact(refreshedContact);
              }}
            />
          )}

          {activeTab === 'timesheet' && effectiveRole !== 'owner' && (
            <TimesheetTab
              records={myAttendance}
              leaves={myLeaves}
              holidays={holidays}
              weeklyOffDays={settings.weeklyOffDays}
              staffName={profile.fullName}
              empId={profile.empId}
              staffRole={effectiveRole}
              schoolName={settings.schoolName}
            />
          )}

          {activeTab === 'timesheet' && effectiveRole === 'owner' && (
            <OverviewTab
              profile={{ ...profile, role: effectiveRole }}
              settings={settings}
              myAttendance={myAttendance}
              myLeaves={myLeaves}
              myWorkLogs={myWorkLogs}
              notices={notices}
              onNavigate={handleNavigate}
              onExportCSV={() =>
                exportAttendanceToCSV(
                  myAttendance,
                  `Navira_${profile.empId}_Timesheet.csv`,
                )
              }
            />
          )}

          {activeTab === 'report' && (
            <MonthlyReportTab
              schoolName={settings.schoolName}
              settings={settings}
              employees={reportEmployees}
              canSelectAnyEmployee={canSelectAnyReportEmployee}
              defaultEmpId={profile.empId}
              initialRecords={canSelectAnyReportEmployee ? allAttendance : myAttendance}
              leaves={canSelectAnyReportEmployee ? allLeaves : myLeaves}
              holidays={holidays}
              onLoadAttendanceRange={
                canSelectAnyReportEmployee ? handleLoadAttendanceRange : undefined
              }
              onRefreshPersonal={() => loadPortalData(profile)}
            />
          )}

          {activeTab === 'worklog' && (
            <WorkLogTab
              profile={profile}
              effectiveRole={effectiveRole}
              logs={myWorkLogs}
              onCreateLog={async (form: {
                date: string;
                logType: WorkLogType;
                title: string;
                metricPrimary: string;
                details: string;
                status: WorkLogStatus;
              }) => {
                await createWorkLog(profile, form);
                await loadPortalData(profile);
              }}
              onUpdateStatus={async (logId, status) => {
                await updateWorkLogStatus(logId, status);
                await loadPortalData(profile);
              }}
              onDeleteLog={async (logId) => {
                await deleteWorkLog(logId);
                await loadPortalData(profile);
              }}
            />
          )}

          {activeTab === 'leaves' && (
            <LeaveRequestsTab
              leaves={myLeaves}
              onSubmitLeave={async (form: {
                leaveType: LeaveType;
                startDate: string;
                endDate: string;
                reason: string;
              }) => {
                await submitLeaveRequest(profile, form);
                await loadPortalData(profile);
              }}
            />
          )}

          {activeTab === 'principal' &&
            (effectiveRole === 'principal' || effectiveRole === 'owner') && (
              <PrincipalDeskTab
                currentUser={profile}
                settings={settings}
                allUsers={allUsers}
                rosterMembers={rosterMembers}
                allAttendance={allAttendance}
                allLeaves={allLeaves}
                notices={notices}
                staffPhotos={staffPhotos}
                onRfidPunch={async (member) => {
                  const res = await rfidPunchForMember(profile.uid, member, settings);
                  await loadPortalData(profile);
                  return res;
                }}
                onManualMark={async (
                  targetUser,
                  payload: {
                    date: string;
                    inTime: string;
                    outTime: string;
                    status: AttendanceStatus;
                    notes: string;
                    existingRecordId?: string;
                  },
                ) => {
                  await manualMarkAttendanceByAdmin(
                    profile.uid,
                    targetUser,
                    settings,
                    payload,
                  );
                  await loadPortalData(profile);
                }}
                onReviewLeave={async (leaveId, status, reviewNote) => {
                  await reviewLeaveRequest(leaveId, profile.uid, status, reviewNote);
                  await loadPortalData(profile);
                }}
                onCreateNotice={async (form) => {
                  await createNotice(profile, form);
                  await loadPortalData(profile);
                }}
                onDeleteNotice={async (noticeId) => {
                  await deleteNotice(noticeId);
                  await loadPortalData(profile);
                }}
                onSaveRosterMember={async (member) => {
                  await saveRosterMember(profile.uid, member);
                  await loadPortalData(profile);
                }}
                onSaveFixedSchedule={async (members, fixedEntryTime, fixedExitTime) => {
                  await saveFixedScheduleForMembers(
                    profile.uid,
                    members,
                    fixedEntryTime,
                    fixedExitTime,
                    allUsers,
                  );
                  await loadPortalData(profile);
                }}
                onLoadAttendanceRange={handleLoadAttendanceRange}
              />
            )}

          {(activeTab === 'owner' ||
            activeTab === 'owner_timings' ||
            activeTab === 'owner_credentials' ||
            activeTab === 'owner_devices' ||
            activeTab === 'owner_archive' ||
            activeTab === 'owner_holidays' ||
            activeTab === 'owner_logs') &&
            profile.role === 'owner' && (
            <OwnerAccessTab
              section={
                (
                  {
                    owner: 'register',
                    owner_timings: 'timings',
                    owner_credentials: 'credentials',
                    owner_devices: 'devices',
                    owner_archive: 'archive',
                    owner_holidays: 'holidays',
                    owner_logs: 'logs',
                  } as Record<string, OwnerSection>
                )[activeTab] || 'register'
              }
              currentUser={profile}
              settings={settings}
              allUsers={allUsers}
              allContacts={allContacts}
              rosterMembers={rosterMembers}
              allAttendance={allAttendance}
              allLeaves={allLeaves}
              invites={invites}
              allWorkLogs={allWorkLogs}
              loginDeviceLogs={loginDeviceLogs}
              admissionEnquiries={admissionEnquiries}
              onUpdateEnquiryStatus={async (id, status) => {
                await updateAdmissionEnquiryStatus(id, status);
                setAdmissionEnquiries((prev) =>
                  prev.map((q) => (q.id === id ? { ...q, status } : q)),
                );
              }}
              onDeleteEnquiry={async (id) => {
                await deleteAdmissionEnquiry(id);
                setAdmissionEnquiries((prev) => prev.filter((q) => q.id !== id));
              }}
              siteConfig={siteConfig}
              galleryPosts={galleryPosts}
              feeReceipts={feeReceipts}
              onSaveSiteConfig={async (nextConfig) => {
                await savePublicSiteConfig(profile.uid, nextConfig);
                setSiteConfig(nextConfig);
              }}
              onAddGalleryPost={async (post: {
                title: string;
                category: SiteGalleryCategory;
                caption: string;
                imageUrl: string;
              }) => {
                const created = await addSiteGalleryPost(profile.uid, post);
                setGalleryPosts((prev) => [created, ...prev]);
              }}
              onUpdateGalleryPost={async (postId, updates) => {
                await updateSiteGalleryPost(postId, updates);
                setGalleryPosts((prev) =>
                  prev.map((p) => (p.id === postId ? { ...p, ...updates } : p)),
                );
              }}
              onDeleteGalleryPost={async (postId: string) => {
                await deleteSiteGalleryPost(postId);
                setGalleryPosts((prev) => prev.filter((p) => p.id !== postId));
              }}
              onCreateFeeReceipt={async (input) => {
                const created = await createFeeReceipt(profile.uid, input);
                setFeeReceipts((prev) => [created, ...prev]);
                return created;
              }}
              onUpdateFeeReceiptPayment={async (receipt, newAmountPaid) => {
                const updated = await updateFeeReceiptPayment(receipt, newAmountPaid);
                setFeeReceipts((prev) =>
                  prev.map((r) => (r.id === updated.id ? updated : r)),
                );
              }}
              onDeleteFeeReceipt={async (receiptId) => {
                await deleteFeeReceipt(receiptId);
                setFeeReceipts((prev) => prev.filter((r) => r.id !== receiptId));
              }}
              onPreviewWebsite={() => setShowPublicWebsite(true)}
              staffPhotos={staffPhotos}
              onSaveStaffPhoto={async (empNo, dataUrl) => {
                await saveStaffPhoto(profile.uid, empNo, dataUrl);
                setStaffPhotos((prev) => ({ ...prev, [staffPhotoKey(empNo)]: dataUrl }));
              }}
              onDeleteStaffPhoto={async (empNo) => {
                await deleteStaffPhoto(empNo);
                setStaffPhotos((prev) => {
                  const next = { ...prev };
                  delete next[staffPhotoKey(empNo)];
                  return next;
                });
              }}
              previewRole={previewRole}
              onSetPreviewRole={setPreviewRole}
              onRfidPunch={async (member, overrideDate) => {
                const res = await rfidPunchForMember(
                  profile.uid,
                  member,
                  settings,
                  overrideDate,
                );
                await loadPortalData(profile);
                return res;
              }}
              onManualMark={async (
                targetUser,
                payload: {
                  date: string;
                  inTime: string;
                  outTime: string;
                  status: AttendanceStatus;
                  notes: string;
                  existingRecordId?: string;
                },
              ) => {
                await manualMarkAttendanceByAdmin(
                  profile.uid,
                  targetUser,
                  settings,
                  payload,
                );
                await loadPortalData(profile);
              }}
              onSaveFixedSchedule={async (members, fixedEntryTime, fixedExitTime) => {
                await saveFixedScheduleForMembers(
                  profile.uid,
                  members,
                  fixedEntryTime,
                  fixedExitTime,
                  allUsers,
                );
                await loadPortalData(profile);
              }}
              onProvisionCredentials={async (member, options) => {
                const slip = await provisionMemberIdAndPassword(
                  profile.uid,
                  member,
                  options,
                );
                await loadPortalData(profile);
                return slip;
              }}
              onSaveRosterMember={async (member) => {
                await saveRosterMember(profile.uid, member);
                await loadPortalData(profile);
              }}
              onSyncRoster={async () => {
                await syncDefaultRosterToCloud(profile.uid);
                await loadPortalData(profile);
              }}
              onSaveInvite={async (form) => {
                await saveInvite(profile.uid, form);
                await loadPortalData(profile);
              }}
              onDeleteInvite={async (emailId) => {
                await deleteInvite(emailId);
                await loadPortalData(profile);
              }}
              onUpdateUser={async (targetUid, updates) => {
                await updateUserProfileByAdmin(targetUid, updates);
                await loadPortalData(profile);
              }}
              onSaveSettings={async (newSettings) => {
                await saveSchoolSettings(profile.uid, newSettings);
                await loadPortalData(profile);
              }}
              onRemoveMemberPermanently={async (options) => {
                const summary = await permanentlyRemovePersonnel(profile.uid, options);
                await loadPortalData(profile);
                return summary;
              }}
              onLoadAttendanceRange={handleLoadAttendanceRange}
              onLoadAllAttendanceArchive={() => loadAllAttendance(2000)}
              onSaveDaySnapshot={async (dateStr, members) => {
                const isHoliday = holidays.some((h) => h.date === dateStr);
                const isWeeklyOff = isWeeklyOffDate(dateStr, settings.weeklyOffDays);
                if (isHoliday || isWeeklyOff) {
                  return { savedAbsent: 0, savedLeave: 0, alreadyRecorded: members.length };
                }
                const existingForDate = await loadAttendanceByDateRange(dateStr, dateStr, 500);
                const result = await saveDayRegisterSnapshot(
                  profile.uid,
                  dateStr,
                  members,
                  existingForDate,
                  allLeaves,
                );
                await loadPortalData(profile);
                return result;
              }}
              holidays={holidays}
              onAddHolidays={async (payload) => {
                const res = await saveSchoolHolidaysRange(profile.uid, payload);
                const updated = await loadSchoolHolidays();
                setHolidays(updated);
                return res;
              }}
              onDeleteHoliday={async (holidayId) => {
                await deleteSchoolHoliday(holidayId);
                setHolidays((prev) => prev.filter((h) => h.id !== holidayId));
              }}
              onSaveWeeklyOffDays={async (nextWeeklyOff) => {
                await saveWeeklyOffDays(profile.uid, nextWeeklyOff);
                setSettings((prev) => ({ ...prev, weeklyOffDays: nextWeeklyOff }));
              }}
            />
          )}

          {profile.role === 'owner' &&
            (activeTab === 'site_fees' ||
              activeTab === 'site_leaders' ||
              activeTab === 'site_gallery' ||
              activeTab === 'site_school' ||
              activeTab === 'site_enquiries') && (
              <OwnerWebsiteManagerCard
                standalone
                controlledTab={
                  activeTab === 'site_fees'
                    ? 'fees'
                    : activeTab === 'site_leaders'
                      ? 'leaders'
                      : activeTab === 'site_gallery'
                        ? 'gallery'
                        : activeTab === 'site_school'
                          ? 'school'
                          : 'enquiries'
                }
                onTabChange={(nextTab: WebsiteManagerTab) => {
                  const tabMap: Record<WebsiteManagerTab, PortalTab> = {
                    fees: 'site_fees',
                    leaders: 'site_leaders',
                    gallery: 'site_gallery',
                    school: 'site_school',
                    enquiries: 'site_enquiries',
                  };
                  setActiveTab(tabMap[nextTab]);
                }}
                siteConfig={siteConfig}
                galleryPosts={galleryPosts}
                feeReceipts={feeReceipts}
                admissionEnquiries={admissionEnquiries}
                onSaveSiteConfig={async (nextConfig) => {
                  await savePublicSiteConfig(profile.uid, nextConfig);
                  setSiteConfig(nextConfig);
                }}
                onAddGalleryPost={async (post) => {
                  const created = await addSiteGalleryPost(profile.uid, post);
                  setGalleryPosts((prev) => [created, ...prev]);
                }}
                onUpdateGalleryPost={async (postId, updates) => {
                  await updateSiteGalleryPost(postId, updates);
                  setGalleryPosts((prev) =>
                    prev.map((p) => (p.id === postId ? { ...p, ...updates } : p)),
                  );
                }}
                onDeleteGalleryPost={async (postId) => {
                  await deleteSiteGalleryPost(postId);
                  setGalleryPosts((prev) => prev.filter((p) => p.id !== postId));
                }}
                onCreateFeeReceipt={async (input) => {
                  const created = await createFeeReceipt(profile.uid, input);
                  setFeeReceipts((prev) => [created, ...prev]);
                  return created;
                }}
                onBulkCreateFeeReceipts={async (inputs, onProgress) => {
                  const createdList = await createFeeReceiptsBulk(
                    profile.uid,
                    inputs,
                    onProgress,
                  );
                  setFeeReceipts((prev) => [...createdList, ...prev]);
                  return createdList;
                }}
                onUpdateFeeReceiptPayment={async (receipt, newAmountPaid) => {
                  const updated = await updateFeeReceiptPayment(receipt, newAmountPaid);
                  setFeeReceipts((prev) =>
                    prev.map((r) => (r.id === updated.id ? updated : r)),
                  );
                }}
                onUpdateFeeReceiptClass={async (receipt, studentClass, section) => {
                  const updated = await updateFeeReceiptClass(receipt, studentClass, section);
                  setFeeReceipts((prev) =>
                    prev.map((r) => (r.id === updated.id ? updated : r)),
                  );
                }}
                onBulkUpdateFeeReceiptsClass={async (receipts, studentClass, section) => {
                  const updatedList = await updateFeeReceiptsClassBulk(
                    receipts,
                    studentClass,
                    section,
                  );
                  const byId = new Map(updatedList.map((u) => [u.id, u]));
                  setFeeReceipts((prev) => prev.map((r) => byId.get(r.id) || r));
                }}
                onDeleteFeeReceipt={async (receiptId) => {
                  await deleteFeeReceipt(receiptId);
                  setFeeReceipts((prev) => prev.filter((r) => r.id !== receiptId));
                }}
                onDeleteAllFeeReceipts={async (onProgress) => {
                  const deleted = await deleteAllFeeReceipts(onProgress);
                  setFeeReceipts([]);
                  return deleted;
                }}
                onUpdateEnquiryStatus={async (id, status) => {
                  await updateAdmissionEnquiryStatus(id, status);
                  setAdmissionEnquiries((prev) =>
                    prev.map((q) => (q.id === id ? { ...q, status } : q)),
                  );
                }}
                onDeleteEnquiry={async (id) => {
                  await deleteAdmissionEnquiry(id);
                  setAdmissionEnquiries((prev) => prev.filter((q) => q.id !== id));
                }}
                onPreviewWebsite={() => setShowPublicWebsite(true)}
              />
            )}
        </main>
      </div>

      {/* Mobile Fixed Bottom Tab Bar */}
      <nav className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-4 items-center px-2">
        <button
          type="button"
          onClick={() => handleNavigate('home')}
          className={`flex flex-col items-center justify-center min-h-[44px] ${
            activeTab === 'home'
              ? 'text-teal-700 dark:text-teal-400'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Home className="w-5 h-5" />
          <span className="text-[10px] font-medium mt-1">Home</span>
        </button>

        {effectiveRole === 'owner' ? (
          <button
            type="button"
            onClick={() => handleNavigate('owner')}
            className="flex items-center justify-center"
          >
            <span
              className={`px-3.5 py-2 rounded-xl flex flex-col items-center justify-center ${
                activeTab === 'owner'
                  ? 'bg-teal-800 text-white'
                  : 'bg-teal-700 text-white'
              }`}
            >
              <Shield className="w-4 h-4" />
              <span className="text-[10px] font-semibold mt-0.5 whitespace-nowrap">
                Owner Panel
              </span>
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => handleNavigate('punch')}
            className="flex items-center justify-center"
          >
            <span
              className={`px-3.5 py-2 rounded-xl flex flex-col items-center justify-center ${
                activeTab === 'punch'
                  ? 'bg-teal-800 text-white'
                  : 'bg-teal-700 text-white'
              }`}
            >
              <Camera className="w-4 h-4" />
              <span className="text-[10px] font-semibold mt-0.5 whitespace-nowrap">
                Selfie Punch
              </span>
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => handleNavigate('idcard')}
          className={`flex flex-col items-center justify-center min-h-[44px] ${
            activeTab === 'idcard'
              ? 'text-teal-700 dark:text-teal-400'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <CreditCard className="w-5 h-5" />
          <span className="text-[10px] font-medium mt-1">ID Card</span>
        </button>

        {effectiveRole === 'owner' ? (
          <button
            type="button"
            onClick={() => handleNavigate('report')}
            className={`flex flex-col items-center justify-center min-h-[44px] ${
              activeTab === 'report'
                ? 'text-teal-700 dark:text-teal-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <FileSpreadsheet className="w-5 h-5" />
            <span className="text-[10px] font-medium mt-1">Report</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => handleNavigate('timesheet')}
            className={`flex flex-col items-center justify-center min-h-[44px] ${
              activeTab === 'timesheet'
                ? 'text-teal-700 dark:text-teal-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <CalendarDays className="w-5 h-5" />
            <span className="text-[10px] font-medium mt-1">Timesheet</span>
          </button>
        )}
      </nav>

      {kioskOpen && (
        <GateTabletKiosk
          schoolName={settings.schoolName}
          campusLocation={settings.campusLocation}
          settings={settings}
          rosterMembers={rosterMembers}
          allUsers={allUsers}
          canPunchLive={profile.role === 'owner' || profile.role === 'principal'}
          onRfidPunch={async (member) => {
            const res = await rfidPunchForMember(
              profile.uid,
              member,
              settings,
              undefined,
              'Gate Terminal',
            );
            await loadPortalData(profile);
            return res;
          }}
          onClose={() => setKioskOpen(false)}
        />
      )}

      <OfflineIndicator />
    </div>
  );
}
