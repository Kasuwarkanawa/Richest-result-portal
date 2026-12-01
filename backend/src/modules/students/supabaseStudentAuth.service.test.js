import test from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { createSupabaseStudentAuthService } from "./supabaseStudentAuth.service.js";

const STUDENT_ID = "c0b1c2d3-e4f5-4678-9012-abcdef123456";
const ACCESS_SECRET = "student-test-access-secret-at-least-32";
const REFRESH_SECRET = "student-test-refresh-secret-at-least-32";
const PIN = "1234567890";
const pinHash = await bcrypt.hash(PIN, 4);
const student = {
  id: STUDENT_ID,
  registerNumber: "RIGCHEW001",
  universityRegisterNo: "UNI001",
  fullName: "Student Example",
  email: "student@example.edu",
  mobileNo: "08000000000",
  departmentId: "a0b1c2d3-e4f5-4678-9012-abcdef123456",
  programId: "b0b1c2d3-e4f5-4678-9012-abcdef123456",
  regulationId: "d0b1c2d3-e4f5-4678-9012-abcdef123456",
  batchId: "e0b1c2d3-e4f5-4678-9012-abcdef123456",
  currentSemesterId: "f0b1c2d3-e4f5-4678-9012-abcdef123456",
  academicStatus: "ACTIVE",
  admissionYear: 2024,
  studentPinHash: pinHash
};
const makeService = (record = student) => {
  const calls = [];
  const service = createSupabaseStudentAuthService({
    studentRepository: {
      findStudentByRegisterNumber: async (number) => {
        calls.push(number);
        return record;
      }
    },
    accessSecret: ACCESS_SECRET,
    refreshSecret: REFRESH_SECRET
  });
  return { service, calls };
};

test("requires server-side repository and JWT secrets", () => {
  assert.throws(() => createSupabaseStudentAuthService(), /repository/);
  assert.throws(() => createSupabaseStudentAuthService({
    studentRepository: {},
    accessSecret: ACCESS_SECRET
  }), /JWT/);
});

test("logs in using normalized registration number and PIN, issuing student-scoped tokens", async () => {
  const { service, calls } = makeService();
  const result = await service.loginStudent({ registerNumber: " rigchew001 ", pin: PIN });
  const access = jwt.verify(result.accessToken, ACCESS_SECRET);
  const refresh = jwt.verify(result.refreshToken, REFRESH_SECRET);
  assert.deepEqual(calls, ["RIGCHEW001"]);
  assert.equal(access.userId, STUDENT_ID);
  assert.equal(access.studentId, STUDENT_ID);
  assert.equal(access.role, "STUDENT");
  assert.equal(refresh.tokenType, "refresh");
  assert.equal(result.user.registerNumber, "RIGCHEW001");
  assert.equal(result.user.role, "STUDENT");
  assert.equal(Object.hasOwn(result.user, "studentPinHash"), false);
});

test("uses the same generic error for unknown registration numbers and wrong PINs", async () => {
  const unknown = makeService(null).service;
  const wrongPin = makeService().service;
  await assert.rejects(unknown.loginStudent({ registerNumber: "RIGCHEW999", pin: PIN }),
    (error) => error.statusCode === 401 && error.message === "Invalid registration number or PIN");
  await assert.rejects(wrongPin.loginStudent({ registerNumber: "RIGCHEW001", pin: "0000000000" }),
    (error) => error.statusCode === 401 && error.message === "Invalid registration number or PIN");
});

test("rejects discontinued student accounts after PIN verification", async () => {
  const { service } = makeService({ ...student, academicStatus: "DISCONTINUED" });
  await assert.rejects(service.loginStudent({ registerNumber: "RIGCHEW001", pin: PIN }),
    (error) => error.statusCode === 403 && /inactive/.test(error.message));
});

test("does not query the repository for malformed registration numbers", async () => {
  const { service, calls } = makeService();
  await assert.rejects(service.loginStudent({ registerNumber: "###", pin: PIN }),
    (error) => error.statusCode === 401);
  assert.deepEqual(calls, []);
});
