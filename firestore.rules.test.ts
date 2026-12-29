/**
 * Security Rules Verification Specification for Navira English School
 * Run against Firebase Rules Emulator to verify all Dirty Dozen payloads fail with PERMISSION_DENIED.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: string;
  operation: 'create' | 'update' | 'get' | 'list' | 'delete';
  actorRole: 'unverified' | 'teacher' | 'driver' | 'principal' | 'pending';
  expected: 'PERMISSION_DENIED';
  payload?: Record<string, unknown>;
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Shadow field & self-assigned owner on profile create',
    collection: 'users/attacker_uid',
    operation: 'create',
    actorRole: 'teacher',
    expected: 'PERMISSION_DENIED',
    payload: { uid: 'attacker_uid', role: 'owner', status: 'active', isAdmin: true },
  },
  {
    id: 2,
    name: 'Teacher attempts self-promotion via update',
    collection: 'users/teacher_uid',
    operation: 'update',
    actorRole: 'teacher',
    expected: 'PERMISSION_DENIED',
    payload: { role: 'owner', status: 'active' },
  },
  {
    id: 3,
    name: 'Unverified email spoofing owner address',
    collection: 'schoolSettings/main',
    operation: 'update',
    actorRole: 'unverified',
    expected: 'PERMISSION_DENIED',
    payload: { shiftStartTime: '11:00' },
  },
  {
    id: 4,
    name: '1500-char oversized document ID poisoning',
    collection: `attendance/${'a'.repeat(1500)}`,
    operation: 'create',
    actorRole: 'teacher',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Client-forged createdAt timestamp on attendance',
    collection: 'attendance/teacher_uid_2026-12-17',
    operation: 'create',
    actorRole: 'teacher',
    expected: 'PERMISSION_DENIED',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
  },
  {
    id: 6,
    name: 'Cross-user attendance punch forgery',
    collection: 'attendance/victim_uid_2026-12-17',
    operation: 'create',
    actorRole: 'teacher',
    expected: 'PERMISSION_DENIED',
    payload: { uid: 'victim_uid', markedBy: 'teacher_uid' },
  },
  {
    id: 7,
    name: 'Mutating inTime or lateByMinutes during clock-out',
    collection: 'attendance/teacher_uid_2026-12-17',
    operation: 'update',
    actorRole: 'teacher',
    expected: 'PERMISSION_DENIED',
    payload: { inTime: '08:25', lateByMinutes: 0, outTime: '15:00' },
  },
  {
    id: 8,
    name: 'Blanket un-scoped list query on attendance',
    collection: 'attendance',
    operation: 'list',
    actorRole: 'teacher',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Cross-user PII contact read',
    collection: 'users/other_uid/private/contact',
    operation: 'get',
    actorRole: 'teacher',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Mutating an already-approved leave request',
    collection: 'leaveRequests/leave_1',
    operation: 'update',
    actorRole: 'teacher',
    expected: 'PERMISSION_DENIED',
    payload: { startDate: '2026-12-20', status: 'pending' },
  },
  {
    id: 11,
    name: 'Principal attempting to promote self to owner',
    collection: 'users/principal_uid',
    operation: 'update',
    actorRole: 'principal',
    expected: 'PERMISSION_DENIED',
    payload: { role: 'owner' },
  },
  {
    id: 12,
    name: 'Driver attempting to publish school circular',
    collection: 'notices/notice_1',
    operation: 'create',
    actorRole: 'driver',
    expected: 'PERMISSION_DENIED',
    payload: { title: 'School Closed', audience: 'all', priority: 'urgent' },
  },
];
