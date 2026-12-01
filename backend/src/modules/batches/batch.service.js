import mongoose from "mongoose";
import { Batch } from "./batch.model.js";
import { ApiError } from "../../utils/apiError.js";
import { env } from "../../config/env.js";
import { supabaseRequest } from "../../config/supabase.js";

const mapBatch = (r) => r && ({ _id:r.id, id:r.id, label:r.label, startYear:r.start_year, endYear:r.end_year, isActive:r.is_active, createdAt:r.created_at, updatedAt:r.updated_at });
const validId = (id) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(id));
const getBatch = async (id) => { if(!validId(id)) throw new ApiError(400,"Invalid batch ID"); const rows=await supabaseRequest("batches",{query:`id=eq.${id}&select=*`}); if(!rows[0]) throw new ApiError(404,"Batch not found"); return rows[0]; };

const validateYearRange = (startYear, endYear) => {
  if (startYear >= endYear) {
    throw new ApiError(400, "End year must be greater than start year");
  }

  if (endYear - startYear !== 4) {
    throw new ApiError(400, "Engineering batch must have a 4-year gap (example: 2023-2027)");
  }
};

export const createBatchService = async (payload) => {
  if (env.authProvider === "supabase") { validateYearRange(payload.startYear,payload.endYear); const label=payload.label.trim(); const dupe=await supabaseRequest("batches",{query:`or=(label.eq.${encodeURIComponent(label)},and(start_year.eq.${payload.startYear},end_year.eq.${payload.endYear}))&select=id`}); if(dupe.length) throw new ApiError(409,"Batch label or year range already exists"); const rows=await supabaseRequest("batches",{method:"POST",query:"select=*",body:{label,start_year:payload.startYear,end_year:payload.endYear,is_active:true},prefer:"return=representation"}); return mapBatch(rows[0]); }
  validateYearRange(payload.startYear, payload.endYear);

  const label = payload.label.trim();
  const existingBatchByLabel = await Batch.findOne({ label });

  if (existingBatchByLabel) {
    throw new ApiError(409, "Batch label already exists");
  }

  const existingBatchByYears = await Batch.findOne({
    startYear: payload.startYear,
    endYear: payload.endYear
  });

  if (existingBatchByYears) {
    throw new ApiError(409, "Batch with same start year and end year already exists");
  }

  const batch = await Batch.create({
    label,
    startYear: payload.startYear,
    endYear: payload.endYear,
    isActive: true
  });

  return batch;
};

export const getAllBatchesService = async () => {
  if (env.authProvider === "supabase") return (await supabaseRequest("batches",{query:"select=*&order=created_at.desc"})).map(mapBatch);
  return Batch.find().sort({ createdAt: -1 });
};

export const getBatchByIdService = async (batchId) => {
  if (env.authProvider === "supabase") return mapBatch(await getBatch(batchId));
  if (!mongoose.Types.ObjectId.isValid(batchId)) {
    throw new ApiError(400, "Invalid batch ID");
  }

  const batch = await Batch.findById(batchId);

  if (!batch) {
    throw new ApiError(404, "Batch not found");
  }

  return batch;
};

export const updateBatchService = async (batchId, payload) => {
  if (env.authProvider === "supabase") { const old=await getBatch(batchId); const start=payload.startYear??old.start_year,end=payload.endYear??old.end_year; validateYearRange(start,end); const label=payload.label!==undefined?payload.label.trim():old.label; const duplicateQuery=new URLSearchParams({or:`(label.eq.${label},and(start_year.eq.${start},end_year.eq.${end}))`,id:`neq.${batchId}`,select:"id"}).toString(); const duplicates=await supabaseRequest("batches",{query:duplicateQuery}); if(duplicates.length) throw new ApiError(409,"Batch label or year range already exists"); const body={}; if(payload.label!==undefined) body.label=label; if(payload.startYear!==undefined) body.start_year=start; if(payload.endYear!==undefined) body.end_year=end; if(payload.isActive!==undefined) body.is_active=payload.isActive; const rows=await supabaseRequest("batches",{method:"PATCH",query:`id=eq.${batchId}&select=*`,body,prefer:"return=representation"}); return mapBatch(rows[0]); }
  if (!mongoose.Types.ObjectId.isValid(batchId)) {
    throw new ApiError(400, "Invalid batch ID");
  }

  const batch = await Batch.findById(batchId);

  if (!batch) {
    throw new ApiError(404, "Batch not found");
  }

  const newStartYear =
    payload.startYear !== undefined ? payload.startYear : batch.startYear;
  const newEndYear =
    payload.endYear !== undefined ? payload.endYear : batch.endYear;

  validateYearRange(newStartYear, newEndYear);

  if (payload.label !== undefined) {
    const existingBatchByLabel = await Batch.findOne({
      label: payload.label.trim(),
      _id: { $ne: batchId }
    });

    if (existingBatchByLabel) {
      throw new ApiError(409, "Batch label already exists");
    }

    batch.label = payload.label.trim();
  }

  const existingBatchByYears = await Batch.findOne({
    startYear: newStartYear,
    endYear: newEndYear,
    _id: { $ne: batchId }
  });

  if (existingBatchByYears) {
    throw new ApiError(409, "Batch with same start year and end year already exists");
  }

  if (payload.startYear !== undefined) {
    batch.startYear = payload.startYear;
  }

  if (payload.endYear !== undefined) {
    batch.endYear = payload.endYear;
  }

  if (payload.isActive !== undefined) {
    batch.isActive = payload.isActive;
  }

  await batch.save();

  return batch;
};

export const toggleBatchStatusService = async (batchId) => {
  if (env.authProvider === "supabase") { const old=await getBatch(batchId); const rows=await supabaseRequest("batches",{method:"PATCH",query:`id=eq.${batchId}&select=*`,body:{is_active:!old.is_active},prefer:"return=representation"}); return mapBatch(rows[0]); }
  if (!mongoose.Types.ObjectId.isValid(batchId)) {
    throw new ApiError(400, "Invalid batch ID");
  }

  const batch = await Batch.findById(batchId);

  if (!batch) {
    throw new ApiError(404, "Batch not found");
  }

  batch.isActive = !batch.isActive;
  await batch.save();

  return batch;
};