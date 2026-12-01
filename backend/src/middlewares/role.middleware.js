import { ApiError } from "../utils/apiError.js";

export const roleMiddleware = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return next(new ApiError(401, "Unauthorized access"));
    }

    const effectiveRole = req.user.role === "ADMIN" ? "SUPER_ADMIN" : req.user.role;\n    if (!allowedRoles.includes(effectiveRole)) {
      return next(new ApiError(403, "You do not have permission to access this resource"));
    }

    next();
  };
};