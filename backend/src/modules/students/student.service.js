import mongoose from "mongoose";
import { Student } from "./student.model.js";
import { Department } from "../departments/department.model.js";
import { Program } from "../programs/program.model.js";
import { Regulation } from "../regulations/regulation.model.js";
import { Batch } from "../batches/batch.model.js";
import { Semester } from "../semesters/semester.model.js";
import { ApiError } from "../../utils/apiError.js";
import { ACADEMIC_STATUSES } from "../../config/constants.js";
import { generateStudentPin, hashStudentPin } from "./studentPin.js";
import { env } from "../../config/env.js";
import { supabaseRequest } from "../../config/supabase.js";


const isUuid = (v) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(v));
const supabaseStudentSelect = "id,register_number,university_register_no,full_name,dob,student_pin_generated_at,gender,mobile_no,email,department_id,program_id,regulation_id,batch_id,current_semester_id,academic_status,admission_year,created_at,updated_at,department:departments(id,code,name,short_name,status),program:programs(id,code,name,short_name,degree_type,duration_in_semesters),regulation:regulations(id,code,name,effective_from_batch_year,effective_to_batch_year,is_active),batch:batches(id,label,start_year,end_year,is_active),semester:semesters(id,number,label,display_order,is_active)";
const fromSupabaseStudent = (r) => ({
  _id:r.id,id:r.id,registerNumber:r.register_number,universityRegisterNo:r.university_register_no,
  fullName:r.full_name,dob:r.dob,studentPinGeneratedAt:r.student_pin_generated_at,
  gender:r.gender,mobileNo:r.mobile_no,email:r.email,
  departmentId:r.department || r.department_id,programId:r.program || r.program_id,
  regulationId:r.regulation || r.regulation_id,batchId:r.batch || r.batch_id,
  currentSemesterId:r.semester || r.current_semester_id,academicStatus:r.academic_status,
  admissionYear:r.admission_year,createdAt:r.created_at,updatedAt:r.updated_at
});
const supabaseStudentById = async (id) => {
  if (!isUuid(id)) throw new ApiError(400,"Invalid student ID");
  const rows=await supabaseRequest("students",{query:"select="+supabaseStudentSelect+"&id=eq."+id+"&limit=1"});
  if (!rows[0]) throw new ApiError(404,"Student not found");
  return rows[0];
};
const validateSupabaseStudentLinks = async (p) => {
  const checks=[["departments",p.departmentId],["programs",p.programId],["regulations",p.regulationId],["batches",p.batchId],["semesters",p.currentSemesterId]];
  for (const [table,id] of checks) {
    if (!isUuid(id)) throw new ApiError(400,"Invalid academic reference ID");
    const rows=await supabaseRequest(table,{query:"select=id&id=eq."+id+"&limit=1"});
    if (!rows[0]) throw new ApiError(400,"Selected academic reference does not exist");
  }
  const programs=await supabaseRequest("programs",{query:"select=department_id&id=eq."+p.programId+"&limit=1"});
  if (!programs[0] || programs[0].department_id!==p.departmentId) throw new ApiError(400,"Selected program does not belong to the selected department");
};
const supabaseStudentError = (e) => {
  if (e?.details?.code==="23505") throw new ApiError(409,"Register number already exists");
  if (e?.details?.code==="23503") throw new ApiError(400,"One of the selected academic records does not exist");
  throw e;
};

const ensureValidObjectId = (id, label) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, `Invalid ${label} ID`);
  }
};

const ensureDepartmentExists = async (departmentId) => {
  ensureValidObjectId(departmentId, "department");
  const department = await Department.findById(departmentId);
  if (!department) throw new ApiError(404, "Department not found");
  return department;
};

const ensureProgramExists = async (programId) => {
  ensureValidObjectId(programId, "program");
  const program = await Program.findById(programId);
  if (!program) throw new ApiError(404, "Program not found");
  return program;
};

const ensureRegulationExists = async (regulationId) => {
  ensureValidObjectId(regulationId, "regulation");
  const regulation = await Regulation.findById(regulationId);
  if (!regulation) throw new ApiError(404, "Regulation not found");
  return regulation;
};

const ensureBatchExists = async (batchId) => {
  ensureValidObjectId(batchId, "batch");
  const batch = await Batch.findById(batchId);
  if (!batch) throw new ApiError(404, "Batch not found");
  return batch;
};

const ensureSemesterExists = async (semesterId) => {
  ensureValidObjectId(semesterId, "semester");
  const semester = await Semester.findById(semesterId);
  if (!semester) throw new ApiError(404, "Semester not found");
  return semester;
};

const populateStudent = (query) =>
  query
    .populate("departmentId", "code name shortName status")
    .populate("programId", "code name degreeType durationInSemesters status departmentId")
    .populate("regulationId", "code name effectiveFromBatchYear effectiveToBatchYear isActive")
    .populate("batchId", "label startYear endYear isActive")
    .populate("currentSemesterId", "number label displayOrder isActive");

