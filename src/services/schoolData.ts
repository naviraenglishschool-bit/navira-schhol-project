import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import {
  db,
  getDefaultPortalLoginId,
  handleFirestoreError,
  OperationType,
  provisionStaffCredentialsInAuth,
} from '../firebase';
import { DEFAULT_SCHOOL_ROSTER } from '../data/schoolRoster';
import {
  AdmissionEnquiry,
  AttendanceRecord,
  AttendanceStatus,
  BOOTSTRAPPED_OWNER_EMAIL,
  DEFAULT_PUBLIC_SITE_CONFIG,
  DEFAULT_SITE_FEE_TABLE,
  DEFAULT_SITE_LEADERS,
  FeeParticular,
  FeePaymentStatus,
  FeeReceipt,
  FIELD_LIMITS,
  GeneratedCredentialSlip,
  HolidayCategory,
  InviteRecord,
  LeaveRequest,
  LeaveType,
  LoginDeviceEventType,
  LoginDeviceLog,
  Notice,
  PublicSiteConfig,
  ROLE_LABELS,
  RosterMember,
  SchoolHoliday,
  SchoolSettings,
  SiteFeeRow,
  SiteGalleryCategory,
  SiteGalleryPost,
  SiteLeader,
  UserPrivateContact,
  UserProfile,
  UserRole,
  WorkLog,
  WorkLogStatus,
  WorkLogType,
} from '../types';
import {
  calculatePunchInMetrics,
  calculatePunchOutMetrics,
  getCurrentHHMM,
  getDeviceDisplayName,
  getEffectiveSchedule,
  getMonthKey,
  getTodayDateStr,
  isValidHHMM,
  sanitizeEmpId,
  sanitizeStr,
} from '../utils/dateAndTime';
import { normalizeWhatsAppGroupUrl } from '../utils/whatsapp';

export const DEFAULT_SCHOOL_SETTINGS: SchoolSettings = {
  schoolName: 'Navira English School',
  campusLocation: 'Gariya Balua, Purnea',
  motto: 'Enter To Learn',
  shiftStartTime: '07:00',
  shiftEndTime: '13:00',
  graceMinutes: 0,
  academicYear: '2026-27',
  updatedBy: 'system',
};

