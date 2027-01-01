# Security Specification — meandme. (Phase 1)

## 1. Data Invariants
1. **Strict Multi-User Isolation**: Every document lives under `/users/{userId}/...`. A user may only read, list, create, update, or delete records where `request.auth.uid == userId` AND the document's `uid`/`ownerId` matches `request.auth.uid`.
2. **Email Verification Gate**: All authenticated write operations require `request.auth.token.email_verified == true`.
3. **Immutable Ownership & Creation Timestamps**: `uid`/`ownerId`, `dateKey`, and `createdAt` can never be mutated after document creation.
4. **Server-Authoritative Timestamps**: `createdAt` must equal `request.time` on creation; `updatedAt` must equal `request.time` on creation and every update.
5. **Bounded Payloads & Strict Allowlists**: Every document creation enforces `keys().hasAll(...)` and `keys().hasOnly(...)` with strict string length limits, integer ranges, enum allowlists, and regex ID checks (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
6. **PII Isolation**: User email addresses live solely inside `/users/{userId}/profile/main` and are readable only by `request.auth.uid == userId`. No public profile or blanket read rules exist.
7. **Default Deny**: Any unmatched path (including `/test/connection`) denies all reads and writes.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-User Profile Read**: User B attempts `get /users/userA/profile/main` -> `PERMISSION_DENIED`.
2. **Cross-User Task List Scrape**: User B attempts `list /users/userA/tasks` -> `PERMISSION_DENIED`.
3. **Identity Spoofing on Task Create**: User A attempts `create /users/userA/tasks/t1` with `{ ownerId: "userB", ... }` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection on Create**: User A attempts `create /users/userA/tasks/t2` including `{ isAdmin: true }` -> `PERMISSION_DENIED`.
5. **Shadow Field Injection on Update**: User A attempts `update /users/userA/tasks/t1` adding `{ verified: true }` -> `PERMISSION_DENIED`.
6. **Unverified Email Write**: User A with `email_verified: false` attempts `create /users/userA/tasks/t3` -> `PERMISSION_DENIED`.
7. **Oversized Title Poisoning**: User A sends a `title` of 500 characters (max 160) -> `PERMISSION_DENIED`.
8. **Malformed Document ID Poisoning**: User A attempts `create /users/userA/tasks/bad$id!@#` -> `PERMISSION_DENIED`.
9. **Client Timestamp Tampering**: User A sends a forged past `createdAt` or `updatedAt` != `request.time` -> `PERMISSION_DENIED`.
10. **Immutable Owner Mutation**: User A attempts `update /users/userA/tasks/t1` changing `ownerId` -> `PERMISSION_DENIED`.
11. **Invalid Enum / Value Poisoning**: User A sets `priority: "urgent"` or `waterGlasses: 999` or `steps: -50` -> `PERMISSION_DENIED`.
12. **Date Key Mismatch on Check-in**: User A creates `/users/userA/dailyCheckins/2027-01-01` with `dateKey: "2026-12-31"` -> `PERMISSION_DENIED`.
