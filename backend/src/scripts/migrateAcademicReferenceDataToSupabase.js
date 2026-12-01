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

async function supabaseRpc(functionName, body) {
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
  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!response.ok) throw new Error(data?.message || data?.hint || `Supabase RPC ${functionName} failed (${response.status})`);
  return data;
}

const chunk = (items, size = 100) => {
  const groups = [];
  for (let i = 0; i < items.length; i += size) groups.push(items.slice(i, i + size));
  return groups;
};

async function createRun() {
  const id = await supabaseRpc("rigchest_create_migration_run", {
    p_notes: "Academic reference-data migration; deterministic UUIDv8 mappings; source MongoDB remains authoritative."
  });
  if (typeof id !== "string") throw new Error("Could not create Supabase migration run record");
  return id;
}

