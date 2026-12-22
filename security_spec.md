# FreshVision AI — Firestore Security Specification

## 1. Data Invariants
1. **Default Deny**: Any path outside `/users/{userId}` and `/inspections/{inspectionId}` denies all reads and writes.
2. **Owner-Only PII Isolation**: `/users/{userId}` contains `email` and is readable/writable solely by `request.auth.uid == userId` with `request.auth.token.email_verified == true` for writes.
3. **Inspection Ownership**: Every document in `/inspections/{inspectionId}` must satisfy `ownerId == request.auth.uid` on create, read, list, update, and delete.
4. **No Base64 Blobs or Oversized Strings**: Every string field enforces strict `.size()` bounds; `imageRefUrl` is capped at 300 characters and must start with `/src/assets/` or be empty.
5. **Immutable Classification Provenance**: On `update`, only `notes` and `updatedAt` may change; `id`, `ownerId`, `createdAt`, `freshness`, `confidence`, `predictedClass`, and `attentionRegions` are immutable.
6. **Temporal Integrity**: `createdAt` must equal `request.time` on create and remain immutable on update; `updatedAt` must equal `request.time` on both create and update.
7. **Strict List Enforcement**: `allow list` on `/inspections` enforces `resource.data.ownerId == request.auth.uid`, blocking cross-user scraping even if the client omits a `where` clause.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated read** of `/inspections/FV-1` -> `PERMISSION_DENIED`.
2. **Cross-user get** of another user's `/users/{victimUid}` (PII email leak) -> `PERMISSION_DENIED`.
3. **Identity spoofing create** setting `ownerId: "victim-uid"` -> `PERMISSION_DENIED`.
4. **Unverified email write** with `email_verified: false` -> `PERMISSION_DENIED`.
5. **Shadow field injection** adding `isAdmin: true` on `/users/{uid}` create -> `PERMISSION_DENIED`.
6. **Prediction tampering update** modifying `freshness: "Fresh"` on a Rotten record -> `PERMISSION_DENIED`.
7. **Immortal field overwrite** changing `createdAt` or `ownerId` on update -> `PERMISSION_DENIED`.
8. **Client timestamp forgery** passing a backdated `createdAt` instead of `serverTimestamp()` -> `PERMISSION_DENIED`.
9. **ID poisoning** targeting `/inspections/` with a 200-char or symbol-filled document ID -> `PERMISSION_DENIED`.
10. **Base64 blob smuggling** inserting a 10 KB `data:image/jpeg;base64,...` string into `imageRefUrl` -> `PERMISSION_DENIED`.
11. **Unbounded array flooding** sending 50 items inside `visualIndicators` -> `PERMISSION_DENIED`.
12. **Blanket list query** running `getDocs(collection(db, 'inspections'))` without `where('ownerId', '==', uid)` -> `PERMISSION_DENIED`.
