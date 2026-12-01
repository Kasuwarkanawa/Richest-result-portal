import { createHash } from "node:crypto";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import { supabaseRequest } from "../config/supabase.js";
import { env } from "../config/env.js";
import { Department } from "../modules/departments/department.model.js";
import { Program } from "../modules/programs/program.model.js";
import { Regulation } from "../modules/regulations/regulation.model.js";
import { Batch } from "../modules/batches/batch.model.js";
import { Semester } from "../modules/semesters/semester.model.js";
import { Subject } from "../modules/subjects/subject.model.js";
import { CurriculumMapping } from "../modules/curriculum/curriculumMapping.model.js";

const APPLY = process.argv.includes("--apply");
const CONFIRMATION = process.env.CONFIRM_RIGCHEST_REFERENCE_MIGRATION;

function stableId(entityType, legacyId) {
  const sourceId = String(legacyId ?? "");
  if (!sourceId) throw new Error(`Missing legacy ID for ${entityType}`);
  const bytes = createHash("sha256")
    .update(`rigchest:mongo-to-postgres:v1:${entityType}:${sourceId}`)
    .digest().subarray(0, 16);
  // RFC 9562 UUIDv8 custom deterministic identifier.
  bytes[6] = (bytes[6] & 0x0f) | 0x80;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function checksum(doc) {
  return createHash("sha256").update(JSON.stringify(doc)).digest("hex");
}

const ENTITY_ORDER = [
  ["departments", Department, (doc) => ({
    code: doc.code, name: doc.name, short_name: doc.shortName || "",
    status: doc.status || "ACTIVE", created_at: doc.createdAt, updated_at: doc.updatedAt
  })],
  ["programs", Program, (doc) => ({
    code: doc.code, name: doc.name, short_name: doc.shortName,
    degree_type: doc.degreeType, duration_in_semesters: doc.durationInSemesters,
    department_id: stableId("departments", doc.departmentId),
    status: doc.status || "ACTIVE", created_at: doc.createdAt, updated_at: doc.updatedAt
  })],
  ["regulations", Regulation, (doc) => ({
    code: doc.code, name: doc.name,
    effective_from_batch_year: doc.effectiveFromBatchYear,
    effective_to_batch_year: doc.effectiveToBatchYear ?? null,
    is_active: doc.isActive !== false, created_at: doc.createdAt, updated_at: doc.updatedAt
  })],
  ["batches", Batch, (doc) => ({
    label: doc.label, start_year: doc.startYear, end_year: doc.endYear,
    is_active: doc.isActive !== false, created_at: doc.createdAt, updated_at: doc.updatedAt
  })],
  ["semesters", Semester, (doc) => ({
    number: doc.number, label: doc.label, display_order: doc.displayOrder,
    is_active: doc.isActive !== false, created_at: doc.createdAt, updated_at: doc.updatedAt
  })],
  ["subjects", Subject, (doc) => ({
    code: doc.code, name: doc.name, short_name: doc.shortName || "",
    subject_type: doc.subjectType, credits: doc.credits,
    internal_max: doc.internalMax, external_max: doc.externalMax, total_max: doc.totalMax,
    has_internal: doc.hasInternal !== false, has_external: doc.hasExternal !== false,
    is_active: doc.isActive !== false, created_at: doc.createdAt, updated_at: doc.updatedAt
  })],
  ["curriculum_mappings", CurriculumMapping, (doc) => ({
    batch_id: stableId("batches", doc.batchId),
    program_id: stableId("programs", doc.programId),
    regulation_id: stableId("regulations", doc.regulationId),
    semester_id: stableId("semesters", doc.semesterId),
    subject_id: stableId("subjects", doc.subjectId),
    sequence_no: doc.sequenceNo || 0, is_elective: doc.isElective === true,
    is_active: doc.isActive !== false, created_at: doc.createdAt, updated_at: doc.updatedAt
  })]
];

async function supabaseRpc(functionName, body) {
  if (!env.supabaseUrl || !env.supabaseServiceRoleKey) {
    throw new Error("Supabase is not configured; set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY");
  }
  const baseUrl = env.supabaseUrl.replace(/\\/+$/, "");
  const response = await fetch(`${baseUrl}/rest/v1/rpc/${functionName}`, {
    method: "POST",
    headers: {
      apikey: env.supabaseServiceRoleKey,
      Authorization: `Bearer ${env.supabaseServiceRoleKey}`,
      "Content-Type": "application/json",
      Accept: "application/json"
    },
    body: JSON.stringify(body)
  });
  const responseText = await response.text();
  let data = null;
  try { data = responseText ? JSON.parse(responseText) : null; }
  catch { data = responseText; }
  if (!response.ok) {
    throw new Error(data?.message || data?.hint || `Supabase RPC ${functionName} failed (${response.status})`);
  }
  return data;
}

function validateReferences(records) {
  const errors = [];
  const ids = Object.fromEntries(
    Object.entries(records).map(([type, docs]) => [type, new Set(docs.map((doc) => String(doc._id)))])
  );
  const references = [
    ["programs", "departmentId", "departments"],
    ["curriculum_mappings", "batchId", "batches"],
    ["curriculum_mappings", "programId", "programs"],
    ["curriculum_mappings", "regulationId", "regulations"],
    ["curriculum_mappings", "semesterId", "semesters"],
    ["curriculum_mappings", "subjectId", "subjects"]
  ];
  for (const [entity, field, target] of references) {
    for (const doc of records[entity]) {
      const value = doc[field];
      if (!value || !ids[target].has(String(value))) {
        errors.push(`${entity} ${doc._id}: missing ${field} reference to ${target} (${value ?? "empty"})`);
      }
    }
  }
  return errors;
}

async function createRun() {
  const id = await supabaseRpc("rigchest_create_migration_run", {
    p_notes: "Academic reference-data migration; deterministic UUIDv8 mappings; MongoDB remains authoritative."
  });
  if (typeof id !== "string") throw new Error("Supabase did not return a migration run UUID");
  return id;
}

async function finishRun(runId, status, counts, notes = "") {
  await supabaseRpc("rigchest_finish_migration_run", {
    p_run_id: runId,
    p_status: status,
    p_entity_counts: counts,
    p_notes: notes
  });
}

async function migrate() {
  if (APPLY && CONFIRMATION !== "YES") {
    throw new Error("Apply mode requires --apply and CONFIRM_RIGCHEST_REFERENCE_MIGRATION=YES");
  }

  await connectDB();
  const records = {};
  for (const [entity, Model] of ENTITY_ORDER) {
    records[entity] = await Model.find({}).sort({ _id: 1 }).lean();
  }

  const counts = Object.fromEntries(
    Object.entries(records).map(([entity, docs]) => [entity, docs.length])
  );
  const errors = validateReferences(records);
  const payloads = {};
  for (const [entity, , map] of ENTITY_ORDER) {
    payloads[entity] = records[entity].map((doc) => ({
      id: stableId(entity, doc._id),
      ...map(doc)
    }));
  }

  console.log(JSON.stringify({
    mode: APPLY ? "APPLY" : "DRY_RUN",
    source: "MongoDB",
    target: "Supabase PostgreSQL",
    counts,
    totalRecords: Object.values(counts).reduce((sum, count) => sum + count, 0),
    relationshipErrors: errors.length,
    errors: errors.slice(0, 50)
  }, null, 2));

  if (errors.length) {
    throw new Error(`Reference-data validation failed with ${errors.length} relationship error(s); no Supabase rows were written.`);
  }
  if (!APPLY) {
    console.log("Dry-run complete. No Supabase data or migration ledger was changed.");
    return;
  }

  const runId = await createRun();
  try {
    for (const [entity] of ENTITY_ORDER) {
      for (let offset = 0; offset < payloads[entity].length; offset += 100) {
        const batch = payloads[entity].slice(offset, offset + 100);
        if (batch.length) {
          await supabaseRequest(entity, {
            method: "POST",
            query: "on_conflict=id",
            body: batch,
            prefer: "resolution=merge-duplicates,return=minimal"
          });
        }
      }
    }

    const mappingRows = [];
    for (const [entity] of ENTITY_ORDER) {
      for (const doc of records[entity]) {
        mappingRows.push({
          migration_run_id: runId,
          entity_type: entity,
          legacy_id: String(doc._id),
          target_id: stableId(entity, doc._id),
          source_checksum: checksum(doc)
        });
      }
    }
    for (let offset = 0; offset < mappingRows.length; offset += 100) {
      await supabaseRpc("rigchest_record_legacy_mappings", {
        p_rows: mappingRows.slice(offset, offset + 100)
      });
    }
    await finishRun(runId, "COMPLETED", counts, "Reference data migrated and legacy ID mappings recorded.");
    console.log(JSON.stringify({ status: "COMPLETED", runId, counts }, null, 2));
  } catch (error) {
    try {
      await finishRun(runId, "FAILED", counts, error.message);
    } catch (ledgerError) {
      console.error("Could not mark migration run as FAILED:", ledgerError.message);
    }
    throw error;
  }
}

migrate()
  .catch((error) => {
    console.error("Academic reference-data migration failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect().catch(() => {});
  });
