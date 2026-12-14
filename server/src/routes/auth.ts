import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { getDb } from "../db/index.js";
import { signAccessToken, generateRefreshToken, hashRefreshToken } from "../utils/jwt.js";
import { requireAuth } from "../middleware/auth.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { audit } from "../utils/audit.js";
import { ApiError } from "../utils/error.js";

const router = Router();

const registerSchema = z.object({
  username: z.string().min(3).max(32).regex(/^[a-zA-Z0-9_]+$/, "仅允许字母数字下划线"),
  password: z.string().min(8).max(64),
  realName: z.string().min(1).max(64),
  email: z.string().email().optional(),
  phone: z.string().max(20).optional(),
});

const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

type UserRow = {
  id: number;
  username: string;
  password_hash: string;
  real_name: string;
  role: string;
  status: string;
};

// 注册：默认 advisor 角色
router.post("/register", asyncHandler(async (req, res) => {
  const body = registerSchema.parse(req.body);
  const db = getDb();
  const dup = db.prepare("SELECT id FROM users WHERE username = ?").get(body.username);
  if (dup) throw new ApiError(409, "用户名已被占用", "USERNAME_TAKEN");

  const passwordHash = bcrypt.hashSync(body.password, 10);
  const result = db
    .prepare("INSERT INTO users (username, password_hash, real_name, email, phone, role) VALUES (?, ?, ?, ?, ?, 'advisor')")
    .run(body.username, passwordHash, body.realName, body.email ?? null, body.phone ?? null);

  const id = Number(result.lastInsertRowid);
  audit(req, "auth.register", "user", id, body.username);
  res.status(201).json({ success: true, data: { id, username: body.username, role: "advisor" } });
}));

// 登录
router.post("/login", asyncHandler(async (req, res) => {
  const { username, password } = loginSchema.parse(req.body);
  const db = getDb();
  const row = db.prepare("SELECT * FROM users WHERE username = ?").get(username) as UserRow | undefined;
  if (!row || row.status !== "active") throw new ApiError(401, "用户名或密码错误", "CREDENTIALS_INVALID");

  const ok = bcrypt.compareSync(password, row.password_hash);
  if (!ok) {
    audit(req, "auth.login.fail", "user", row.id, "bad password");
    throw new ApiError(401, "用户名或密码错误", "CREDENTIALS_INVALID");
  }

  const refreshToken = generateRefreshToken();
  db.prepare("UPDATE users SET refresh_token = ? WHERE id = ?").run(hashRefreshToken(refreshToken), row.id);

  const accessToken = signAccessToken({ sub: row.id, username: row.username, role: row.role });
  audit(req, "auth.login", "user", row.id, username);
  res.json({
    success: true,
    data: {
      accessToken,
      refreshToken,
      user: { id: row.id, username: row.username, realName: row.real_name, role: row.role },
    },
  });
}));

// 刷新
router.post("/refresh", asyncHandler(async (req, res) => {
  const refreshToken = String(req.body?.refreshToken ?? "");
  if (!refreshToken) throw new ApiError(400, "缺少 refresh token", "REFRESH_MISSING");
  const db = getDb();
  const hash = hashRefreshToken(refreshToken);
  const row = db.prepare("SELECT * FROM users WHERE refresh_token = ?").get(hash) as UserRow | undefined;
  if (!row) throw new ApiError(401, "刷新令牌无效或已失效", "REFRESH_INVALID");

  const accessToken = signAccessToken({ sub: row.id, username: row.username, role: row.role });
  res.json({ success: true, data: { accessToken } });
}));

// 登出
router.post("/logout", requireAuth, asyncHandler(async (req, res) => {
  getDb().prepare("UPDATE users SET refresh_token = NULL WHERE id = ?").run(req.user!.id);
  audit(req, "auth.logout", "user", req.user!.id);
  res.json({ success: true, data: { message: "已登出" } });
}));

// 当前用户
router.get("/me", requireAuth, asyncHandler(async (req, res) => {
  const db = getDb();
  const row = db
    .prepare("SELECT id, username, real_name, email, phone, role, status, created_at FROM users WHERE id = ?")
    .get(req.user!.id) as Record<string, unknown>;
  res.json({ success: true, data: { user: row } });
}));

export default router;
