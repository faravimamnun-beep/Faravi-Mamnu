# Firestore Security Specification

## 1. Data Invariants
1. Every document ID across `/users`, `/clients`, `/transactions`, `/tickets`, `/activity_logs`, and `/portals` must match `^[a-zA-Z0-9_-]+$` and be <= 128 chars.
2. Users cannot self-assign `role: "admin"` when creating or updating `/users/{userId}`. Admin privileges are strictly derived from `request.auth.token.email_verified == true` and either `/admins/{uid}` existence or the verified runtime admin email (`mamnun253888@gmail.com`).
3. Every string field is strictly bounded by `.size() <= MAX` and every document checks `keys().hasAll(...) && keys().hasOnly(...)` to block shadow fields.
4. `ownerUid` must equal `request.auth.uid` on create and remain immutable on update.
5. `createdAt` / `updatedAt` timestamps must match `request.time`.
6. Once a `SupportTicketDoc` reaches terminal `status == 'Closed'`, non-admin users cannot update it.
7. Financial `transactions` and `activity_logs` are append-only (no non-admin updates/deletes).
8. `allow list` rules strictly filter on `resource.data.ownerUid == request.auth.uid` (or verified runtime admin email) without executing `get()`/`exists()` inside list rules.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read on `/clients/2012920`.
2. Unverified email trying to claim admin access (`email == 'mamnun253888@gmail.com'`, `email_verified == false`).
3. Regular user attempting self-privilege escalation (`POST /users/{uid}` with `role: 'admin'`).
4. Shadow field injection (`POST /clients/cl_1` with extra `{ isApproved: true }`).
5. Identity spoofing (`POST /clients/cl_2` with `ownerUid: 'other_user_uid'`).
6. Cross-user PII read (`GET /users/other_uid`).
7. Oversized ID / resource exhaustion (`PUT /clients/aaaa...200chars`).
8. Invalid timestamp spoofing (`createdAt: '2020-01-01'` instead of server timestamp).
9. Modifying immutable `ownerUid` during client update.
10. Modifying a closed support ticket without admin role.
11. Unconstrained list query on `/clients` by a non-owner without `ownerUid == request.auth.uid`.
12. Deleting an immutable audit entry in `/activity_logs/{id}` as a non-admin.
