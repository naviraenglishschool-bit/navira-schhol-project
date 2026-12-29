import { Timestamp } from 'firebase/firestore';

export const SCHOOL_LOGO_URL =
  '/assets/aistudio/WhatsApp_Image_2026-11-27_at_3.43.14_PM_71a34b0f.jpeg';
export const BOOTSTRAPPED_OWNER_EMAIL = 'naviraenglishschool@gmail.com';

export type UserRole = 'owner' | 'principal' | 'teacher' | 'staff' | 'driver';
export type AccountStatus = 'active' | 'pending' | 'suspended';
export type AttendanceStatus = 'present' | 'late' | 'half_day' | 'absent' | 'leave';
export type LeaveType = 'casual' | 'sick' | 'earned' | 'duty';
export type LeaveStatus = 'pending' | 'approved' | 'rejected';
export type WorkLogType = 'class_period' | 'bus_trip' | 'campus_duty';
export type WorkLogStatus = 'completed' | 'in_progress' | 'issue_reported';
export type HolidayCategory = 'national' | 'festival' | 'school' | 'weather';

export const HOLIDAY_CATEGORY_LABELS: Record<HolidayCategory, string> = {
  national: 'National Holiday',
  festival: 'Festival',
  school: 'School Event / Break',
  weather: 'Weather / Emergency',
};

export const ROLE_LABELS: Record<UserRole, string> = {
  owner: 'School Owner',
  principal: 'Principal',
  teacher: 'Teacher',
  staff: 'School Staff',
  driver: 'Bus Driver',
};

export const ROLE_SHORT_LABELS: Record<UserRole, string> = {
  owner: 'Owner',
  principal: 'Principal',
  teacher: 'Teacher',
  staff: 'Staff',
  driver: 'Driver',
};

export const FIELD_LIMITS = {
  schoolName: { min: 2, max: 100 },
  campusLocation: { min: 2, max: 120 },
  motto: { min: 2, max: 80 },
  academicYear: { min: 4, max: 20 },
  empId: { min: 2, max: 24, pattern: /^[A-Z0-9-]+$/ },
  portalLoginId: { max: 32 },
  rfidCard: { max: 24 },
  fullName: { min: 2, max: 80 },
  department: { min: 2, max: 60 },
  designation: { min: 2, max: 60 },
  subjectOrRoute: { max: 100 },
  busNumber: { max: 40 },
  bloodGroup: { max: 10 },
  photoUrl: { max: 500 },
  email: { min: 5, max: 160 },
  phone: { max: 24 },
  address: { max: 200 },
  locationText: { max: 140 },
  notes: { max: 240 },
  leaveReason: { min: 3, max: 300 },
  reviewNote: { max: 200 },
  workLogTitle: { min: 2, max: 100 },
  workLogMetric: { max: 80 },
  workLogDetails: { max: 350 },
  noticeTitle: { min: 2, max: 120 },
  noticeBody: { min: 4, max: 800 },
  holidayName: { min: 2, max: 80 },
  holidayDescription: { max: 200 },
} as const;

export interface SchoolSettings {
  schoolName: string;
  campusLocation: string;
  motto: string;
  shiftStartTime: string; // HH:MM 24h
  shiftEndTime: string; // HH:MM 24h
  graceMinutes: number;
  academicYear: string;
  removedDefaultEmpNos?: string;
  whatsappGroupUrl?: string;
  weeklyOffDays?: string; // comma-separated JS getDay() indices e.g. "0" (Sun), "0,6" (Sun & Sat)
  updatedBy: string;
  updatedAt?: Timestamp;
}

