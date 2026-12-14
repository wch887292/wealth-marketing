import "dotenv/config";
import path from "node:path";

export const config = {
  port: Number(process.env.PORT || 4000),
  dbPath: process.env.DB_PATH ? path.resolve(process.env.DB_PATH) : path.resolve(process.cwd(), "data", "wealth.db"),
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET || "dev-access-change-me",
    refreshSecret: process.env.JWT_REFRESH_SECRET || "dev-refresh-change-me",
    accessTtl: process.env.JWT_ACCESS_TTL || "15m",
    refreshTtlDays: Number(process.env.JWT_REFRESH_TTL_DAYS || 7),
  },
  corsOrigins: (process.env.CORS_ORIGINS || "http://localhost:5173,http://127.0.0.1:5173").split(",").map((s) => s.trim()),
  rateLimit: { windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000), max: Number(process.env.RATE_LIMIT_MAX || 300) },
};
