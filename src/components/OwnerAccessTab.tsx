import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarDays,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  CloudUpload,
  Copy,
  Eye,
  EyeOff,
  ExternalLink,
  FileSpreadsheet,
  KeyRound,
  Link2,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  Monitor,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  Settings,
  Shield,
  Smartphone,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react';
import {
  AdmissionEnquiry,
  AttendanceRecord,
  AttendanceStatus,
  FeeReceipt,
  GeneratedCredentialSlip,
  HolidayCategory,
  InviteRecord,
  LeaveRequest,
  LoginDeviceLog,
  PublicSiteConfig,
  ROLE_LABELS,
  ROLE_SHORT_LABELS,
  RosterMember,
  SchoolHoliday,
  SchoolSettings,
  SiteGalleryCategory,
  SiteGalleryPost,
  UserPrivateContact,
  UserProfile,
  UserRole,
  WorkLog,
} from '../types';
import {
  FIREBASE_AUTH_PROVIDERS_URL,
  generateReadablePassword,
  getDefaultPortalLoginId,
} from '../firebase';
import {
  calculateLiveWorkingMinutes,
  calculateMissedEntryMetrics,
  calculatePunchInMetrics,
  calculatePunchOutMetrics,
  exportOwnerFullReportToCSV,
  formatDuration,
  formatPunchMethodLabel,
  formatTime12h,
  getCurrentHHMM,
  getEffectiveSchedule,
  getLateCutoffHHMM,
  getTodayDateStr,
  OwnerFullReportRow,
} from '../utils/dateAndTime';
import { OwnerAttendanceArchiveSection } from './OwnerAttendanceArchiveSection';
import { OwnerHolidaysSection } from './OwnerHolidaysSection';
import { CreateFeeReceiptInput, staffPhotoKey } from '../services/schoolData';
import { compressProfilePhoto } from '../utils/imageCompress';

interface OwnerAccessTabProps {
  currentUser: UserProfile;
  settings: SchoolSettings;
  allUsers: UserProfile[];
  allContacts: Record<string, UserPrivateContact>;
  rosterMembers: RosterMember[];
  allAttendance: AttendanceRecord[];
  allLeaves: LeaveRequest[];
  invites: InviteRecord[];
  allWorkLogs: WorkLog[];
  loginDeviceLogs?: LoginDeviceLog[];
  admissionEnquiries?: AdmissionEnquiry[];
  onUpdateEnquiryStatus?: (
    enquiryId: string,
    status: 'new' | 'contacted' | 'enrolled',
  ) => Promise<void>;
  onDeleteEnquiry?: (enquiryId: string) => Promise<void>;
  siteConfig?: PublicSiteConfig;
  galleryPosts?: SiteGalleryPost[];
  feeReceipts?: FeeReceipt[];
  onSaveSiteConfig?: (config: PublicSiteConfig) => Promise<void>;
  onAddGalleryPost?: (post: {
    title: string;
    category: SiteGalleryCategory;
    caption: string;
    imageUrl: string;
  }) => Promise<void>;
  onUpdateGalleryPost?: (
    postId: string,
    updates: {
      title: string;
      category: SiteGalleryCategory;
      caption: string;
      imageUrl: string;
    },
  ) => Promise<void>;
  onDeleteGalleryPost?: (postId: string) => Promise<void>;
  onCreateFeeReceipt?: (input: CreateFeeReceiptInput) => Promise<FeeReceipt>;
  onUpdateFeeReceiptPayment?: (receipt: FeeReceipt, newAmountPaid: number) => Promise<void>;
  onDeleteFeeReceipt?: (receiptId: string) => Promise<void>;
  onPreviewWebsite?: () => void;
  staffPhotos?: Record<string, string>;
  onSaveStaffPhoto?: (empNo: string, dataUrl: string) => Promise<void>;
  onDeleteStaffPhoto?: (empNo: string) => Promise<void>;
  previewRole: UserRole | null;
  onSetPreviewRole: (role: UserRole | null) => void;
  onRfidPunch: (
    member: RosterMember,
    overrideDate?: string,
  ) => Promise<{ action: 'in' | 'out'; time: string; memberName: string }>;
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
  onSaveFixedSchedule: (
    members: RosterMember[],
    fixedEntryTime: string,
    fixedExitTime: string,
  ) => Promise<void>;
  onProvisionCredentials: (
    member: RosterMember,
    options: {
      portalLoginId: string;
      password: string;
      previousPassword?: string;
      phone?: string;
      linkedEmail?: string;
      designation?: string;
      subjectOrRoute?: string;
      busNumber?: string;
    },
  ) => Promise<GeneratedCredentialSlip>;
  onSaveRosterMember: (member: {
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
    status: 'active' | 'inactive';
  }) => Promise<void>;
  onSyncRoster: () => Promise<void>;
  onSaveInvite: (form: {
    email: string;
    empId: string;
    rfidCard?: string;
    fullName: string;
    role: UserRole;
    department: string;
    designation: string;
    subjectOrRoute: string;
    busNumber: string;
  }) => Promise<void>;
  onDeleteInvite: (emailId: string) => Promise<void>;
  onUpdateUser: (
    targetUid: string,
    updates: {
      empId: string;
      portalLoginId?: string;
      rfidCard?: string;
      fullName: string;
      role: UserRole;
      department: string;
      designation: string;
      subjectOrRoute: string;
      busNumber: string;
      bloodGroup: string;
      status: 'active' | 'pending' | 'suspended';
      photoUrl: string;
    },
  ) => Promise<void>;
  onSaveSettings: (
    settings: Omit<SchoolSettings, 'updatedBy' | 'updatedAt'>,
  ) => Promise<void>;
  onRemoveMemberPermanently: (options: {
    rosterId?: string;
    empNo: string;
    authUids?: string[];
    linkedEmails?: string[];
    deleteHistory?: boolean;
  }) => Promise<{
    deletedRosterDocs: number;
    deletedUserDocs: number;
    deletedInvites: number;
    deletedHistoryDocs: number;
  }>;
  onLoadAttendanceRange: (startDate: string, endDate: string) => Promise<AttendanceRecord[]>;
  onLoadAllAttendanceArchive: () => Promise<AttendanceRecord[]>;
  onSaveDaySnapshot: (
    dateStr: string,
    members: Array<{
      uid: string;
      empId: string;
      fullName: string;
      role: UserRole;
      department: string;
    }>,
  ) => Promise<{ savedAbsent: number; savedLeave: number; alreadyRecorded: number }>;
  holidays: SchoolHoliday[];
  onAddHolidays: (payload: {
    startDate: string;
    endDate: string;
    name: string;
    category: HolidayCategory;
    description: string;
  }) => Promise<{ savedCount: number; dates: string[] }>;
  onDeleteHoliday: (holidayId: string) => Promise<void>;
  onSaveWeeklyOffDays: (nextWeeklyOff: string) => Promise<void>;
  section?: OwnerSection;
}

export type OwnerSection =
  | 'all'
  | 'register'
  | 'timings'
  | 'credentials'
  | 'devices'
  | 'archive'
  | 'holidays'
  | 'logs';

type AttendanceFilter = 'all' | 'came' | 'going' | 'late' | 'not_coming';

