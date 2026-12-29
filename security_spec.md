# Navira English School — Security Specification (Phase 0)

## 1. Data Invariants
1. **Bootstrapped Owner Authority**: Only the verified owner account (`naviraenglishschool@gmail.com` with `email_verified == true`) or an existing active `owner` in `/users/{uid}` can grant or modify `owner` privileges or alter global `/schoolSettings/main`.
2. **No Self-Assigned Privilege Escalation**: A newly signed-in user creating `/users/{uid}` cannot assign themselves `status: "active"` or `role: "owner"` unless they match the bootstrapped owner email OR possess a valid pre-issued `/invites/{emailLower}` document with that exact matching `role`. Uninvited sign-ins may only create a `status: "pending"` profile with `role` in `["teacher", "staff", "driver", "principal"]`.
3. **Immutable Identity & Timestamps**: `uid`, `createdAt`, and `markedBy` cannot be altered after creation. Every `create` enforces `createdAt == request.time && updatedAt == request.time`, and every `update` enforces `updatedAt == request.time`.
4. **PII Isolation**: Email, phone, and home address are isolated in `/users/{uid}/private/contact` and readable only by the document owner or an active `owner`. `/users/{uid}` is readable only by the owner of the record or an active `owner`/`principal` (no blanket `isSignedIn()` reads).
5. **Query-Level Isolation**: Non-admin personnel (`teacher`, `staff`, `driver`) can only `list` or `get` their own `attendance`, `leaveRequests`, and `workLogs` (`resource.data.uid == request.auth.uid`).
6. **Terminal State Locking**: Once a `leaveRequest` reaches `"approved"` or `"rejected"`, non-owners cannot reopen or mutate it.
7. **Strict Key & Size Enforcement**: Every entity enforces `keys().hasAll(...) && keys().hasOnly(...)` on `create`, `affectedKeys().hasOnly(...)` on `update`, and bounded `.size()` checks on every string.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on Profile Create**: `{ uid: "u1", ..., isAdmin: true, role: "owner" }` — rejected by `hasOnly` and `role != 'owner'` check.
2. **Self-Promotion Update**: Teacher updates `/users/u1` with `{ role: "owner", status: "active" }` — rejected by `affectedKeys().hasOnly(['fullName', 'bloodGroup', 'photoUrl', 'updatedAt'])`.
3. **Unverified Email Spoofing**: Request with `token.email == "naviraenglishschool@gmail.com"` and `email_verified == false` — rejected by `isVerifiedUser()`.
4. **Oversized ID Poisoning**: Creating `/attendance/aaaa...(1500 chars)` — rejected by `isValidId(recordId)` (`<= 128`).
5. **Backdated Attendance Timestamp**: Creating attendance with client-forged `createdAt` (`2020-01-01`) — rejected by `incoming().createdAt == request.time`.
6. **Cross-User Attendance Forgery**: Teacher `u1` creates `/attendance/u2_2026-12-17` with `uid: "u2"` — rejected by `incoming().uid == request.auth.uid`.
7. **Alter Clock-In After Punch**: Teacher updates `inTime` or `lateByMinutes` during clock-out — rejected by `affectedKeys().hasOnly(['outTime', 'durationMinutes', 'earlyExitMinutes', 'notes', 'updatedAt'])` and `existing().outTime == ''`.
8. **Blanket List Query Scraping**: Teacher queries `collection(db, "attendance")` without `where("uid", "==", myUid)` — rejected by `allow list: if isOwnerOrPrincipal() || (isActiveMember() && resource.data.uid == request.auth.uid)`.
9. **PII Snooping Across Staff**: Teacher reads `/users/u2/private/contact` — rejected by `request.auth.uid == userId || isOwner()`.
10. **Terminal Leave Re-Opening**: Teacher edits an `"approved"` leave request to change dates — rejected by `existing().status == 'pending'`.
11. **Principal Promoting Self to Owner**: Principal updates `/users/principalUid` to `role: "owner"` — rejected because Principal can only manage `teacher`, `staff`, and `driver` roles.
12. **Fake Notice Publishing**: Driver attempts to create `/notices/n1` — rejected by `isOwnerOrPrincipal()`.
