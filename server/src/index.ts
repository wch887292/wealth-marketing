import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { config } from "./config.js";
import { getDb } from "./db/index.js";
import { ensureClientSourceColumn } from "./db/patch.js";
import { notFoundHandler, errorHandler } from "./utils/error.js";
import authRoutes from "./routes/auth.js";
import clientRoutes from "./routes/clients.js";
import planRoutes from "./routes/plans.js";
import leadRoutes from "./routes/leads.js";
import adminRoutes from "./routes/admin.js";
import statsRoutes from "./routes/stats.js";

// 初始化数据库（建表 + 种子 + 幂等补丁）
ensureClientSourceColumn(getDb());

const app = express();
app.set("trust proxy", 1);
app.use(helmet());
app.use(express.json({ limit: "1mb" }));
app.use(cors({ origin: config.corsOrigins, credentials: true }));

// 健康检查
app.get("/health", (_req, res) => {
  res.json({ success: true, data: { status: "ok", ts: new Date().toISOString() } });
});

// 认证接口限流（防暴力破解）
const authLimiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.max,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use("/api/auth", authLimiter);

// 业务路由
app.use("/api/auth", authRoutes);
app.use("/api/clients", clientRoutes);
app.use("/api/plans", planRoutes);
app.use("/api/leads", leadRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/stats", statsRoutes);

// 兜底 + 统一错误处理
app.use(notFoundHandler);
app.use(errorHandler);

// 默认密钥告警
if (config.jwt.accessSecret === "dev-access-change-me") {
  console.warn("[security] 使用默认 JWT 密钥，仅限开发环境！生产请设置 JWT_ACCESS_SECRET / JWT_REFRESH_SECRET。");
}

if (process.argv[1] && /index\.(t|j)s$/.test(process.argv[1])) {
  app.listen(config.port, () => {
    console.log(`[server] wealth-marketing API listening on http://localhost:${config.port}`);
  });
}

export default app;
