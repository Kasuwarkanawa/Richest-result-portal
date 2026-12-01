import { Navigate } from "react-router-dom";
import { getStoredToken, getStoredUser } from "../../store/authStore";

export default function ProtectedRoute({ children, allowedRoles }) {
  const token = getStoredToken();
  const user = getStoredUser();

  if (!token || !user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles?.length && !allowedRoles.includes(user.role)) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  return children;
}
