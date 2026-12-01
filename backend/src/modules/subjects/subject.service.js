import mongoose from "mongoose";
import { Subject } from "./subject.model.js";
import { ApiError } from "../../utils/apiError.js";
import { env } from "../../config/env.js";
import { supabaseRequest } from "../../config/supabase.js";
import { SUBJECT_TYPES } from "../../config/constants.js";

const mapSubject = (r) => r && ({ _id:r.id, id:r.id, code:r.code, name:r.name, shortName:r.short_name, subjectType:r.subject_type, credits:r.credits, internalMax:r.internal_max, externalMax:r.external_max, totalMax:r.total_max, hasInternal:r.has_internal, hasExternal:r.has_external, isActive:r.is_active, createdAt:r.created_at, updatedAt:r.updated_at });
const validId = (id) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(id));
const getSubject = async (id) => { if(!validId(id)) throw new ApiError(400,"Invalid subject ID"); const rows=await supabaseRequest("subjects",{query:`id=eq.${id}&select=*`}); if(!rows[0]) throw new ApiError(404,"Subject not found"); return rows[0]; };

const validateSubjectRules = ({
  subjectType,
  credits,
  internalMax,
  externalMax,
  totalMax,
  hasInternal,
  hasExternal
}) => {
  if (internalMax + externalMax !== totalMax) {
    throw new ApiError(400, "Internal max + external max must equal total max");
  }

  if (credits < 0) {
    throw new ApiError(400, "Credits cannot be negative");
  }

  if (subjectType === SUBJECT_TYPES.NON_CREDIT && credits !== 0) {
    throw new ApiError(400, "Non-credit subject must have 0 credits");
  }

  if (!hasInternal && internalMax !== 0) {
    throw new ApiError(400, "Internal max must be 0 when hasInternal is false");
  }

  if (!hasExternal && externalMax !== 0) {
    throw new ApiError(400, "External max must be 0 when hasExternal is false");
  }
};

export const createSubjectService = async (payload) => {
  if (env.authProvider === "supabase") { const normalized={code:payload.code.toUpperCase(),name:payload.name.trim(),shortName:payload.shortName?.trim()||"",subjectType:payload.subjectType,credits:payload.credits,internalMax:payload.internalMax,externalMax:payload.externalMax,totalMax:payload.totalMax,hasInternal:payload.hasInternal!==undefined?payload.hasInternal:payload.internalMax>0,hasExternal:payload.hasExternal!==undefined?payload.hasExternal:payload.externalMax>0}; validateSubjectRules(normalized); const dup=await supabaseRequest("subjects",{query:`code=eq.${encodeURIComponent(normalized.code)}&select=id`}); if(dup.length)throw new ApiError(409,"Subject code already exists"); const rows=await supabaseRequest("subjects",{method:"POST",query:"select=*",body:{code:normalized.code,name:normalized.name,short_name:normalized.shortName,subject_type:normalized.subjectType,credits:normalized.credits,internal_max:normalized.internalMax,external_max:normalized.externalMax,total_max:normalized.totalMax,has_internal:normalized.hasInternal,has_external:normalized.hasExternal,is_active:true},prefer:"return=representation"});return mapSubject(rows[0]); }
  const normalizedPayload = {
    code: payload.code.toUpperCase(),
    name: payload.name.trim(),
    shortName: payload.shortName?.trim() || "",
    subjectType: payload.subjectType,
    credits: payload.credits,
    internalMax: payload.internalMax,
    externalMax: payload.externalMax,
    totalMax: payload.totalMax,
    hasInternal:
      payload.hasInternal !== undefined ? payload.hasInternal : payload.internalMax > 0,
    hasExternal:
      payload.hasExternal !== undefined ? payload.hasExternal : payload.externalMax > 0
  };

  validateSubjectRules(normalizedPayload);

  const subject = await Subject.create({
    ...normalizedPayload,
    isActive: true
  });

  return subject;
};

export const getAllSubjectsService = async () => {
  if (env.authProvider === "supabase") return (await supabaseRequest("subjects",{query:"select=*&order=created_at.desc"})).map(mapSubject);
  return Subject.find().sort({ createdAt: -1 });
};

