import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { env } from "../../config/env.js";
import { supabaseRequest } from "../../config/supabase.js";
import { ApiError } from "../../utils/apiError.js";

const findUser = async (filters) => {
  const rows = await supabaseRequest("users", {
    query: new URLSearchParams({
      select: "id,full_name,email,mobile_no,password_hash,role,is_active,last_login_at",
      ...filters,
      limit: "1"
    }).toString()
  });
  return rows[0] || null;
};

const getDepartmentIds = async (userId) => {
  const rows = await supabaseRequest("user_departments", {
    query: new URLSearchParams({
      select: "department_id",
      user_id: `eq.${userId}`
    }).toString()
  });
  return rows.map((row) => row.department_id);
};

const toPublicUser = async (user) => ({
  _id: user.id,
  fullName: user.full_name,
  email: user.email,
  mobileNo: user.mobile_no,
  role: user.role,
  departmentIds: await getDepartmentIds(user.id),
  isActive: user.is_active,
  lastLoginAt: user.last_login_at || null
});

const createTokens = (user) => ({
  accessToken: jwt.sign(
    { userId: user.id, email: user.email, role: user.role },
    env.jwtAccessSecret,
    { expiresIn: env.jwtAccessExpiresIn }
  ),
  refreshToken: jwt.sign(
    { userId: user.id },
    env.jwtRefreshSecret,
    { expiresIn: env.jwtRefreshExpiresIn }
  )
});

export const loginWithSupabase = async ({ email, password }) => {
  const user = await findUser({ email: `eq.${email.trim().toLowerCase()}` });
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    throw new ApiError(401, "Invalid email or password");
  }
  if (!user.is_active) {
    throw new ApiError(403, "Your account is inactive");
  }

  const lastLoginAt = new Date().toISOString();
  await supabaseRequest("users", {
    method: "PATCH",
    query: `id=eq.${user.id}`,
    body: { last_login_at: lastLoginAt, updated_at: lastLoginAt },
    prefer: "return=minimal"
  });

  return {
    ...createTokens(user),
    user: await toPublicUser({ ...user, last_login_at: lastLoginAt })
  };
};

export const getSupabaseUserById = async (userId) => {
  const user = await findUser({ id: `eq.${userId}` });
  if (!user) throw new ApiError(404, "User not found");
  if (!user.is_active) throw new ApiError(403, "Your account is inactive");
  return toPublicUser(user);
};
