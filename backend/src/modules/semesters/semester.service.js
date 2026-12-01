import mongoose from "mongoose";
import { Semester } from "./semester.model.js";
import { ApiError } from "../../utils/apiError.js";
import { env } from "../../config/env.js";
import { supabaseRequest } from "../../config/supabase.js";

const mapSemester = (r) => r && ({ _id:r.id, id:r.id, number:r.number, label:r.label, displayOrder:r.display_order, isActive:r.is_active, createdAt:r.created_at, updatedAt:r.updated_at });
const validId = (id) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(id));
const getSemester = async (id) => { if(!validId(id)) throw new ApiError(400,"Invalid semester ID"); const rows=await supabaseRequest("semesters",{query:`id=eq.${id}&select=*`}); if(!rows[0]) throw new ApiError(404,"Semester not found"); return rows[0]; };

export const createSemesterService = async (payload) => {
  if (env.authProvider === "supabase") { const dup=await supabaseRequest("semesters",{query:`or=(number.eq.${payload.number},display_order.eq.${payload.displayOrder})&select=id`}); if(dup.length) throw new ApiError(409,"Semester number or display order already exists"); const rows=await supabaseRequest("semesters",{method:"POST",query:"select=*",body:{number:payload.number,label:payload.label.trim(),display_order:payload.displayOrder,is_active:true},prefer:"return=representation"}); return mapSemester(rows[0]); }
  const existingByNumber = await Semester.findOne({ number: payload.number });
  if (existingByNumber) {
    throw new ApiError(409, "Semester number already exists");
  }

  const existingByDisplayOrder = await Semester.findOne({
    displayOrder: payload.displayOrder
  });
  if (existingByDisplayOrder) {
    throw new ApiError(409, "Semester display order already exists");
  }

  const semester = await Semester.create({
    number: payload.number,
    label: payload.label.trim(),
    displayOrder: payload.displayOrder,
    isActive: true
  });

  return semester;
};

export const getAllSemestersService = async () => {
  if (env.authProvider === "supabase") return (await supabaseRequest("semesters",{query:"select=*&order=display_order.asc"})).map(mapSemester);
  return Semester.find().sort({ displayOrder: 1, createdAt: -1 });
};

export const getSemesterByIdService = async (semesterId) => {
  if (env.authProvider === "supabase") return mapSemester(await getSemester(semesterId));
  if (!mongoose.Types.ObjectId.isValid(semesterId)) {
    throw new ApiError(400, "Invalid semester ID");
  }

  const semester = await Semester.findById(semesterId);

  if (!semester) {
    throw new ApiError(404, "Semester not found");
  }

  return semester;
};

export const updateSemesterService = async (semesterId, payload) => {
  if (env.authProvider === "supabase") { const old=await getSemester(semesterId); if(payload.number!==undefined||payload.displayOrder!==undefined){const n=payload.number??old.number,o=payload.displayOrder??old.display_order;const dup=await supabaseRequest("semesters",{query:`or=(number.eq.${n},display_order.eq.${o})&id=neq.${semesterId}&select=id`});if(dup.length)throw new ApiError(409,"Semester number or display order already exists");}const body={};if(payload.number!==undefined)body.number=payload.number;if(payload.label!==undefined)body.label=payload.label.trim();if(payload.displayOrder!==undefined)body.display_order=payload.displayOrder;if(payload.isActive!==undefined)body.is_active=payload.isActive;const rows=await supabaseRequest("semesters",{method:"PATCH",query:`id=eq.${semesterId}&select=*`,body,prefer:"return=representation"});return mapSemester(rows[0]); }
  if (!mongoose.Types.ObjectId.isValid(semesterId)) {
    throw new ApiError(400, "Invalid semester ID");
  }

  const semester = await Semester.findById(semesterId);

  if (!semester) {
    throw new ApiError(404, "Semester not found");
  }

  if (payload.number !== undefined) {
    const existingByNumber = await Semester.findOne({
      number: payload.number,
      _id: { $ne: semesterId }
    });

    if (existingByNumber) {
      throw new ApiError(409, "Semester number already exists");
    }

    semester.number = payload.number;
  }

  if (payload.displayOrder !== undefined) {
    const existingByDisplayOrder = await Semester.findOne({
      displayOrder: payload.displayOrder,
      _id: { $ne: semesterId }
    });

    if (existingByDisplayOrder) {
      throw new ApiError(409, "Semester display order already exists");
    }

    semester.displayOrder = payload.displayOrder;
  }

  if (payload.label !== undefined) {
    semester.label = payload.label.trim();
  }

  if (payload.isActive !== undefined) {
    semester.isActive = payload.isActive;
  }

  await semester.save();

  return semester;
};

export const toggleSemesterStatusService = async (semesterId) => {
  if (env.authProvider === "supabase") { const old=await getSemester(semesterId); const rows=await supabaseRequest("semesters",{method:"PATCH",query:`id=eq.${semesterId}&select=*`,body:{is_active:!old.is_active},prefer:"return=representation"}); return mapSemester(rows[0]); }
  if (!mongoose.Types.ObjectId.isValid(semesterId)) {
    throw new ApiError(400, "Invalid semester ID");
  }

  const semester = await Semester.findById(semesterId);

  if (!semester) {
    throw new ApiError(404, "Semester not found");
  }

  semester.isActive = !semester.isActive;
  await semester.save();

  return semester;
};