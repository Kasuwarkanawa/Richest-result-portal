# RIGCHEST MongoDB to Supabase migration

## Scope and safety
- Target repository: `Kasuwarkanawa/Richest-result-portal`.
- Work branch: `migration/supabase-postgres`.
- Target database: Supabase project `RIGCHEST-RESULT-PORTAL` (ref `qqvbsykhkxwarsdjantc`).
- Do not change the Kasuwar Kanawa repository, Supabase project, Vercel projects, or production MongoDB configuration during this migration.
- MongoDB remains the production/rollback database until parity tests and a controlled cutover are complete.

## Current target database inspection
The target Supabase project contains 18 public application tables. At the latest inspection all 18 contained zero rows and had RLS enabled. There are no policies on those tables, and the `anon` and `authenticated` roles have no direct table grants. The `service_role` has the required CRUD privileges. This is intentional for the current server-only API adapter; do not open direct browser access as a shortcut.

The backend must use a server-only privileged database connection. Never put a service-role secret or database password in frontend environment variables or source control. Keep public Data API access closed until an explicit least-privilege RLS design is implemented. If the API uses a server-side service-role client, keep that secret only in the backend deployment environment.

## Existing relational schema
The following tables were verified in `public`:
- Identity and access: `users`, `user_departments`.
- Student structure: `students`, `departments`, `programs`, `regulations`, `batches`, `semesters`, `subjects`, `curriculum_mappings`.
- Exams and marks: `exam_sessions`, `exam_registrations`, `mark_entries`.
- Results and publication: `grading_policies`, `processed_results`, `semester_summaries`, `publish_snapshots`, `published_result_snapshot_records`.

## Applied migration infrastructure
A private migration ledger has now been created in the target Supabase project:
- `private.migration_runs` tracks each import run and its status/counts.
- `private.legacy_id_mappings` stores entity-specific MongoDB legacy IDs and their destination UUIDs, with uniqueness in both directions per entity.
- Both tables have RLS enabled. Only the backend `service_role` has table privileges; `anon` and `authenticated` have none. The `private` schema is not exposed through the public Data API.
- The migration is recorded as `20261201123516 / create_private_migration_identity_ledger`.
- The SQL applied to Supabase is versioned in `docs/sql-proposals/20261201123516_create_private_migration_identity_ledger.sql`.
- No MongoDB records have been imported and no production data or MongoDB settings have been changed.

## Important model mappings
- Mongo `User.departmentIds[]` maps to the `user_departments` join table; do not store an array on `users`.
- Mongo ObjectIds map to PostgreSQL UUIDs using the private ledger. Never assume Mongo ObjectIds are valid UUIDs or cast them directly.
- `Student.studentPinHash` must remain private and must never be returned by student-facing queries.
- User password hashes remain bcrypt hashes; preserve the existing custom JWT access/refresh token contract during the first migration phase.
- `exam_sessions.applicable_regulation_ids` and `applicable_batch_ids` are UUID arrays in the current schema.
- `grading_policies.grade_rules`, `publish_snapshots.frozen_results`, `publish_snapshots.frozen_summaries`, and snapshot-record `payload` are JSONB and must preserve their existing shape.
- Published snapshot records are immutable historical output. Result processing and publication must not silently rewrite prior published snapshots.
- Preserve unique constraints for email, register number, exam registration identity, mark-entry registration identity, processed-result registration identity, and semester summary identity.

## Backend migration sequence
1. Introduce a server-only Supabase/PostgreSQL adapter and validate required environment variables without removing MongoDB support.
2. Complete a read-only dependency inventory for every Mongoose model/service and every route that consumes `req.user`. Keep MongoDB as the active identity provider during this stage.
3. Use the applied private ledger to design and test a deterministic, auditable Mongo ObjectId-to-PostgreSQL UUID mapping for users and every referenced entity. Never cast or reinterpret a Mongo ObjectId as a UUID.
4. Port reference data modules (departments, programs, regulations, batches, semesters, subjects, curriculum mappings) and establish verified ID mappings before dependent records are imported.
5. Port user/department persistence and bcrypt-compatible password verification behind an isolated repository. Preserve roles, JWT claims, response shapes, department scoping, and inactive-user behavior. **Do not switch login or issue UUID-based user tokens yet** while any active Mongoose service still expects Mongo ObjectIds.
6. Port all actor-dependent consumers and audit writes to resolve the same canonical user identity. Verified PostgreSQL user foreign keys include `exam_sessions.result_published_by`, `mark_entries.entered_by/verified_by/locked_by`, `publish_snapshots.published_by/rolled_back_by`, and `user_departments.user_id`. The current Mongo mark-entry and publication services validate actors with `User.findById`; these checks and all writes must be migrated together with their related modules.
7. Port student CRUD, Excel import, student PIN generation/verification, exam sessions, registrations, marks, result processing, grading, GPA/CGPA, arrears, summaries, publication snapshots, rollback, public result lookup, and PDF output. Preserve snapshot history and all audit actor references.
8. Add migration-ledger reconciliation, row-count and relationship audits, auth compatibility tests, role/department authorization tests, and end-to-end parity tests against representative MongoDB and PostgreSQL fixtures.
9. Configure a separate Preview API deployment using Supabase credentials. Test login, refresh, `/me`, department-scoped operations, mark entry/verification/locking, publication, rollback, public result lookup, and printing before any production change.
10. Keep MongoDB available as production/rollback until the user explicitly approves cutover and the rollback window has passed.

## Security and release gates
- Do not expose the service-role key or database password in Vite/frontend variables.
- Do not enable broad `anon` or `authenticated` policies as a shortcut.
- Validate role and department authorization on the backend for every protected route.
- Ensure public result lookup returns only published snapshot payloads after register number + PIN verification.
- Do not deploy or change production environment variables until authentication, student import, marks, result calculations, publication, rollback, and printing tests pass.
- Do not remove the MongoDB dependency or production MongoDB secret until all Mongoose imports and production code paths have been migrated and verified.


## Academic reference-data migration utility
- Script: `backend/src/scripts/migrateAcademicReferenceDataToSupabase.js`.
- Command: `npm run migrate:academic-reference-data` (dry-run; does not write to Supabase).
- The dry-run reads MongoDB reference entities, counts them, and validates all department/program/batch/regulation/semester/subject relationships before writing.
- The write mode requires both `CONFIRM_RIGCHEST_REFERENCE_MIGRATION=YES` and `--apply`. It migrates departments, programs, regulations, batches, semesters, subjects, then curriculum mappings.
- Target IDs are deterministic RFC 9562 UUIDv8 identifiers derived from entity type and legacy Mongo ID; the original Mongo ObjectId is never cast to a UUID.
- Data rows are upserted by target UUID. The mapping ledger is written through three SECURITY DEFINER RPC functions that are executable only by `service_role`; direct access to the private schema remains revoked for `anon` and `authenticated`.
- The utility preserves created/updated timestamps and validates foreign-key references before starting writes. MongoDB remains the source of truth.
- This utility has not yet been run against the live MongoDB data. Supabase reference tables and the migration ledger remain empty until a verified dry-run and explicit apply operation are performed.
