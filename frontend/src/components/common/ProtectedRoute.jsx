import { Navigate } from "react-router-dom";
import { getStoredToken, getStoredUser } from "../../store/authStore";

const ADMIN_ROLES = ["SUPER_ADMIN", "EXAM_CELL_ADMIN", "DEPARTMENT_ADMIN", "DATA_ENTRY_OPERATOR", "VERIFIER"];

export default function ProtectedRoute({ children, allowedRoles = ADMIN_ROLES }) {
  const token = getStoredToken();
  const user = getStoredUser();
  if (!token || !user) return <Navigate to="/login" replace />;
  if (!allowedRoles.includes(user.role)) return <Navigate to="/login?access=denied" replace />;
  return children;
}
