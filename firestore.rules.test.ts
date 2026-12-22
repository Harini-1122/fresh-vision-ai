/**
 * Security Rule Verification Specification — Dirty Dozen Matrix
 * Run with @firebase/rules-unit-testing against the Firestore emulator.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  expected: 'PERMISSION_DENIED';
  rationale: string;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated read',
    operation: 'get',
    path: 'inspections/FV-TEST-001',
    expected: 'PERMISSION_DENIED',
    rationale: 'isSignedIn() rejects null request.auth.',
  },
  {
    id: 2,
    name: 'Cross-user PII profile read',
    operation: 'get',
    path: 'users/victim-uid',
    expected: 'PERMISSION_DENIED',
    rationale: 'isOwner(userId) prevents reading another inspector email.',
  },
  {
    id: 3,
    name: 'Identity spoofing create',
    operation: 'create',
    path: 'inspections/FV-SPOOF-001',
    expected: 'PERMISSION_DENIED',
    rationale: 'incoming().ownerId == request.auth.uid rejects forged ownerId.',
  },
  {
    id: 4,
    name: 'Unverified email write',
    operation: 'create',
    path: 'inspections/FV-UNVERIFIED-001',
    expected: 'PERMISSION_DENIED',
    rationale: 'isVerified() mandates email_verified == true.',
  },
  {
    id: 5,
    name: 'Shadow field injection on profile create',
    operation: 'create',
    path: 'users/attacker-uid',
    expected: 'PERMISSION_DENIED',
    rationale: 'hasOnly() rejects undeclared fields like isAdmin: true.',
  },
  {
    id: 6,
    name: 'Prediction tampering update',
    operation: 'update',
    path: 'inspections/FV-TEST-001',
    expected: 'PERMISSION_DENIED',
    rationale: 'affectedKeys().hasOnly(["notes", "updatedAt"]) blocks altering freshness/confidence.',
  },
  {
    id: 7,
    name: 'Immortal field overwrite',
    operation: 'update',
    path: 'inspections/FV-TEST-001',
    expected: 'PERMISSION_DENIED',
    rationale: 'createdAt, ownerId, and id immutability checks block mutation.',
  },
  {
    id: 8,
    name: 'Client timestamp forgery',
    operation: 'create',
    path: 'inspections/FV-TIME-001',
    expected: 'PERMISSION_DENIED',
    rationale: 'createdAt == request.time and updatedAt == request.time reject forged client clocks.',
  },
  {
    id: 9,
    name: 'ID poisoning',
    operation: 'create',
    path: 'inspections/' + 'a'.repeat(160),
    expected: 'PERMISSION_DENIED',
    rationale: 'isValidId() enforces <= 128 chars and ^[a-zA-Z0-9_\\-]+$ pattern.',
  },
  {
    id: 10,
    name: 'Base64 blob smuggling',
    operation: 'create',
    path: 'inspections/FV-BLOB-001',
    expected: 'PERMISSION_DENIED',
    rationale: 'imageRefUrl max 300 chars and regex restrict to /src/assets/images/... or empty string.',
  },
  {
    id: 11,
    name: 'Unbounded array flooding',
    operation: 'create',
    path: 'inspections/FV-ARRAY-001',
    expected: 'PERMISSION_DENIED',
    rationale: 'visualIndicators <= 6, topClasses <= 5, attentionRegions <= 6.',
  },
  {
    id: 12,
    name: 'Blanket cross-user list query',
    operation: 'list',
    path: 'inspections',
    expected: 'PERMISSION_DENIED',
    rationale: 'allow list evaluates existing().ownerId == request.auth.uid.',
  },
];
