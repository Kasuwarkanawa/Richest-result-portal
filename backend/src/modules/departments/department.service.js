import mongoose from "mongoose";
import { Department } from "./department.model.js";
import { ApiError } from "../../utils/apiError.js";
import { env } from "../../config/env.js";
import { supabaseRequest } from "../../config/supabase.js";

const isUuid = (value) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value));

const fromSupabase = (row) => ({
  _id: row.id,
  id: row.id,
  code: row.code,
  name: row.name,
  shortName: row.short_name,
  status: row.status,
  createdAt: row.created_at,
  updatedAt: row.updated_at
});

const supabaseDepartmentById = async (departmentId) => {
  if (!isUuid(departmentId)) throw new ApiError(400, "Invalid department ID");
  const rows = await supabaseRequest("departments", {
    query: new URLSearchParams({
      select: "id,code,name,short_name,status,created_at,updated_at",
      id: `eq.${departmentId}`,
      limit: "1"
    }).toString()
  });
  if (!rows[0]) throw new ApiError(404, "Department not found");
  return rows[0];
};

const handleSupabaseError = (error) => {
  if (error?.details?.code === "23505") {
    throw new ApiError(409, "Department code already exists");
  }
  throw error;
};

export const createDepartmentService = async (payload) => {
  if (env.authProvider === "supabase") {
    try {
      const rows = await supabaseRequest("departments", {
        method: "POST",
        query: "select=id,code,name,short_name,status,created_at,updated_at",
        body: {
          code: payload.code.toUpperCase(),
          name: payload.name.trim(),
          short_name: payload.shortName?.trim() || "",
          status: "ACTIVE"
        },
        prefer: "return=representation"
      });
      return fromSupabase(rows[0]);
    } catch (error) { handleSupabaseError(error); }
  }

  const existingDepartment = await Department.findOne({ code: payload.code.toUpperCase() });
  if (existingDepartment) throw new ApiError(409, "Department code already exists");
  return Department.create({
    code: payload.code.toUpperCase(),
    name: payload.name.trim(),
    shortName: payload.shortName?.trim() || "",
    status: "ACTIVE"
  });
};

export const getAllDepartmentsService = async () => {
  if (env.authProvider === "supabase") {
    const rows = await supabaseRequest("departments", {
      query: "select=id,code,name,short_name,status,created_at,updated_at&order=created_at.desc"
    });
    return rows.map(fromSupabase);
  }
  return Department.find().sort({ createdAt: -1 });
};

export const getDepartmentByIdService = async (departmentId) => {
  if (env.authProvider === "supabase") return fromSupabase(await supabaseDepartmentById(departmentId));
  if (!mongoose.Types.ObjectId.isValid(departmentId)) throw new ApiError(400, "Invalid department ID");
  const department = await Department.findById(departmentId);
  if (!department) throw new ApiError(404, "Department not found");
  return department;
};

export const updateDepartmentService = async (departmentId, payload) => {
  if (env.authProvider === "supabase") {
    await supabaseDepartmentById(departmentId);
    const body = {};
    if (payload.code !== undefined) body.code = payload.code.toUpperCase();
    if (payload.name !== undefined) body.name = payload.name.trim();
    if (payload.shortName !== undefined) body.short_name = payload.shortName.trim();
    if (payload.status !== undefined) body.status = payload.status.toUpperCase();
    try {
      const rows = await supabaseRequest("departments", {
        method: "PATCH",
        query: `id=eq.${departmentId}&select=id,code,name,short_name,status,created_at,updated_at`,
        body,
        prefer: "return=representation"
      });
      if (!rows[0]) throw new ApiError(404, "Department not found");
      return fromSupabase(rows[0]);
    } catch (error) { handleSupabaseError(error); }
  }

  if (!mongoose.Types.ObjectId.isValid(departmentId)) throw new ApiError(400, "Invalid department ID");
  const department = await Department.findById(departmentId);
  if (!department) throw new ApiError(404, "Department not found");
  if (payload.code) {
    const duplicate = await Department.findOne({ code: payload.code.toUpperCase(), _id: { $ne: departmentId } });
    if (duplicate) throw new ApiError(409, "Department code already exists");
    department.code = payload.code.toUpperCase();
  }
  if (payload.name !== undefined) department.name = payload.name.trim();
  if (payload.shortName !== undefined) department.shortName = payload.shortName.trim();
  if (payload.status !== undefined) department.status = payload.status.toUpperCase();
  await department.save();
  return department;
};

export const toggleDepartmentStatusService = async (departmentId) => {
  if (env.authProvider === "supabase") {
    const current = await supabaseDepartmentById(departmentId);
    const rows = await supabaseRequest("departments", {
      method: "PATCH",
      query: `id=eq.${departmentId}&select=id,code,name,short_name,status,created_at,updated_at`,
      body: { status: current.status === "ACTIVE" ? "INACTIVE" : "ACTIVE" },
      prefer: "return=representation"
    });
    if (!rows[0]) throw new ApiError(404, "Department not found");
    return fromSupabase(rows[0]);
  }

  if (!mongoose.Types.ObjectId.isValid(departmentId)) throw new ApiError(400, "Invalid department ID");
  const department = await Department.findById(departmentId);
  if (!department) throw new ApiError(404, "Department not found");
  department.status = (department.status || "ACTIVE").toUpperCase() === "ACTIVE" ? "INACTIVE" : "ACTIVE";
  await department.save();
  return department;
};
