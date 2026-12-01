import mongoose from "mongoose";
import { Program } from "./program.model.js";
import { Department } from "../departments/department.model.js";
import { ApiError } from "../../utils/apiError.js";
import { env } from "../../config/env.js";
import { supabaseRequest } from "../../config/supabase.js";

const isUuid = (value) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value));

const normalizePayload = (payload) => ({
  code: payload.code?.trim().toUpperCase(),
  name: payload.name?.trim(),
  shortName: payload.shortName?.trim() || "",
  degreeType: payload.degreeType?.trim().toUpperCase(),
  durationInSemesters: payload.durationInSemesters ?? 8,
  departmentId: payload.departmentId,
  status: payload.status?.trim().toUpperCase() || "ACTIVE"
});

const fromSupabase = (row) => ({
  _id: row.id,
  id: row.id,
  code: row.code,
  name: row.name,
  shortName: row.short_name,
  degreeType: row.degree_type,
  durationInSemesters: row.duration_in_semesters,
  departmentId: row.department ? {
    _id: row.department.id,
    id: row.department.id,
    code: row.department.code,
    name: row.department.name,
    shortName: row.department.short_name,
    status: row.department.status
  } : row.department_id,
  status: row.status,
  createdAt: row.created_at,
  updatedAt: row.updated_at
});

const selectProgram = "id,code,name,short_name,degree_type,duration_in_semesters,department_id,status,created_at,updated_at,department:departments(id,code,name,short_name,status)";
const supabaseProgramById = async (programId) => {
  if (!isUuid(programId)) throw new ApiError(400, "Invalid program ID");
  const rows = await supabaseRequest("programs", {
    query: `select=${selectProgram}&id=eq.${programId}&limit=1`
  });
  if (!rows[0]) throw new ApiError(404, "Program not found");
  return rows[0];
};
const handleSupabaseError = (error) => {
  if (error?.details?.code === "23505") throw new ApiError(409, "Program code already exists");
  if (error?.details?.code === "23503") throw new ApiError(400, "Selected department does not exist");
  throw error;
};
const ensureSupabaseDepartment = async (departmentId) => {
  if (!isUuid(departmentId)) throw new ApiError(400, "Invalid department ID");
  const rows = await supabaseRequest("departments", {
    query: `select=id,status&id=eq.${departmentId}&limit=1`
  });
  if (!rows[0]) throw new ApiError(404, "Department not found");
  if (rows[0].status !== "ACTIVE") throw new ApiError(400, "Cannot assign a program to an inactive department");
};

export const createProgramService = async (payload) => {
  const normalized = normalizePayload(payload);
  if (env.authProvider === "supabase") {
    try {
      await ensureSupabaseDepartment(normalized.departmentId);
      const rows = await supabaseRequest("programs", {
        method: "POST",
        query: `select=${selectProgram}`,
        body: {
          code: normalized.code, name: normalized.name, short_name: normalized.shortName,
          degree_type: normalized.degreeType, duration_in_semesters: normalized.durationInSemesters,
          department_id: normalized.departmentId, status: normalized.status
        },
        prefer: "return=representation"
      });
      return fromSupabase(rows[0]);
    } catch (error) { handleSupabaseError(error); }
  }
  await ensureDepartmentExists(normalized.departmentId);
  const existingProgram = await Program.findOne({ code: normalized.code });
  if (existingProgram) throw new ApiError(409, "Program with same code already exists");
  const program = await Program.create(normalized);
  return Program.findById(program._id).populate("departmentId", "code name shortName status");
};

const ensureDepartmentExists = async (departmentId) => {
  if (!mongoose.Types.ObjectId.isValid(departmentId)) throw new ApiError(400, "Invalid departmentId");
  const department = await Department.findById(departmentId);
  if (!department) throw new ApiError(404, "Department not found");
  if (department.status !== "ACTIVE") throw new ApiError(400, "Cannot assign a program to an inactive department");
};

export const getProgramsService = async () => {
  if (env.authProvider === "supabase") {
    const rows = await supabaseRequest("programs", {
      query: `select=${selectProgram}&order=created_at.desc`
    });
    return rows.map(fromSupabase);
  }
  return Program.find().populate("departmentId", "code name shortName status").sort({ createdAt: -1 });
};

export const getProgramByIdService = async (programId) => {
  if (env.authProvider === "supabase") return fromSupabase(await supabaseProgramById(programId));
  if (!mongoose.Types.ObjectId.isValid(programId)) throw new ApiError(400, "Invalid programId");
  const program = await Program.findById(programId).populate("departmentId", "code name shortName status");
  if (!program) throw new ApiError(404, "Program not found");
  return program;
};

export const updateProgramService = async (programId, payload) => {
  if (env.authProvider === "supabase") {
    try {
      await supabaseProgramById(programId);
      const body = {};
      if (payload.code !== undefined) body.code = payload.code.trim().toUpperCase();
      if (payload.name !== undefined) body.name = payload.name.trim();
      if (payload.shortName !== undefined) body.short_name = payload.shortName.trim();
      if (payload.degreeType !== undefined) body.degree_type = payload.degreeType.trim().toUpperCase();
      if (payload.durationInSemesters !== undefined) body.duration_in_semesters = payload.durationInSemesters;
      if (payload.departmentId !== undefined) {
        await ensureSupabaseDepartment(payload.departmentId);
        body.department_id = payload.departmentId;
      }
      if (payload.status !== undefined) body.status = payload.status.trim().toUpperCase();
      const rows = await supabaseRequest("programs", {
        method: "PATCH",
        query: `id=eq.${programId}&select=${selectProgram}`,
        body,
        prefer: "return=representation"
      });
      if (!rows[0]) throw new ApiError(404, "Program not found");
      return fromSupabase(rows[0]);
    } catch (error) { handleSupabaseError(error); }
  }
  if (!mongoose.Types.ObjectId.isValid(programId)) throw new ApiError(400, "Invalid programId");
  const existingProgram = await Program.findById(programId);
  if (!existingProgram) throw new ApiError(404, "Program not found");
  const updatedPayload = {};
  if (payload.code !== undefined) {
    updatedPayload.code = payload.code.trim().toUpperCase();
    const duplicate = await Program.findOne({ code: updatedPayload.code, _id: { $ne: programId } });
    if (duplicate) throw new ApiError(409, "Program with same code already exists");
  }
  if (payload.name !== undefined) updatedPayload.name = payload.name.trim();
  if (payload.shortName !== undefined) updatedPayload.shortName = payload.shortName.trim();
  if (payload.degreeType !== undefined) updatedPayload.degreeType = payload.degreeType.trim().toUpperCase();
  if (payload.durationInSemesters !== undefined) updatedPayload.durationInSemesters = payload.durationInSemesters;
  if (payload.departmentId !== undefined) {
    await ensureDepartmentExists(payload.departmentId);
    updatedPayload.departmentId = payload.departmentId;
  }
  if (payload.status !== undefined) updatedPayload.status = payload.status.trim().toUpperCase();
  return Program.findByIdAndUpdate(programId, updatedPayload, { new: true, runValidators: true })
    .populate("departmentId", "code name shortName status");
};
