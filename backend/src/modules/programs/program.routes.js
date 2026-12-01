import { Router } from "express";
import {
  createProgram,
  getPrograms,
  getProgramById,
  updateProgram
} from "./program.controller.js";
import { validate } from "../../middlewares/validate.middleware.js";
import {
  createProgramSchema,
  updateProgramSchema,
  programIdParamSchema
} from "./program.validation.js";
import { authMiddleware } from "../../middlewares/auth.middleware.js";
import { roleMiddleware } from "../../middlewares/role.middleware.js";
import { ROLES } from "../../config/constants.js";

const router = Router();
const readRoles = [
  ROLES.SUPER_ADMIN, ROLES.EXAM_CELL_ADMIN, ROLES.DEPARTMENT_ADMIN,
  ROLES.DATA_ENTRY_OPERATOR, ROLES.VERIFIER, ROLES.STAFF, ROLES.PROVOST
];

router.use(authMiddleware);
router.get("/", roleMiddleware(...readRoles), getPrograms);
router.get("/:programId", validate(programIdParamSchema), roleMiddleware(...readRoles), getProgramById);
router.post("/", validate(createProgramSchema), roleMiddleware(ROLES.SUPER_ADMIN, ROLES.EXAM_CELL_ADMIN), createProgram);
router.put("/:programId", validate(programIdParamSchema), validate(updateProgramSchema), roleMiddleware(ROLES.SUPER_ADMIN, ROLES.EXAM_CELL_ADMIN), updateProgram);

export default router;
