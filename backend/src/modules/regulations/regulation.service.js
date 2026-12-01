import mongoose from "mongoose";
import { Regulation } from "./regulation.model.js";
import { ApiError } from "../../utils/apiError.js";
import { env } from "../../config/env.js";
import { supabaseRequest } from "../../config/supabase.js";

const mapRegulation = (r) => r && ({ _id:r.id, id:r.id, code:r.code, name:r.name, effectiveFromBatchYear:r.effective_from_batch_year, effectiveToBatchYear:r.effective_to_batch_year, isActive:r.is_active, createdAt:r.created_at, updatedAt:r.updated_at });
const validId = (id) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(id));
const getRegulation = async (id) => { if(!validId(id)) throw new ApiError(400,"Invalid regulation ID"); const rows=await supabaseRequest("regulations",{query:`id=eq.${id}&select=*`}); if(!rows[0]) throw new ApiError(404,"Regulation not found"); return rows[0]; };

const validateBatchYearRange = (fromYear, toYear) => {
  if (toYear !== null && toYear !== undefined && fromYear > toYear) {
    throw new ApiError(400, "Effective from batch year cannot be greater than effective to batch year");
  }
};

export const createRegulationService = async (payload) => {
  if (env.authProvider === "supabase") { validateBatchYearRange(payload.effectiveFromBatchYear,payload.effectiveToBatchYear??null); const code=payload.code.toUpperCase(); const dup=await supabaseRequest("regulations",{query:`code=eq.${encodeURIComponent(code)}&select=id`}); if(dup.length) throw new ApiError(409,"Regulation code already exists"); const rows=await supabaseRequest("regulations",{method:"POST",query:"select=*",body:{code,name:payload.name.trim(),effective_from_batch_year:payload.effectiveFromBatchYear,effective_to_batch_year:payload.effectiveToBatchYear??null,is_active:true},prefer:"return=representation"}); return mapRegulation(rows[0]); }
  const existingRegulation = await Regulation.findOne({
    code: payload.code.toUpperCase()
  });

  if (existingRegulation) {
    throw new ApiError(409, "Regulation code already exists");
  }

  validateBatchYearRange(
    payload.effectiveFromBatchYear,
    payload.effectiveToBatchYear ?? null
  );

  const regulation = await Regulation.create({
    code: payload.code.toUpperCase(),
    name: payload.name.trim(),
    effectiveFromBatchYear: payload.effectiveFromBatchYear,
    effectiveToBatchYear: payload.effectiveToBatchYear ?? null,
    isActive: true
  });

  return regulation;
};

export const getAllRegulationsService = async () => {
  if (env.authProvider === "supabase") return (await supabaseRequest("regulations",{query:"select=*&order=created_at.desc"})).map(mapRegulation);
  return Regulation.find().sort({ createdAt: -1 });
};

export const getRegulationByIdService = async (regulationId) => {
  if (env.authProvider === "supabase") return mapRegulation(await getRegulation(regulationId));
  if (!mongoose.Types.ObjectId.isValid(regulationId)) {
    throw new ApiError(400, "Invalid regulation ID");
  }

  const regulation = await Regulation.findById(regulationId);

  if (!regulation) {
    throw new ApiError(404, "Regulation not found");
  }

  return regulation;
};

export const updateRegulationService = async (regulationId, payload) => {
  if (env.authProvider === "supabase") { const old=await getRegulation(regulationId); const from=payload.effectiveFromBatchYear??old.effective_from_batch_year,to=payload.effectiveToBatchYear!==undefined?payload.effectiveToBatchYear:old.effective_to_batch_year; validateBatchYearRange(from,to); if(payload.code){const code=payload.code.toUpperCase();const dup=await supabaseRequest("regulations",{query:`code=eq.${encodeURIComponent(code)}&id=neq.${regulationId}&select=id`});if(dup.length)throw new ApiError(409,"Regulation code already exists");} const body={};if(payload.code!==undefined)body.code=payload.code.toUpperCase();if(payload.name!==undefined)body.name=payload.name.trim();if(payload.effectiveFromBatchYear!==undefined)body.effective_from_batch_year=from;if(payload.effectiveToBatchYear!==undefined)body.effective_to_batch_year=to;if(payload.isActive!==undefined)body.is_active=payload.isActive;const rows=await supabaseRequest("regulations",{method:"PATCH",query:`id=eq.${regulationId}&select=*`,body,prefer:"return=representation"});return mapRegulation(rows[0]); }
  if (!mongoose.Types.ObjectId.isValid(regulationId)) {
    throw new ApiError(400, "Invalid regulation ID");
  }

  const regulation = await Regulation.findById(regulationId);

  if (!regulation) {
    throw new ApiError(404, "Regulation not found");
  }

  if (payload.code) {
    const existingRegulation = await Regulation.findOne({
      code: payload.code.toUpperCase(),
      _id: { $ne: regulationId }
    });

    if (existingRegulation) {
      throw new ApiError(409, "Regulation code already exists");
    }

    regulation.code = payload.code.toUpperCase();
  }

  if (payload.name !== undefined) {
    regulation.name = payload.name.trim();
  }

  const fromYear =
    payload.effectiveFromBatchYear !== undefined
      ? payload.effectiveFromBatchYear
      : regulation.effectiveFromBatchYear;

  const toYear =
    payload.effectiveToBatchYear !== undefined
      ? payload.effectiveToBatchYear
      : regulation.effectiveToBatchYear;

  validateBatchYearRange(fromYear, toYear);

  if (payload.effectiveFromBatchYear !== undefined) {
    regulation.effectiveFromBatchYear = payload.effectiveFromBatchYear;
  }

  if (payload.effectiveToBatchYear !== undefined) {
    regulation.effectiveToBatchYear = payload.effectiveToBatchYear;
  }

  if (payload.isActive !== undefined) {
    regulation.isActive = payload.isActive;
  }

  await regulation.save();

  return regulation;
};

export const toggleRegulationStatusService = async (regulationId) => {
  if (env.authProvider === "supabase") { const old=await getRegulation(regulationId); const rows=await supabaseRequest("regulations",{method:"PATCH",query:`id=eq.${regulationId}&select=*`,body:{is_active:!old.is_active},prefer:"return=representation"}); return mapRegulation(rows[0]); }
  if (!mongoose.Types.ObjectId.isValid(regulationId)) {
    throw new ApiError(400, "Invalid regulation ID");
  }

  const regulation = await Regulation.findById(regulationId);

  if (!regulation) {
    throw new ApiError(404, "Regulation not found");
  }

  regulation.isActive = !regulation.isActive;
  await regulation.save();

  return regulation;
};