const validateStudentLinks = async ({
  departmentId,
  programId,
  regulationId,
  batchId,
  currentSemesterId
}) => {
  const [department, program] = await Promise.all([
    ensureDepartmentExists(departmentId),
    ensureProgramExists(programId),
    ensureRegulationExists(regulationId),
    ensureBatchExists(batchId),
    ensureSemesterExists(currentSemesterId)
  ]);

  if (String(program.departmentId) !== String(department._id)) {
    throw new ApiError(400, "Selected program does not belong to the selected department");
  }
};

export const createStudentService = async (payload) => {
  if (env.authProvider === "supabase") {
    const p=payload;
    await validateSupabaseStudentLinks(p);
    const studentPin=generateStudentPin();
    try {
      const rows=await supabaseRequest("students",{
        method:"POST",query:"select="+supabaseStudentSelect,
        body:{
          register_number:p.registerNumber.trim().toUpperCase(),university_register_no:p.universityRegisterNo?.trim()||"",
          full_name:p.fullName.trim(),dob:new Date(p.dob).toISOString().slice(0,10),
          student_pin_hash:await hashStudentPin(studentPin),student_pin_generated_at:new Date().toISOString(),
          gender:p.gender?.trim()?.toUpperCase()||"",mobile_no:p.mobileNo?.trim()||"",email:p.email?.trim()?.toLowerCase()||"",
          department_id:p.departmentId,program_id:p.programId,regulation_id:p.regulationId,batch_id:p.batchId,
          current_semester_id:p.currentSemesterId,academic_status:p.academicStatus||ACADEMIC_STATUSES.ACTIVE,admission_year:p.admissionYear
        },prefer:"return=representation"
      });
      return {student:fromSupabaseStudent(rows[0]),studentPin};
    } catch(e) { supabaseStudentError(e); }
  }
  const existingStudent = await Student.findOne({
    registerNumber: payload.registerNumber.toUpperCase()
  });

  if (existingStudent) {
    throw new ApiError(409, "Register number already exists");
  }

  await validateStudentLinks(payload);

  const studentPin = generateStudentPin();
  const student = await Student.create({
    registerNumber: payload.registerNumber.toUpperCase(),
    universityRegisterNo: payload.universityRegisterNo?.trim() || "",
    fullName: payload.fullName.trim(),
    dob: new Date(payload.dob),
    studentPinHash: await hashStudentPin(studentPin),
    studentPinGeneratedAt: new Date(),
    gender: payload.gender?.trim()?.toUpperCase() || "",
    mobileNo: payload.mobileNo?.trim() || "",
    email: payload.email?.trim()?.toLowerCase() || "",
    departmentId: payload.departmentId,
    programId: payload.programId,
    regulationId: payload.regulationId,
    batchId: payload.batchId,
    currentSemesterId: payload.currentSemesterId,
    academicStatus: payload.academicStatus || ACADEMIC_STATUSES.ACTIVE,
    admissionYear: payload.admissionYear
  });

  return { student: await populateStudent(Student.findById(student._id)), studentPin };
};

export const getAllStudentsService = async () => {
  if (env.authProvider === "supabase") {
    const rows=await supabaseRequest("students",{query:"select="+supabaseStudentSelect+"&order=full_name.asc"});
    return rows.map(fromSupabaseStudent);
  }
  return populateStudent(
    Student.find().sort({ fullName: 1 })
  );
};

export const getStudentByIdService = async (studentId) => {
  if (env.authProvider === "supabase") return fromSupabaseStudent(await supabaseStudentById(studentId));
  ensureValidObjectId(studentId, "student");

  const student = await populateStudent(Student.findById(studentId));

  if (!student) {
    throw new ApiError(404, "Student not found");
  }

  return student;
};

