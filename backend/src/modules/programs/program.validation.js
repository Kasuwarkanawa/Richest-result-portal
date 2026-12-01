import { z } from "zod";

const degreeType = z.string().trim().min(1, "Qualification type is required").max(40);
const departmentId = z.string().uuid("A valid department ID is required");

export const createProgramSchema = z.object({
  body: z.object({
    code: z.string().trim().min(1, "Program code is required").max(30),
    name: z.string().trim().min(1, "Program name is required").max(160),
    shortName: z.string().trim().min(1, "Short name is required").max(60),
    degreeType,
    durationInSemesters: z.number().int().positive().max(30).default(8),
    departmentId,
    status: z.enum(["ACTIVE", "INACTIVE"]).optional()
  })
});

export const updateProgramSchema = z.object({
  body: z.object({
    code: z.string().trim().min(1).max(30).optional(),
    name: z.string().trim().min(1).max(160).optional(),
    shortName: z.string().trim().min(1).max(60).optional(),
    degreeType: degreeType.optional(),
    durationInSemesters: z.number().int().positive().max(30).optional(),
    departmentId: departmentId.optional(),
    status: z.enum(["ACTIVE", "INACTIVE"]).optional()
  }).refine((value) => Object.keys(value).length > 0, "At least one field is required")
});

export const programIdParamSchema = z.object({
  params: z.object({
    programId: z.string().trim().min(1, "Program ID is required")
  })
});
