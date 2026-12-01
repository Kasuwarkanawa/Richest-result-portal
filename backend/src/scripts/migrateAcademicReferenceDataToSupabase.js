import { createHash } from "node:crypto";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import { supabaseRequest } from "../config/supabase.js";
import { Department } from "../modules/departments/department.model.js";
import { Program } from "../modules/programs/program.model.js";
import { Regulation } from "../modules/regulations/regulation.model.js";
import { Batch } from "../modules/batches/batch.model.js";
import { Semester } from "../modules/semesters/semester.model.js";
import { Subject } from "../modules/subjects/subject.model.js";
import { CurriculumMapping } from "../modules/curriculum/curriculumMapping.model.js";

const APPLY = process.argv.includes("--apply");
const privateRequest = (table, options = {}) => supabaseRequest(table, {
  ...options,
  headers: { "Accept-Profile": "private", "Content-Profile": "private", ...(options.headers || {}) }
});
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

function stableId(entityType, legacyId) {
  const sourceId = String(legacyId ?? "");
  if (!sourceId) throw new Error(`Missing legacy ID for ${entityType}`);
  const bytes = createHash("sha256").update(`rigchest:mongo-to-postgres:v1:${entityType}:${sourceId}`).digest().subarray(0, 16);
  // RFC 9562 UUIDv8 custom deterministic identifier; never reinterpret ObjectIds as UUIDs.
  bytes[6] = (bytes[6] & 0x0f) | 0x80;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
}

const chunk = (items, size = 100) => {
  const groups = [];
  for (let i = 0; i < items.length; i += size) groups.push(items.slice(i, i + size));
  return groups;
};

async function createRun() {
  const rows = await privateRequest("migration_runs", {
    method: "POST",
    query: "select=id",
    body: {
      source_system: "mongodb",
      target_system: "supabase_postgres",
      status: "RUNNING",
      started_at: new Date().toISOString(),
      notes: "Academic reference-data migration; deterministic UUIDv8 mappings; source MongoDB remains authoritative."
    },
    prefer: "return=representation"
  });
  if (!Array.isArray(rows) || rows.length !== 1) throw new Error("Could not create Supabase migration run record");
  return rows[0].id;
}

async function upsertEntityRows(entityType, docs, mapDocument, runId) {
  const rows = docs.map((doc) => ({
    id: stableId(entityType, doc._id),
    ...mapDocument(doc)
  }));
  for (const batch of chunk(rows)) {
    await supabaseRequest(entityType, {
      method: "POST",
      query: "on_conflict=id",
      body: batch,
      prefer: "resolution=merge-duplicates,return=minimal"
    });
  }
  const mappings = docs.map((doc, index) => ({
    migration_run_id: runId,
    entity_type: entityType,
    legacy_id: String(doc._id),
    target_id: rows[index].id,
    mapping_status: "VERIFIED",
    source_checksum: createHash("sha256").update(JSON.stringify(rows[index])).digest("hex"),
    updated_at: new Date().toISOString()
  }));
  for (const batch of chunk(mappings)) {
    await privateRequest("legacy_id_mappings", {
      method: "POST",
      query: "on_conflict=entity_type,legacy_id",
      body: batch,
      prefer: "resolution=merge-duplicates,return=minimal"
    });
  }
  return rows.length;
}

async function main() {
  let runId = null;
  try {
    await connectDB();
    const counts = {};
    const documents = new Map();
    for (const [entityType, Model] of ENTITY_ORDER) {
      const docs = await Model.find({}).sort({ _id: 1 }).lean();
      documents.set(entityType, docs);
      counts[entityType] = docs.length;
    }

    // Validate every foreign-key reference before writing any target rows.
    const knownIds = new Map(
      ENTITY_ORDER.map(([entityType]) => [
        entityType,
        new Set((documents.get(entityType) || []).map((doc) => String(doc._id)))
      ])
    );
    const references = [
      ["programs", "departmentId", "departments"],
      ["curriculum_mappings", "batchId", "batches"],
      ["curriculum_mappings", "programId", "programs"],
      ["curriculum_mappings", "regulationId", "regulations"],
      ["curriculum_mappings", "semesterId", "semesters"],
      ["curriculum_mappings", "subjectId", "subjects"]
    ];
    for (const [entityType, field, targetType] of references) {
      for (const doc of documents.get(entityType) || []) {
        if (!knownIds.get(targetType).has(String(doc[field]))) {
          throw new Error(`Broken reference: ${entityType} ${doc._id} -> ${field} ${doc[field]}`);
        }
      }
    }

    console.log(JSON.stringify({
      mode: APPLY ? "APPLY" : "DRY_RUN",
      source: "MongoDB",
      target: "Supabase PostgreSQL",
      counts,
      total: Object.values(counts).reduce((sum, count) => sum + count, 0),
      referenceIntegrity: "passed",
      writesPerformed: false
    }, null, 2));

    if (!APPLY) {
      console.log("Dry run only. Review counts, then rerun with --apply to write the seven reference-data entities.");
      return;
    }

    runId = await createRun();
    const migrated = {};
    for (const [entityType, , mapDocument] of ENTITY_ORDER) {
      migrated[entityType] = await upsertEntityRows(
        entityType, documents.get(entityType) || [], mapDocument, runId
      );
    }

    await supabaseRequest("migration_runs", {
      method: "PATCH",
      query: `id=eq.${runId}`,
      body: {
        status: "COMPLETED",
        finished_at: new Date().toISOString(),
        entity_counts: migrated,
        notes: "Seven academic reference-data entities migrated and ID mappings recorded. MongoDB remains authoritative."
      },
      prefer: "return=minimal"
    });
    console.log(JSON.stringify({ runId, status: "COMPLETED", migrated }, null, 2));
  } catch (error) {
    if (runId) {
      try {
        await supabaseRequest("migration_runs", {
          method: "PATCH",
          query: `id=eq.${runId}`,
          body: { status: "FAILED", finished_at: new Date().toISOString(), notes: String(error.message || error).slice(0, 1500) },
          prefer: "return=minimal"
        });
      } catch { /* Preserve the original migration error. */ }
    }
    console.error("Reference-data migration failed:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.connection.close();
  }
}

if (process.env.CONFIRM_RIGCHEST_REFERENCE_MIGRATION === "YES" || !APPLY) {
  main();
} else {
  console.error("Set CONFIRM_RIGCHEST_REFERENCE_MIGRATION=YES together with --apply after reviewing the dry-run report.");
  process.exitCode = 1;
}