export const updateStudentService = async (studentId, payload) => {
  if (env.authProvider === "supabase") {
    const c=await supabaseStudentById(studentId);
    const p={
      registerNumber:payload.registerNumber??c.register_number,universityRegisterNo:payload.universityRegisterNo??c.university_register_no,
      fullName:payload.fullName??c.full_name,dob:payload.dob??c.dob,gender:payload.gender??c.gender,
      mobileNo:payload.mobileNo??c.mobile_no,email:payload.email??c.email,departmentId:payload.departmentId??c.department_id,
      programId:payload.programId??c.program_id,regulationId:payload.regulationId??c.regulation_id,batchId:payload.batchId??c.batch_id,
      currentSemesterId:payload.currentSemesterId??c.current_semester_id,academicStatus:payload.academicStatus??c.academic_status,
      admissionYear:payload.admissionYear??c.admission_year
    };
    await validateSupabaseStudentLinks(p);
    try {
      const rows=await supabaseRequest("students",{method:"PATCH",query:"id=eq."+studentId+"&select="+supabaseStudentSelect,
        body:{register_number:p.registerNumber.trim().toUpperCase(),university_register_no:p.universityRegisterNo||"",
          full_name:p.fullName.trim(),dob:new Date(p.dob).toISOString().slice(0,10),gender:p.gender||"",mobile_no:p.mobileNo||"",
          email:p.email||"",department_id:p.departmentId,program_id:p.programId,regulation_id:p.regulationId,
          batch_id:p.batchId,current_semester_id:p.currentSemesterId,academic_status:p.academicStatus,admission_year:p.admissionYear},
        prefer:"return=representation"});
      if (!rows[0]) throw new ApiError(404,"Student not found");
      return fromSupabaseStudent(rows[0]);
    } catch(e) { supabaseStudentError(e); }
  }
  ensureValidObjectId(studentId, "student");

  const student = await Student.findById(studentId);

  if (!student) {
    throw new ApiError(404, "Student not found");
  }

  const updatedValues = {
    registerNumber: payload.registerNumber ?? student.registerNumber,
    universityRegisterNo:
      payload.universityRegisterNo !== undefined
        ? payload.universityRegisterNo
        : student.universityRegisterNo,
    fullName: payload.fullName ?? student.fullName,
    dob: payload.dob ?? student.dob,
    gender: payload.gender !== undefined ? payload.gender : student.gender,
    mobileNo: payload.mobileNo !== undefined ? payload.mobileNo : student.mobileNo,
    email: payload.email !== undefined ? payload.email : student.email,
    departmentId: payload.departmentId ?? String(student.departmentId),
    programId: payload.programId ?? String(student.programId),
    regulationId: payload.regulationId ?? String(student.regulationId),
    batchId: payload.batchId ?? String(student.batchId),
    currentSemesterId: payload.currentSemesterId ?? String(student.currentSemesterId),
    academicStatus: payload.academicStatus ?? student.academicStatus,
    admissionYear: payload.admissionYear ?? student.admissionYear
  };

  const existingStudent = await Student.findOne({
    registerNumber: updatedValues.registerNumber.toUpperCase(),
    _id: { $ne: studentId }
  });

  if (existingStudent) {
    throw new ApiError(409, "Register number already exists");
  }

  await validateStudentLinks(updatedValues);

  student.registerNumber = updatedValues.registerNumber.toUpperCase();
  student.universityRegisterNo = updatedValues.universityRegisterNo?.trim() || "";
  student.fullName = updatedValues.fullName.trim();
  student.dob = new Date(updatedValues.dob);
  student.gender = updatedValues.gender?.trim()?.toUpperCase() || "";
  student.mobileNo = updatedValues.mobileNo?.trim() || "";
  student.email = updatedValues.email?.trim()?.toLowerCase() || "";
  student.departmentId = updatedValues.departmentId;
  student.programId = updatedValues.programId;
  student.regulationId = updatedValues.regulationId;
  student.batchId = updatedValues.batchId;
  student.currentSemesterId = updatedValues.currentSemesterId;
  student.academicStatus = updatedValues.academicStatus;
  student.admissionYear = updatedValues.admissionYear;

  await student.save();

  return populateStudent(Student.findById(student._id));
};

export const toggleStudentAcademicStatusService = async (studentId) => {
  if (env.authProvider === "supabase") {
    const c=await supabaseStudentById(studentId);
    const next=c.academic_status===ACADEMIC_STATUSES.ACTIVE?ACADEMIC_STATUSES.DISCONTINUED:ACADEMIC_STATUSES.ACTIVE;
    const rows=await supabaseRequest("students",{method:"PATCH",query:"id=eq."+studentId+"&select="+supabaseStudentSelect,
      body:{academic_status:next},prefer:"return=representation"});
    return fromSupabaseStudent(rows[0]);
  }
  ensureValidObjectId(studentId, "student");

  const student = await Student.findById(studentId);

  if (!student) {
    throw new ApiError(404, "Student not found");
  }

  student.academicStatus =
    student.academicStatus === ACADEMIC_STATUSES.ACTIVE
      ? ACADEMIC_STATUSES.DISCONTINUED
      : ACADEMIC_STATUSES.ACTIVE;

  await student.save();

  return populateStudent(Student.findById(student._id));
};

export const regenerateStudentPinService = async (studentId) => {
  if (env.authProvider === "supabase") {
    await supabaseStudentById(studentId);
    const studentPin=generateStudentPin();
    const rows=await supabaseRequest("students",{method:"PATCH",query:"id=eq."+studentId+"&select="+supabaseStudentSelect,
      body:{student_pin_hash:await hashStudentPin(studentPin),student_pin_generated_at:new Date().toISOString()},prefer:"return=representation"});
    return {student:fromSupabaseStudent(rows[0]),studentPin};
  }
  ensureValidObjectId(studentId, "student");
  const student = await Student.findById(studentId);
  if (!student) throw new ApiError(404, "Student not found");
  const studentPin = generateStudentPin();
  student.studentPinHash = await hashStudentPin(studentPin);
  student.studentPinGeneratedAt = new Date();
  await student.save();
  return { student: await populateStudent(Student.findById(student._id)), studentPin };
};