export interface RosterMember {
  id: string;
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
  fixedEntryTime?: string; // HH:MM 24h override
  fixedExitTime?: string; // HH:MM 24h override
  status: 'active' | 'inactive';
  updatedBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface GeneratedCredentialSlip {
  memberId: string;
  empNo: string;
  fullName: string;
  role: UserRole;
  portalLoginId: string;
  authEmail: string;
  password: string;
}

export interface UserProfile {
  uid: string;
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
  fixedEntryTime?: string; // HH:MM 24h override
  fixedExitTime?: string; // HH:MM 24h override
  status: AccountStatus;
  photoUrl: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UserPrivateContact {
  uid: string;
  email: string;
  phone: string;
  address: string;
  updatedAt?: Timestamp;
}

export interface InviteRecord {
  id: string; // lowercase email
  email: string;
  empId: string;
  rfidCard?: string;
  fullName: string;
  role: UserRole;
  department: string;
  designation: string;
  subjectOrRoute: string;
  busNumber: string;
  invitedBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AttendanceRecord {
  id: string;
  uid: string;
  empId: string;
  staffName: string;
  role: UserRole;
  department: string;
  date: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  inTime: string; // HH:MM 24h
  outTime: string; // HH:MM 24h or ''
  durationMinutes: number;
  lateByMinutes: number;
  earlyExitMinutes: number;
  status: AttendanceStatus;
  punchMethod: 'selfie' | 'manual' | 'rfid';
  selfieVerified: boolean;
  locationText: string;
  notes: string;
  markedBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface LeaveRequest {
  id: string;
  uid: string;
  empId: string;
  staffName: string;
  role: UserRole;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  reason: string;
  status: LeaveStatus;
  reviewedBy: string;
  reviewNote: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface WorkLog {
  id: string;
  uid: string;
  empId: string;
  staffName: string;
  role: UserRole;
  date: string;
  logType: WorkLogType;
  title: string;
  metricPrimary: string;
  details: string;
  status: WorkLogStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Notice {
  id: string;
  title: string;
  body: string;
  audience: 'all' | 'teacher' | 'staff' | 'driver' | 'principal';
  priority: 'normal' | 'urgent';
  postedByUid: string;
  postedByName: string;
  postedByRole: 'owner' | 'principal';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SchoolHoliday {
  id: string; // YYYY-MM-DD
  date: string; // YYYY-MM-DD
  name: string;
  category: HolidayCategory;
  description: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type LoginDeviceEventType =
  | 'portal_login'
  | 'selfie_in'
  | 'selfie_out'
  | 'rfid_in'
  | 'rfid_out'
  | 'manual_mark';

export interface LoginDeviceLog {
  id: string;
  uid: string;
  empId: string;
  staffName: string;
  role: UserRole;
  eventType: LoginDeviceEventType;
  deviceName: string;
  locationText: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM 24h
  createdAt?: Timestamp;
}

export interface AdmissionEnquiry {
  id: string;
  studentName: string;
  parentName: string;
  phone: string;
  classApplying: string;
  needsTransport: boolean;
  message: string;
  status: 'new' | 'contacted' | 'enrolled';
  createdAt?: Timestamp;
}

export type SiteGalleryCategory = 'classrooms' | 'academics' | 'campus' | 'transport';

export interface SiteLeader {
  id: string;
  fullName: string;
  role: 'Director' | 'Principal' | 'Vice Principal' | 'Trustee';
  designation: string;
  initials: string;
  message: string;
  photoUrl: string;
  showOnHome: boolean;
}

export interface SiteFeeRow {
  id: string;
  classGroup: string;
  admissionFee: number;
  monthlyTuition: number;
  annualCharge: number;
  transportNote: string;
}

export interface PublicSiteConfig {
  schoolName: string;
  shortLocation: string;
  fullAddress: string;
  classesOffered: string;
  academicSession: string;
  showAnnouncement: boolean;
  announcementText: string;
  heroHeadlineWhite: string;
  heroHeadlineGold: string;
  heroDescription: string;
  welcomeHeading: string;
  welcomeBody: string;
  logoPhoto: string;
  registrationNo: string;
  udiseCode: string;
  curriculumText: string;
  phone: string;
  email: string;
  officeHours: string;
  directorName: string;
  directorMessage: string;
  directorPhoto: string;
  principalName: string;
  principalMessage: string;
  principalPhoto: string;
  leaders: SiteLeader[];
  feeTable: SiteFeeRow[];
}

export interface SiteGalleryPost {
  id: string;
  title: string;
  category: SiteGalleryCategory;
  caption: string;
  imageUrl: string;
  createdBy: string;
  createdAt?: Timestamp;
}

export type FeePaymentStatus = 'paid' | 'partial' | 'unpaid';

export interface FeeParticular {
  label: string;
  amount: number;
}

export interface FeeReceipt {
  id: string;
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
  totalFee: number;
  amountPaid: number;
  dueAmount: number;
  paymentMode: 'Cash' | 'UPI' | 'Bank Transfer' | 'Cheque';
  status: FeePaymentStatus;
  paymentDate: string; // YYYY-MM-DD
  transactionRef: string;
  remarks: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export const DEFAULT_SITE_LEADERS: SiteLeader[] = [
  {
    id: 'leader_director',
    fullName: 'Navin Kumar',
    role: 'Director',
    designation: 'Founder & School Director',
    initials: 'NK',
    message:
      'Navira English School was started to give the children of our area a good English-medium education close to home. As Director, I want every family to feel that their child is safe, seen and learning well.',
    photoUrl: '',
    showOnHome: true,
  },
  {
    id: 'leader_principal',
    fullName: 'Aradhana Singh',
    role: 'Principal',
    designation: 'Principal · Academic Head',
    initials: 'AS',
    message:
      'A school day should be orderly, warm and full of learning. Our teachers plan each lesson with care and track the progress of every child.',
    photoUrl: '',
    showOnHome: true,
  },
];

export const DEFAULT_SITE_FEE_TABLE: SiteFeeRow[] = [
  {
    id: 'fee_foundational',
    classGroup: 'Nursery, LKG & UKG',
    admissionFee: 800,
    monthlyTuition: 800,
    annualCharge: 100,
    transportNote: 'Optional by distance',
  },
  {
    id: 'fee_primary_1',
    classGroup: 'Class I to Class III',
    admissionFee: 800,
    monthlyTuition: 750,
    annualCharge: 100,
    transportNote: 'Optional by distance',
  },
  {
    id: 'fee_primary_2',
    classGroup: 'Class IV & Class V (Navodaya Prep)',
    admissionFee: 800,
    monthlyTuition: 850,
    annualCharge: 100,
    transportNote: 'Optional by distance',
  },
  {
    id: 'fee_middle',
    classGroup: 'Class VI to Class VIII',
    admissionFee: 800,
    monthlyTuition: 1000,
    annualCharge: 100,
    transportNote: 'Optional by distance',
  },
];

export const DEFAULT_PUBLIC_SITE_CONFIG: PublicSiteConfig = {
  schoolName: 'Navira English School',
  shortLocation: 'Garhia Balua, Purnia, Bihar',
  fullAddress: 'Garhia Balua, Ward No. 04, Purnia, Bihar',
  classesOffered: 'Nursery to Class VIII',
  academicSession: '2026-27',
  showAnnouncement: true,
  announcementText: 'The Navodaya Vidyalaya exam will be conducted by Navira English School.',
  heroHeadlineWhite: 'Where every child learns to',
  heroHeadlineGold: 'think, speak and lead.',
  heroDescription:
    'Navira English School in Garhia Balua teaches Nursery to Class VIII fully in English, with trained teachers, a school vehicle for students and a clear path to the Navodaya entrance exam.',
  welcomeHeading: 'A school built around steady, everyday learning',
  welcomeBody:
    'Navira English School serves families of Garhia Balua and the wider Purnia area. We teach in English so that children grow up comfortable in the language of higher education and careers, and we keep Hindi and our local culture close to the classroom.',
  logoPhoto: '',
  registrationNo: '3284/23',
  udiseCode: '18894188225',
  curriculumText: 'English / CBSE curriculum',
  phone: '7992444354',
  email: 'naviraenglishschool@gmail.com',
  officeHours: 'Monday to Saturday · 8:00 AM – 2:30 PM',
  directorName: 'Navin Kumar',
  directorMessage:
    'Navira English School was started to give the children of our area a good English-medium education close to home. As Director, I want every family to feel that their child is safe, seen and learning well.',
  directorPhoto: '',
  principalName: 'Aradhana Singh',
  principalMessage:
    'A school day should be orderly, warm and full of learning. Our teachers plan each lesson with care and track the progress of every child.',
  principalPhoto: '',
  leaders: DEFAULT_SITE_LEADERS,
  feeTable: DEFAULT_SITE_FEE_TABLE,
};

export type PortalTab =
  | 'home'
  | 'punch'
  | 'idcard'
  | 'timesheet'
  | 'report'
  | 'worklog'
  | 'leaves'
  | 'principal'
  | 'owner'
  | 'owner_timings'
  | 'owner_credentials'
  | 'owner_devices'
  | 'owner_archive'
  | 'owner_holidays'
  | 'owner_logs'
  | 'site_fees'
  | 'site_leaders'
  | 'site_gallery'
  | 'site_school'
  | 'site_enquiries';
