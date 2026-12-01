-- Applied to Supabase project RIGCHEST-RESULT-PORTAL (qqvbsykhkxwarsdjantc)
-- This private ledger preserves deterministic MongoDB ObjectId -> PostgreSQL UUID
-- mappings. It is intentionally not exposed through the public Data API.
-- No source records have been imported by this migration.

begin;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to service_role;

create table if not exists private.migration_runs (
  id uuid primary key default gen_random_uuid(),
  source_system text not null default 'mongodb',
  target_system text not null default 'supabase_postgres',
  status text not null default 'PLANNED'
    check (status in ('PLANNED','RUNNING','COMPLETED','FAILED','ROLLED_BACK')),
  started_at timestamptz,
  finished_at timestamptz,
  entity_counts jsonb not null default '{}'::jsonb,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists private.legacy_id_mappings (
  id uuid primary key default gen_random_uuid(),
  migration_run_id uuid not null references private.migration_runs(id),
  entity_type text not null
    check (entity_type in (
      'users','departments','programs','regulations','batches','semesters',
      'subjects','grading_policies','curriculum_mappings','students',
      'exam_sessions','exam_registrations','mark_entries','processed_results',
      'semester_summaries','publish_snapshots','published_result_snapshot_records'
    )),
  legacy_id text not null,
  target_id uuid not null,
  source_checksum text,
  mapping_status text not null default 'PENDING'
    check (mapping_status in ('PENDING','VERIFIED','FAILED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (entity_type, legacy_id),
  unique (entity_type, target_id)
);

create index if not exists legacy_id_mappings_run_idx
  on private.legacy_id_mappings (migration_run_id);
create index if not exists legacy_id_mappings_status_idx
  on private.legacy_id_mappings (mapping_status, entity_type);

alter table private.migration_runs enable row level security;
alter table private.legacy_id_mappings enable row level security;

revoke all on all tables in schema private from public, anon, authenticated;
grant select, insert, update, delete on private.migration_runs to service_role;
grant select, insert, update, delete on private.legacy_id_mappings to service_role;

commit;
