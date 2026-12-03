# Zephyr 2026 Firestore Security Specification

## 1. Data Invariants
1. Every document in `users`, `accountConfigs`, and `invitations` is strictly private to `request.auth.uid == ownerUid` (`uid` for `users`/`accountConfigs`). Zero cross-user reads or writes are permitted.
2. `passes/{passId}` contains no PII (no email address). The document ID (`passId`) embeds a cryptographic 192-bit token from the printed/emailed QR code.
3. Listing `passes` is strictly restricted to `isSignedIn() && resource.data.ownerUid == request.auth.uid`, preventing any unauthenticated or cross-tenant enumeration.
4. `maximumPeople` is fixed at `2`, and `admittedCount` is strictly bounded to `0`, `1`, or `2` (`1` or `2` for gate QR check-in updates).
5. Immutable ownership and identity fields (`ownerUid`, `invitationId`, `uniqueCode`, `firstName`, `lastName`, `recipientType`, `maximumPeople`, `createdAt`) cannot be modified on update.
6. Gate QR pass updates (`passes/{passId}`) may ONLY modify `admittedCount`, `entryTimestamp`, and `updatedAt`, only when `existing().status == 'ACTIVE'`, and must stamp `request.time` (gate requests cannot alter `studentClass` or `cardColor`).
7. Organizer schedule slot rules (`accountConfigs/{uid}.dateColorSlotsJson`) are strictly bounded (`<= 5000` characters) and readable/writable only by `request.auth.uid == uid`.

## 2. Adversarial Payloads ("Dirty Dozen")
1. **Identity Spoofing on User Profile Create**: Unauthenticated or mismatched `uid` write to `/users/victim_uid`. -> `PERMISSION_DENIED`
2. **Email Spoofing Write**: Signed-in user with `email_verified: false` attempts to create `/invitations/inv1`. -> `PERMISSION_DENIED`
3. **Cross-Tenant Invitation List**: User B runs `list` on `/invitations` querying `ownerUid == userA`. -> `PERMISSION_DENIED`
4. **Cross-Tenant Pass List**: Unauthenticated or User B runs `list` on `/passes`. -> `PERMISSION_DENIED`
5. **Public PII Exposure**: Unauthenticated request tries to `get` `/invitations/{id}`. -> `PERMISSION_DENIED`
6. **Shadow Field Injection**: Create `/invitations/inv2` with extra field `isAdmin: true`. -> `PERMISSION_DENIED`
7. **ID Poisoning**: Attempt `get` or `create` with invalid path variable `bad$id!`. -> `PERMISSION_DENIED`
8. **Gate Pass Tampering (Status Override)**: Gate update attempts to change `status` from `REVOKED` to `ACTIVE`. -> `PERMISSION_DENIED`
9. **Gate Pass Over-Admission**: Gate update attempts `admittedCount: 3` or `admittedCount: 0` or `"2"`. -> `PERMISSION_DENIED`
10. **Gate Pass Field Poisoning**: Gate update attempts to alter `firstName` or `ownerUid`. -> `PERMISSION_DENIED`
11. **Backdated Timestamp Spoofing**: Create or update supplies a client-chosen past timestamp instead of `request.time`. -> `PERMISSION_DENIED`
12. **Resource Exhaustion String**: Create `/invitations/inv3` with a 5,000-char `firstName`. -> `PERMISSION_DENIED`
