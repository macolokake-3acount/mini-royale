# Security Specification — Mini Royale Firestore Rules

## 1. Data Invariants
- `/users/{userId}` can only be read, created, or updated by `request.auth.uid == userId` with a verified email token. `uid`, `mrId`, and `createdAt` are immutable after creation.
- `/playerDirectory/{mrId}` is keyed by the immutable `MR-XXXXXX` format (`^MR-[0-9]{6}$`). Any verified user may `get` a specific card by `mrId` to find a friend, and `list` is restricted strictly to `resource.data.uid == request.auth.uid`. Only the owner whose `uid == request.auth.uid` may create/update their card.
- `/users/{userId}/friends/{friendMrId}` enforces the Master Gate (`exists(/databases/$(database)/documents/users/$(userId))`) and is accessible only to `userId == request.auth.uid`.
- `/friendInvites/{inviteId}` enforces sender identity (`fromUid == request.auth.uid`), valid target recipient existence in `playerDirectory`, strict state transitions (`pending` -> `accepted | declined | expired`), and terminal state locking once no longer `pending`.

## 2. Adversarial Payloads ("Dirty Dozen")
1. Unauthenticated read on `/users/{uid}` -> `PERMISSION_DENIED`
2. Unverified token (`email_verified: false`) write on `/users/{uid}` -> `PERMISSION_DENIED`
3. Shadow field injection (`isAdmin: true`) on `/users/{uid}` create/update -> `PERMISSION_DENIED`
4. Identity spoofing (`uid: "other"`) on `/users/{uid}` create -> `PERMISSION_DENIED`
5. Mutating immutable `mrId` or `createdAt` on `/users/{uid}` update -> `PERMISSION_DENIED`
6. Oversized `displayName` (> 18 chars) or invalid `mrId` pattern -> `PERMISSION_DENIED`
7. Oversized `ownedSkins` (> 64 items) or `achievements` (> 32 items) -> `PERMISSION_DENIED`
8. Spoofed server timestamp (`createdAt != request.time`) -> `PERMISSION_DENIED`
9. Reading another user's `/users/{otherUid}/friends/{id}` -> `PERMISSION_DENIED`
10. Scraping `/playerDirectory` via unscoped `list` query -> `PERMISSION_DENIED`
11. Creating a `friendInvites` doc with `fromUid != request.auth.uid` or `status != 'pending'` -> `PERMISSION_DENIED`
12. Updating a `friendInvites` doc after terminal status (`accepted`/`declined`/`expired`) -> `PERMISSION_DENIED`

## 3. Verification Harness
See `firestore.rules.test.ts` for payload validation expectations against these 12 scenarios.