export const getSubjectByIdService = async (subjectId) => {
  if (env.authProvider === "supabase") return mapSubject(await getSubject(subjectId));
  if (!mongoose.Types.ObjectId.isValid(subjectId)) {
    throw new ApiError(400, "Invalid subject ID");
  }

  const subject = await Subject.findById(subjectId);

  if (!subject) {
    throw new ApiError(404, "Subject not found");
  }

  return subject;
};

export const updateSubjectService = async (subjectId, payload) => {
  if (env.authProvider === "supabase") { const old=await getSubject(subjectId); const v={code:payload.code!==undefined?payload.code.toUpperCase():old.code,name:payload.name!==undefined?payload.name.trim():old.name,shortName:payload.shortName!==undefined?payload.shortName.trim():old.short_name,subjectType:payload.subjectType??old.subject_type,credits:payload.credits??old.credits,internalMax:payload.internalMax??old.internal_max,externalMax:payload.externalMax??old.external_max,totalMax:payload.totalMax??old.total_max,hasInternal:payload.hasInternal??old.has_internal,hasExternal:payload.hasExternal??old.has_external};validateSubjectRules(v);if(payload.code){const dup=await supabaseRequest("subjects",{query:`code=eq.${encodeURIComponent(v.code)}&id=neq.${subjectId}&select=id`});if(dup.length)throw new ApiError(409,"Subject code already exists");}const body={code:v.code,name:v.name,short_name:v.shortName,subject_type:v.subjectType,credits:v.credits,internal_max:v.internalMax,external_max:v.externalMax,total_max:v.totalMax,has_internal:v.hasInternal,has_external:v.hasExternal};if(payload.isActive!==undefined)body.is_active=payload.isActive;const rows=await supabaseRequest("subjects",{method:"PATCH",query:`id=eq.${subjectId}&select=*`,body,prefer:"return=representation"});return mapSubject(rows[0]); }
  if (!mongoose.Types.ObjectId.isValid(subjectId)) {
    throw new ApiError(400, "Invalid subject ID");
  }

  const subject = await Subject.findById(subjectId);

  if (!subject) {
    throw new ApiError(404, "Subject not found");
  }

  const updatedValues = {
    code: payload.code !== undefined ? payload.code.toUpperCase() : subject.code,
    name: payload.name !== undefined ? payload.name.trim() : subject.name,
    shortName:
      payload.shortName !== undefined ? payload.shortName.trim() : subject.shortName,
    subjectType:
      payload.subjectType !== undefined ? payload.subjectType : subject.subjectType,
    credits: payload.credits !== undefined ? payload.credits : subject.credits,
    internalMax:
      payload.internalMax !== undefined ? payload.internalMax : subject.internalMax,
    externalMax:
      payload.externalMax !== undefined ? payload.externalMax : subject.externalMax,
    totalMax: payload.totalMax !== undefined ? payload.totalMax : subject.totalMax,
    hasInternal:
      payload.hasInternal !== undefined ? payload.hasInternal : subject.hasInternal,
    hasExternal:
      payload.hasExternal !== undefined ? payload.hasExternal : subject.hasExternal
  };

  validateSubjectRules(updatedValues);

  subject.code = updatedValues.code;
  subject.name = updatedValues.name;
  subject.shortName = updatedValues.shortName;
  subject.subjectType = updatedValues.subjectType;
  subject.credits = updatedValues.credits;
  subject.internalMax = updatedValues.internalMax;
  subject.externalMax = updatedValues.externalMax;
  subject.totalMax = updatedValues.totalMax;
  subject.hasInternal = updatedValues.hasInternal;
  subject.hasExternal = updatedValues.hasExternal;

  if (payload.isActive !== undefined) {
    subject.isActive = payload.isActive;
  }

  await subject.save();

  return subject;
};

export const toggleSubjectStatusService = async (subjectId) => {
  if (env.authProvider === "supabase") { const old=await getSubject(subjectId); const rows=await supabaseRequest("subjects",{method:"PATCH",query:`id=eq.${subjectId}&select=*`,body:{is_active:!old.is_active},prefer:"return=representation"}); return mapSubject(rows[0]); }
  if (!mongoose.Types.ObjectId.isValid(subjectId)) {
    throw new ApiError(400, "Invalid subject ID");
  }

  const subject = await Subject.findById(subjectId);

  if (!subject) {
    throw new ApiError(404, "Subject not found");
  }

  subject.isActive = !subject.isActive;
  await subject.save();

  return subject;
};