export async function loadSchoolSettings(): Promise<SchoolSettings> {
  const path = 'schoolSettings/main';
  try {
    const snap = await getDoc(doc(db, 'schoolSettings', 'main'));
    if (snap.exists()) {
      return snap.data() as SchoolSettings;
    }
    return DEFAULT_SCHOOL_SETTINGS;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

const DEFAULT_ROSTER_EMP_NOS = new Set(
  DEFAULT_SCHOOL_ROSTER.map((m) => m.empNo.toUpperCase()),
);

function parseRemovedEmpNos(raw?: string): Set<string> {
  if (!raw) return new Set();
  return new Set(
    raw
      .split(',')
      .map((s) => sanitizeEmpId(s))
      .filter(Boolean),
  );
}

function serializeRemovedEmpNos(set: Set<string>): string {
  return Array.from(set).sort().join(',').slice(0, 1000);
}

export async function saveSchoolSettings(
  uid: string,
  settings: Omit<SchoolSettings, 'updatedBy' | 'updatedAt'>,
): Promise<void> {
  const path = 'schoolSettings/main';
  const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (!timeRegex.test(settings.shiftStartTime)) {
    throw new Error('Please choose a valid Entry Time (HH:MM).');
  }
  if (!timeRegex.test(settings.shiftEndTime)) {
    throw new Error('Please choose a valid Out Time (HH:MM).');
  }

  const rawName = sanitizeStr(settings.schoolName, FIELD_LIMITS.schoolName.max);
  const rawLocation = sanitizeStr(settings.campusLocation, FIELD_LIMITS.campusLocation.max);
  const rawMotto = sanitizeStr(settings.motto, FIELD_LIMITS.motto.max);
  const rawYear = sanitizeStr(settings.academicYear, FIELD_LIMITS.academicYear.max);
  const numericGrace = Number(settings.graceMinutes);
  const safeGrace = Number.isFinite(numericGrace)
    ? Math.max(0, Math.min(120, Math.round(numericGrace)))
    : 0;

  try {
    const existingSnap = await getDoc(doc(db, 'schoolSettings', 'main'));
    const existingRemoved = existingSnap.exists()
      ? (existingSnap.data() as Partial<SchoolSettings>).removedDefaultEmpNos || ''
      : '';
    const existingWhatsappUrl = existingSnap.exists()
      ? (existingSnap.data() as Partial<SchoolSettings>).whatsappGroupUrl || ''
      : '';
    const existingWeeklyOff = existingSnap.exists()
      ? (existingSnap.data() as Partial<SchoolSettings>).weeklyOffDays
      : undefined;
    const removedDefaultEmpNos =
      settings.removedDefaultEmpNos !== undefined
        ? settings.removedDefaultEmpNos
        : existingRemoved;
    const whatsappGroupUrl =
      settings.whatsappGroupUrl !== undefined
        ? normalizeWhatsAppGroupUrl(settings.whatsappGroupUrl)
        : existingWhatsappUrl;
    const rawWeeklyOff =
      settings.weeklyOffDays !== undefined
        ? settings.weeklyOffDays
        : existingWeeklyOff !== undefined
          ? existingWeeklyOff
          : '0';
    const weeklyOffDays = rawWeeklyOff
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^[0-6]$/.test(s))
      .filter((v, idx, arr) => arr.indexOf(v) === idx)
      .sort()
      .join(',');

    const payload = {
      schoolName: rawName.length >= 2 ? rawName : 'Navira English School',
      campusLocation: rawLocation.length >= 2 ? rawLocation : 'Gariya Balua, Purnea',
      motto: rawMotto.length >= 2 ? rawMotto : 'Enter To Learn',
      shiftStartTime: settings.shiftStartTime,
      shiftEndTime: settings.shiftEndTime,
      graceMinutes: safeGrace,
      academicYear: rawYear.length >= 4 ? rawYear : '2026-27',
      removedDefaultEmpNos,
      whatsappGroupUrl,
      weeklyOffDays,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    };

    if (existingSnap.exists()) {
      await updateDoc(doc(db, 'schoolSettings', 'main'), payload);
    } else {
      await setDoc(doc(db, 'schoolSettings', 'main'), payload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveWeeklyOffDays(uid: string, weeklyOffDays: string): Promise<void> {
  const path = 'schoolSettings/main';
  const normalized = weeklyOffDays
    .split(',')
    .map((s) => s.trim())
    .filter((s) => /^[0-6]$/.test(s))
    .filter((v, idx, arr) => arr.indexOf(v) === idx)
    .sort()
    .join(',');

  try {
    const ref = doc(db, 'schoolSettings', 'main');
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        weeklyOffDays: normalized,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        schoolName: DEFAULT_SCHOOL_SETTINGS.schoolName,
        campusLocation: DEFAULT_SCHOOL_SETTINGS.campusLocation,
        motto: DEFAULT_SCHOOL_SETTINGS.motto,
        shiftStartTime: DEFAULT_SCHOOL_SETTINGS.shiftStartTime,
        shiftEndTime: DEFAULT_SCHOOL_SETTINGS.shiftEndTime,
        graceMinutes: DEFAULT_SCHOOL_SETTINGS.graceMinutes,
        academicYear: DEFAULT_SCHOOL_SETTINGS.academicYear,
        weeklyOffDays: normalized,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function loadUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function loadPrivateContact(uid: string): Promise<UserPrivateContact | null> {
  const path = `users/${uid}/private/contact`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'contact'));
    if (!snap.exists()) return null;
    return snap.data() as UserPrivateContact;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function checkInviteForEmail(email: string): Promise<InviteRecord | null> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return null;
  const path = `invites/${normalized}`;
  try {
    const snap = await getDoc(doc(db, 'invites', normalized));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<InviteRecord, 'id'>) };
  } catch {
    return null;
  }
}

export async function ensureOwnerBootstrapped(firebaseUser: User): Promise<UserProfile | null> {
  const email = (firebaseUser.email || '').trim().toLowerCase();
  if (email !== BOOTSTRAPPED_OWNER_EMAIL || !firebaseUser.emailVerified) {
    return null;
  }

  const existing = await loadUserProfile(firebaseUser.uid);
  if (existing) {
    return existing;
  }

  const profilePath = `users/${firebaseUser.uid}`;
  const fullName = sanitizeStr(firebaseUser.displayName || 'School Owner', FIELD_LIMITS.fullName.max);
  const photoUrl = sanitizeStr(firebaseUser.photoURL || '', FIELD_LIMITS.photoUrl.max);

  const newProfile: Omit<UserProfile, 'createdAt' | 'updatedAt'> = {
    uid: firebaseUser.uid,
    empId: 'NES-001',
    rfidCard: '',
    fullName: fullName.length >= 2 ? fullName : 'School Owner',
    role: 'owner',
    department: 'Management',
    designation: 'School Owner & Director',
    subjectOrRoute: 'All Campus Operations',
    busNumber: '',
    bloodGroup: 'O+',
    status: 'active',
    photoUrl,
  };

  try {
    await setDoc(doc(db, 'users', firebaseUser.uid), {
      ...newProfile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, profilePath);
  }

  try {
    await setDoc(doc(db, 'users', firebaseUser.uid, 'private', 'contact'), {
      uid: firebaseUser.uid,
      email,
      phone: '',
      address: 'Gariya Balua, Purnea',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${firebaseUser.uid}/private/contact`);
  }

  try {
    const settingsSnap = await getDoc(doc(db, 'schoolSettings', 'main'));
    if (!settingsSnap.exists()) {
      await saveSchoolSettings(firebaseUser.uid, DEFAULT_SCHOOL_SETTINGS);
    }
  } catch {
    // non-fatal
  }

  return await loadUserProfile(firebaseUser.uid);
}

export async function claimInviteOrSubmitRequest(
  firebaseUser: User,
  form: {
    fullName: string;
    role: Exclude<UserRole, 'owner'>;
    department: string;
    designation: string;
    subjectOrRoute: string;
    busNumber: string;
    bloodGroup: string;
    phone: string;
    address: string;
  },
  invite: InviteRecord | null,
): Promise<UserProfile> {
  const uid = firebaseUser.uid;
  const email = (firebaseUser.email || '').trim().toLowerCase();
  const profilePath = `users/${uid}`;

  const empId = invite
    ? sanitizeEmpId(invite.empId)
    : sanitizeEmpId(`NES-${uid.slice(0, 5).toUpperCase()}`);

  const profilePayload = {
    uid,
    empId: empId.length >= 2 ? empId : 'NES-NEW',
    rfidCard: sanitizeStr(invite?.rfidCard || '', FIELD_LIMITS.rfidCard.max),
    fullName: sanitizeStr(invite?.fullName || form.fullName || firebaseUser.displayName || 'Staff Member', FIELD_LIMITS.fullName.max),
    role: invite ? invite.role : form.role,
    department: sanitizeStr(invite?.department || form.department || 'General', FIELD_LIMITS.department.max),
    designation: sanitizeStr(invite?.designation || form.designation || 'Staff Member', FIELD_LIMITS.designation.max),
    subjectOrRoute: sanitizeStr(invite?.subjectOrRoute || form.subjectOrRoute || '', FIELD_LIMITS.subjectOrRoute.max),
    busNumber: sanitizeStr(invite?.busNumber || form.busNumber || '', FIELD_LIMITS.busNumber.max),
    bloodGroup: sanitizeStr(form.bloodGroup || '', FIELD_LIMITS.bloodGroup.max),
    status: invite ? 'active' : 'pending',
    photoUrl: sanitizeStr(firebaseUser.photoURL || '', FIELD_LIMITS.photoUrl.max),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid), profilePayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, profilePath);
  }

  try {
    await setDoc(doc(db, 'users', uid, 'private', 'contact'), {
      uid,
      email: sanitizeStr(email, FIELD_LIMITS.email.max),
      phone: sanitizeStr(form.phone, FIELD_LIMITS.phone.max),
      address: sanitizeStr(form.address, FIELD_LIMITS.address.max),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}/private/contact`);
  }

  const created = await loadUserProfile(uid);
  if (!created) {
    throw new Error('Profile created but could not be reloaded.');
  }
  return created;
}

export async function updateOwnContactAndProfile(
  uid: string,
  updates: { fullName: string; bloodGroup: string; phone: string; address: string; email: string; photoUrl?: string },
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      fullName: sanitizeStr(updates.fullName, FIELD_LIMITS.fullName.max),
      bloodGroup: sanitizeStr(updates.bloodGroup, FIELD_LIMITS.bloodGroup.max),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'users', uid, 'private', 'contact'), {
      uid,
      email: sanitizeStr(updates.email, FIELD_LIMITS.email.max),
      phone: sanitizeStr(updates.phone, FIELD_LIMITS.phone.max),
      address: sanitizeStr(updates.address, FIELD_LIMITS.address.max),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function loadMyAttendance(uid: string): Promise<AttendanceRecord[]> {
  const path = 'attendance';
  try {
    const q = query(
      collection(db, path),
      where('uid', '==', uid),
      limit(500),
    );
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AttendanceRecord, 'id'>) }));
    return rows.sort((a, b) => b.date.localeCompare(a.date));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function loadAllAttendance(limitCount = 300): Promise<AttendanceRecord[]> {
  const path = 'attendance';
  try {
    const q = query(collection(db, path), orderBy('date', 'desc'), limit(limitCount));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AttendanceRecord, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function loadAttendanceByDateRange(
  startDate: string,
  endDate: string,
  limitCount = 2000,
): Promise<AttendanceRecord[]> {
  const path = 'attendance';
  const cleanStart = startDate <= endDate ? startDate : endDate;
  const cleanEnd = startDate <= endDate ? endDate : startDate;
  try {
    const q = query(
      collection(db, path),
      where('date', '>=', cleanStart),
      where('date', '<=', cleanEnd),
      orderBy('date', 'desc'),
      limit(limitCount),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<AttendanceRecord, 'id'>) }))
      .sort((a, b) => b.date.localeCompare(a.date) || a.empId.localeCompare(b.empId, undefined, { numeric: true }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveDayRegisterSnapshot(
  adminUid: string,
  dateStr: string,
  members: Array<{
    uid: string;
    empId: string;
    fullName: string;
    role: UserRole;
    department: string;
  }>,
  existingRecordsForDate: AttendanceRecord[],
  approvedLeavesForDate: LeaveRequest[],
): Promise<{ savedAbsent: number; savedLeave: number; alreadyRecorded: number }> {
  const path = 'attendance';
  const recordedKeys = new Set<string>();
  existingRecordsForDate.forEach((r) => {
    if (r.date === dateStr) {
      recordedKeys.add(r.empId.toUpperCase());
      recordedKeys.add(r.uid);
    }
  });

  const leaveKeys = new Set<string>();
  approvedLeavesForDate.forEach((l) => {
    if (l.status === 'approved' && l.startDate <= dateStr && l.endDate >= dateStr) {
      leaveKeys.add(l.empId.toUpperCase());
      leaveKeys.add(l.uid);
    }
  });

  const pendingWrites: Array<{
    id: string;
    data: Record<string, unknown>;
    kind: 'absent' | 'leave';
  }> = [];
  let alreadyRecorded = 0;

  for (const m of members) {
    const cleanEmpId = sanitizeEmpId(m.empId) || '00';
    if (recordedKeys.has(cleanEmpId) || recordedKeys.has(m.uid)) {
      alreadyRecorded++;
      continue;
    }
    const isLeave = leaveKeys.has(cleanEmpId) || leaveKeys.has(m.uid);
    const recordId = `${m.uid}_${dateStr}`;
    pendingWrites.push({
      id: recordId,
      kind: isLeave ? 'leave' : 'absent',
      data: {
        uid: m.uid,
        empId: cleanEmpId,
        staffName: sanitizeStr(m.fullName, FIELD_LIMITS.fullName.max) || 'Staff Member',
        role: m.role,
        department: sanitizeStr(m.department, FIELD_LIMITS.department.max) || 'General',
        date: dateStr,
        monthKey: dateStr.slice(0, 7),
        inTime: '',
        outTime: '',
        durationMinutes: 0,
        lateByMinutes: 0,
        earlyExitMinutes: 0,
        status: isLeave ? 'leave' : 'absent',
        punchMethod: 'manual',
        selfieVerified: false,
        locationText: 'Daily Register Save',
        notes: isLeave ? 'Approved Leave (Saved in Daily Register)' : 'Not Coming — Saved in Daily Register',
        markedBy: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  }

  let savedAbsent = 0;
  let savedLeave = 0;
  try {
    for (let i = 0; i < pendingWrites.length; i += 400) {
      const chunk = pendingWrites.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const item of chunk) {
        batch.set(doc(db, 'attendance', item.id), item.data);
        if (item.kind === 'leave') savedLeave++;
        else savedAbsent++;
      }
      await batch.commit();
    }
    return { savedAbsent, savedLeave, alreadyRecorded };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function punchInSelfie(
  profile: UserProfile,
  settings: SchoolSettings,
  locationText: string,
  notes: string,
): Promise<AttendanceRecord> {
  const today = getTodayDateStr();
  const monthKey = getMonthKey();
  const nowHHMM = getCurrentHHMM();
  const recordId = `${profile.uid}_${today}`;
  const path = `attendance/${recordId}`;

  const effectiveSchedule = getEffectiveSchedule(settings, profile);
  const { lateByMinutes, status } = calculatePunchInMetrics(nowHHMM, effectiveSchedule);
  const safeLate = Math.max(0, Math.min(1440, Math.round(lateByMinutes || 0)));
  const cleanEmpId = sanitizeEmpId(profile.empId) || '00';
  const cleanName = sanitizeStr(profile.fullName, FIELD_LIMITS.fullName.max) || 'Staff Member';
  const cleanDept = sanitizeStr(profile.department, FIELD_LIMITS.department.max) || 'General';
  const cleanLocation =
    sanitizeStr(locationText || 'Navira Campus, Gariya Balua', FIELD_LIMITS.locationText.max) ||
    'Navira Campus, Gariya Balua';
  const cleanNotes = sanitizeStr(notes, FIELD_LIMITS.notes.max);

  const docRef = doc(db, 'attendance', recordId);
  let existingData: AttendanceRecord | null = null;
  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      existingData = { id: existingSnap.id, ...(existingSnap.data() as Omit<AttendanceRecord, 'id'>) };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }

  try {
    if (existingData) {
      if (existingData.inTime) {
        return existingData;
      }
      if (existingData.status === 'leave') {
        throw new Error('Your attendance is already marked as Approved Leave for today.');
      }
      await updateDoc(docRef, {
        inTime: nowHHMM,
        lateByMinutes: safeLate,
        status,
        punchMethod: 'selfie',
        selfieVerified: true,
        locationText: cleanLocation,
        notes: cleanNotes,
        markedBy: profile.uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        uid: profile.uid,
        empId: cleanEmpId,
        staffName: cleanName,
        role: profile.role,
        department: cleanDept,
        date: today,
        monthKey,
        inTime: nowHHMM,
        outTime: '',
        durationMinutes: 0,
        lateByMinutes: safeLate,
        earlyExitMinutes: 0,
        status,
        punchMethod: 'selfie',
        selfieVerified: true,
        locationText: cleanLocation,
        notes: cleanNotes,
        markedBy: profile.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('Approved Leave')) {
      throw err;
    }
    handleFirestoreError(err, existingData ? OperationType.UPDATE : OperationType.CREATE, path);
  }

  void recordLoginDeviceLog({
    uid: profile.uid,
    empId: cleanEmpId,
    staffName: cleanName,
    role: profile.role,
    eventType: 'selfie_in',
    locationText: cleanLocation,
    date: today,
    time: nowHHMM,
  });

  try {
    const snap = await getDoc(docRef);
    return { id: snap.id, ...(snap.data() as Omit<AttendanceRecord, 'id'>) };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function punchOutSelfie(
  record: AttendanceRecord,
  settings: SchoolSettings,
  notes: string,
  profileSchedule?: { fixedEntryTime?: string; fixedExitTime?: string } | null,
): Promise<AttendanceRecord> {
  const nowHHMM = getCurrentHHMM();
  const path = `attendance/${record.id}`;
  const effectiveSchedule = getEffectiveSchedule(settings, profileSchedule);
  const { durationMinutes, earlyExitMinutes } = calculatePunchOutMetrics(
    record.inTime,
    nowHHMM,
    effectiveSchedule,
  );
  const safeDuration = Math.max(0, Math.min(1440, Math.round(durationMinutes || 0)));
  const safeEarlyExit = Math.max(0, Math.min(1440, Math.round(earlyExitMinutes || 0)));

  const baseNotes = (notes || record.notes || '').trim();
  const entryLabel = record.selfieVerified
    ? 'SELFIE'
    : (record.punchMethod || 'manual').toUpperCase();
  const existingEntryPrefix = baseNotes.match(/^Entry:\s*[^|]+/i)?.[0]?.trim();
  const combinedNotes =
    entryLabel !== 'SELFIE'
      ? `${existingEntryPrefix || `Entry: ${entryLabel} (${record.inTime})`} | Exit: SELFIE (${nowHHMM})${
          notes && notes.trim() && !notes.includes('Entry:') ? ` — ${notes.trim()}` : ''
        }`
      : baseNotes;

  try {
    await updateDoc(doc(db, 'attendance', record.id), {
      outTime: nowHHMM,
      durationMinutes: safeDuration,
      earlyExitMinutes: safeEarlyExit,
      notes: sanitizeStr(combinedNotes, FIELD_LIMITS.notes.max),
      updatedAt: serverTimestamp(),
    });
    void recordLoginDeviceLog({
      uid: record.uid,
      empId: record.empId,
      staffName: record.staffName,
      role: record.role,
      eventType: 'selfie_out',
      locationText: record.locationText || 'Navira Campus, Gariya Balua',
      date: record.date,
      time: nowHHMM,
    });
    const snap = await getDoc(doc(db, 'attendance', record.id));
    return { id: snap.id, ...(snap.data() as Omit<AttendanceRecord, 'id'>) };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function manualMarkAttendanceByAdmin(
  adminUid: string,
  targetUser: {
    uid: string;
    empId: string;
    fullName: string;
    role: UserRole;
    department: string;
    fixedEntryTime?: string;
    fixedExitTime?: string;
  },
  settings: SchoolSettings,
  payload: {
    date: string;
    inTime: string;
    outTime: string;
    status: AttendanceStatus;
    notes: string;
    punchMethod?: 'manual' | 'rfid';
    existingRecordId?: string;
  },
): Promise<void> {
  const primaryId = `${targetUser.uid}_${payload.date}`;
  const fallbackRosterId = `emp_${sanitizeEmpId(targetUser.empId)}_${payload.date}`;
  const candidateIds = Array.from(
    new Set([payload.existingRecordId, primaryId, fallbackRosterId].filter(Boolean) as string[]),
  );

  let recordId = payload.existingRecordId || primaryId;
  let existingSnap = await getDoc(doc(db, 'attendance', recordId));
  if (!existingSnap.exists()) {
    for (const candidate of candidateIds) {
      if (candidate === recordId) continue;
      const snap = await getDoc(doc(db, 'attendance', candidate));
      if (snap.exists()) {
        existingSnap = snap;
        recordId = candidate;
        break;
      }
    }
  }

  const path = `attendance/${recordId}`;
  const monthKey = payload.date.slice(0, 7);
  const method = payload.punchMethod || 'manual';
  const cleanInTime = sanitizeStr(payload.inTime || '', 16);
  const cleanOutTime = sanitizeStr(payload.outTime || '', 16);
  const isOffStatus = payload.status === 'absent' || payload.status === 'leave';

  const effectiveSchedule = getEffectiveSchedule(settings, targetUser);
  const inMetrics =
    cleanInTime && !isOffStatus
      ? calculatePunchInMetrics(cleanInTime, effectiveSchedule)
      : { lateByMinutes: 0, status: payload.status };
  const resolvedStatus: AttendanceStatus =
    payload.status === 'present' && inMetrics.status === 'late'
      ? 'late'
      : payload.status;
  const outMetrics =
    cleanInTime && cleanOutTime && !isOffStatus
      ? calculatePunchOutMetrics(cleanInTime, cleanOutTime, effectiveSchedule)
      : { durationMinutes: 0, earlyExitMinutes: 0 };

  const safeDuration = Math.max(0, Math.min(1440, Math.round(outMetrics.durationMinutes || 0)));
  const safeLate = Math.max(0, Math.min(1440, Math.round(inMetrics.lateByMinutes || 0)));
  const safeEarlyExit = Math.max(0, Math.min(1440, Math.round(outMetrics.earlyExitMinutes || 0)));
  const cleanEmpId = sanitizeEmpId(targetUser.empId) || '00';
  const cleanName = sanitizeStr(targetUser.fullName, FIELD_LIMITS.fullName.max) || 'Staff Member';
  const cleanDept = sanitizeStr(targetUser.department, FIELD_LIMITS.department.max) || 'General';

  try {
    if (existingSnap.exists()) {
      await updateDoc(doc(db, 'attendance', recordId), {
        inTime: isOffStatus ? '' : cleanInTime,
        outTime: isOffStatus ? '' : cleanOutTime,
        durationMinutes: safeDuration,
        lateByMinutes: safeLate,
        earlyExitMinutes: safeEarlyExit,
        status: resolvedStatus,
        punchMethod: method,
        selfieVerified: false,
        locationText: method === 'rfid' ? 'Campus RFID Terminal' : 'Marked by School Administration',
        notes: sanitizeStr(payload.notes, FIELD_LIMITS.notes.max),
        markedBy: adminUid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'attendance', recordId), {
        uid: targetUser.uid,
        empId: cleanEmpId,
        staffName: cleanName,
        role: targetUser.role,
        department: cleanDept,
        date: payload.date,
        monthKey,
        inTime: isOffStatus ? '' : cleanInTime,
        outTime: isOffStatus ? '' : cleanOutTime,
        durationMinutes: safeDuration,
        lateByMinutes: safeLate,
        earlyExitMinutes: safeEarlyExit,
        status: resolvedStatus,
        punchMethod: method,
        selfieVerified: false,
        locationText: method === 'rfid' ? 'Campus RFID Terminal' : 'Marked by School Administration',
        notes: sanitizeStr(payload.notes, FIELD_LIMITS.notes.max),
        markedBy: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    void recordLoginDeviceLog({
      uid: targetUser.uid,
      empId: cleanEmpId,
      staffName: cleanName,
      role: targetUser.role,
      eventType: 'manual_mark',
      locationText: method === 'rfid' ? 'Campus RFID Terminal' : 'School Admin Desk',
      date: payload.date,
      time: cleanInTime || cleanOutTime || getCurrentHHMM(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function rfidPunchForMember(
  adminUid: string,
  member: RosterMember,
  settings: SchoolSettings,
  overrideDate?: string,
  sourceLabel?: string,
): Promise<{
  action: 'in' | 'out';
  time: string;
  memberName: string;
  inMethod?: 'selfie' | 'manual' | 'rfid';
  inTime?: string;
}> {
  const targetDate = overrideDate || getTodayDateStr();
  const monthKey = targetDate.slice(0, 7);
  const nowHHMM = getCurrentHHMM();
  const targetUid = member.authUid || member.id;
  const primaryRecordId = `${targetUid}_${targetDate}`;
  const fallbackRecordId = `${member.id}_${targetDate}`;
  const path = `attendance/${primaryRecordId}`;

  try {
    let recordId = primaryRecordId;
    let existingSnap = await getDoc(doc(db, 'attendance', primaryRecordId));
    if (!existingSnap.exists() && fallbackRecordId !== primaryRecordId) {
      const fbSnap = await getDoc(doc(db, 'attendance', fallbackRecordId));
      if (fbSnap.exists()) {
        existingSnap = fbSnap;
        recordId = fallbackRecordId;
      }
    }

    const effectiveSchedule = getEffectiveSchedule(settings, member);

    if (!existingSnap.exists()) {
      const { lateByMinutes, status } = calculatePunchInMetrics(nowHHMM, effectiveSchedule);
      await setDoc(doc(db, 'attendance', recordId), {
        uid: targetUid,
        empId: member.empNo,
        staffName: member.fullName,
        role: member.role,
        department: member.department,
        date: targetDate,
        monthKey,
        inTime: nowHHMM,
        outTime: '',
        durationMinutes: 0,
        lateByMinutes,
        earlyExitMinutes: 0,
        status,
        punchMethod: 'rfid',
        selfieVerified: false,
        locationText: `RFID Card ${member.rfidCard || member.empNo}`,
        notes: `RFID Card Punch (${member.rfidCard || member.empNo})`,
        markedBy: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      void recordLoginDeviceLog({
        uid: targetUid,
        empId: member.empNo,
        staffName: member.fullName,
        role: member.role,
        eventType: 'rfid_in',
        locationText: `${sourceLabel || 'RFID Terminal'} · Card ${member.rfidCard || member.empNo}`,
        date: targetDate,
        time: nowHHMM,
      });
      return { action: 'in', time: nowHHMM, memberName: member.fullName };
    }

    const existingData = existingSnap.data() as AttendanceRecord;
    if (!existingData.inTime) {
      const { lateByMinutes, status } = calculatePunchInMetrics(nowHHMM, effectiveSchedule);
      await updateDoc(doc(db, 'attendance', recordId), {
        inTime: nowHHMM,
        outTime: '',
        durationMinutes: 0,
        lateByMinutes,
        earlyExitMinutes: 0,
        status,
        punchMethod: 'rfid',
        selfieVerified: false,
        locationText: `RFID Card ${member.rfidCard || member.empNo}`,
        notes: `RFID Card Punch (${member.rfidCard || member.empNo})`,
        markedBy: adminUid,
        updatedAt: serverTimestamp(),
      });
      void recordLoginDeviceLog({
        uid: targetUid,
        empId: member.empNo,
        staffName: member.fullName,
        role: member.role,
        eventType: 'rfid_in',
        locationText: `${sourceLabel || 'RFID Terminal'} · Card ${member.rfidCard || member.empNo}`,
        date: targetDate,
        time: nowHHMM,
      });
      return { action: 'in', time: nowHHMM, memberName: member.fullName };
    }

    const { durationMinutes, earlyExitMinutes } = calculatePunchOutMetrics(
      existingData.inTime,
      nowHHMM,
      effectiveSchedule,
    );
    const inMethod = existingData.selfieVerified
      ? 'selfie'
      : existingData.punchMethod || 'rfid';
    const inMethodUpper = inMethod.toUpperCase();
    const cardTag = member.rfidCard || member.empNo;
    const exitNote = `Entry: ${inMethodUpper} (${existingData.inTime}) | Exit: RFID Card Out (${cardTag})`;

    await updateDoc(doc(db, 'attendance', recordId), {
      outTime: nowHHMM,
      durationMinutes,
      earlyExitMinutes,
      punchMethod: inMethod,
      selfieVerified: Boolean(existingData.selfieVerified),
      notes: sanitizeStr(exitNote, FIELD_LIMITS.notes.max),
      markedBy: adminUid,
      updatedAt: serverTimestamp(),
    });
    void recordLoginDeviceLog({
      uid: targetUid,
      empId: member.empNo,
      staffName: member.fullName,
      role: member.role,
      eventType: 'rfid_out',
      locationText: `${sourceLabel || 'RFID Terminal'} · Card ${cardTag}`,
      date: targetDate,
      time: nowHHMM,
    });
    return {
      action: 'out',
      time: nowHHMM,
      memberName: member.fullName,
      inMethod,
      inTime: existingData.inTime,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function loadMyLeaveRequests(uid: string): Promise<LeaveRequest[]> {
  const path = 'leaveRequests';
  try {
    const q = query(
      collection(db, path),
      where('uid', '==', uid),
      limit(50),
    );
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LeaveRequest, 'id'>) }));
    return rows.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function loadAllLeaveRequests(): Promise<LeaveRequest[]> {
  const path = 'leaveRequests';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(80));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LeaveRequest, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function submitLeaveRequest(
  profile: UserProfile,
  form: { leaveType: LeaveType; startDate: string; endDate: string; reason: string },
): Promise<void> {
  const leaveId = `leave_${profile.uid.slice(0, 8)}_${Date.now()}`;
  const path = `leaveRequests/${leaveId}`;
  try {
    await setDoc(doc(db, 'leaveRequests', leaveId), {
      uid: profile.uid,
      empId: profile.empId,
      staffName: profile.fullName,
      role: profile.role,
      leaveType: form.leaveType,
      startDate: form.startDate,
      endDate: form.endDate,
      reason: sanitizeStr(form.reason, FIELD_LIMITS.leaveReason.max),
      status: 'pending',
      reviewedBy: '',
      reviewNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function reviewLeaveRequest(
  leaveId: string,
  reviewerUid: string,
  status: 'approved' | 'rejected',
  reviewNote: string,
): Promise<void> {
  const path = `leaveRequests/${leaveId}`;
  try {
    await updateDoc(doc(db, 'leaveRequests', leaveId), {
      status,
      reviewedBy: reviewerUid,
      reviewNote: sanitizeStr(reviewNote, FIELD_LIMITS.reviewNote.max),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function loadMyWorkLogs(uid: string): Promise<WorkLog[]> {
  const path = 'workLogs';
  try {
    const q = query(
      collection(db, path),
      where('uid', '==', uid),
      limit(60),
    );
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WorkLog, 'id'>) }));
    return rows.sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function loadAllWorkLogs(): Promise<WorkLog[]> {
  const path = 'workLogs';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WorkLog, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createWorkLog(
  profile: UserProfile,
  form: {
    date: string;
    logType: WorkLogType;
    title: string;
    metricPrimary: string;
    details: string;
    status: WorkLogStatus;
  },
): Promise<void> {
  const logId = `log_${profile.uid.slice(0, 8)}_${Date.now()}`;
  const path = `workLogs/${logId}`;
  try {
    await setDoc(doc(db, 'workLogs', logId), {
      uid: profile.uid,
      empId: profile.empId,
      staffName: profile.fullName,
      role: profile.role,
      date: form.date,
      logType: form.logType,
      title: sanitizeStr(form.title, FIELD_LIMITS.workLogTitle.max),
      metricPrimary: sanitizeStr(form.metricPrimary, FIELD_LIMITS.workLogMetric.max),
      details: sanitizeStr(form.details, FIELD_LIMITS.workLogDetails.max),
      status: form.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateWorkLogStatus(logId: string, status: WorkLogStatus): Promise<void> {
  const path = `workLogs/${logId}`;
  try {
    await updateDoc(doc(db, 'workLogs', logId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteWorkLog(logId: string): Promise<void> {
  const path = `workLogs/${logId}`;
  try {
    await deleteDoc(doc(db, 'workLogs', logId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function loadNotices(): Promise<Notice[]> {
  const path = 'notices';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Notice, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createNotice(
  poster: UserProfile,
  form: {
    title: string;
    body: string;
    audience: 'all' | 'teacher' | 'staff' | 'driver' | 'principal';
    priority: 'normal' | 'urgent';
  },
): Promise<void> {
  if (poster.role !== 'owner' && poster.role !== 'principal') {
    throw new Error('Only Owner or Principal can publish notices.');
  }
  const noticeId = `notice_${Date.now()}`;
  const path = `notices/${noticeId}`;
  try {
    await setDoc(doc(db, 'notices', noticeId), {
      title: sanitizeStr(form.title, FIELD_LIMITS.noticeTitle.max),
      body: sanitizeStr(form.body, FIELD_LIMITS.noticeBody.max),
      audience: form.audience,
      priority: form.priority,
      postedByUid: poster.uid,
      postedByName: poster.fullName,
      postedByRole: poster.role,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteNotice(noticeId: string): Promise<void> {
  const path = `notices/${noticeId}`;
  try {
    await deleteDoc(doc(db, 'notices', noticeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function loadAllUsers(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const q = query(collection(db, path), limit(150));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function updateUserProfileByAdmin(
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
): Promise<void> {
  const path = `users/${targetUid}`;
  try {
    const payload: Record<string, unknown> = {
      empId: sanitizeEmpId(updates.empId) || 'NES-000',
      rfidCard: sanitizeStr(updates.rfidCard || '', FIELD_LIMITS.rfidCard.max),
      fullName: sanitizeStr(updates.fullName, FIELD_LIMITS.fullName.max),
      role: updates.role,
      department: sanitizeStr(updates.department, FIELD_LIMITS.department.max),
      designation: sanitizeStr(updates.designation, FIELD_LIMITS.designation.max),
      subjectOrRoute: sanitizeStr(updates.subjectOrRoute, FIELD_LIMITS.subjectOrRoute.max),
      busNumber: sanitizeStr(updates.busNumber, FIELD_LIMITS.busNumber.max),
      bloodGroup: sanitizeStr(updates.bloodGroup, FIELD_LIMITS.bloodGroup.max),
      status: updates.status,
      photoUrl: sanitizeStr(updates.photoUrl, FIELD_LIMITS.photoUrl.max),
      updatedAt: serverTimestamp(),
    };
    if (updates.portalLoginId) {
      payload.portalLoginId = sanitizeStr(
        updates.portalLoginId.toUpperCase(),
        FIELD_LIMITS.portalLoginId.max,
      );
    }
    await updateDoc(doc(db, 'users', targetUid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function loadAllInvites(): Promise<InviteRecord[]> {
  const path = 'invites';
  try {
    const q = query(collection(db, path), limit(150));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<InviteRecord, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveInvite(
  inviterUid: string,
  form: {
    email: string;
    empId: string;
    rfidCard?: string;
    fullName: string;
    role: UserRole;
    department: string;
    designation: string;
    subjectOrRoute: string;
    busNumber: string;
  },
): Promise<void> {
  const normalizedEmail = form.email.trim().toLowerCase();
  const path = `invites/${normalizedEmail}`;
  try {
    const existingSnap = await getDoc(doc(db, 'invites', normalizedEmail));
    if (existingSnap.exists()) {
      await updateDoc(doc(db, 'invites', normalizedEmail), {
        empId: sanitizeEmpId(form.empId),
        rfidCard: sanitizeStr(form.rfidCard || '', FIELD_LIMITS.rfidCard.max),
        fullName: sanitizeStr(form.fullName, FIELD_LIMITS.fullName.max),
        role: form.role,
        department: sanitizeStr(form.department, FIELD_LIMITS.department.max),
        designation: sanitizeStr(form.designation, FIELD_LIMITS.designation.max),
        subjectOrRoute: sanitizeStr(form.subjectOrRoute, FIELD_LIMITS.subjectOrRoute.max),
        busNumber: sanitizeStr(form.busNumber, FIELD_LIMITS.busNumber.max),
        invitedBy: inviterUid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'invites', normalizedEmail), {
        email: sanitizeStr(normalizedEmail, FIELD_LIMITS.email.max),
        empId: sanitizeEmpId(form.empId),
        rfidCard: sanitizeStr(form.rfidCard || '', FIELD_LIMITS.rfidCard.max),
        fullName: sanitizeStr(form.fullName, FIELD_LIMITS.fullName.max),
        role: form.role,
        department: sanitizeStr(form.department, FIELD_LIMITS.department.max),
        designation: sanitizeStr(form.designation, FIELD_LIMITS.designation.max),
        subjectOrRoute: sanitizeStr(form.subjectOrRoute, FIELD_LIMITS.subjectOrRoute.max),
        busNumber: sanitizeStr(form.busNumber, FIELD_LIMITS.busNumber.max),
        invitedBy: inviterUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteInvite(emailId: string): Promise<void> {
  const normalizedEmail = emailId.trim().toLowerCase();
  const path = `invites/${normalizedEmail}`;
  try {
    await deleteDoc(doc(db, 'invites', normalizedEmail));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function loadAllContactsForOwner(
  usersList: UserProfile[],
): Promise<Record<string, UserPrivateContact>> {
  const result: Record<string, UserPrivateContact> = {};
  await Promise.all(
    usersList.map(async (u) => {
      try {
        const snap = await getDoc(doc(db, 'users', u.uid, 'private', 'contact'));
        if (snap.exists()) {
          result[u.uid] = snap.data() as UserPrivateContact;
        }
      } catch {
        // non-fatal for individual missing contact doc
      }
    }),
  );
  return result;
}

export async function loadRosterMembers(removedDefaultEmpNos?: string): Promise<RosterMember[]> {
  const path = 'roster';
  try {
    let removedRaw = removedDefaultEmpNos;
    if (removedRaw === undefined) {
      const settingsSnap = await getDoc(doc(db, 'schoolSettings', 'main'));
      removedRaw = settingsSnap.exists()
        ? (settingsSnap.data() as Partial<SchoolSettings>).removedDefaultEmpNos || ''
        : '';
    }
    const removedSet = parseRemovedEmpNos(removedRaw);

    const q = query(collection(db, path), limit(150));
    const snap = await getDocs(q);
    const cloudByEmpNo = new Map<string, RosterMember>();
    snap.docs.forEach((d) => {
      const data = d.data() as Omit<RosterMember, 'id'>;
      cloudByEmpNo.set(data.empNo, {
        id: d.id,
        portalLoginId: data.portalLoginId || getDefaultPortalLoginId(data.empNo),
        authUid: data.authUid || '',
        designation: data.designation || ROLE_LABELS[data.role],
        subjectOrRoute: data.subjectOrRoute || data.department,
        busNumber: data.busNumber || '',
        phone: data.phone || '',
        ...data,
      });
    });

    const merged = new Map<string, RosterMember>();
    DEFAULT_SCHOOL_ROSTER.forEach((m) => {
      if (!removedSet.has(m.empNo.toUpperCase())) {
        merged.set(m.empNo, m);
      }
    });
    cloudByEmpNo.forEach((m, key) => merged.set(key, m));

    return Array.from(merged.values()).sort((a, b) =>
      a.empNo.localeCompare(b.empNo, undefined, { numeric: true }),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function loadRosterMemberSchedule(
  empId: string,
): Promise<{ fixedEntryTime?: string; fixedExitTime?: string } | null> {
  const cleanEmp = sanitizeEmpId(empId);
  if (!cleanEmp) return null;
  try {
    const snap = await getDoc(doc(db, 'roster', `emp_${cleanEmp}`));
    if (!snap.exists()) return null;
    const data = snap.data() as Partial<RosterMember>;
    return {
      fixedEntryTime: isValidHHMM(data.fixedEntryTime) ? data.fixedEntryTime : '',
      fixedExitTime: isValidHHMM(data.fixedExitTime) ? data.fixedExitTime : '',
    };
  } catch {
    return null;
  }
}

export async function saveRosterMember(
  adminUid: string,
  member: {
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
  },
): Promise<void> {
  const empNo = sanitizeEmpId(member.empNo);
  const rosterId = member.id || `emp_${empNo}`;
  const path = `roster/${rosterId}`;
  const portalLoginId = sanitizeStr(
    (member.portalLoginId || getDefaultPortalLoginId(empNo)).toUpperCase(),
    FIELD_LIMITS.portalLoginId.max,
  );
  const fixedEntryTime = isValidHHMM(member.fixedEntryTime) ? member.fixedEntryTime : '';
  const fixedExitTime = isValidHHMM(member.fixedExitTime) ? member.fixedExitTime : '';
  try {
    const existingSnap = await getDoc(doc(db, 'roster', rosterId));
    const payload = {
      empNo,
      portalLoginId,
      authUid: sanitizeStr(member.authUid || '', 128),
      fullName: sanitizeStr(member.fullName.toUpperCase(), FIELD_LIMITS.fullName.max),
      role: member.role,
      department: sanitizeStr(member.department.toUpperCase(), FIELD_LIMITS.department.max),
      designation: sanitizeStr(member.designation || ROLE_LABELS[member.role], FIELD_LIMITS.designation.max),
      subjectOrRoute: sanitizeStr(member.subjectOrRoute || member.department, FIELD_LIMITS.subjectOrRoute.max),
      busNumber: sanitizeStr(member.busNumber || '', FIELD_LIMITS.busNumber.max),
      phone: sanitizeStr(member.phone || '', FIELD_LIMITS.phone.max),
      rfidCard: sanitizeStr(member.rfidCard, FIELD_LIMITS.rfidCard.max),
      linkedEmail: sanitizeStr(member.linkedEmail.trim().toLowerCase(), FIELD_LIMITS.email.max),
      fixedEntryTime,
      fixedExitTime,
      status: member.status,
      updatedBy: adminUid,
      updatedAt: serverTimestamp(),
    };
    if (existingSnap.exists()) {
      await updateDoc(doc(db, 'roster', rosterId), payload);
    } else {
      await setDoc(doc(db, 'roster', rosterId), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    if (DEFAULT_ROSTER_EMP_NOS.has(empNo)) {
      const settingsSnap = await getDoc(doc(db, 'schoolSettings', 'main'));
      if (settingsSnap.exists()) {
        const currentRemoved = parseRemovedEmpNos(
          (settingsSnap.data() as Partial<SchoolSettings>).removedDefaultEmpNos,
        );
        if (currentRemoved.delete(empNo)) {
          await updateDoc(doc(db, 'schoolSettings', 'main'), {
            removedDefaultEmpNos: serializeRemovedEmpNos(currentRemoved),
            updatedBy: adminUid,
            updatedAt: serverTimestamp(),
          });
        }
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveFixedScheduleForMembers(
  adminUid: string,
  members: RosterMember[],
  fixedEntryTime: string,
  fixedExitTime: string,
  knownUsers: UserProfile[] = [],
): Promise<void> {
  if (fixedEntryTime !== '' && !isValidHHMM(fixedEntryTime)) {
    throw new Error('Please enter a valid Fixed Entry Time (HH:MM).');
  }
  if (fixedExitTime !== '' && !isValidHHMM(fixedExitTime)) {
    throw new Error('Please enter a valid Fixed Exit Time (HH:MM).');
  }
  if (members.length === 0) {
    throw new Error('No matching staff or teachers found for this schedule update.');
  }

  for (const member of members) {
    await saveRosterMember(adminUid, {
      ...member,
      fixedEntryTime,
      fixedExitTime,
    });

    const matchedUser =
      (member.authUid ? knownUsers.find((u) => u.uid === member.authUid) : undefined) ||
      knownUsers.find((u) => u.empId.toUpperCase() === member.empNo.toUpperCase());

    if (matchedUser) {
      const userPath = `users/${matchedUser.uid}`;
      try {
        await updateDoc(doc(db, 'users', matchedUser.uid), {
          fixedEntryTime,
          fixedExitTime,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, userPath);
      }
    }
  }
}

export async function provisionMemberIdAndPassword(
  adminUid: string,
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
): Promise<GeneratedCredentialSlip> {
  const cleanLoginId = sanitizeEmpId(
    options.portalLoginId || member.portalLoginId || getDefaultPortalLoginId(member.empNo),
  );
  const { uid, authEmail } = await provisionStaffCredentialsInAuth(
    cleanLoginId,
    options.password,
    options.previousPassword,
  );
  const contactEmail = sanitizeStr(
    (options.linkedEmail || member.linkedEmail || authEmail).trim().toLowerCase(),
    FIELD_LIMITS.email.max,
  );
  const designation = sanitizeStr(
    options.designation || member.designation || ROLE_LABELS[member.role],
    FIELD_LIMITS.designation.max,
  );
  const subjectOrRoute = sanitizeStr(
    options.subjectOrRoute || member.subjectOrRoute || member.department,
    FIELD_LIMITS.subjectOrRoute.max,
  );
  const busNumber = sanitizeStr(options.busNumber || member.busNumber || '', FIELD_LIMITS.busNumber.max);
  const phone = sanitizeStr(options.phone || member.phone || '', FIELD_LIMITS.phone.max);
  const fixedEntryTime = isValidHHMM(member.fixedEntryTime) ? member.fixedEntryTime : '';
  const fixedExitTime = isValidHHMM(member.fixedExitTime) ? member.fixedExitTime : '';

  const userDocRef = doc(db, 'users', uid);
  const existingUserSnap = await getDoc(userDocRef);
  try {
    if (existingUserSnap.exists()) {
      await updateDoc(userDocRef, {
        empId: sanitizeEmpId(member.empNo),
        portalLoginId: cleanLoginId,
        rfidCard: sanitizeStr(member.rfidCard || '', FIELD_LIMITS.rfidCard.max),
        fullName: sanitizeStr(member.fullName, FIELD_LIMITS.fullName.max),
        role: member.role,
        department: sanitizeStr(member.department, FIELD_LIMITS.department.max),
        designation,
        subjectOrRoute,
        busNumber,
        fixedEntryTime,
        fixedExitTime,
        status: 'active',
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(userDocRef, {
        uid,
        empId: sanitizeEmpId(member.empNo),
        portalLoginId: cleanLoginId,
        rfidCard: sanitizeStr(member.rfidCard || '', FIELD_LIMITS.rfidCard.max),
        fullName: sanitizeStr(member.fullName, FIELD_LIMITS.fullName.max),
        role: member.role,
        department: sanitizeStr(member.department, FIELD_LIMITS.department.max),
        designation,
        subjectOrRoute,
        busNumber,
        bloodGroup: '',
        fixedEntryTime,
        fixedExitTime,
        status: 'active',
        photoUrl: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await setDoc(doc(db, 'users', uid, 'private', 'contact'), {
      uid,
      email: contactEmail,
      phone,
      address: 'Gariya Balua, Purnea',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }

  await saveRosterMember(adminUid, {
    ...member,
    portalLoginId: cleanLoginId,
    authUid: uid,
    linkedEmail: options.linkedEmail?.trim() ? options.linkedEmail.trim().toLowerCase() : member.linkedEmail,
    designation,
    subjectOrRoute,
    busNumber,
    phone,
    fixedEntryTime,
    fixedExitTime,
  });

  return {
    memberId: member.id,
    empNo: member.empNo,
    fullName: member.fullName,
    role: member.role,
    portalLoginId: cleanLoginId,
    authEmail,
    password: options.password,
  };
}

export async function syncDefaultRosterToCloud(adminUid: string): Promise<void> {
  const path = 'roster';
  try {
    const [existingSnap, settingsSnap] = await Promise.all([
      getDocs(query(collection(db, path), limit(150))),
      getDoc(doc(db, 'schoolSettings', 'main')),
    ]);
    const removedSet = parseRemovedEmpNos(
      settingsSnap.exists()
        ? (settingsSnap.data() as Partial<SchoolSettings>).removedDefaultEmpNos
        : '',
    );
    const existingIds = new Set(existingSnap.docs.map((d) => d.id));
    const missing = DEFAULT_SCHOOL_ROSTER.filter(
      (m) => !existingIds.has(m.id) && !removedSet.has(m.empNo.toUpperCase()),
    );
    if (missing.length === 0) return;

    const batch = writeBatch(db);
    for (const member of missing) {
      const ref = doc(db, 'roster', member.id);
      batch.set(ref, {
        empNo: member.empNo,
        portalLoginId: member.portalLoginId || getDefaultPortalLoginId(member.empNo),
        authUid: member.authUid || '',
        fullName: member.fullName,
        role: member.role,
        department: member.department,
        designation: member.designation || ROLE_LABELS[member.role],
        subjectOrRoute: member.subjectOrRoute || member.department,
        busNumber: member.busNumber || '',
        phone: member.phone || '',
        rfidCard: member.rfidCard,
        linkedEmail: member.linkedEmail,
        fixedEntryTime: member.fixedEntryTime || '',
        fixedExitTime: member.fixedExitTime || '',
        status: member.status,
        updatedBy: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export interface PermanentRemoveOptions {
  rosterId?: string;
  empNo: string;
  authUids?: string[];
  linkedEmails?: string[];
  deleteHistory?: boolean;
}

export async function permanentlyRemovePersonnel(
  adminUid: string,
  options: PermanentRemoveOptions,
): Promise<{
  deletedRosterDocs: number;
  deletedUserDocs: number;
  deletedInvites: number;
  deletedHistoryDocs: number;
}> {
  const cleanEmpNo = sanitizeEmpId(options.empNo);
  const uidSet = new Set(
    (options.authUids || []).filter((id) => Boolean(id) && id !== adminUid),
  );

  if (options.rosterId && options.rosterId === adminUid && uidSet.size === 0) {
    throw new Error('You cannot permanently remove your own Owner account.');
  }

  let deletedRosterDocs = 0;
  let deletedUserDocs = 0;
  let deletedInvites = 0;
  let deletedHistoryDocs = 0;

  try {
    // 1. Discover any matching user profiles by empId so no linked account is left behind
    if (cleanEmpNo) {
      const matchingUsersSnap = await getDocs(
        query(collection(db, 'users'), where('empId', '==', cleanEmpNo), limit(20)),
      );
      matchingUsersSnap.docs.forEach((d) => {
        if (d.id !== adminUid) {
          uidSet.add(d.id);
        }
      });
    }

    // 2. Delete roster documents (by explicit rosterId, emp_<empNo>, and query by empNo)
    const rosterRefs = new Map<string, ReturnType<typeof doc>>();
    const candidateRosterIds = Array.from(
      new Set(
        [options.rosterId, cleanEmpNo ? `emp_${cleanEmpNo}` : ''].filter(Boolean) as string[],
      ),
    );
    for (const rId of candidateRosterIds) {
      const rRef = doc(db, 'roster', rId);
      const rSnap = await getDoc(rRef);
      if (rSnap.exists()) {
        rosterRefs.set(rRef.path, rRef);
      }
    }
    if (cleanEmpNo) {
      const matchingRosterSnap = await getDocs(
        query(collection(db, 'roster'), where('empNo', '==', cleanEmpNo), limit(20)),
      );
      matchingRosterSnap.docs.forEach((d) => {
        rosterRefs.set(d.ref.path, d.ref);
      });
    }
    for (const ref of rosterRefs.values()) {
      await deleteDoc(ref);
      deletedRosterDocs++;
    }

    // 3. If this employee was part of the built-in default roster, record tombstone in schoolSettings
    if (cleanEmpNo && DEFAULT_ROSTER_EMP_NOS.has(cleanEmpNo)) {
      const settingsRef = doc(db, 'schoolSettings', 'main');
      const settingsSnap = await getDoc(settingsRef);
      if (settingsSnap.exists()) {
        const currentRemoved = parseRemovedEmpNos(
          (settingsSnap.data() as Partial<SchoolSettings>).removedDefaultEmpNos,
        );
        if (!currentRemoved.has(cleanEmpNo)) {
          currentRemoved.add(cleanEmpNo);
          await updateDoc(settingsRef, {
            removedDefaultEmpNos: serializeRemovedEmpNos(currentRemoved),
            updatedBy: adminUid,
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        await setDoc(settingsRef, {
          schoolName: DEFAULT_SCHOOL_SETTINGS.schoolName,
          campusLocation: DEFAULT_SCHOOL_SETTINGS.campusLocation,
          motto: DEFAULT_SCHOOL_SETTINGS.motto,
          shiftStartTime: DEFAULT_SCHOOL_SETTINGS.shiftStartTime,
          shiftEndTime: DEFAULT_SCHOOL_SETTINGS.shiftEndTime,
          graceMinutes: DEFAULT_SCHOOL_SETTINGS.graceMinutes,
          academicYear: DEFAULT_SCHOOL_SETTINGS.academicYear,
          removedDefaultEmpNos: cleanEmpNo,
          updatedBy: adminUid,
          updatedAt: serverTimestamp(),
        });
      }
    }

    // 4. Delete linked private contact & user account documents
    for (const targetUid of uidSet) {
      const contactRef = doc(db, 'users', targetUid, 'private', 'contact');
      try {
        const contactSnap = await getDoc(contactRef);
        if (contactSnap.exists()) {
          await deleteDoc(contactRef);
        }
      } catch {
        // non-fatal if contact doc doesn't exist
      }
      const userRef = doc(db, 'users', targetUid);
      const userSnap = await getDoc(userRef);
      if (userSnap.exists()) {
        await deleteDoc(userRef);
        deletedUserDocs++;
      }
    }

    // 5. Delete any pre-authorized invites for this person
    const inviteEmails = new Set(
      (options.linkedEmails || [])
        .map((e) => e.trim().toLowerCase())
        .filter((e) => e.includes('@')),
    );
    const inviteRefs = new Map<string, ReturnType<typeof doc>>();
    for (const email of inviteEmails) {
      const invRef = doc(db, 'invites', email);
      const invSnap = await getDoc(invRef);
      if (invSnap.exists()) {
        inviteRefs.set(invRef.path, invRef);
      }
    }
    if (cleanEmpNo) {
      const matchingInvites = await getDocs(
        query(collection(db, 'invites'), where('empId', '==', cleanEmpNo), limit(20)),
      );
      matchingInvites.docs.forEach((d) => {
        inviteRefs.set(d.ref.path, d.ref);
      });
    }
    for (const ref of inviteRefs.values()) {
      await deleteDoc(ref);
      deletedInvites++;
    }

    // 6. Optionally purge attendance, leaveRequests, and workLogs for complete removal
    if (options.deleteHistory !== false) {
      const historyRefs = new Map<string, ReturnType<typeof doc>>();
      const collectionsToPurge = ['attendance', 'leaveRequests', 'workLogs'] as const;

      for (const colName of collectionsToPurge) {
        if (cleanEmpNo) {
          const byEmpSnap = await getDocs(
            query(collection(db, colName), where('empId', '==', cleanEmpNo), limit(250)),
          );
          byEmpSnap.docs.forEach((d) => historyRefs.set(d.ref.path, d.ref));
        }
        for (const targetUid of uidSet) {
          const byUidSnap = await getDocs(
            query(collection(db, colName), where('uid', '==', targetUid), limit(250)),
          );
          byUidSnap.docs.forEach((d) => historyRefs.set(d.ref.path, d.ref));
        }
        if (options.rosterId && options.rosterId !== adminUid) {
          const byRosterIdSnap = await getDocs(
            query(collection(db, colName), where('uid', '==', options.rosterId), limit(250)),
          );
          byRosterIdSnap.docs.forEach((d) => historyRefs.set(d.ref.path, d.ref));
        }
      }

      const allHistoryRefs = Array.from(historyRefs.values());
      for (let i = 0; i < allHistoryRefs.length; i += 400) {
        const chunk = allHistoryRefs.slice(i, i + 400);
        const batch = writeBatch(db);
        chunk.forEach((ref) => batch.delete(ref));
        await batch.commit();
        deletedHistoryDocs += chunk.length;
      }
    }

    return {
      deletedRosterDocs,
      deletedUserDocs,
      deletedInvites,
      deletedHistoryDocs,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `roster/${options.rosterId || cleanEmpNo}`);
  }
}

export async function loadSchoolHolidays(): Promise<SchoolHoliday[]> {
  const path = 'schoolHolidays';
  try {
    const q = query(collection(db, path), orderBy('date', 'asc'), limit(400));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<SchoolHoliday, 'id'>),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveSchoolHolidaysRange(
  adminUid: string,
  payload: {
    startDate: string;
    endDate: string;
    name: string;
    category: HolidayCategory;
    description: string;
  },
): Promise<{ savedCount: number; dates: string[] }> {
  const start = payload.startDate.trim();
  const end = (payload.endDate || payload.startDate).trim();
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  if (!datePattern.test(start) || !datePattern.test(end)) {
    throw new Error('Please choose valid start and end dates.');
  }
  if (end < start) {
    throw new Error('End date must be on or after the start date.');
  }

  const cleanName = sanitizeStr(payload.name, FIELD_LIMITS.holidayName.max);
  if (cleanName.length < FIELD_LIMITS.holidayName.min) {
    throw new Error('Holiday name must be at least 2 characters.');
  }
  const cleanDesc = sanitizeStr(payload.description || '', FIELD_LIMITS.holidayDescription.max);

  const [sy, sm, sd] = start.split('-').map(Number);
  const [ey, em, ed] = end.split('-').map(Number);
  const cursor = new Date(sy, (sm || 1) - 1, sd || 1);
  const endDt = new Date(ey, (em || 1) - 1, ed || 1);

  const dates: string[] = [];
  while (cursor <= endDt) {
    const y = cursor.getFullYear();
    const m = String(cursor.getMonth() + 1).padStart(2, '0');
    const d = String(cursor.getDate()).padStart(2, '0');
    dates.push(`${y}-${m}-${d}`);
    cursor.setDate(cursor.getDate() + 1);
    if (dates.length > 31) {
      throw new Error('You can add up to 31 days at once. Please split longer vacations into two ranges.');
    }
  }

  const path = `schoolHolidays/${dates[0]}`;
  try {
    const batch = writeBatch(db);
    for (const dateStr of dates) {
      const ref = doc(db, 'schoolHolidays', dateStr);
      const existing = await getDoc(ref);
      if (existing.exists()) {
        batch.update(ref, {
          name: cleanName,
          category: payload.category,
          description: cleanDesc,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(ref, {
          date: dateStr,
          name: cleanName,
          category: payload.category,
          description: cleanDesc,
          createdBy: adminUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
    return { savedCount: dates.length, dates };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteSchoolHoliday(holidayId: string): Promise<void> {
  const path = `schoolHolidays/${holidayId}`;
  try {
    await deleteDoc(doc(db, 'schoolHolidays', holidayId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function recordLoginDeviceLog(payload: {
  uid: string;
  empId: string;
  staffName: string;
  role: UserRole;
  eventType: LoginDeviceEventType;
  locationText?: string;
  deviceName?: string;
  date?: string;
  time?: string;
}): Promise<void> {
  try {
    const dateStr = payload.date || getTodayDateStr();
    const timeStr = payload.time || getCurrentHHMM();
    const safeUid = sanitizeStr(payload.uid, 80).replace(/[^a-zA-Z0-9_-]/g, '');
    if (!safeUid) return;
    const logId = `ld_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const device = sanitizeStr(payload.deviceName || getDeviceDisplayName(), 120) || 'Unknown Device';
    const location = sanitizeStr(payload.locationText || 'Campus / Portal', 200) || 'Campus / Portal';
    await setDoc(doc(db, 'loginLogs', logId), {
      uid: safeUid,
      empId: sanitizeStr(payload.empId || 'NES', 24) || 'NES',
      staffName: sanitizeStr(payload.staffName || 'User', 80) || 'User',
      role: payload.role,
      eventType: payload.eventType,
      deviceName: device,
      locationText: location,
      date: /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr : getTodayDateStr(),
      time: timeStr.slice(0, 16),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking audit log: never interrupt user login or attendance punch
  }
}

export async function loadLoginDeviceLogs(maxCount = 250): Promise<LoginDeviceLog[]> {
  try {
    const q = query(
      collection(db, 'loginLogs'),
      orderBy('createdAt', 'desc'),
      limit(maxCount),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<LoginDeviceLog, 'id'>),
    }));
  } catch {
    return [];
  }
}

export function staffPhotoKey(empNo: string): string {
  return (empNo || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '_');
}

export async function loadAllStaffPhotos(): Promise<Record<string, string>> {
  try {
    const snap = await getDocs(collection(db, 'staffPhotos'));
    const map: Record<string, string> = {};
    snap.docs.forEach((d) => {
      const data = d.data() as { dataUrl?: string };
      if (data?.dataUrl) {
        map[d.id.toUpperCase()] = data.dataUrl;
      }
    });
    return map;
  } catch {
    return {};
  }
}

export async function saveStaffPhoto(
  adminUid: string,
  empNo: string,
  dataUrl: string,
): Promise<void> {
  const key = staffPhotoKey(empNo);
  if (!key) throw new Error('Invalid employee number.');
  const path = `staffPhotos/${key}`;
  try {
    await setDoc(doc(db, 'staffPhotos', key), {
      empNo: sanitizeStr(empNo.trim().toUpperCase(), 24),
      dataUrl,
      updatedBy: adminUid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteStaffPhoto(empNo: string): Promise<void> {
  const key = staffPhotoKey(empNo);
  if (!key) return;
  const path = `staffPhotos/${key}`;
  try {
    await deleteDoc(doc(db, 'staffPhotos', key));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function submitAdmissionEnquiry(payload: {
  studentName: string;
  parentName: string;
  phone: string;
  classApplying: string;
  needsTransport: boolean;
  message: string;
}): Promise<void> {
  const studentName = sanitizeStr(payload.studentName, 80);
  const parentName = sanitizeStr(payload.parentName, 80);
  const phone = sanitizeStr(payload.phone, 20);
  const classApplying = sanitizeStr(payload.classApplying, 32);
  const message = sanitizeStr(payload.message, 400);

  if (studentName.length < 2) {
    throw new Error('Please enter the student name.');
  }
  if (parentName.length < 2) {
    throw new Error('Please enter parent or guardian name.');
  }
  if (phone.replace(/\D/g, '').length < 10) {
    throw new Error('Please enter a valid 10-digit mobile number.');
  }

  const enquiryId = `enq_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `admissionEnquiries/${enquiryId}`;
  try {
    await setDoc(doc(db, 'admissionEnquiries', enquiryId), {
      studentName,
      parentName,
      phone,
      classApplying,
      needsTransport: Boolean(payload.needsTransport),
      message,
      status: 'new',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function loadAdmissionEnquiries(maxCount = 100): Promise<AdmissionEnquiry[]> {
  try {
    const q = query(
      collection(db, 'admissionEnquiries'),
      orderBy('createdAt', 'desc'),
      limit(maxCount),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<AdmissionEnquiry, 'id'>),
    }));
  } catch {
    return [];
  }
}

export async function updateAdmissionEnquiryStatus(
  enquiryId: string,
  status: 'new' | 'contacted' | 'enrolled',
): Promise<void> {
  const path = `admissionEnquiries/${enquiryId}`;
  try {
    await updateDoc(doc(db, 'admissionEnquiries', enquiryId), { status });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteAdmissionEnquiry(enquiryId: string): Promise<void> {
  const path = `admissionEnquiries/${enquiryId}`;
  try {
    await deleteDoc(doc(db, 'admissionEnquiries', enquiryId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function loadPublicSiteConfig(): Promise<PublicSiteConfig> {
  try {
    const snap = await getDoc(doc(db, 'publicSite', 'config'));
    if (!snap.exists()) return DEFAULT_PUBLIC_SITE_CONFIG;
    const data = snap.data() as Partial<PublicSiteConfig>;
    const leaders: SiteLeader[] =
      Array.isArray(data.leaders) && data.leaders.length > 0
        ? data.leaders
        : DEFAULT_SITE_LEADERS.map((l) =>
            l.role === 'Director'
              ? {
                  ...l,
                  fullName: data.directorName || l.fullName,
                  message: data.directorMessage || l.message,
                  photoUrl: data.directorPhoto || '',
                }
              : l.role === 'Principal'
                ? {
                    ...l,
                    fullName: data.principalName || l.fullName,
                    message: data.principalMessage || l.message,
                    photoUrl: data.principalPhoto || '',
                  }
                : l,
          );
    const feeTable: SiteFeeRow[] =
      Array.isArray(data.feeTable) && data.feeTable.length > 0
        ? data.feeTable
        : DEFAULT_SITE_FEE_TABLE;

    return {
      ...DEFAULT_PUBLIC_SITE_CONFIG,
      ...data,
      showAnnouncement:
        typeof data.showAnnouncement === 'boolean'
          ? data.showAnnouncement
          : DEFAULT_PUBLIC_SITE_CONFIG.showAnnouncement,
      leaders,
      feeTable,
    };
  } catch {
    return DEFAULT_PUBLIC_SITE_CONFIG;
  }
}

export async function savePublicSiteConfig(
  adminUid: string,
  config: PublicSiteConfig,
): Promise<void> {
  const path = 'publicSite/config';
  const cleanLeaders: SiteLeader[] = (config.leaders || []).slice(0, 12).map((l, idx) => ({
    id: sanitizeStr(l.id || `leader_${idx + 1}`, 60),
    fullName: sanitizeStr(l.fullName, 80),
    role:
      l.role === 'Director' ||
      l.role === 'Principal' ||
      l.role === 'Vice Principal' ||
      l.role === 'Trustee'
        ? l.role
        : 'Director',
    designation: sanitizeStr(l.designation, 80),
    initials: sanitizeStr(l.initials, 4).toUpperCase(),
    message: sanitizeStr(l.message, 500),
    photoUrl: (l.photoUrl || '').slice(0, 160000),
    showOnHome: Boolean(l.showOnHome),
  }));

  const firstDirector = cleanLeaders.find((l) => l.role === 'Director');
  const firstPrincipal = cleanLeaders.find((l) => l.role === 'Principal');

  const cleanFeeTable: SiteFeeRow[] = (config.feeTable || []).slice(0, 12).map((r, idx) => ({
    id: sanitizeStr(r.id || `fee_${idx + 1}`, 60),
    classGroup: sanitizeStr(r.classGroup, 80),
    admissionFee: Math.max(0, Math.round(Number(r.admissionFee) || 0)),
    monthlyTuition: Math.max(0, Math.round(Number(r.monthlyTuition) || 0)),
    annualCharge: Math.max(0, Math.round(Number(r.annualCharge) || 0)),
    transportNote: sanitizeStr(r.transportNote, 80),
  }));

  try {
    await setDoc(doc(db, 'publicSite', 'config'), {
      schoolName: sanitizeStr(config.schoolName, 100),
      shortLocation: sanitizeStr(config.shortLocation, 100),
      fullAddress: sanitizeStr(config.fullAddress, 180),
      classesOffered: sanitizeStr(config.classesOffered, 60),
      academicSession: sanitizeStr(config.academicSession, 30),
      showAnnouncement: Boolean(config.showAnnouncement),
      announcementText: sanitizeStr(config.announcementText, 240),
      heroHeadlineWhite: sanitizeStr(config.heroHeadlineWhite, 120),
      heroHeadlineGold: sanitizeStr(config.heroHeadlineGold, 120),
      heroDescription: sanitizeStr(config.heroDescription, 500),
      welcomeHeading: sanitizeStr(config.welcomeHeading, 140),
      welcomeBody: sanitizeStr(config.welcomeBody, 1000),
      logoPhoto: (config.logoPhoto || '').slice(0, 160000),
      registrationNo: sanitizeStr(config.registrationNo, 40),
      udiseCode: sanitizeStr(config.udiseCode, 40),
      curriculumText: sanitizeStr(config.curriculumText, 80),
      phone: sanitizeStr(config.phone, 24),
      email: sanitizeStr(config.email, 120),
      officeHours: sanitizeStr(config.officeHours, 100),
      directorName: sanitizeStr(firstDirector?.fullName || config.directorName, 80),
      directorMessage: sanitizeStr(firstDirector?.message || config.directorMessage, 500),
      directorPhoto: ((firstDirector ? firstDirector.photoUrl : config.directorPhoto) || '').slice(
        0,
        160000,
      ),
      principalName: sanitizeStr(firstPrincipal?.fullName || config.principalName, 80),
      principalMessage: sanitizeStr(firstPrincipal?.message || config.principalMessage, 500),
      principalPhoto: ((firstPrincipal ? firstPrincipal.photoUrl : config.principalPhoto) || '').slice(
        0,
        160000,
      ),
      leaders: cleanLeaders,
      feeTable: cleanFeeTable,
      updatedBy: adminUid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function loadSiteGalleryPosts(maxCount = 40): Promise<SiteGalleryPost[]> {
  try {
    const q = query(
      collection(db, 'siteGallery'),
      orderBy('createdAt', 'desc'),
      limit(maxCount),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<SiteGalleryPost, 'id'>),
    }));
  } catch {
    return [];
  }
}

export async function addSiteGalleryPost(
  adminUid: string,
  post: {
    title: string;
    category: SiteGalleryCategory;
    caption: string;
    imageUrl: string;
  },
): Promise<SiteGalleryPost> {
  const title = sanitizeStr(post.title, 120);
  if (title.length < 2) throw new Error('Please enter a post title.');
  const postId = `gal_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `siteGallery/${postId}`;
  const docData = {
    title,
    category: post.category,
    caption: sanitizeStr(post.caption, 500),
    imageUrl: (post.imageUrl || '').slice(0, 160000),
    createdBy: adminUid,
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'siteGallery', postId), docData);
    return {
      id: postId,
      title: docData.title,
      category: docData.category,
      caption: docData.caption,
      imageUrl: docData.imageUrl,
      createdBy: adminUid,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateSiteGalleryPost(
  postId: string,
  updates: {
    title: string;
    category: SiteGalleryCategory;
    caption: string;
    imageUrl: string;
  },
): Promise<void> {
  const path = `siteGallery/${postId}`;
  const title = sanitizeStr(updates.title, 120);
  if (title.length < 2) throw new Error('Post title must be at least 2 characters.');
  try {
    await updateDoc(doc(db, 'siteGallery', postId), {
      title,
      category: updates.category,
      caption: sanitizeStr(updates.caption, 500),
      imageUrl: (updates.imageUrl || '').slice(0, 160000),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteSiteGalleryPost(postId: string): Promise<void> {
  const path = `siteGallery/${postId}`;
  try {
    await deleteDoc(doc(db, 'siteGallery', postId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function loadFeeReceipts(maxCount = 1000): Promise<FeeReceipt[]> {
  try {
    const q = query(
      collection(db, 'feeReceipts'),
      orderBy('createdAt', 'desc'),
      limit(maxCount),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<FeeReceipt, 'id'>),
    }));
  } catch {
    return [];
  }
}

export interface CreateFeeReceiptInput {
  receiptNo: string;
  studentName: string;
  parentName: string;
  studentClass: string;
  section: string;
  admissionNo: string;
  parentPhone: string;
  feePeriod: string;
  particulars: FeeParticular[];
  discount: number;
  amountPaid: number;
  paymentMode: 'Cash' | 'UPI' | 'Bank Transfer' | 'Cheque';
  status: FeePaymentStatus;
  paymentDate: string;
  transactionRef: string;
  remarks: string;
}

function normalizeFeeReceiptPayload(adminUid: string, input: CreateFeeReceiptInput) {
  const studentName = sanitizeStr(input.studentName, 80);
  const parentName = sanitizeStr(input.parentName, 80);
  if (studentName.length < 2) throw new Error('Please enter the student name.');
  if (parentName.length < 2) throw new Error('Please enter the parent or guardian name.');

  const cleanParticulars = input.particulars
    .map((p) => ({
      label: sanitizeStr(p.label, 80),
      amount: Math.max(0, Math.round(Number(p.amount) || 0)),
    }))
    .filter((p) => p.label.length > 0 && p.amount >= 0)
    .slice(0, 20);
  if (cleanParticulars.length === 0) {
    throw new Error('Add at least one fee item.');
  }

  const gross = cleanParticulars.reduce((acc, p) => acc + p.amount, 0);
  const discount = Math.max(0, Math.min(gross, Math.round(Number(input.discount) || 0)));
  const totalFee = Math.max(0, gross - discount);

  let amountPaid = 0;
  let status: FeePaymentStatus = input.status;
  if (status === 'paid') {
    amountPaid = totalFee;
  } else if (status === 'unpaid') {
    amountPaid = 0;
  } else {
    amountPaid = Math.max(0, Math.min(totalFee, Math.round(Number(input.amountPaid) || 0)));
    if (amountPaid >= totalFee && totalFee > 0) status = 'paid';
    else if (amountPaid === 0) status = 'unpaid';
  }
  const dueAmount = Math.max(0, totalFee - amountPaid);

  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(input.paymentDate)
    ? input.paymentDate
    : new Date().toISOString().slice(0, 10);

  const rawReceiptNo = sanitizeStr(input.receiptNo, 40);
  const receiptNo = rawReceiptNo.length >= 3 ? rawReceiptNo : `NES-${new Date().getFullYear()}-0001`;

  return {
    receiptNo,
    studentName,
    parentName,
    studentClass: sanitizeStr(input.studentClass || 'Class I', 32) || 'Class I',
    section: sanitizeStr(input.section || 'A', 10),
    admissionNo: sanitizeStr(input.admissionNo, 40),
    parentPhone: sanitizeStr(input.parentPhone, 24),
    feePeriod: sanitizeStr(input.feePeriod, 40),
    particulars: cleanParticulars,
    discount,
    totalFee,
    amountPaid,
    dueAmount,
    paymentMode: input.paymentMode,
    status,
    paymentDate: safeDate,
    transactionRef: sanitizeStr(input.transactionRef, 100),
    remarks: sanitizeStr(input.remarks, 300),
    createdBy: adminUid,
  };
}

export async function createFeeReceipt(
  adminUid: string,
  input: CreateFeeReceiptInput,
): Promise<FeeReceipt> {
  const base = normalizeFeeReceiptPayload(adminUid, input);
  const id = `fee_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `feeReceipts/${id}`;
  const docData = {
    ...base,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'feeReceipts', id), docData);
    return { id, ...base };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function createFeeReceiptsBulk(
  adminUid: string,
  inputs: CreateFeeReceiptInput[],
  onProgress?: (saved: number, total: number) => void,
): Promise<FeeReceipt[]> {
  if (inputs.length === 0) return [];
  const prepared = inputs.map((input, idx) => {
    const base = normalizeFeeReceiptPayload(adminUid, input);
    const id = `fee_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
    return { id, base };
  });

  const CHUNK_SIZE = 350;
  let saved = 0;
  try {
    for (let i = 0; i < prepared.length; i += CHUNK_SIZE) {
      const chunk = prepared.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const item of chunk) {
        batch.set(doc(db, 'feeReceipts', item.id), {
          ...item.base,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      saved += chunk.length;
      if (onProgress) onProgress(saved, prepared.length);
    }
    return prepared.map((item) => ({ id: item.id, ...item.base }));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'feeReceipts');
  }
}

export async function updateFeeReceiptPayment(
  receipt: FeeReceipt,
  newAmountPaid: number,
): Promise<FeeReceipt> {
  const path = `feeReceipts/${receipt.id}`;
  const amountPaid = Math.max(0, Math.min(receipt.totalFee, Math.round(newAmountPaid || 0)));
  const dueAmount = Math.max(0, receipt.totalFee - amountPaid);
  const status: FeePaymentStatus =
    amountPaid >= receipt.totalFee && receipt.totalFee > 0
      ? 'paid'
      : amountPaid === 0
        ? 'unpaid'
        : 'partial';
  try {
    await updateDoc(doc(db, 'feeReceipts', receipt.id), {
      amountPaid,
      dueAmount,
      status,
      updatedAt: serverTimestamp(),
    });
    return { ...receipt, amountPaid, dueAmount, status };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateFeeReceiptClass(
  receipt: FeeReceipt,
  studentClass: string,
  section?: string,
): Promise<FeeReceipt> {
  const path = `feeReceipts/${receipt.id}`;
  const cleanClass = sanitizeStr(studentClass, 32) || receipt.studentClass || 'Class I';
  const cleanSection =
    section !== undefined
      ? sanitizeStr(section, 10) || 'A'
      : sanitizeStr(receipt.section || 'A', 10) || 'A';
  try {
    await updateDoc(doc(db, 'feeReceipts', receipt.id), {
      studentClass: cleanClass,
      section: cleanSection,
      updatedAt: serverTimestamp(),
    });
    return { ...receipt, studentClass: cleanClass, section: cleanSection };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateFeeReceiptsClassBulk(
  receipts: FeeReceipt[],
  studentClass: string,
  section?: string,
  onProgress?: (updated: number, total: number) => void,
): Promise<FeeReceipt[]> {
  if (receipts.length === 0) return [];
  const cleanClass = sanitizeStr(studentClass, 32) || 'Class I';
  const updatedList: FeeReceipt[] = [];
  const CHUNK_SIZE = 350;

  try {
    for (let i = 0; i < receipts.length; i += CHUNK_SIZE) {
      const chunk = receipts.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const r of chunk) {
        const cleanSection =
          section !== undefined && section.trim() !== ''
            ? sanitizeStr(section, 10)
            : sanitizeStr(r.section || 'A', 10) || 'A';
        batch.update(doc(db, 'feeReceipts', r.id), {
          studentClass: cleanClass,
          section: cleanSection,
          updatedAt: serverTimestamp(),
        });
        updatedList.push({ ...r, studentClass: cleanClass, section: cleanSection });
      }
      await batch.commit();
      if (onProgress) onProgress(updatedList.length, receipts.length);
    }
    return updatedList;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'feeReceipts');
  }
}

export async function deleteFeeReceipt(receiptId: string): Promise<void> {
  const path = `feeReceipts/${receiptId}`;
  try {
    await deleteDoc(doc(db, 'feeReceipts', receiptId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function deleteAllFeeReceipts(
  onProgress?: (deleted: number, total: number) => void,
): Promise<number> {
  const path = 'feeReceipts';
  try {
    const snap = await getDocs(query(collection(db, path), limit(2000)));
    if (snap.empty) return 0;

    const refs = snap.docs.map((d) => d.ref);
    const total = refs.length;
    let deleted = 0;
    const CHUNK_SIZE = 350;

    for (let i = 0; i < refs.length; i += CHUNK_SIZE) {
      const chunk = refs.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const ref of chunk) {
        batch.delete(ref);
      }
      await batch.commit();
      deleted += chunk.length;
      if (onProgress) onProgress(deleted, total);
    }

    // Safety pass if more than 2000 docs existed
    if (snap.docs.length === 2000) {
      deleted += await deleteAllFeeReceipts(onProgress);
    }
    return deleted;
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}





