# Attendance modernization: rollout and acceptance criteria

This branch is a first, deliberately incomplete foundation. Do not merge or deploy until the remaining items are implemented and verified against a staging Supabase project and physical devices.

## Scope and guardrails

- No additional classroom hardware in this release. Dedicated beacons remain a future option.
- Preserve the existing mobile design system and native controls.
- Attendance has two primary paths: a student's own phone and a verified guest on an approved shared device. A school-managed lecturer phone is sufficient for the first pilot.
- A lecturer can open and close their assigned sessions and view verified attendance. They cannot override identity verification or directly finalize a student's attendance.
- Treat BLE as proximity evidence, not proof of classroom admission. Never accept a client-provided distance as authorization.

## First changes

The live monitor is read-only and counts present/late records rather than every record. The FastAPI self-attendance endpoint checks role, enrollment and session validity; it bounds image uploads and checks session expiry after inference. The session creation endpoint checks instructor assignment, and the mobile session-start service now uses that endpoint. The monitor uses a native alert for load failures. Focused policy tests are included; run them from apps/api with `python -m pytest tests/test_attendance_policy.py`.

These changes alone do not enforce the complete policy. The deployed database, legacy face capture and direct client-side session/absence writes still need a coordinated migration. No production database change is included.

## Remaining implementation gates

1. Move attendance writes and finalization into a server-owned transaction with unique session/student records. Review all client write paths and RPC permissions; ensure enrollment, role and active session are enforced in the database. Derive absence server-side, without allowing individual lecturer overrides.
2. Add foreground BLE advertising to approved lecturer devices and scanning to student devices with short-lived session-bound evidence, permission/error handling and real-world calibration. Verify Android and iOS compatibility; retain no false distance claims. A school-controlled device can still be misused, and BLE cannot reliably establish a room boundary.
3. Introduce guest verification with approved devices, enrollment-scoped identity selection, rate limits, privacy-preserving responses and tested live capture. Never allow unverified photo imports or teacher override. Establish an independently reviewed non-biometric exception path.
4. Add a school-managed roster import and integration API, with stable external IDs, conflict validation, authenticated school-only synchronization and audit records. Obtain the actual school system's API or export contract before binding an adapter. Do not import biometric templates without lawful authorization.
5. Improve the staff session workflow and native alerts within the existing theme. Preserve student UI patterns. Use accessible camera/permission states and clearly distinguish pending, verified and unsuccessful attendance.
6. Web: prioritize staff reporting, account activation and roster management. Browser support for BLE and peripheral advertising is inconsistent; do not offer equivalent high-assurance check-in until verified.

## Release acceptance

- Authorized instructor opens only their assigned class; unrelated instructors and students cannot open it.
- Only enrolled students can be marked present; duplicate submissions cannot create duplicate records.
- Expired, closed, and invalid sessions cannot be used for attendance.
- Lecturer-facing clients cannot directly create, edit or delete verified records.
- Test BLE with lecturer device awake/asleep, Bluetooth off, denied permissions, adjacent classrooms, doorway, back row, and older Android/iOS devices.
- Guest verification works without personal smartphone or camera, with proper privacy and tested liveness. Test account switching, repeated failures, session expiry, and access revocation.
- Test offline/unstable network and verify that the app never shows a successful attendance state before the server confirms it.
- Run mobile typecheck/lint, native Android/iOS builds, API tests, and database policy tests against staging. Pilot with actual classroom measurements before release.

## Review notes

This branch has not been built or device-tested. The live database schema, RLS policies and the school's integration contract have not been verified. It must remain a draft until the acceptance criteria pass.