export const OwnerAccessTab: React.FC<OwnerAccessTabProps> = ({
  currentUser,
  settings,
  allUsers,
  allContacts,
  rosterMembers,
  allAttendance,
  allLeaves,
  invites,
  allWorkLogs,
  loginDeviceLogs = [],
  admissionEnquiries = [],
  onUpdateEnquiryStatus,
  onDeleteEnquiry,
  siteConfig,
  galleryPosts = [],
  feeReceipts = [],
  onSaveSiteConfig,
  onAddGalleryPost,
  onUpdateGalleryPost,
  onDeleteGalleryPost,
  onCreateFeeReceipt,
  onUpdateFeeReceiptPayment,
  onDeleteFeeReceipt,
  onPreviewWebsite,
  staffPhotos = {},
  onSaveStaffPhoto,
  onDeleteStaffPhoto,
  previewRole,
  onSetPreviewRole,
  onRfidPunch,
  onManualMark,
  onSaveFixedSchedule,
  onProvisionCredentials,
  onSaveRosterMember,
  onSyncRoster,
  onSaveInvite,
  onDeleteInvite,
  onUpdateUser,
  onSaveSettings,
  onRemoveMemberPermanently,
  onLoadAttendanceRange,
  onLoadAllAttendanceArchive,
  onSaveDaySnapshot,
  holidays,
  onAddHolidays,
  onDeleteHoliday,
  onSaveWeeklyOffDays,
  section = 'all',
}) => {
  // Master Daily Attendance + Full Personnel Controls
  const [selectedDate, setSelectedDate] = useState(getTodayDateStr());
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [attendanceFilter, setAttendanceFilter] = useState<AttendanceFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [deviceRoleFilter, setDeviceRoleFilter] = useState<'all' | UserRole>('all');
  const [deviceSearch, setDeviceSearch] = useState('');
  const [photoTarget, setPhotoTarget] = useState<RosterMember | null>(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [nowHHMM, setNowHHMM] = useState(() => getCurrentHHMM());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowHHMM(getCurrentHHMM());
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  // Roster sync & action messages
  const [syncingRoster, setSyncingRoster] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [emailProviderDisabledWarning, setEmailProviderDisabledWarning] = useState(false);

  // Issued credential slips (session-only in memory so plaintext passwords are never saved in Firestore)
  const [issuedSlips, setIssuedSlips] = useState<Record<string, GeneratedCredentialSlip>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [bulkProvisioning, setBulkProvisioning] = useState(false);

  // Edit / Make ID & Password Modal state
  const [editingMember, setEditingMember] = useState<RosterMember | null>(null);
  const [editLoginId, setEditLoginId] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [editShowPassword, setEditShowPassword] = useState(true);
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('teacher');
  const [editDept, setEditDept] = useState('');
  const [editDesig, setEditDesig] = useState('');
  const [editSubjectOrRoute, setEditSubjectOrRoute] = useState('');
  const [editBus, setEditBus] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editRfid, setEditRfid] = useState('');
  const [savingCredentials, setSavingCredentials] = useState(false);

  // Quick ID & Password Setup card state
  const [setupMemberId, setSetupMemberId] = useState('');
  const [setupLoginId, setSetupLoginId] = useState('');
  const [setupPassword, setSetupPassword] = useState(() => generateReadablePassword());
  const [setupShowPassword, setSetupShowPassword] = useState(true);
  const [savingQuickSetup, setSavingQuickSetup] = useState(false);

  // Inline email link state
  const [linkEmailInputs, setLinkEmailInputs] = useState<Record<string, string>>({});

  // Add Roster Member form
  const [rEmpNo, setREmpNo] = useState(
    String(rosterMembers.length + 1).padStart(2, '0'),
  );
  const [rName, setRName] = useState('');
  const [rRole, setRRole] = useState<UserRole>('teacher');
  const [rDept, setRDept] = useState('');
  const [rRfid, setRRfid] = useState('');
  const [rPhone, setRPhone] = useState('');
  const [rEmail, setREmail] = useState('');
  const [savingRoster, setSavingRoster] = useState(false);

  // Invite form
  const [invEmail, setInvEmail] = useState('');
  const [invEmpId, setInvEmpId] = useState(
    String(rosterMembers.length + 1).padStart(2, '0'),
  );
  const [invRfid, setInvRfid] = useState('');
  const [invName, setInvName] = useState('');
  const [invRole, setInvRole] = useState<UserRole>('teacher');
  const [invDept, setInvDept] = useState('Academics');
  const [invDesig, setInvDesig] = useState('Assistant Teacher');
  const [invRouteOrSubj, setInvRouteOrSubj] = useState('');
  const [invBus, setInvBus] = useState('');
  const [savingInvite, setSavingInvite] = useState(false);

  // School & Role unified 2-in-1 fixed timing form
  const [schoolName, setSchoolName] = useState(settings.schoolName);
  const [campusLocation, setCampusLocation] = useState(settings.campusLocation);
  const [motto, setMotto] = useState(settings.motto);
  const [scheduleTarget, setScheduleTarget] = useState<
    'all' | 'teacher' | 'staff' | 'driver' | 'principal'
  >('all');
  const [shiftStartTime, setShiftStartTime] = useState(settings.shiftStartTime);
  const [shiftEndTime, setShiftEndTime] = useState(settings.shiftEndTime);
  const [graceMinutes, setGraceMinutes] = useState(settings.graceMinutes);
  const [defaultShiftStart, setDefaultShiftStart] = useState(settings.shiftStartTime);
  const [defaultShiftEnd, setDefaultShiftEnd] = useState(settings.shiftEndTime);
  const [defaultGrace, setDefaultGrace] = useState(settings.graceMinutes);
  const [academicYear, setAcademicYear] = useState(settings.academicYear);
  const [whatsappGroupUrl, setWhatsappGroupUrl] = useState(settings.whatsappGroupUrl || '');
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSavedMsg, setSettingsSavedMsg] = useState(false);
  const [timingError, setTimingError] = useState<string | null>(null);
  const [timingSuccessMsg, setTimingSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setSchoolName(settings.schoolName);
    setCampusLocation(settings.campusLocation);
    setMotto(settings.motto);
    setAcademicYear(settings.academicYear);
    setWhatsappGroupUrl(settings.whatsappGroupUrl || '');
    setDefaultShiftStart(settings.shiftStartTime);
    setDefaultShiftEnd(settings.shiftEndTime);
    setDefaultGrace(settings.graceMinutes);
    if (scheduleTarget === 'all') {
      setShiftStartTime(settings.shiftStartTime);
      setShiftEndTime(settings.shiftEndTime);
      setGraceMinutes(settings.graceMinutes);
    }
  }, [
    settings.schoolName,
    settings.campusLocation,
    settings.motto,
    settings.shiftStartTime,
    settings.shiftEndTime,
    settings.graceMinutes,
    settings.academicYear,
    settings.whatsappGroupUrl,
    scheduleTarget,
  ]);

  // Per-employee Entry Time & Out Time / Fixed Schedule modal state
  const [timeModalTarget, setTimeModalTarget] = useState<{
    member: RosterMember;
    effectiveAuthUid: string;
    existingRecordId?: string;
    fixedEntryTime: string;
    fixedExitTime: string;
  } | null>(null);
  const [timeModalMode, setTimeModalMode] = useState<'attendance' | 'schedule'>('attendance');
  const [timeDate, setTimeDate] = useState(getTodayDateStr());
  const [timeIn, setTimeIn] = useState(settings.shiftStartTime);
  const [timeOut, setTimeOut] = useState(settings.shiftEndTime);
  const [timeStatus, setTimeStatus] = useState<AttendanceStatus>('present');
  const [timeNotes, setTimeNotes] = useState('');
  const [memberFixedEntry, setMemberFixedEntry] = useState('');
  const [memberFixedExit, setMemberFixedExit] = useState('');
  const [savingTime, setSavingTime] = useState(false);
  const [timeModalError, setTimeModalError] = useState<string | null>(null);

  // Permanent Removal confirmation modal state
  const [removeTarget, setRemoveTarget] = useState<{
    rosterId?: string;
    empNo: string;
    fullName: string;
    role: UserRole;
    department: string;
    authUids: string[];
    linkedEmails: string[];
  } | null>(null);
  const [removeIncludeHistory, setRemoveIncludeHistory] = useState(true);
  const [removingMember, setRemovingMember] = useState(false);
  const [removeModalError, setRemoveModalError] = useState<string | null>(null);

  const pendingUsers = useMemo(
    () => allUsers.filter((u) => u.status === 'pending'),
    [allUsers],
  );

  // Map active UserProfiles by uid & empId for enrichment
  const userByUid = useMemo(() => {
    const map = new Map<string, UserProfile>();
    allUsers.forEach((u) => map.set(u.uid, u));
    return map;
  }, [allUsers]);

  const userByEmpId = useMemo(() => {
    const map = new Map<string, UserProfile>();
    allUsers.forEach((u) => {
      if (u.empId) map.set(u.empId.toUpperCase(), u);
    });
    return map;
  }, [allUsers]);

  // Unified Personnel List combining active Roster Members and non-owner signed-in users (Management/NES-001 excluded from attendance)
  const combinedPersonnel = useMemo(() => {
    const isOwnerMgmt = (role?: UserRole, empId?: string) =>
      role === 'owner' || (empId || '').trim().toUpperCase() === 'NES-001';
    const list: RosterMember[] = rosterMembers.filter(
      (m) => !isOwnerMgmt(m.role, m.empNo),
    );
    const seenEmpIds = new Set(list.map((m) => m.empNo.toUpperCase()));
    allUsers.forEach((u) => {
      if (
        u.status === 'active' &&
        !isOwnerMgmt(u.role, u.empId) &&
        !seenEmpIds.has(u.empId.toUpperCase())
      ) {
        const contact = allContacts[u.uid];
        list.push({
          id: u.uid,
          empNo: u.empId,
          portalLoginId: u.portalLoginId || getDefaultPortalLoginId(u.empId),
          authUid: u.uid,
          fullName: u.fullName,
          role: u.role,
          department: u.department,
          designation: u.designation,
          subjectOrRoute: u.subjectOrRoute,
          busNumber: u.busNumber,
          phone: contact?.phone || '',
          rfidCard: u.rfidCard || '',
          linkedEmail: contact?.email || '',
          status: 'active',
          updatedBy: 'system',
        });
      }
    });
    return list;
  }, [rosterMembers, allUsers, allContacts]);

  // Attendance map for selectedDate keyed by empId and uid
  const dateAttendanceByKey = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    allAttendance.forEach((r) => {
      if (r.date === selectedDate) {
        map.set(r.empId.toUpperCase(), r);
        map.set(r.uid, r);
      }
    });
    return map;
  }, [allAttendance, selectedDate]);

  // Approved leaves covering selectedDate keyed by empId and uid
  const approvedLeaveByKey = useMemo(() => {
    const map = new Map<string, LeaveRequest>();
    allLeaves.forEach((l) => {
      if (
        l.status === 'approved' &&
        l.startDate <= selectedDate &&
        l.endDate >= selectedDate
      ) {
        map.set(l.empId.toUpperCase(), l);
        map.set(l.uid, l);
      }
    });
    return map;
  }, [allLeaves, selectedDate]);

  const todayStr = getTodayDateStr();
  const isViewingToday = selectedDate === todayStr;
  const missedEntryCheck = useMemo(
    () => calculateMissedEntryMetrics(settings, nowHHMM),
    [settings, nowHHMM],
  );

  // Enriched rows for every Teacher, Staff, Principal, Driver, Owner
  const enrichedRows = useMemo(() => {
    return combinedPersonnel.map((member) => {
      const linkedProfile =
        (member.authUid && userByUid.get(member.authUid)) ||
        userByEmpId.get(member.empNo.toUpperCase()) ||
        null;
      const contact = linkedProfile ? allContacts[linkedProfile.uid] : undefined;
      const rec =
        dateAttendanceByKey.get(member.empNo.toUpperCase()) ||
        dateAttendanceByKey.get(member.id) ||
        (member.authUid ? dateAttendanceByKey.get(member.authUid) : undefined) ||
        (linkedProfile ? dateAttendanceByKey.get(linkedProfile.uid) : undefined) ||
        null;
      const approvedLeave =
        approvedLeaveByKey.get(member.empNo.toUpperCase()) ||
        approvedLeaveByKey.get(member.id) ||
        (member.authUid ? approvedLeaveByKey.get(member.authUid) : undefined) ||
        null;

      const fixedEntryTime = member.fixedEntryTime || linkedProfile?.fixedEntryTime || '';
      const fixedExitTime = member.fixedExitTime || linkedProfile?.fixedExitTime || '';
      const effectiveSchedule = getEffectiveSchedule(settings, {
        fixedEntryTime,
        fixedExitTime,
      });
      const memberMissedCheck = calculateMissedEntryMetrics(effectiveSchedule, nowHHMM);

      const came = !!(rec && rec.inTime && rec.status !== 'absent' && rec.status !== 'leave');
      const going = !!(rec && rec.outTime);
      const isMarkedAbsent = rec?.status === 'absent';
      const isOnLeave = rec?.status === 'leave' || (!came && !!approvedLeave);
      const notComing = !came;

      // Auto-late rule: if today is past that member's fixed entry cutoff and they still haven't entered
      const isLateNoEntry =
        !came &&
        !isMarkedAbsent &&
        !isOnLeave &&
        isViewingToday &&
        memberMissedCheck.isPastEntryCutoff;
      const missedEntryLateMinutes = isLateNoEntry ? memberMissedCheck.lateByMinutes : 0;
      const isLateArrival = came && (rec?.status === 'late' || (rec?.lateByMinutes || 0) > 0);
      const isLateOverall = isLateArrival || isLateNoEntry;
      const liveWorkingMinutes =
        came && !going && isViewingToday && rec?.inTime
          ? calculateLiveWorkingMinutes(rec.inTime, nowHHMM)
          : 0;

      const portalLoginId =
        member.portalLoginId ||
        linkedProfile?.portalLoginId ||
        getDefaultPortalLoginId(member.empNo);
      const phone = member.phone || contact?.phone || '';
      const email = member.linkedEmail || contact?.email || '';
      const designation = member.designation || linkedProfile?.designation || ROLE_LABELS[member.role];
      const subjectOrRoute =
        member.subjectOrRoute || linkedProfile?.subjectOrRoute || member.department;
      const busNumber = member.busNumber || linkedProfile?.busNumber || '';
      const effectiveAuthUid = member.authUid || linkedProfile?.uid || '';

      return {
        member,
        linkedProfile,
        rec,
        approvedLeave,
        fixedEntryTime,
        fixedExitTime,
        effectiveSchedule,
        came,
        going,
        isMarkedAbsent,
        isOnLeave,
        notComing,
        isLateNoEntry,
        missedEntryLateMinutes,
        isLateArrival,
        isLateOverall,
        liveWorkingMinutes,
        portalLoginId,
        phone,
        email,
        designation,
        subjectOrRoute,
        busNumber,
        effectiveAuthUid,
      };
    });
  }, [
    combinedPersonnel,
    userByUid,
    userByEmpId,
    allContacts,
    dateAttendanceByKey,
    approvedLeaveByKey,
    isViewingToday,
    settings,
    nowHHMM,
  ]);

  // Daily Summary Counters across ALL personnel
  const dailySummary = useMemo(() => {
    const total = enrichedRows.length;
    const cameRows = enrichedRows.filter((r) => r.came);
    const lateArrivalCount = cameRows.filter((r) => r.isLateArrival).length;
    const lateNoEntryRows = enrichedRows.filter((r) => r.isLateNoEntry);
    const lateNoEntryCount = lateNoEntryRows.length;
    const totalLateCount = lateArrivalCount + lateNoEntryCount;
    const goingCount = enrichedRows.filter((r) => r.going).length;
    const stillOnCampus = enrichedRows.filter((r) => r.came && !r.going).length;
    const notComingRows = enrichedRows.filter((r) => r.notComing);
    const absentMarkedCount = notComingRows.filter((r) => r.isMarkedAbsent).length;
    const onLeaveCount = notComingRows.filter((r) => r.isOnLeave).length;

    return {
      total,
      cameCount: cameRows.length,
      onTimeCount: cameRows.length - lateArrivalCount,
      lateCount: lateArrivalCount,
      lateNoEntryCount,
      totalLateCount,
      lateNoEntryRows,
      goingCount,
      stillOnCampus,
      notComingCount: notComingRows.length,
      absentMarkedCount,
      onLeaveCount,
      notComingRows,
    };
  }, [enrichedRows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedRows.filter((row) => {
      if (roleFilter !== 'all' && row.member.role !== roleFilter) return false;
      if (attendanceFilter === 'came' && !row.came) return false;
      if (attendanceFilter === 'going' && !row.going) return false;
      if (attendanceFilter === 'late' && !row.isLateOverall) return false;
      if (attendanceFilter === 'not_coming' && !row.notComing) return false;
      if (!q) return true;
      return (
        row.member.fullName.toLowerCase().includes(q) ||
        row.member.empNo.toLowerCase().includes(q) ||
        row.portalLoginId.toLowerCase().includes(q) ||
        row.member.department.toLowerCase().includes(q) ||
        row.member.rfidCard.toLowerCase().includes(q) ||
        row.email.toLowerCase().includes(q) ||
        row.phone.toLowerCase().includes(q)
      );
    });
  }, [enrichedRows, roleFilter, attendanceFilter, searchQuery]);

  const handleOpenCredentialModal = (row: (typeof enrichedRows)[number]) => {
    setActionError(null);
    setEmailProviderDisabledWarning(false);
    setEditingMember(row.member);
    setEditLoginId(row.portalLoginId);
    setEditPassword(issuedSlips[row.member.id]?.password || generateReadablePassword());
    setEditShowPassword(true);
    setEditName(row.member.fullName);
    setEditRole(row.member.role);
    setEditDept(row.member.department);
    setEditDesig(row.designation);
    setEditSubjectOrRoute(row.subjectOrRoute);
    setEditBus(row.busNumber);
    setEditPhone(row.phone);
    setEditEmail(row.email);
    setEditRfid(row.member.rfidCard);
  };

  const handleSaveFullProfileOnly = async () => {
    if (!editingMember) return;
    setSavingCredentials(true);
    setActionError(null);
    try {
      const linkedUser =
        (editingMember.authUid ? userByUid.get(editingMember.authUid) : undefined) ||
        userByEmpId.get(editingMember.empNo.toUpperCase());
      await onSaveRosterMember({
        ...editingMember,
        authUid: editingMember.authUid || linkedUser?.uid || '',
        portalLoginId: editLoginId.toUpperCase(),
        fullName: editName,
        role: editRole,
        department: editDept,
        designation: editDesig,
        subjectOrRoute: editSubjectOrRoute,
        busNumber: editBus,
        phone: editPhone,
        linkedEmail: editEmail,
        rfidCard: editRfid,
      });
      if (linkedUser) {
        await onUpdateUser(linkedUser.uid, {
          ...linkedUser,
          portalLoginId: editLoginId.toUpperCase(),
          rfidCard: editRfid,
          fullName: editName.toUpperCase(),
          role: editRole,
          department: editDept.toUpperCase(),
          designation: editDesig,
          subjectOrRoute: editSubjectOrRoute,
          busNumber: editBus,
        });
      }
      setActionMsg(`Updated full details for ${editName.toUpperCase()} (Emp #${editingMember.empNo}).`);
      setEditingMember(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to save details.');
    } finally {
      setSavingCredentials(false);
    }
  };

  const handleCreateIdAndPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember) return;
    setSavingCredentials(true);
    setActionError(null);
    setEmailProviderDisabledWarning(false);
    try {
      const updatedMember: RosterMember = {
        ...editingMember,
        fullName: editName.toUpperCase(),
        role: editRole,
        department: editDept.toUpperCase(),
        rfidCard: editRfid,
        designation: editDesig,
        subjectOrRoute: editSubjectOrRoute,
        busNumber: editBus,
        phone: editPhone,
        linkedEmail: editEmail,
        portalLoginId: editLoginId.toUpperCase(),
      };
      const slip = await onProvisionCredentials(updatedMember, {
        portalLoginId: editLoginId,
        password: editPassword,
        previousPassword: issuedSlips[editingMember.id]?.password,
        phone: editPhone,
        linkedEmail: editEmail,
        designation: editDesig,
        subjectOrRoute: editSubjectOrRoute,
        busNumber: editBus,
      });
      setIssuedSlips((prev) => ({ ...prev, [editingMember.id]: slip }));
      setActionMsg(
        `Saved Login ID "${slip.portalLoginId}" & Password for ${slip.fullName}. Copy or print the slip below.`,
      );
      setEditingMember(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to create ID & Password.';
      if (msg.includes('AUTH_EMAIL_PASSWORD_DISABLED')) {
        setEmailProviderDisabledWarning(true);
        setActionError(
          'Email/Password sign-in is not yet enabled in Firebase Console for this project. Enable it once (click the button below) and retry.',
        );
      } else {
        setActionError(msg);
      }
    } finally {
      setSavingCredentials(false);
    }
  };

  const setupAccountStats = useMemo(() => {
    const active = enrichedRows.filter((r) => r.member.status === 'active');
    const ready = active.filter((r) => !!r.effectiveAuthUid);
    const missing = active.filter((r) => !r.effectiveAuthUid);
    return {
      total: active.length,
      readyCount: ready.length,
      missingCount: missing.length,
      firstMissing: missing[0] || active[0] || null,
    };
  }, [enrichedRows]);

  useEffect(() => {
    if (!setupMemberId && setupAccountStats.firstMissing) {
      setSetupMemberId(setupAccountStats.firstMissing.member.id);
      setSetupLoginId(setupAccountStats.firstMissing.portalLoginId);
    }
  }, [setupMemberId, setupAccountStats.firstMissing]);

  const handleSelectSetupMember = (memberId: string) => {
    setSetupMemberId(memberId);
    const match = enrichedRows.find((r) => r.member.id === memberId);
    if (match) {
      setSetupLoginId(match.portalLoginId);
      setSetupPassword(issuedSlips[match.member.id]?.password || generateReadablePassword());
    }
  };

  const handleQuickSetupIdPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const row = enrichedRows.find((r) => r.member.id === setupMemberId);
    if (!row) return;
    setSavingQuickSetup(true);
    setActionError(null);
    setActionMsg(null);
    setEmailProviderDisabledWarning(false);
    try {
      const slip = await onProvisionCredentials(
        {
          ...row.member,
          portalLoginId: setupLoginId.toUpperCase(),
        },
        {
          portalLoginId: setupLoginId,
          password: setupPassword,
          previousPassword: issuedSlips[row.member.id]?.password,
          phone: row.phone,
          linkedEmail: row.email,
          designation: row.designation,
          subjectOrRoute: row.subjectOrRoute,
          busNumber: row.busNumber,
        },
      );
      setIssuedSlips((prev) => ({ ...prev, [row.member.id]: slip }));
      setActionMsg(
        `ID & Password ready for ${slip.fullName}: Login ID "${slip.portalLoginId}" (or Emp #${slip.empNo}) · Password "${slip.password}".`,
      );
      // Automatically advance selection to next member who still needs setup
      const nextMissing = enrichedRows.find(
        (r) => r.member.id !== row.member.id && !r.effectiveAuthUid,
      );
      if (nextMissing) {
        setSetupMemberId(nextMissing.member.id);
        setSetupLoginId(nextMissing.portalLoginId);
        setSetupPassword(generateReadablePassword());
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save ID & Password.';
      if (msg.includes('AUTH_EMAIL_PASSWORD_DISABLED')) {
        setEmailProviderDisabledWarning(true);
        setActionError(
          'Email/Password sign-in is not yet enabled in Firebase Console. Click "Enable Email/Password in Firebase Console" below and retry.',
        );
      } else {
        setActionError(msg);
      }
    } finally {
      setSavingQuickSetup(false);
    }
  };

  const handleBulkProvisionAll = async () => {
    const targets = enrichedRows.filter((r) => !r.effectiveAuthUid);
    if (targets.length === 0) {
      setActionMsg('All staff, teachers, principal, and drivers already have login accounts created.');
      return;
    }
    setBulkProvisioning(true);
    setActionError(null);
    setActionMsg(null);
    setEmailProviderDisabledWarning(false);

    const newSlips: Record<string, GeneratedCredentialSlip> = {};
    let createdCount = 0;

    try {
      for (const row of targets) {
        const pwd = generateReadablePassword();
        const slip = await onProvisionCredentials(row.member, {
          portalLoginId: row.portalLoginId,
          password: pwd,
          phone: row.phone,
          linkedEmail: row.email,
          designation: row.designation,
          subjectOrRoute: row.subjectOrRoute,
          busNumber: row.busNumber,
        });
        newSlips[row.member.id] = slip;
        createdCount++;
      }
      setIssuedSlips((prev) => ({ ...prev, ...newSlips }));
      setActionMsg(
        `Generated Login IDs & Passwords for ${createdCount} personnel. Copy or print the credential slips below.`,
      );
    } catch (err) {
      if (Object.keys(newSlips).length > 0) {
        setIssuedSlips((prev) => ({ ...prev, ...newSlips }));
      }
      const msg = err instanceof Error ? err.message : 'Batch credential setup encountered an error.';
      if (msg.includes('AUTH_EMAIL_PASSWORD_DISABLED')) {
        setEmailProviderDisabledWarning(true);
        setActionError(
          'Enable Email/Password sign-in in Firebase Console -> Authentication -> Sign-in method first, then click "Make All Missing IDs & Passwords".',
        );
      } else {
        setActionError(msg);
      }
    } finally {
      setBulkProvisioning(false);
    }
  };

  const copyText = (text: string, id: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 2000);
  };

  const handleExportOwnerReport = () => {
    const exportRows: OwnerFullReportRow[] = filteredRows.map((row) => ({
      empNo: row.member.empNo,
      portalLoginId: row.portalLoginId,
      fullName: row.member.fullName,
      role: ROLE_LABELS[row.member.role],
      department: row.member.department,
      designation: row.designation,
      rfidCard: row.member.rfidCard || 'N/A',
      phone: row.phone || '',
      email: row.email || '',
      comingTime: row.rec?.inTime
        ? formatTime12h(row.rec.inTime)
        : row.isLateNoEntry
          ? `Late - No Entry (+${row.missedEntryLateMinutes}m)`
          : 'Not Coming',
      goingTime: row.rec?.outTime
        ? formatTime12h(row.rec.outTime)
        : row.came
          ? 'Still on Campus'
          : '--',
      duration: row.rec?.durationMinutes
        ? formatDuration(row.rec.durationMinutes)
        : row.liveWorkingMinutes > 0
          ? `${formatDuration(row.liveWorkingMinutes)} (Live)`
          : '0h 00m',
      attendanceStatus: row.isMarkedAbsent
        ? 'Not Coming (Absent)'
        : row.isOnLeave
          ? 'Not Coming (Approved Leave)'
          : row.isLateNoEntry
            ? `Late - No Entry (+${row.missedEntryLateMinutes}m past ${formatTime12h(row.effectiveSchedule.shiftStartTime)})`
            : !row.came
              ? 'Not Coming (No Entry)'
              : row.isLateArrival
                ? `Came Late (+${row.rec?.lateByMinutes || 0}m)`
                : 'Present On Time',
      notes: row.rec?.notes || '',
    }));
    exportOwnerFullReportToCSV(
      exportRows,
      selectedDate,
      `Navira_Owner_Full_Report_${selectedDate}.csv`,
    );
  };

  const handleOpenTimeModal = (
    row: (typeof enrichedRows)[number],
    initialMode: 'attendance' | 'schedule' = 'attendance',
  ) => {
    setActionError(null);
    setTimeModalError(null);
    setTimeModalMode(initialMode);
    setTimeModalTarget({
      member: row.member,
      effectiveAuthUid: row.effectiveAuthUid || row.member.id,
      existingRecordId: row.rec?.id,
      fixedEntryTime: row.fixedEntryTime,
      fixedExitTime: row.fixedExitTime,
    });
    setTimeDate(selectedDate);
    setTimeIn(row.rec?.inTime || row.effectiveSchedule.shiftStartTime);
    setTimeOut(row.rec?.outTime || '');
    setTimeStatus(row.rec?.status || (row.isLateNoEntry ? 'late' : 'present'));
    setTimeNotes(row.rec?.notes || '');
    setMemberFixedEntry(row.fixedEntryTime || settings.shiftStartTime);
    setMemberFixedExit(row.fixedExitTime || settings.shiftEndTime);
  };

  const handleSaveMemberTime = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!timeModalTarget) return;
    setSavingTime(true);
    setActionError(null);
    setTimeModalError(null);
    try {
      if (timeModalMode === 'schedule') {
        await onSaveFixedSchedule(
          [timeModalTarget.member],
          memberFixedEntry,
          memberFixedExit,
        );
        const msg =
          memberFixedEntry || memberFixedExit
            ? `Saved Fixed Schedule for ${timeModalTarget.member.fullName}: Entry ${formatTime12h(
                memberFixedEntry || settings.shiftStartTime,
              )} · Exit ${formatTime12h(memberFixedExit || settings.shiftEndTime)}.`
            : `Reset ${timeModalTarget.member.fullName} to School Default schedule.`;
        setActionMsg(msg);
        setTimeModalTarget(null);
        return;
      }

      const isOff = timeStatus === 'absent' || timeStatus === 'leave';
      const activeSched = getEffectiveSchedule(settings, {
        fixedEntryTime: timeModalTarget.fixedEntryTime,
        fixedExitTime: timeModalTarget.fixedExitTime,
      });
      await onManualMark(
        {
          uid: timeModalTarget.effectiveAuthUid,
          empId: timeModalTarget.member.empNo,
          fullName: timeModalTarget.member.fullName,
          role: timeModalTarget.member.role,
          department: timeModalTarget.member.department,
          fixedEntryTime: timeModalTarget.fixedEntryTime,
          fixedExitTime: timeModalTarget.fixedExitTime,
        },
        {
          date: timeDate,
          inTime: isOff ? '' : timeIn,
          outTime: isOff ? '' : timeOut,
          status: timeStatus,
          notes:
            timeNotes.trim() ||
            (isOff ? `Marked ${timeStatus} by Owner` : 'Entry & Out Time set by Owner'),
          existingRecordId: timeModalTarget.existingRecordId,
        },
      );
      const lateMetrics =
        !isOff && timeIn ? calculatePunchInMetrics(timeIn, activeSched) : null;
      const outMetrics =
        !isOff && timeIn && timeOut ? calculatePunchOutMetrics(timeIn, timeOut, activeSched) : null;
      setActionMsg(
        isOff
          ? `Updated ${timeModalTarget.member.fullName} to ${timeStatus.toUpperCase()} on ${timeDate}.`
          : `Saved Entry ${timeIn ? formatTime12h(timeIn) : '--'}${
              lateMetrics?.status === 'late' ? ` (Late +${lateMetrics.lateByMinutes}m)` : ''
            }${timeOut ? ` & Exit ${formatTime12h(timeOut)} (Working: ${formatDuration(outMetrics?.durationMinutes || 0)})` : ''} for ${timeModalTarget.member.fullName}.`,
      );
      setTimeModalTarget(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save Entry & Out time.';
      setTimeModalError(msg);
      setActionError(msg);
    } finally {
      setSavingTime(false);
    }
  };

  const handleScheduleTargetChange = (
    nextTarget: 'all' | 'teacher' | 'staff' | 'driver' | 'principal',
  ) => {
    setScheduleTarget(nextTarget);
    setTimingError(null);
    setTimingSuccessMsg(null);
    if (nextTarget === 'all') {
      setShiftStartTime(settings.shiftStartTime);
      setShiftEndTime(settings.shiftEndTime);
      setGraceMinutes(settings.graceMinutes);
      return;
    }
    const matching = combinedPersonnel.filter(
      (m) => m.status === 'active' && m.role === nextTarget,
    );
    const customSample = matching.find((m) => m.fixedEntryTime || m.fixedExitTime);
    setShiftStartTime(customSample?.fixedEntryTime || settings.shiftStartTime);
    setShiftEndTime(customSample?.fixedExitTime || settings.shiftEndTime);
    setGraceMinutes(0);
  };

  const handleSaveUnifiedTiming = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsSavedMsg(false);
    setTimingError(null);
    setTimingSuccessMsg(null);
    setActionError(null);

    try {
      if (scheduleTarget === 'all') {
        const safeGrace = Number.isFinite(Number(graceMinutes))
          ? Math.max(0, Math.min(120, Math.round(Number(graceMinutes))))
          : 0;
        await onSaveSettings({
          schoolName,
          campusLocation,
          motto,
          shiftStartTime,
          shiftEndTime,
          graceMinutes: safeGrace,
          academicYear,
        });
        const overriddenMembers = combinedPersonnel.filter(
          (m) => m.status === 'active' && (m.fixedEntryTime || m.fixedExitTime),
        );
        if (overriddenMembers.length > 0) {
          await onSaveFixedSchedule(overriddenMembers, '', '');
        }
        setSettingsSavedMsg(true);
        const previewCutoff = getLateCutoffHHMM({
          ...settings,
          shiftStartTime,
          shiftEndTime,
          graceMinutes: safeGrace,
        });
        const msg = `Saved for Everyone (School Default): Entry ${formatTime12h(
          shiftStartTime,
        )} · Exit ${formatTime12h(shiftEndTime)} · Late after ${formatTime12h(previewCutoff)}.`;
        setTimingSuccessMsg(msg);
        setActionMsg(msg);
      } else {
        const targetMembers = combinedPersonnel.filter(
          (m) => m.status === 'active' && m.role === scheduleTarget,
        );
        await onSaveFixedSchedule(targetMembers, shiftStartTime, shiftEndTime);
        const label =
          scheduleTarget === 'teacher'
            ? 'All Teachers'
            : scheduleTarget === 'principal'
              ? 'Principal'
              : `${ROLE_LABELS[scheduleTarget]}s`;
        const msg = `Saved Fixed Time for ${label} (${targetMembers.length}): Entry ${formatTime12h(
          shiftStartTime,
        )} · Exit ${formatTime12h(shiftEndTime)} (Strict 0m grace).`;
        setTimingSuccessMsg(msg);
        setActionMsg(msg);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save fixed timing.';
      setTimingError(msg);
      setActionError(msg);
    } finally {
      setSavingSettings(false);
    }
  };

  const handleResetUnifiedSchedule = async () => {
    setSavingSettings(true);
    setTimingError(null);
    setTimingSuccessMsg(null);
    setActionError(null);
    try {
      const targetMembers = combinedPersonnel.filter((m) =>
        scheduleTarget === 'all'
          ? m.status === 'active'
          : m.status === 'active' && m.role === scheduleTarget,
      );
      await onSaveFixedSchedule(targetMembers, '', '');
      setShiftStartTime(settings.shiftStartTime);
      setShiftEndTime(settings.shiftEndTime);
      setGraceMinutes(scheduleTarget === 'all' ? settings.graceMinutes : 0);
      const label =
        scheduleTarget === 'all'
          ? 'Everyone'
          : scheduleTarget === 'teacher'
            ? 'All Teachers'
            : scheduleTarget === 'principal'
              ? 'Principal'
              : `${ROLE_LABELS[scheduleTarget]}s`;
      const msg = `Reset ${label} (${targetMembers.length}) to School Default (${formatTime12h(
        settings.shiftStartTime,
      )} – ${formatTime12h(settings.shiftEndTime)}).`;
      setTimingSuccessMsg(msg);
      setActionMsg(msg);
    } catch (err) {
      setTimingError(err instanceof Error ? err.message : 'Unable to reset schedule.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSyncRoster = async () => {
    setSyncingRoster(true);
    setActionMsg(null);
    setActionError(null);
    try {
      await onSyncRoster();
      setActionMsg('All school staff & RFID records synced to Firestore.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to sync roster.');
    } finally {
      setSyncingRoster(false);
    }
  };

  const handleAddRosterMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rName.trim().length < 2 || rDept.trim().length < 2) return;
    setSavingRoster(true);
    setActionMsg(null);
    setActionError(null);
    try {
      const loginId = getDefaultPortalLoginId(rEmpNo);
      await onSaveRosterMember({
        empNo: rEmpNo,
        portalLoginId: loginId,
        fullName: rName,
        role: rRole,
        department: rDept,
        designation: ROLE_LABELS[rRole],
        subjectOrRoute: rDept,
        phone: rPhone,
        rfidCard: rRfid,
        linkedEmail: rEmail,
        status: 'active',
      });
      if (rEmail.trim().includes('@')) {
        await onSaveInvite({
          email: rEmail.trim().toLowerCase(),
          empId: rEmpNo,
          rfidCard: rRfid,
          fullName: rName.toUpperCase(),
          role: rRole,
          department: rDept.toUpperCase(),
          designation: ROLE_LABELS[rRole],
          subjectOrRoute: rDept.toUpperCase(),
          busNumber: '',
        });
      }
      setActionMsg(`Added ${rName.toUpperCase()} (Emp #${rEmpNo}, Login ID ${loginId}) to school roster.`);
      setRName('');
      setRDept('');
      setRRfid('');
      setRPhone('');
      setREmail('');
      const numericIds = rosterMembers
        .map((m) => Number(m.empNo.replace(/\D/g, '')))
        .filter((n) => Number.isFinite(n));
      const nextNum = Math.max(rosterMembers.length, ...numericIds, Number(rEmpNo.replace(/\D/g, '')) || 0) + 1;
      setREmpNo(String(nextNum).padStart(2, '0'));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to add roster member.');
    } finally {
      setSavingRoster(false);
    }
  };

  const handleLinkEmail = async (member: RosterMember) => {
    const email = (linkEmailInputs[member.id] || member.linkedEmail || '')
      .trim()
      .toLowerCase();
    if (!email.includes('@')) return;
    setActionMsg(null);
    setActionError(null);
    try {
      await onSaveRosterMember({
        ...member,
        linkedEmail: email,
      });
      await onSaveInvite({
        email,
        empId: member.empNo,
        rfidCard: member.rfidCard,
        fullName: member.fullName,
        role: member.role,
        department: member.department,
        designation: member.designation || ROLE_LABELS[member.role],
        subjectOrRoute: member.subjectOrRoute || member.department,
        busNumber: member.busNumber || '',
      });
      setActionMsg(`Linked ${email} to ${member.fullName} (Emp #${member.empNo}).`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to link email.');
    }
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invEmail.includes('@') || invName.trim().length < 2) return;
    setSavingInvite(true);
    setActionError(null);
    try {
      await onSaveInvite({
        email: invEmail,
        empId: invEmpId,
        rfidCard: invRfid,
        fullName: invName,
        role: invRole,
        department: invDept,
        designation: invDesig,
        subjectOrRoute: invRouteOrSubj,
        busNumber: invBus,
      });
      setActionMsg(`Pre-authorized invite saved for ${invEmail.trim().toLowerCase()}.`);
      setInvEmail('');
      setInvName('');
      setInvRfid('');
      setInvRouteOrSubj('');
      setInvBus('');
      setInvEmpId(String(rosterMembers.length + invites.length + 2).padStart(2, '0'));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to save invite.');
    } finally {
      setSavingInvite(false);
    }
  };

  const handleSettingsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsSavedMsg(false);
    setActionError(null);
    try {
      await onSaveSettings({
        schoolName,
        campusLocation,
        motto,
        shiftStartTime: defaultShiftStart,
        shiftEndTime: defaultShiftEnd,
        graceMinutes: defaultGrace,
        academicYear,
        whatsappGroupUrl,
      });
      setSettingsSavedMsg(true);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to save school settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const openRemoveModalForRow = (row: (typeof enrichedRows)[number]) => {
    setRemoveModalError(null);
    setRemoveIncludeHistory(true);
    const uids = Array.from(
      new Set(
        [row.member.authUid, row.linkedProfile?.uid, row.effectiveAuthUid].filter(
          (id): id is string => Boolean(id && id !== currentUser.uid),
        ),
      ),
    );
    const emails = Array.from(
      new Set(
        [row.member.linkedEmail, row.email].filter((em): em is string =>
          Boolean(em && em.includes('@')),
        ),
      ),
    );
    setRemoveTarget({
      rosterId: row.member.id,
      empNo: row.member.empNo,
      fullName: row.member.fullName,
      role: row.member.role,
      department: row.member.department,
      authUids: uids,
      linkedEmails: emails,
    });
  };

  const openRemoveModalForUser = (u: UserProfile) => {
    setRemoveModalError(null);
    setRemoveIncludeHistory(true);
    const contactEmail = allContacts[u.uid]?.email || '';
    const matchingRoster = rosterMembers.find(
      (m) => m.authUid === u.uid || m.empNo.toUpperCase() === u.empId.toUpperCase(),
    );
    setRemoveTarget({
      rosterId: matchingRoster?.id,
      empNo: u.empId,
      fullName: u.fullName,
      role: u.role,
      department: u.department,
      authUids: u.uid !== currentUser.uid ? [u.uid] : [],
      linkedEmails: Array.from(
        new Set(
          [contactEmail, matchingRoster?.linkedEmail || ''].filter((em) =>
            em.includes('@'),
          ),
        ),
      ),
    });
  };

  const handleConfirmPermanentRemove = async () => {
    if (!removeTarget) return;
    setRemovingMember(true);
    setRemoveModalError(null);
    setActionError(null);
    setActionMsg(null);
    try {
      const summary = await onRemoveMemberPermanently({
        rosterId: removeTarget.rosterId,
        empNo: removeTarget.empNo,
        authUids: removeTarget.authUids,
        linkedEmails: removeTarget.linkedEmails,
        deleteHistory: removeIncludeHistory,
      });
      if (removeTarget.rosterId) {
        setIssuedSlips((prev) => {
          if (!prev[removeTarget.rosterId!]) return prev;
          const next = { ...prev };
          delete next[removeTarget.rosterId!];
          return next;
        });
        if (setupMemberId === removeTarget.rosterId) {
          setSetupMemberId('');
          setSetupLoginId('');
        }
      }
      if (
        editingMember &&
        (editingMember.id === removeTarget.rosterId ||
          editingMember.empNo.toUpperCase() === removeTarget.empNo.toUpperCase())
      ) {
        setEditingMember(null);
      }
      const parts: string[] = [];
      if (summary.deletedRosterDocs > 0) parts.push(`${summary.deletedRosterDocs} directory entry`);
      if (summary.deletedUserDocs > 0) parts.push(`${summary.deletedUserDocs} login account`);
      if (summary.deletedInvites > 0) parts.push(`${summary.deletedInvites} invite`);
      if (summary.deletedHistoryDocs > 0) parts.push(`${summary.deletedHistoryDocs} history records`);
      setActionMsg(
        `Permanently removed ${removeTarget.fullName} (#${removeTarget.empNo}, ${ROLE_LABELS[removeTarget.role]})${
          parts.length > 0 ? ` — deleted ${parts.join(', ')}.` : '.'
        }`,
      );
      setRemoveTarget(null);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to permanently remove member.';
      setRemoveModalError(msg);
      setActionError(msg);
    } finally {
      setRemovingMember(false);
    }
  };

  const slipsList = Object.values(issuedSlips);
  const showRegister = section === 'all' || section === 'register';
  const showTimings = section === 'all' || section === 'timings';
  const showCredentials = section === 'all' || section === 'credentials';
  const showDevices = section === 'all' || section === 'devices';
  const showArchive = section === 'all' || section === 'archive';
  const showHolidays = section === 'all' || section === 'holidays';
  const showLogs = section === 'all' || section === 'logs';

  return (
    <div className="space-y-6">
      {/* Top KPI Cards: Coming / Going / Not Coming */}
      {showRegister && (
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setAttendanceFilter('all')}
          className={`text-left bg-white dark:bg-slate-900 border rounded-2xl p-5 transition-colors cursor-pointer ${
            attendanceFilter === 'all'
              ? 'border-teal-600 ring-1 ring-teal-600'
              : 'border-slate-200 dark:border-slate-800'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              All Staff &amp; Faculty
            </span>
            <Users className="w-4 h-4 text-slate-400" />
          </div>
          <p className="mt-2 text-2xl font-bold font-mono-nums text-slate-900 dark:text-white">
            {dailySummary.total}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Principal · Teachers · Staff · Drivers
          </p>
        </button>

        <button
          type="button"
          onClick={() => setAttendanceFilter('came')}
          className={`text-left bg-white dark:bg-slate-900 border rounded-2xl p-5 transition-colors cursor-pointer ${
            attendanceFilter === 'came'
              ? 'border-emerald-600 ring-1 ring-emerald-600'
              : 'border-slate-200 dark:border-slate-800'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Time of Coming (IN)
            </span>
            <LogIn className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-bold font-mono-nums text-emerald-700 dark:text-emerald-400">
            {dailySummary.cameCount}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono-nums">
            {dailySummary.onTimeCount} On Time · {dailySummary.lateCount} Late
          </p>
        </button>

        <button
          type="button"
          onClick={() => setAttendanceFilter('going')}
          className={`text-left bg-white dark:bg-slate-900 border rounded-2xl p-5 transition-colors cursor-pointer ${
            attendanceFilter === 'going'
              ? 'border-indigo-600 ring-1 ring-indigo-600'
              : 'border-slate-200 dark:border-slate-800'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Time of Going (OUT)
            </span>
            <LogOut className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          </div>
          <p className="mt-2 text-2xl font-bold font-mono-nums text-indigo-700 dark:text-indigo-400">
            {dailySummary.goingCount}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono-nums">
            {dailySummary.stillOnCampus} Still on Campus
          </p>
        </button>

        <button
          type="button"
          onClick={() => setAttendanceFilter('not_coming')}
          className={`text-left bg-white dark:bg-slate-900 border rounded-2xl p-5 transition-colors cursor-pointer ${
            attendanceFilter === 'not_coming'
              ? 'border-rose-600 ring-1 ring-rose-600'
              : 'border-slate-200 dark:border-slate-800'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Not Coming / Late No Entry
            </span>
            <UserX className="w-4 h-4 text-rose-600 dark:text-rose-400" />
          </div>
          <p className="mt-2 text-2xl font-bold font-mono-nums text-rose-600 dark:text-rose-400">
            {dailySummary.notComingCount}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono-nums">
            {dailySummary.lateNoEntryCount > 0
              ? `${dailySummary.lateNoEntryCount} Late (No Entry) · `
              : ''}
            {dailySummary.absentMarkedCount} Absent · {dailySummary.onLeaveCount} Leave
          </p>
        </button>
      </section>
      )}

      {/* 2-in-1 Fixed Entry & Exit Time Control (Office Default + Teachers / Roles) */}
      {showTimings && (
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3 no-print">
        <form
          onSubmit={handleSaveUnifiedTiming}
          className="flex flex-col xl:flex-row xl:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Fixed Entry &amp; Exit Time (Office &amp; Teachers)
                </h2>
                <span className="text-[11px] font-mono-nums font-semibold text-amber-700 dark:text-amber-400">
                  Now: {formatTime12h(nowHHMM)}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {scheduleTarget !== 'all' || graceMinutes === 0 ? (
                  <>
                    <strong className="text-teal-700 dark:text-teal-400">
                      Strict Fixed Time (0m grace):
                    </strong>{' '}
                    Arriving after{' '}
                    <strong className="font-mono-nums text-slate-800 dark:text-slate-200">
                      {formatTime12h(shiftStartTime)}
                    </strong>{' '}
                    marks <strong className="text-amber-600 dark:text-amber-400">LATE</strong> &amp; exit calculates{' '}
                    <strong>Working Hours</strong>.
                  </>
                ) : (
                  <>
                    Entering after{' '}
                    <strong className="font-mono-nums text-slate-800 dark:text-slate-200">
                      {formatTime12h(
                        getLateCutoffHHMM({
                          ...settings,
                          shiftStartTime,
                          shiftEndTime,
                          graceMinutes,
                        }),
                      )}
                    </strong>{' '}
                    marks <strong className="text-amber-600 dark:text-amber-400">LATE</strong> &amp; exit calculates{' '}
                    <strong>Working Hours</strong>.
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Apply To
              </label>
              <select
                value={scheduleTarget}
                onChange={(e) =>
                  handleScheduleTargetChange(
                    e.target.value as 'all' | 'teacher' | 'staff' | 'driver' | 'principal',
                  )
                }
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold"
              >
                <option value="all">Everyone (School Default)</option>
                <option value="teacher">All Teachers</option>
                <option value="staff">All Staff</option>
                <option value="driver">All Drivers</option>
                <option value="principal">Principal</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Fixed Entry (IN)
              </label>
              <input
                type="time"
                required
                value={shiftStartTime}
                onChange={(e) => {
                  setShiftStartTime(e.target.value);
                  setTimingSuccessMsg(null);
                }}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono-nums font-semibold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Fixed Exit (OUT)
              </label>
              <input
                type="time"
                required
                value={shiftEndTime}
                onChange={(e) => {
                  setShiftEndTime(e.target.value);
                  setTimingSuccessMsg(null);
                }}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono-nums font-semibold"
              />
            </div>

            {scheduleTarget === 'all' ? (
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Grace (min)
                </label>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={0}
                    max={120}
                    required
                    value={Number.isFinite(graceMinutes) ? graceMinutes : 0}
                    onChange={(e) => {
                      const val = e.target.value === '' ? 0 : Number(e.target.value);
                      setGraceMinutes(Number.isFinite(val) ? val : 0);
                      setTimingSuccessMsg(null);
                    }}
                    className="w-16 min-h-[38px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono-nums font-semibold"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setGraceMinutes(0);
                      setTimingSuccessMsg(null);
                    }}
                    className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold cursor-pointer ${
                      graceMinutes === 0
                        ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                    title="Strict Fixed Time — any arrival after Entry Time is Late"
                  >
                    0m Strict
                  </button>
                </div>
              </div>
            ) : (
              <div className="min-h-[38px] px-3 py-1.5 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 flex items-center text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                0m Strict Grace
              </div>
            )}

            <button
              type="submit"
              disabled={savingSettings}
              className="min-h-[38px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingSettings ? 'Saving...' : 'Save Fixed Time'}</span>
            </button>

            <button
              type="button"
              disabled={savingSettings}
              onClick={handleResetUnifiedSchedule}
              className="min-h-[38px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium cursor-pointer"
              title="Reset custom fixed timings to School Default"
            >
              Reset
            </button>
          </div>
        </form>
        {timingSuccessMsg && (
          <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{timingSuccessMsg}</span>
          </p>
        )}
        {timingError && (
          <p className="text-xs font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{timingError}</span>
          </p>
        )}
      </section>
      )}

      {/* Dedicated ID & Password Setup Panel */}
      {showCredentials && (
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4 no-print">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Staff, Teachers &amp; Principal — ID &amp; Password Setup
                </h2>
                <span className="text-[11px] font-mono-nums font-semibold text-teal-700 dark:text-teal-400">
                  {setupAccountStats.readyCount}/{setupAccountStats.total} Accounts Ready
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Assign a Portal Login ID (e.g. <strong className="font-mono-nums">NES-01</strong> or{' '}
                <strong className="font-mono-nums">01</strong>) and Password so anyone can sign in directly from the login page.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleBulkProvisionAll}
            disabled={bulkProvisioning || setupAccountStats.missingCount === 0}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 disabled:opacity-50 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              {bulkProvisioning
                ? 'Creating All Accounts...'
                : setupAccountStats.missingCount === 0
                  ? 'All Accounts Created'
                  : `Make All Missing IDs & Passwords (${setupAccountStats.missingCount})`}
            </span>
          </button>
        </div>

        <form
          onSubmit={handleQuickSetupIdPassword}
          className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-12 gap-3 items-end"
        >
          <div className="xl:col-span-4">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Select Personnel
            </label>
            <select
              required
              value={setupMemberId}
              onChange={(e) => handleSelectSetupMember(e.target.value)}
              className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-medium"
            >
              <option value="">Choose Teacher, Staff, Principal or Driver...</option>
              {enrichedRows.map((row) => (
                <option key={row.member.id} value={row.member.id}>
                  #{row.member.empNo} · {row.member.fullName} ({ROLE_SHORT_LABELS[row.member.role]}) —{' '}
                  {row.effectiveAuthUid ? 'Active' : 'Needs ID/Password'}
                </option>
              ))}
            </select>
          </div>

          <div className="xl:col-span-3">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Login ID (e.g. NES-02)
            </label>
            <input
              type="text"
              required
              maxLength={32}
              value={setupLoginId}
              onChange={(e) => setSetupLoginId(e.target.value.toUpperCase())}
              placeholder="NES-02"
              className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono-nums font-bold"
            />
          </div>

          <div className="xl:col-span-3">
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                Password (min 6 chars)
              </label>
              <button
                type="button"
                onClick={() => setSetupPassword(generateReadablePassword())}
                className="text-[11px] font-semibold text-teal-700 dark:text-teal-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Random</span>
              </button>
            </div>
            <div className="flex gap-1.5">
              <div className="relative flex-1">
                <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={setupShowPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  maxLength={64}
                  value={setupPassword}
                  onChange={(e) => setSetupPassword(e.target.value)}
                  className="w-full min-h-[40px] pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono-nums"
                />
              </div>
              <button
                type="button"
                onClick={() => setSetupShowPassword((s) => !s)}
                className="min-h-[40px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                aria-label={setupShowPassword ? 'Hide password' : 'Show password'}
              >
                {setupShowPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="xl:col-span-2">
            <button
              type="submit"
              disabled={savingQuickSetup || !setupMemberId}
              className="w-full min-h-[40px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>{savingQuickSetup ? 'Creating...' : 'Save ID & Pass'}</span>
            </button>
          </div>
        </form>

        {emailProviderDisabledWarning && (
          <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 space-y-2">
            <p className="font-bold">
              One-Time Firebase Auth Step Needed: Enable Email/Password Sign-In
            </p>
            <p>
              Open your Firebase Authentication Sign-in Providers page, click <strong>Add new provider</strong> -&gt; <strong>Email/Password</strong> -&gt; turn <strong>Enable</strong> ON and Save, then retry here.
            </p>
            <a
              href={FIREBASE_AUTH_PROVIDERS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white font-semibold text-xs"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Enable Email/Password in Firebase Console</span>
            </a>
          </div>
        )}
      </section>
      )}

      {/* Owner Role Preview Switcher */}
      {showLogs && (
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 no-print">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-400 flex items-center justify-center shrink-0">
              <Eye className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Owner Master Control &amp; Role Preview
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Full view of all Staff, Teachers, Principal &amp; Drivers, attendance times, and ID/Password accounts.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-950 rounded-xl">
            {(['owner', 'principal', 'teacher', 'staff', 'driver'] as UserRole[]).map(
              (r) => {
                const isActive = (previewRole || 'owner') === r;
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => onSetPreviewRole(r === 'owner' ? null : r)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-teal-700 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {ROLE_SHORT_LABELS[r]}
                  </button>
                );
              },
            )}
          </div>
        </div>
      </section>
      )}

      {/* Master Full Data, Coming/Going/Not Coming Register + ID & Password Center */}
      {(showRegister || showDevices) && (
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
        {showRegister && (<>
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              All Staff, Teachers, Principal &amp; Drivers — Full Data &amp; Attendance ({filteredRows.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Time of Coming (IN), Time of Going (OUT), Not Coming tracker, RFID Cards &amp; Portal ID/Password generator
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 no-print">
            <button
              type="button"
              onClick={handleBulkProvisionAll}
              disabled={bulkProvisioning}
              className="min-h-[38px] px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 disabled:opacity-60 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>
                {bulkProvisioning ? 'Generating...' : 'Make All Missing IDs & Passwords'}
              </span>
            </button>
            <button
              type="button"
              onClick={handleSyncRoster}
              disabled={syncingRoster}
              className="min-h-[38px] px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <CloudUpload className="w-3.5 h-3.5" />
              <span>{syncingRoster ? 'Syncing...' : 'Sync Roster'}</span>
            </button>
            <button
              type="button"
              onClick={handleExportOwnerReport}
              className="min-h-[38px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[38px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>PDF</span>
            </button>
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1 no-print">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, ID, RFID, phone..."
                className="pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs min-w-[210px]"
              />
            </div>

            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950">
              <CalendarDays className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="bg-transparent text-xs font-medium outline-none"
              />
            </div>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'all' | UserRole)}
              className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-medium"
            >
              <option value="all">All Roles ({enrichedRows.length})</option>
              <option value="principal">Principal</option>
              <option value="teacher">Teachers</option>
              <option value="staff">Staff</option>
              <option value="driver">Drivers</option>
              <option value="owner">Owner</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-xl">
            {(
              [
                { id: 'all', label: `All (${dailySummary.total})` },
                { id: 'came', label: `Came (${dailySummary.cameCount})` },
                { id: 'going', label: `Going OUT (${dailySummary.goingCount})` },
                { id: 'late', label: `Late (${dailySummary.totalLateCount})` },
                { id: 'not_coming', label: `Not Coming (${dailySummary.notComingCount})` },
              ] as { id: AttendanceFilter; label: string }[]
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setAttendanceFilter(f.id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  attendanceFilter === f.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Status Messages */}
        {actionMsg && (
          <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs font-medium text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{actionMsg}</span>
          </div>
        )}

        {actionError && (
          <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p>{actionError}</p>
              {emailProviderDisabledWarning && (
                <p className="text-[11px] text-rose-600 dark:text-rose-400">
                  Go to Firebase Console -&gt; Authentication -&gt; Sign-in method -&gt; Enable{' '}
                  <strong>Email/Password</strong>, then click Retry.
                </p>
              )}
            </div>
          </div>
        )}

        {/* Issued Credentials Slip Banner (shown in current Owner session after creating ID & Password) */}
        {slipsList.length > 0 && (
          <div className="p-4 rounded-2xl bg-teal-50/80 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 space-y-3 no-print">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-teal-900 dark:text-teal-200 flex items-center gap-1.5">
                  <KeyRound className="w-4 h-4" />
                  <span>Issued Staff Portal IDs &amp; Passwords ({slipsList.length})</span>
                </h4>
                <p className="text-[11px] text-teal-700 dark:text-teal-400">
                  Share these credentials with your staff so they can sign in using Portal ID &amp; Password. Passwords are shown only for this session for security.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const summary = slipsList
                    .map(
                      (s) =>
                        `${s.fullName} (${ROLE_SHORT_LABELS[s.role]}) | ID: ${s.portalLoginId} (or ${s.empNo}) | Password: ${s.password}`,
                    )
                    .join('\n');
                  copyText(summary, 'ALL_SLIPS');
                }}
                className="min-h-[34px] px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copiedId === 'ALL_SLIPS' ? 'Copied All!' : 'Copy All Credentials'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {slipsList.map((slip) => (
                <div
                  key={slip.memberId}
                  className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-teal-200 dark:border-teal-800/80 text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 dark:text-white truncate">
                      {slip.fullName}
                    </span>
                    <span className="text-[10px] font-semibold uppercase text-teal-700 dark:text-teal-400 shrink-0">
                      {ROLE_SHORT_LABELS[slip.role]}
                    </span>
                  </div>
                  <div className="flex items-center justify-between font-mono-nums text-slate-700 dark:text-slate-300">
                    <span>
                      ID: <strong>{slip.portalLoginId}</strong>
                    </span>
                    <span>
                      Pass: <strong>{slip.password}</strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        `Navira English School Login\nName: ${slip.fullName}\nID: ${slip.portalLoginId}\nPassword: ${slip.password}`,
                        slip.memberId,
                      )
                    }
                    className="w-full py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    <span>{copiedId === slip.memberId ? 'Copied!' : 'Copy ID & Password'}</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Late (No Entry Past Entry Time) Alert Strip */}
        {dailySummary.lateNoEntryCount > 0 && attendanceFilter !== 'came' && (
          <div className="p-3.5 rounded-xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-xs">
            <span className="font-bold text-amber-800 dark:text-amber-300">
              Auto-Marked Late — No Entry Past Fixed Time ({dailySummary.lateNoEntryCount}):
            </span>{' '}
            <span className="text-amber-800 dark:text-amber-200">
              {dailySummary.lateNoEntryRows
                .map(
                  (r) =>
                    `${r.member.fullName} (#${r.member.empNo}, +${r.missedEntryLateMinutes}m past ${formatTime12h(
                      getLateCutoffHHMM(r.effectiveSchedule),
                    )})`,
                )
                .join(', ')}
            </span>
          </div>
        )}

        {/* Not Coming Summary Strip */}
        {dailySummary.notComingCount > 0 && attendanceFilter !== 'came' && (
          <div className="p-3.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 text-xs">
            <span className="font-semibold text-rose-800 dark:text-rose-300">
              Not Coming ({selectedDate}):
            </span>{' '}
            <span className="text-rose-700 dark:text-rose-200">
              {dailySummary.notComingRows
                .map(
                  (r) =>
                    `${r.member.fullName} (#${r.member.empNo}${
                      r.isMarkedAbsent
                        ? ' - Absent'
                        : r.isOnLeave
                          ? ' - On Leave'
                          : r.isLateNoEntry
                            ? ` - Late No Entry +${r.missedEntryLateMinutes}m`
                            : ''
                    })`,
                )
                .join(', ')}
            </span>
          </div>
        )}

        {/* Full Data + Coming / Going / Not Coming Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                <th className="py-2.5 pr-4 font-semibold">Staff &amp; Role</th>
                <th className="py-2.5 pr-4 font-semibold">Dept &amp; Duty</th>
                <th className="py-2.5 pr-4 font-semibold">ID · RFID · Contact</th>
                <th className="py-2.5 pr-4 font-semibold">Coming (IN)</th>
                <th className="py-2.5 pr-4 font-semibold">Going (OUT)</th>
                <th className="py-2.5 pr-4 font-semibold">Status</th>
                <th className="py-2.5 font-semibold text-right no-print">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredRows.map((row) => {
                const { member, rec } = row;
                const hasAccount = !!row.effectiveAuthUid;
                const emailVal = linkEmailInputs[member.id] ?? member.linkedEmail ?? '';

                return (
                  <tr
                    key={member.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 align-top"
                  >
                    {/* Staff & Role */}
                    <td className="py-3.5 pr-4">
                      <div className="flex items-start gap-2.5">
                        {(() => {
                          const pUrl = staffPhotos[staffPhotoKey(member.empNo)] || '';
                          const ini = (member.fullName || 'S')
                            .split(' ')
                            .filter(Boolean)
                            .slice(0, 2)
                            .map((s) => s[0])
                            .join('')
                            .toUpperCase();
                          return (
                            <button
                              type="button"
                              onClick={() => {
                                setPhotoTarget(member);
                                setPhotoPreview(pUrl);
                                setPhotoError(null);
                              }}
                              title={`Manage official photo for ${member.fullName} (Owner Only)`}
                              className="w-10 h-10 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-teal-500 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                            >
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
                            </button>
                          );
                        })()}
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono-nums text-xs font-bold text-teal-700 dark:text-teal-400">
                              #{member.empNo}
                            </span>
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {member.fullName}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {ROLE_LABELS[member.role]} · {row.designation}
                          </p>
                          <p
                            className={`text-[10px] font-semibold mt-1 ${
                              hasAccount
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {hasAccount ? 'Login Active' : 'No Login Account Yet'}
                          </p>
                        </div>
                      </div>
                    </td>

                    {/* Dept & Duty + Fixed Schedule */}
                    <td className="py-3.5 pr-4 text-xs">
                      <p className="font-medium text-slate-800 dark:text-slate-200">
                        {member.department}
                      </p>
                      {row.subjectOrRoute && row.subjectOrRoute !== member.department && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {row.subjectOrRoute}
                        </p>
                      )}
                      {row.busNumber && (
                        <p className="text-[11px] font-mono-nums text-amber-700 dark:text-amber-400 mt-0.5">
                          Bus: {row.busNumber}
                        </p>
                      )}
                      <p
                        className={`text-[11px] font-mono-nums mt-1 ${
                          row.effectiveSchedule.hasCustomFixedTime
                            ? 'font-semibold text-teal-700 dark:text-teal-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {row.effectiveSchedule.hasCustomFixedTime ? 'Fixed: ' : 'Shift: '}
                        {formatTime12h(row.effectiveSchedule.shiftStartTime)} –{' '}
                        {formatTime12h(row.effectiveSchedule.shiftEndTime)}
                      </p>
                    </td>

                    {/* ID · RFID · Contact */}
                    <td className="py-3.5 pr-4 text-xs space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 font-mono-nums">
                        <span className="px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 font-semibold text-[11px]">
                          ID: {row.portalLoginId}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px]">
                          RFID: {member.rfidCard || 'N/A'}
                        </span>
                      </div>
                      {row.phone && (
                        <p className="text-[11px] font-mono-nums text-slate-600 dark:text-slate-400">
                          Ph: {row.phone}
                        </p>
                      )}
                      {row.email ? (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[190px]">
                          {row.email}
                        </p>
                      ) : (
                        <div className="flex items-center gap-1 pt-0.5 no-print">
                          <input
                            type="email"
                            value={emailVal}
                            onChange={(e) =>
                              setLinkEmailInputs((prev) => ({
                                ...prev,
                                [member.id]: e.target.value,
                              }))
                            }
                            placeholder="Link Gmail..."
                            className="w-32 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[11px]"
                          />
                          <button
                            type="button"
                            onClick={() => handleLinkEmail(member)}
                            disabled={!emailVal.includes('@')}
                            className="px-2 py-1 rounded-md bg-slate-800 dark:bg-slate-200 text-white dark:text-slate-900 disabled:opacity-40 text-[10px] font-semibold cursor-pointer"
                            title="Link Google Email"
                          >
                            <Link2 className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </td>

                    {/* Time of Coming (IN) */}
                    <td className="py-3.5 pr-4">
                      {row.came && rec?.inTime ? (
                        <div>
                          <p className="font-mono-nums text-xs font-bold text-teal-700 dark:text-teal-400">
                            {formatTime12h(rec.inTime)}
                          </p>
                          <p
                            className={`text-[10px] mt-0.5 font-semibold ${
                              rec.lateByMinutes > 0 || rec.status === 'late'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {rec.lateByMinutes > 0
                              ? `LATE +${rec.lateByMinutes}m`
                              : 'On Time'}{' '}
                            · {formatPunchMethodLabel(rec)}
                          </p>
                          {rec.locationText && (
                            <p
                              title={rec.locationText}
                              className="mt-1 flex items-start gap-1 text-[10px] text-slate-600 dark:text-slate-300 max-w-[190px] leading-snug"
                            >
                              <MapPin className="w-3 h-3 shrink-0 mt-0.5 text-teal-600 dark:text-teal-400" />
                              <span className="break-words">{rec.locationText}</span>
                            </p>
                          )}
                          {rec.notes && /Entry:/i.test(rec.notes) && (
                            <p
                              title={rec.notes}
                              className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400 max-w-[190px] leading-snug"
                            >
                              {rec.notes.split('|')[0].trim()}
                            </p>
                          )}
                          {rec.notes && !/Entry:/i.test(rec.notes) && !/Exit:/i.test(rec.notes) && rec.notes !== rec.locationText && (
                            <p
                              title={rec.notes}
                              className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400 max-w-[190px] leading-snug break-words"
                            >
                              {rec.notes}
                            </p>
                          )}
                          {(() => {
                            const inLog = loginDeviceLogs.find(
                              (l) =>
                                l.date === selectedDate &&
                                (l.eventType === 'selfie_in' || l.eventType === 'rfid_in' || l.eventType === 'portal_login') &&
                                (l.empId.toUpperCase() === member.empNo.toUpperCase() ||
                                  (row.effectiveAuthUid && l.uid === row.effectiveAuthUid)),
                            );
                            if (!inLog) return null;
                            return (
                              <p
                                title={`Device: ${inLog.deviceName}`}
                                className="mt-0.5 flex items-center gap-1 text-[10px] text-sky-700 dark:text-sky-400 font-medium max-w-[190px]"
                              >
                                <Smartphone className="w-3 h-3 shrink-0" />
                                <span className="truncate">{inLog.deviceName}</span>
                              </p>
                            );
                          })()}
                        </div>
                      ) : row.isLateNoEntry ? (
                        <div>
                          <p className="font-mono-nums text-xs font-bold text-amber-600 dark:text-amber-400">
                            No Entry Yet
                          </p>
                          <p className="text-[10px] text-amber-700 dark:text-amber-400 mt-0.5 font-mono-nums">
                            +{row.missedEntryLateMinutes}m past {formatTime12h(row.effectiveSchedule.shiftStartTime)}
                          </p>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400 dark:text-slate-500">--:--</span>
                      )}
                    </td>

                    {/* Time of Going (OUT) & Working Hours */}
                    <td className="py-3.5 pr-4">
                      {row.going && rec?.outTime ? (
                        <div>
                          <p className="font-mono-nums text-xs font-bold text-indigo-700 dark:text-indigo-400">
                            {formatTime12h(rec.outTime)}
                          </p>
                          <p className="text-[10px] font-mono-nums font-semibold text-slate-700 dark:text-slate-300 mt-0.5">
                            Working: {formatDuration(rec.durationMinutes)}
                            {rec.earlyExitMinutes > 0 ? ` (-${rec.earlyExitMinutes}m)` : ''}
                          </p>
                          {rec.notes && /Exit:/i.test(rec.notes) && (
                            <p
                              title={rec.notes}
                              className="mt-1 text-[10px] text-indigo-700 dark:text-indigo-300 max-w-[180px] leading-snug break-words"
                            >
                              {rec.notes.split('|').slice(1).join(' | ').trim()}
                            </p>
                          )}
                          {(() => {
                            const outLog = loginDeviceLogs.find(
                              (l) =>
                                l.date === selectedDate &&
                                (l.eventType === 'selfie_out' || l.eventType === 'rfid_out') &&
                                (l.empId.toUpperCase() === member.empNo.toUpperCase() ||
                                  (row.effectiveAuthUid && l.uid === row.effectiveAuthUid)),
                            );
                            if (!outLog) return null;
                            return (
                              <p
                                title={`Exit Device: ${outLog.deviceName}`}
                                className="mt-0.5 flex items-center gap-1 text-[10px] text-sky-700 dark:text-sky-400 font-medium max-w-[180px]"
                              >
                                <Smartphone className="w-3 h-3 shrink-0" />
                                <span className="truncate">{outLog.deviceName}</span>
                              </p>
                            );
                          })()}
                        </div>
                      ) : row.came ? (
                        <div>
                          <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400 inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            On Campus
                          </span>
                          {row.liveWorkingMinutes > 0 && (
                            <p className="text-[10px] font-mono-nums text-slate-500 dark:text-slate-400 mt-0.5">
                              Working: {formatDuration(row.liveWorkingMinutes)}
                            </p>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400 dark:text-slate-500">--:--</span>
                      )}
                    </td>

                    {/* Coming / Not Coming Status */}
                    <td className="py-3.5 pr-4">
                      {row.isMarkedAbsent ? (
                        <span className="text-xs font-bold text-rose-600 dark:text-rose-400">
                          Not Coming (Absent)
                        </span>
                      ) : row.isOnLeave ? (
                        <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                          Not Coming (Leave)
                        </span>
                      ) : row.isLateNoEntry ? (
                        <div>
                          <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                            LATE (No Entry)
                          </span>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                            Missed {formatTime12h(row.effectiveSchedule.shiftStartTime)} entry
                          </p>
                        </div>
                      ) : !row.came ? (
                        <span className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                          Not Coming Yet
                        </span>
                      ) : row.isLateArrival ? (
                        <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                          LATE (+{rec?.lateByMinutes || 0}m)
                        </span>
                      ) : (
                        <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                          {row.going ? 'Came & Went' : 'Present (IN)'}
                        </span>
                      )}
                    </td>

                    {/* Actions */}
                    <td className="py-3.5 text-right no-print">
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenTimeModal(row, 'schedule')}
                          className="min-h-[30px] px-2.5 py-1 rounded-lg border border-indigo-300 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          title="Set Fixed Entry & Exit Time for this person"
                        >
                          <Clock className="w-3 h-3" />
                          <span>Fix Entry/Exit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenTimeModal(row, 'attendance')}
                          className="min-h-[30px] px-2.5 py-1 rounded-lg border border-teal-300 dark:border-teal-800 text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/50 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          title="Set Attendance Entry Time & Out Time for selected date"
                        >
                          <Clock className="w-3 h-3" />
                          <span>Set Time</span>
                        </button>
                        {!row.going && (
                          <button
                            type="button"
                            onClick={async () => {
                              setActionError(null);
                              try {
                                const res = await onRfidPunch(
                                  {
                                    ...member,
                                    fixedEntryTime: row.fixedEntryTime,
                                    fixedExitTime: row.fixedExitTime,
                                  },
                                  selectedDate,
                                );
                                setActionMsg(
                                  `${res.memberName} (#${member.empNo}) punched ${res.action.toUpperCase()} at ${formatTime12h(res.time)}.`,
                                );
                              } catch (err) {
                                setActionError(
                                  err instanceof Error ? err.message : 'Unable to punch attendance.',
                                );
                              }
                            }}
                            className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-semibold text-white cursor-pointer ${
                              row.came
                                ? 'bg-amber-600 hover:bg-amber-700'
                                : 'bg-teal-700 hover:bg-teal-800'
                            }`}
                          >
                            {row.came ? 'Punch OUT' : 'Punch IN'}
                          </button>
                        )}
                        {!row.came && !row.isMarkedAbsent && (
                          <button
                            type="button"
                            onClick={async () => {
                              setActionError(null);
                              try {
                                await onManualMark(
                                  {
                                    uid: row.effectiveAuthUid || member.id,
                                    empId: member.empNo,
                                    fullName: member.fullName,
                                    role: member.role,
                                    department: member.department,
                                  },
                                  {
                                    date: selectedDate,
                                    inTime: '',
                                    outTime: '',
                                    status: 'absent',
                                    notes: 'Marked Not Coming by Owner',
                                  },
                                );
                                setActionMsg(`Marked ${member.fullName} as Not Coming (Absent) on ${selectedDate}.`);
                              } catch (err) {
                                setActionError(
                                  err instanceof Error ? err.message : 'Unable to mark absent.',
                                );
                              }
                            }}
                            className="min-h-[30px] px-2.5 py-1 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[11px] font-semibold cursor-pointer"
                          >
                            Not Coming
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const existingPhoto = staffPhotos[staffPhotoKey(member.empNo)] || '';
                            setPhotoTarget(member);
                            setPhotoPreview(existingPhoto);
                            setPhotoError(null);
                          }}
                          className="min-h-[30px] px-2.5 py-1 rounded-lg border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950/50 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          title={`Add or change official ID card photo for ${member.fullName}`}
                        >
                          <Camera className="w-3 h-3" />
                          <span>Photo</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenCredentialModal(row)}
                          className="min-h-[30px] px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <KeyRound className="w-3 h-3" />
                          <span>ID &amp; Pass</span>
                        </button>
                        {member.role !== 'owner' && row.effectiveAuthUid !== currentUser.uid && (
                          <button
                            type="button"
                            onClick={() => openRemoveModalForRow(row)}
                            className="min-h-[30px] px-2.5 py-1 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            title={`Permanently remove ${member.fullName}`}
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Remove</span>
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
        </>)}

        {/* Owner-Only Active & Recent Devices */}
        {showDevices && (() => {
          const todayStr = getTodayDateStr();
          const roleTabs: Array<{ id: 'all' | UserRole; label: string }> = [
            { id: 'all', label: 'All' },
            { id: 'principal', label: 'Principal' },
            { id: 'teacher', label: 'Teachers' },
            { id: 'staff', label: 'Staff' },
            { id: 'driver', label: 'Drivers' },
            { id: 'owner', label: 'Owner' },
          ];

          const dq = deviceSearch.trim().toLowerCase();
          const filteredDeviceLogs = loginDeviceLogs.filter((l) => {
            if (deviceRoleFilter !== 'all' && l.role !== deviceRoleFilter) return false;
            if (!dq) return true;
            return (
              l.staffName.toLowerCase().includes(dq) ||
              l.empId.toLowerCase().includes(dq) ||
              l.deviceName.toLowerCase().includes(dq) ||
              l.locationText.toLowerCase().includes(dq) ||
              l.eventType.toLowerCase().includes(dq)
            );
          });

          const activeTodayDevices = new Set(
            loginDeviceLogs.filter((l) => l.date === todayStr).map((l) => `${l.uid}|${l.deviceName}`),
          ).size;
          const uniqueRecentDevices = new Set(
            loginDeviceLogs.map((l) => `${l.uid}|${l.deviceName}`),
          ).size;
          const eventLabels: Record<string, string> = {
            portal_login: 'Portal Login',
            selfie_in: 'Selfie IN',
            selfie_out: 'Selfie OUT',
            rfid_in: 'RFID IN',
            rfid_out: 'RFID OUT',
            manual_mark: 'Manual Mark',
          };

          return (
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3 no-print">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <Lock className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Active &amp; Recent Devices
                    </h3>
                    <span className="px-2 py-0.5 rounded-full bg-slate-900 dark:bg-teal-900/60 text-white dark:text-teal-200 text-[10px] font-bold uppercase tracking-wider">
                      Owner Only
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Includes all logins and attendance punches from Principal, Teachers, Staff, and Drivers.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-nums">
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-semibold border border-emerald-200/70 dark:border-emerald-800/70">
                    Active Today: {activeTodayDevices}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold">
                    Recent Devices: {uniqueRecentDevices}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {roleTabs.map((t) => {
                    const count =
                      t.id === 'all'
                        ? loginDeviceLogs.length
                        : loginDeviceLogs.filter((l) => l.role === t.id).length;
                    const active = deviceRoleFilter === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setDeviceRoleFilter(t.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'bg-teal-700 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                        }`}
                      >
                        {t.label} ({count})
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  value={deviceSearch}
                  onChange={(e) => setDeviceSearch(e.target.value)}
                  placeholder="Search name, device, location..."
                  className="w-full sm:w-56 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                />
              </div>

              {filteredDeviceLogs.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-3 px-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800">
                  {loginDeviceLogs.length === 0
                    ? 'No device login logs recorded yet. As Principal, Teachers, Staff, or Drivers sign in or punch attendance, their device name and location will appear here automatically.'
                    : 'No login logs match the selected role or search.'}
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-slate-800 max-h-96 overflow-y-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 z-10">
                      <tr className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200/80 dark:border-slate-800 text-[11px] text-slate-500 uppercase tracking-wide">
                        <th className="py-2.5 px-3 font-semibold">Device</th>
                        <th className="py-2.5 px-3 font-semibold">Person</th>
                        <th className="py-2.5 px-3 font-semibold">Event</th>
                        <th className="py-2.5 px-3 font-semibold">Where / Location</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Date &amp; Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredDeviceLogs.map((log) => {
                        const isMobile = /Android|iPhone|iPad/i.test(log.deviceName);
                        const isToday = log.date === todayStr;
                        return (
                          <tr
                            key={log.id}
                            className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                          >
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-1.5 font-medium text-slate-900 dark:text-white">
                                {isMobile ? (
                                  <Smartphone className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                                ) : (
                                  <Monitor className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                                )}
                                <span className="truncate max-w-[200px]" title={log.deviceName}>
                                  {log.deviceName}
                                </span>
                                {isToday && (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 text-[9px] font-bold uppercase shrink-0">
                                    Active
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              <p className="font-semibold text-slate-800 dark:text-slate-200">
                                {log.staffName}
                              </p>
                              <p className="text-[10px] font-mono-nums text-slate-500">
                                #{log.empId} · {ROLE_SHORT_LABELS[log.role] || log.role}
                              </p>
                            </td>
                            <td className="py-2.5 px-3">
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] font-semibold whitespace-nowrap">
                                {eventLabels[log.eventType] || log.eventType}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-[11px] text-slate-600 dark:text-slate-300 max-w-[220px]">
                              <span className="break-words" title={log.locationText}>
                                {log.locationText || '--'}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono-nums text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                              <span className="block font-semibold text-slate-800 dark:text-slate-200">
                                {log.time ? formatTime12h(log.time) : '--:--'}
                              </span>
                              <span className="text-[10px] text-slate-500">{log.date}</span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          );
        })()}

        {/* Website & Fee Control sections are directly accessible from the Quick Menu sidebar */}

        {/* Add New Staff / Teacher / Driver Member */}
        {showRegister && (
        <form
          onSubmit={handleAddRosterMember}
          className="pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3 items-end no-print"
        >
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Emp No.
            </label>
            <input
              type="text"
              required
              maxLength={24}
              value={rEmpNo}
              onChange={(e) => setREmpNo(e.target.value.toUpperCase())}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Full Name
            </label>
            <input
              type="text"
              required
              maxLength={80}
              value={rName}
              onChange={(e) => setRName(e.target.value)}
              placeholder="NEW STAFF"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Role
            </label>
            <select
              value={rRole}
              onChange={(e) => setRRole(e.target.value as UserRole)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
            >
              <option value="teacher">Teacher</option>
              <option value="staff">Staff</option>
              <option value="driver">Driver</option>
              <option value="principal">Principal</option>
              <option value="owner">Owner</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Department
            </label>
            <input
              type="text"
              required
              maxLength={60}
              value={rDept}
              onChange={(e) => setRDept(e.target.value)}
              placeholder="SCIENCE / MATH"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              RFID Card
            </label>
            <input
              type="text"
              maxLength={24}
              value={rRfid}
              onChange={(e) => setRRfid(e.target.value)}
              placeholder="0005900000"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Phone (Optional)
            </label>
            <input
              type="tel"
              maxLength={24}
              value={rPhone}
              onChange={(e) => setRPhone(e.target.value)}
              placeholder="9876543210"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono-nums"
            />
          </div>
          <button
            type="submit"
            disabled={savingRoster}
            className="min-h-[36px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{savingRoster ? 'Adding...' : 'Add Staff'}</span>
          </button>
        </form>
        )}
      </section>
      )}

      {/* Everyday Saved Data & Full On-Demand Attendance Archive */}
      {showArchive && (
      <OwnerAttendanceArchiveSection
        selectedDate={selectedDate}
        recentAttendance={allAttendance}
        personnel={combinedPersonnel}
        leaves={allLeaves}
        holidays={holidays}
        weeklyOffDays={settings.weeklyOffDays}
        onLoadDateRange={onLoadAttendanceRange}
        onLoadAllSaved={onLoadAllAttendanceArchive}
        onSaveDaySnapshot={(dateStr) =>
          onSaveDaySnapshot(
            dateStr,
            enrichedRows
              .filter((r) => r.member.status === 'active')
              .map((r) => ({
                uid: r.effectiveAuthUid || r.member.id,
                empId: r.member.empNo,
                fullName: r.member.fullName,
                role: r.member.role,
                department: r.member.department,
              })),
          )
        }
      />
      )}

      {/* Pending Access Requests */}
      {showCredentials && pendingUsers.length > 0 && (
        <section className="bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 rounded-2xl p-6 no-print">
          <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4">
            Pending Access Requests ({pendingUsers.length})
          </h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {pendingUsers.map((u) => (
              <div
                key={u.uid}
                className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {u.fullName}{' '}
                    <span className="text-xs font-mono-nums text-slate-500">
                      ({u.empId})
                    </span>
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Requested Role: <strong>{ROLE_LABELS[u.role]}</strong> · {u.department} ·{' '}
                    {u.designation}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateUser(u.uid, {
                        ...u,
                        status: 'active',
                      })
                    }
                    className="min-h-[38px] px-4 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    Approve &amp; Activate
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateUser(u.uid, {
                        ...u,
                        status: 'suspended',
                      })
                    }
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                  >
                    Decline
                  </button>
                  {u.role !== 'owner' && u.uid !== currentUser.uid && (
                    <button
                      type="button"
                      onClick={() => openRemoveModalForUser(u)}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Pre-Approve / Add Personnel Invite + Shift Settings */}
      {(showCredentials || showTimings) && (
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start no-print">
        {showCredentials && (
        <div className={`${showTimings ? 'lg:col-span-7' : 'lg:col-span-12'} bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6`}>
          <div className="flex items-center gap-2 mb-4">
            <UserPlus className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Pre-Authorize Google Sign-In Invite
            </h3>
          </div>

          <form onSubmit={handleInviteSubmit} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Google Email Address
                </label>
                <input
                  type="email"
                  required
                  maxLength={160}
                  value={invEmail}
                  onChange={(e) => setInvEmail(e.target.value)}
                  placeholder="teacher@gmail.com"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={invName}
                  onChange={(e) => setInvName(e.target.value)}
                  placeholder="Staff full name"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Assigned Role
                </label>
                <select
                  value={invRole}
                  onChange={(e) => {
                    const r = e.target.value as UserRole;
                    setInvRole(r);
                    setInvDept(
                      r === 'driver'
                        ? 'DRIVER'
                        : r === 'teacher'
                          ? 'Academics'
                          : r === 'principal' || r === 'owner'
                            ? 'Management'
                            : 'Office',
                    );
                    setInvDesig(ROLE_LABELS[r]);
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                >
                  <option value="teacher">Teacher</option>
                  <option value="staff">Staff</option>
                  <option value="driver">Driver</option>
                  <option value="principal">Principal</option>
                  <option value="owner">Owner</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Emp No.
                </label>
                <input
                  type="text"
                  required
                  maxLength={24}
                  value={invEmpId}
                  onChange={(e) => setInvEmpId(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  RFID Card
                </label>
                <input
                  type="text"
                  maxLength={24}
                  value={invRfid}
                  onChange={(e) => setInvRfid(e.target.value)}
                  placeholder="000..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Department
                </label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={invDept}
                  onChange={(e) => setInvDept(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Designation
                </label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={invDesig}
                  onChange={(e) => setInvDesig(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {invRole === 'driver' ? 'Route Name' : 'Subject / Duty'}
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={invRouteOrSubj}
                  onChange={(e) => setInvRouteOrSubj(e.target.value)}
                  placeholder={invRole === 'driver' ? 'Purnea Route 1' : 'Mathematics'}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Bus No. (Drivers)
                </label>
                <input
                  type="text"
                  maxLength={40}
                  value={invBus}
                  onChange={(e) => setInvBus(e.target.value)}
                  placeholder="BR-11-PA-..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingInvite}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>{savingInvite ? 'Saving...' : 'Pre-Authorize Member'}</span>
            </button>
          </form>

          {invites.length > 0 && (
            <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">
                Pre-Authorized Invitations ({invites.length})
              </p>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {invites.map((inv) => (
                  <div
                    key={inv.id}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-white truncate">
                        {inv.fullName} · <span className="font-mono-nums">#{inv.empId}</span>
                        {inv.rfidCard ? ` · RFID ${inv.rfidCard}` : ''}
                      </p>
                      <p className="text-slate-500 truncate">
                        {inv.email} · {ROLE_LABELS[inv.role]}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteInvite(inv.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                      aria-label="Remove invite"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        )}

        {/* School Shift & Policy Settings */}
        {showTimings && (
        <div className={`${showCredentials ? 'lg:col-span-5' : 'lg:col-span-12'} bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6`}>
          <div className="flex items-center gap-2 mb-4">
            <Settings className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              School Shift &amp; Schedule Rules
            </h3>
          </div>

          <form onSubmit={handleSettingsSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                School Name
              </label>
              <input
                type="text"
                required
                maxLength={100}
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Campus Location
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={campusLocation}
                  onChange={(e) => setCampusLocation(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Academic Year
                </label>
                <input
                  type="text"
                  required
                  maxLength={20}
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                School Motto
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={motto}
                onChange={(e) => setMotto(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                School WhatsApp Group Link (Optional)
              </label>
              <input
                type="url"
                maxLength={200}
                value={whatsappGroupUrl}
                onChange={(e) => setWhatsappGroupUrl(e.target.value)}
                placeholder="https://chat.whatsapp.com/..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
              />
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Shown as a quick &quot;Open School Group&quot; shortcut after teachers, staff, and drivers punch IN/OUT with GPS.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Shift Start (Coming)
                </label>
                <input
                  type="time"
                  required
                  value={defaultShiftStart}
                  onChange={(e) => setDefaultShiftStart(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Shift End (Going)
                </label>
                <input
                  type="time"
                  required
                  value={defaultShiftEnd}
                  onChange={(e) => setDefaultShiftEnd(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Grace (min)
                </label>
                <input
                  type="number"
                  min={0}
                  max={120}
                  required
                  value={Number.isFinite(defaultGrace) ? defaultGrace : 0}
                  onChange={(e) => setDefaultGrace(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono-nums"
                />
              </div>
            </div>

            {settingsSavedMsg && (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>School shift rules updated.</span>
              </p>
            )}

            <button
              type="submit"
              disabled={savingSettings}
              className="w-full min-h-[44px] py-2.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{savingSettings ? 'Saving...' : 'Save School Settings'}</span>
            </button>
          </form>
        </div>
        )}
      </section>
      )}

      {/* Weekly Off Days & School Holidays Calendar Management */}
      {showHolidays && (
      <OwnerHolidaysSection
        weeklyOffDays={settings.weeklyOffDays}
        onSaveWeeklyOffDays={onSaveWeeklyOffDays}
        holidays={holidays}
        onAddHolidays={onAddHolidays}
        onDeleteHoliday={onDeleteHoliday}
      />
      )}

      {/* Activated Login Accounts & Role Control */}
      {showCredentials && (
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 no-print">
        <div className="flex items-center justify-between gap-4 mb-4">
          <div className="flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Activated Portal Accounts &amp; Role Control ({allUsers.length})
            </h3>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <th className="py-2.5 pr-4 font-medium">Name &amp; IDs</th>
                <th className="py-2.5 pr-4 font-medium">Department &amp; Contact</th>
                <th className="py-2.5 pr-4 font-medium">Role</th>
                <th className="py-2.5 font-medium text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {allUsers.map((u) => {
                const isSelf = u.uid === currentUser.uid;
                const c = allContacts[u.uid];
                return (
                  <tr key={u.uid}>
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {u.fullName}{' '}
                        {isSelf && <span className="text-xs text-teal-700">(You)</span>}
                      </p>
                      <p className="text-xs font-mono-nums text-slate-500">
                        Emp #{u.empId}
                        {u.portalLoginId ? ` · Login ID ${u.portalLoginId}` : ''}
                        {u.rfidCard ? ` · RFID ${u.rfidCard}` : ''}
                      </p>
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-600 dark:text-slate-300">
                      <p>
                        {u.department} · {u.designation}
                      </p>
                      {(c?.email || c?.phone) && (
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {c.email}
                          {c.phone ? ` · ${c.phone}` : ''}
                        </p>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      <select
                        value={u.role}
                        disabled={isSelf}
                        onChange={(e) =>
                          onUpdateUser(u.uid, {
                            ...u,
                            role: e.target.value as UserRole,
                          })
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-medium disabled:opacity-60"
                      >
                        <option value="owner">Owner</option>
                        <option value="principal">Principal</option>
                        <option value="teacher">Teacher</option>
                        <option value="staff">Staff</option>
                        <option value="driver">Driver</option>
                      </select>
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <select
                          value={u.status}
                          disabled={isSelf}
                          onChange={(e) =>
                            onUpdateUser(u.uid, {
                              ...u,
                              status: e.target.value as 'active' | 'pending' | 'suspended',
                            })
                          }
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-medium disabled:opacity-60"
                        >
                          <option value="active">Active</option>
                          <option value="pending">Pending</option>
                          <option value="suspended">Suspended</option>
                        </select>
                        {!isSelf && u.role !== 'owner' && (
                          <button
                            type="button"
                            onClick={() => openRemoveModalForUser(u)}
                            className="p-2 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                            title={`Permanently remove ${u.fullName}`}
                            aria-label={`Permanently remove ${u.fullName}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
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
      )}

      {/* School-Wide Work Logs Feed */}
      {showLogs && (
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 no-print">
        <div className="flex items-center gap-2 mb-4">
          <Shield className="w-4 h-4 text-teal-700 dark:text-teal-400" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            All Teacher, Driver &amp; Staff Logs ({allWorkLogs.length})
          </h3>
        </div>
        {allWorkLogs.length === 0 ? (
          <p className="py-6 text-sm text-slate-500 dark:text-slate-400 text-center">
            No daily class, bus trip, or campus duty logs submitted yet.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {allWorkLogs.slice(0, 15).map((log) => (
              <div
                key={log.id}
                className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {log.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {log.staffName} ({ROLE_SHORT_LABELS[log.role]}) · {log.date}
                    {log.metricPrimary ? ` · ${log.metricPrimary}` : ''}
                  </p>
                </div>
                <span className="text-xs font-semibold capitalize text-teal-700 dark:text-teal-400">
                  {log.status.replace('_', ' ')}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
      )}

      {/* Employee Full Data + Make ID & Password Modal */}
      {editingMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs no-print">
          <div className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div>
                <p className="text-xs font-mono-nums font-bold text-teal-700 dark:text-teal-400">
                  Employee No. #{editingMember.empNo}
                </p>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {editingMember.fullName} — Full Profile &amp; Login ID / Password
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateIdAndPassword} className="mt-5 space-y-4">
              {/* Credentials Box */}
              <div className="p-4 rounded-2xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-teal-900 dark:text-teal-200 flex items-center gap-1.5">
                    <KeyRound className="w-4 h-4" />
                    Portal Sign-In ID &amp; Password
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditPassword(generateReadablePassword())}
                    className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Generate Password</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Portal Login ID
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={32}
                      value={editLoginId}
                      onChange={(e) => setEditLoginId(e.target.value.toUpperCase())}
                      placeholder="NES-01"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono-nums font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Password (min 6 chars)
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type={editShowPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        maxLength={64}
                        value={editPassword}
                        onChange={(e) => setEditPassword(e.target.value)}
                        className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono-nums"
                      />
                      <button
                        type="button"
                        onClick={() => setEditShowPassword((s) => !s)}
                        className="px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium cursor-pointer"
                      >
                        {editShowPassword ? 'Hide' : 'Show'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Full Profile Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Role
                  </label>
                  <select
                    value={editRole}
                    onChange={(e) => setEditRole(e.target.value as UserRole)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                  >
                    <option value="principal">Principal</option>
                    <option value="teacher">Teacher</option>
                    <option value="staff">Staff</option>
                    <option value="driver">Driver</option>
                    <option value="owner">Owner</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Department
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={editDept}
                    onChange={(e) => setEditDept(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Designation
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={editDesig}
                    onChange={(e) => setEditDesig(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    RFID Card
                  </label>
                  <input
                    type="text"
                    maxLength={24}
                    value={editRfid}
                    onChange={(e) => setEditRfid(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    maxLength={24}
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    placeholder="9876543210"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Linked Email (Optional)
                  </label>
                  <input
                    type="email"
                    maxLength={160}
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    placeholder="staff@gmail.com"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {editRole === 'driver' ? 'Bus No.' : 'Subject / Duty'}
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={editRole === 'driver' ? editBus : editSubjectOrRoute}
                    onChange={(e) =>
                      editRole === 'driver'
                        ? setEditBus(e.target.value)
                        : setEditSubjectOrRoute(e.target.value)
                    }
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                </div>
              </div>

              <div className="pt-3 flex flex-col sm:flex-row gap-2.5">
                <button
                  type="submit"
                  disabled={savingCredentials}
                  className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>
                    {savingCredentials
                      ? 'Creating...'
                      : editingMember.authUid
                        ? 'Update Profile & Issue New ID/Password'
                        : 'Create Login ID & Password'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={savingCredentials}
                  onClick={handleSaveFullProfileOnly}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>Save Details Only</span>
                </button>
                {editingMember.role !== 'owner' && editingMember.authUid !== currentUser.uid && (
                  <button
                    type="button"
                    disabled={savingCredentials}
                    onClick={() => {
                      const matched = enrichedRows.find((r) => r.member.id === editingMember.id);
                      if (matched) {
                        openRemoveModalForRow(matched);
                      } else {
                        setRemoveModalError(null);
                        setRemoveIncludeHistory(true);
                        setRemoveTarget({
                          rosterId: editingMember.id,
                          empNo: editingMember.empNo,
                          fullName: editingMember.fullName,
                          role: editingMember.role,
                          department: editingMember.department,
                          authUids: editingMember.authUid ? [editingMember.authUid] : [],
                          linkedEmails: editingMember.linkedEmail
                            ? [editingMember.linkedEmail]
                            : [],
                        });
                      }
                    }}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Remove Permanently</span>
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Dual-Mode: Set Attendance Time OR Permanent Fixed Entry & Exit Schedule Modal */}
      {timeModalTarget && (() => {
        const activeSched = getEffectiveSchedule(settings, {
          fixedEntryTime: timeModalTarget.fixedEntryTime,
          fixedExitTime: timeModalTarget.fixedExitTime,
        });
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs no-print">
            <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-xl">
              <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <p className="text-xs font-mono-nums font-bold text-teal-700 dark:text-teal-400">
                    Employee #{timeModalTarget.member.empNo} · {ROLE_LABELS[timeModalTarget.member.role]}
                  </p>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    {timeModalTarget.member.fullName}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {activeSched.hasCustomFixedTime ? 'Fixed Schedule: ' : 'School Schedule: '}
                    {formatTime12h(activeSched.shiftStartTime)} – {formatTime12h(activeSched.shiftEndTime)}{' '}
                    ({activeSched.graceMinutes === 0 ? 'Strict 0m Grace' : `Grace ${activeSched.graceMinutes}m`})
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

              {/* Mode Switcher */}
              <div className="mt-4 grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-slate-950 rounded-xl">
                <button
                  type="button"
                  onClick={() => setTimeModalMode('schedule')}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    timeModalMode === 'schedule'
                      ? 'bg-indigo-700 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Fix Entry &amp; Exit Schedule
                </button>
                <button
                  type="button"
                  onClick={() => setTimeModalMode('attendance')}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    timeModalMode === 'attendance'
                      ? 'bg-teal-700 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Set Date Entry / Exit Time
                </button>
              </div>

              <form onSubmit={handleSaveMemberTime} className="mt-5 space-y-4">
                {timeModalMode === 'schedule' ? (
                  <div className="space-y-4">
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Assign a permanent fixed Entry Time &amp; Exit Time for{' '}
                      <strong>{timeModalTarget.member.fullName}</strong>. Arriving after Fixed Entry Time automatically marks <strong>LATE</strong>, and punching out calculates total Working Hours.
                    </p>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-teal-700 dark:text-teal-400 mb-1">
                          Fixed Entry Time
                        </label>
                        <input
                          type="time"
                          required
                          value={memberFixedEntry}
                          onChange={(e) => setMemberFixedEntry(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono-nums font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-indigo-700 dark:text-indigo-400 mb-1">
                          Fixed Exit Time
                        </label>
                        <input
                          type="time"
                          required
                          value={memberFixedExit}
                          onChange={(e) => setMemberFixedExit(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono-nums font-bold"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          Date
                        </label>
                        <input
                          type="date"
                          required
                          value={timeDate}
                          onChange={(e) => setTimeDate(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                          Attendance Status
                        </label>
                        <select
                          value={timeStatus}
                          onChange={(e) => setTimeStatus(e.target.value as AttendanceStatus)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                        >
                          <option value="present">Present (Auto-Late if past entry)</option>
                          <option value="late">Late</option>
                          <option value="half_day">Half Day</option>
                          <option value="leave">Approved Leave</option>
                          <option value="absent">Not Coming (Absent)</option>
                        </select>
                      </div>
                    </div>

                    {timeStatus !== 'absent' && timeStatus !== 'leave' && (
                      <div className="space-y-3">
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                                Entry Time (IN)
                              </label>
                              <button
                                type="button"
                                onClick={() => setTimeIn(getCurrentHHMM())}
                                className="text-[11px] font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                              >
                                Now
                              </button>
                            </div>
                            <input
                              type="time"
                              required
                              value={timeIn}
                              onChange={(e) => setTimeIn(e.target.value)}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono-nums font-bold"
                            />
                            <button
                              type="button"
                              onClick={() => setTimeIn(activeSched.shiftStartTime)}
                              className="mt-1 text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                            >
                              Use Fixed Entry ({formatTime12h(activeSched.shiftStartTime)})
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
                                  onClick={() => setTimeOut(getCurrentHHMM())}
                                  className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-400 hover:underline cursor-pointer"
                                >
                                  Now
                                </button>
                                {timeOut && (
                                  <button
                                    type="button"
                                    onClick={() => setTimeOut('')}
                                    className="text-[11px] text-slate-400 hover:text-rose-600 cursor-pointer"
                                  >
                                    Clear
                                  </button>
                                )}
                              </div>
                            </div>
                            <input
                              type="time"
                              value={timeOut}
                              onChange={(e) => setTimeOut(e.target.value)}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono-nums font-bold"
                            />
                            <button
                              type="button"
                              onClick={() => setTimeOut(activeSched.shiftEndTime)}
                              className="mt-1 text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                            >
                              Use Fixed Exit ({formatTime12h(activeSched.shiftEndTime)})
                            </button>
                          </div>
                        </div>

                        {/* Live Auto-Late & Working Hours Preview */}
                        {timeIn && (() => {
                          const previewIn = calculatePunchInMetrics(timeIn, activeSched);
                          const previewOut = timeOut
                            ? calculatePunchOutMetrics(timeIn, timeOut, activeSched)
                            : null;
                          const willBeLate =
                            timeStatus === 'late' ||
                            (timeStatus === 'present' && previewIn.status === 'late');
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
                                  ? `LATE (+${previewIn.lateByMinutes}m past ${formatTime12h(activeSched.shiftStartTime)})`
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
                        value={timeNotes}
                        onChange={(e) => setTimeNotes(e.target.value)}
                        placeholder="e.g. Gate entry log / half-day permission"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                      />
                    </div>
                  </>
                )}

                {timeModalError && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{timeModalError}</span>
                  </div>
                )}

                <div className="pt-2 flex flex-wrap gap-2.5">
                  <button
                    type="submit"
                    disabled={savingTime}
                    className={`flex-1 min-h-[44px] px-4 py-2.5 rounded-xl disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer ${
                      timeModalMode === 'schedule'
                        ? 'bg-indigo-700 hover:bg-indigo-800'
                        : 'bg-teal-700 hover:bg-teal-800'
                    }`}
                  >
                    <Save className="w-4 h-4" />
                    <span>
                      {savingTime
                        ? 'Saving...'
                        : timeModalMode === 'schedule'
                          ? 'Save Fixed Entry & Exit'
                          : 'Save Attendance Time'}
                    </span>
                  </button>
                  {timeModalMode === 'schedule' &&
                    (timeModalTarget.fixedEntryTime || timeModalTarget.fixedExitTime) && (
                      <button
                        type="button"
                        disabled={savingTime}
                        onClick={async () => {
                          setSavingTime(true);
                          setTimeModalError(null);
                          try {
                            await onSaveFixedSchedule([timeModalTarget.member], '', '');
                            setActionMsg(
                              `Reset ${timeModalTarget.member.fullName} to School Default schedule.`,
                            );
                            setTimeModalTarget(null);
                          } catch (err) {
                            setTimeModalError(
                              err instanceof Error ? err.message : 'Unable to reset schedule.',
                            );
                          } finally {
                            setSavingTime(false);
                          }
                        }}
                        className="min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                      >
                        Reset Default
                      </button>
                    )}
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
        );
      })()}

      {/* Permanent Removal Confirmation Modal */}
      {removeTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs no-print">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900 rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-mono-nums font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wide">
                    Permanent Removal · #{removeTarget.empNo}
                  </p>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    Remove {removeTarget.fullName}?
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {ROLE_LABELS[removeTarget.role]} · {removeTarget.department}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={removingMember}
                onClick={() => setRemoveTarget(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Close permanent removal dialog"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-rose-50/80 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/70 text-xs text-rose-900 dark:text-rose-200 space-y-1.5">
              <p className="font-semibold">
                This action permanently deletes this {ROLE_SHORT_LABELS[removeTarget.role]} from the Owner Portal:
              </p>
              <ul className="list-disc pl-4 space-y-1 text-rose-800 dark:text-rose-300">
                <li>Removes them from the school roster, RFID directory, and daily register.</li>
                <li>Deletes their portal account, ID/Password access, and any Google invite.</li>
              </ul>
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={removeIncludeHistory}
                onChange={(e) => setRemoveIncludeHistory(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
              />
              <span>
                <strong>Also delete all past attendance, leave requests, and work logs</strong> for{' '}
                {removeTarget.fullName} (cannot be undone).
              </span>
            </label>

            {removeModalError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{removeModalError}</span>
              </div>
            )}

            <div className="pt-1 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={removingMember}
                onClick={() => setRemoveTarget(null)}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={removingMember}
                onClick={handleConfirmPermanentRemove}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{removingMember ? 'Removing...' : 'Remove Permanently'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Owner-Only Official Photo Modal */}
      {photoTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Official ID Photo
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  #{photoTarget.empNo} · {photoTarget.fullName} ({ROLE_SHORT_LABELS[photoTarget.role]})
                </p>
              </div>
              <button
                type="button"
                disabled={photoBusy}
                onClick={() => setPhotoTarget(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col items-center gap-3 py-2">
              <div className="w-32 h-32 rounded-2xl border-2 border-teal-700 overflow-hidden bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                {photoPreview ? (
                  <img
                    src={photoPreview}
                    alt={photoTarget.fullName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-3xl font-bold text-teal-800 dark:text-teal-300">
                    {(photoTarget.fullName || 'S')
                      .split(' ')
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((s) => s[0])
                      .join('')
                      .toUpperCase()}
                  </span>
                )}
              </div>

              <label className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-2 cursor-pointer transition-colors">
                <Camera className="w-3.5 h-3.5" />
                <span>{photoPreview ? 'Choose Another Photo' : 'Upload / Take Photo'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    setPhotoError(null);
                    setPhotoBusy(true);
                    try {
                      const compressed = await compressProfilePhoto(file);
                      setPhotoPreview(compressed);
                    } catch (err) {
                      setPhotoError(
                        err instanceof Error ? err.message : 'Unable to process this photo.',
                      );
                    } finally {
                      setPhotoBusy(false);
                    }
                  }}
                />
              </label>

              <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center">
                Shown on Official ID Card &amp; portal. Only the Owner can add, change, or remove photos.
              </p>
            </div>

            {photoError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{photoError}</span>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-1">
              {staffPhotos[staffPhotoKey(photoTarget.empNo)] && onDeleteStaffPhoto ? (
                <button
                  type="button"
                  disabled={photoBusy}
                  onClick={async () => {
                    setPhotoBusy(true);
                    setPhotoError(null);
                    try {
                      await onDeleteStaffPhoto(photoTarget.empNo);
                      setActionMsg(`Removed official photo for ${photoTarget.fullName}.`);
                      setPhotoTarget(null);
                    } catch (err) {
                      setPhotoError(
                        err instanceof Error ? err.message : 'Unable to remove photo.',
                      );
                    } finally {
                      setPhotoBusy(false);
                    }
                  }}
                  className="min-h-[40px] px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove</span>
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={photoBusy}
                  onClick={() => setPhotoTarget(null)}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={
                    photoBusy ||
                    !photoPreview ||
                    !onSaveStaffPhoto ||
                    photoPreview === (staffPhotos[staffPhotoKey(photoTarget.empNo)] || '')
                  }
                  onClick={async () => {
                    if (!onSaveStaffPhoto || !photoPreview) return;
                    setPhotoBusy(true);
                    setPhotoError(null);
                    try {
                      await onSaveStaffPhoto(photoTarget.empNo, photoPreview);
                      setActionMsg(`Saved official photo for ${photoTarget.fullName} (shown on Official ID Card).`);
                      setPhotoTarget(null);
                    } catch (err) {
                      setPhotoError(
                        err instanceof Error ? err.message : 'Unable to save photo.',
                      );
                    } finally {
                      setPhotoBusy(false);
                    }
                  }}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{photoBusy ? 'Saving...' : 'Save Photo'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
