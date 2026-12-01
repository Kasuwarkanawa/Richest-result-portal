import dotenv from "dotenv";

dotenv.config();

const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI;
const supabaseUrl = process.env.SUPABASE_URL || process.env.SUPABASE_PROJECT_URL || "";
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const authProvider = (process.env.AUTH_PROVIDER || "mongodb").trim().toLowerCase();

const requiredEnvVars = [
  "JWT_ACCESS_SECRET",
  "JWT_REFRESH_SECRET",
  "FRONTEND_URL"
];

for (const key of requiredEnvVars) {
  if (!process.env[key]) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
}

if (!["mongodb", "supabase"].includes(authProvider)) {
  throw new Error("AUTH_PROVIDER must be either mongodb or supabase");
}

if (authProvider === "mongodb" && !mongoUri) {
  throw new Error("Missing required environment variable: MONGODB_URI (or MONGO_URI)");
}

if (authProvider === "supabase" && (!supabaseUrl || !supabaseServiceRoleKey)) {
  throw new Error("AUTH_PROVIDER=supabase requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY");
}

export const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || "production",
  mongoUri,
  authProvider,
  supabaseUrl,
  supabaseServiceRoleKey,
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET,
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET,
  jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || "15m",
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || "7d",
  frontendUrl: process.env.FRONTEND_URL
};
