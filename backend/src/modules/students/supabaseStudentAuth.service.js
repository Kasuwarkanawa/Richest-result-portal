import jwt from "jsonwebtoken";
import { ApiError } from "../../utils/apiError.js";
import { verifyStudentPin } from "./studentPin.js";

const REGISTER_NUMBER_PATTERN = /^[A-Z0-9][A-Z0-9/_-]{1,39}$/;

const publicStudent = (student) => ({
  _id: student.id,
  studentId: student.id,
  registerNumber: student.registerNumber,
  universityRegisterNo: student.universityRegisterNo,
  fullName: student.fullName,
  email: student.email,
  mobileNo: student.mobileNo,
  departmentId: student.departmentId,
  programId: student.programId,
  regulationId: student.regulationId,
  batchId: student.batchId,
  currentSemesterId: student.currentSemesterId,
  academicStatus: student.academicStatus,
  admissionYear: student.admissionYear,
  role: "STUDENT"
});

/**
 * Isolated PostgreSQL student sign-in service.
 * It is deliberately not wired to the active MongoDB auth routes until the
 * approved Supabase runtime cutover and student-facing API are complete.
 */
export const createSupabaseStudentAuthService = ({
  studentRepository,
  accessSecret,
  refreshSecret,
  accessExpiresIn = "15m",
  refreshExpiresIn = "7d"
} = {}) => {
  if (!studentRepository) throw new TypeError("A Supabase student repository is required");
  if (!accessSecret || !refreshSecret) {
    throw new TypeError("JWT access and refresh secrets are required");
  }

  return Object.freeze({
    loginStudent: async ({ registerNumber, pin } = {}) => {
      const normalizedRegisterNumber = typeof registerNumber === "string"
        ? registerNumber.trim().toUpperCase()
        : "";
      if (!REGISTER_NUMBER_PATTERN.test(normalizedRegisterNumber)) {
        // Still run the dummy bcrypt comparison for malformed/unknown identities.
        await verifyStudentPin(pin, null);
        throw new ApiError(401, "Invalid registration number or PIN");
      }

      const student = await studentRepository.findStudentByRegisterNumber(normalizedRegisterNumber);
      const validPin = await verifyStudentPin(pin, student?.studentPinHash);
      if (!student || !validPin) {
        throw new ApiError(401, "Invalid registration number or PIN");
      }
      if (student.academicStatus === "DISCONTINUED") {
        throw new ApiError(403, "This student account is inactive. Contact the college administrator.");
      }

      const accessToken = jwt.sign(
        { userId: student.id, studentId: student.id, role: "STUDENT" },
        accessSecret,
        { expiresIn: accessExpiresIn }
      );
      const refreshToken = jwt.sign(
        { userId: student.id, studentId: student.id, role: "STUDENT", tokenType: "refresh" },
        refreshSecret,
        { expiresIn: refreshExpiresIn }
      );

      return { accessToken, refreshToken, user: publicStudent(student) };
    }
  });
};
