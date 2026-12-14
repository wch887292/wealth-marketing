import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { getDb } from "../db/index.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { audit } from "../utils/audit.js";
import { ApiError } from "../utils/error.js";
import type { SqlParams, SqlParam } from "../db/types.js";

const router = Router();
router.use(requireAuth, requireRole("admin"));

const userSchema = z.object({
  username: z.string().min(3).max(32).regex(/^[a-zA-Z0-9_]+$/),
  password: z.string().min(8).max(64),
  realName: z.string().min(1).max(64),
  email: z.string().email().optional(),
  phone: z.string().max(20).optional(),
  role: z.enum(["admin", "advisor", "client_manager"]),
});

const updateUserSchema = z.object({
  status: z.enum(["active", "disabled"]).optional(),
  role: z.enum(["admin", "advisor", "client_manager"]).optional(),
});

// 用户列表
router.get("/users", asyncHandler(async (_req, res) => {
  const db = getDb();
  const rows = db
    .prepare("SELECT id, username, real_name, email, phone, role, status, created_at FROM users ORDER BY id")
    .all() as Record<string, unknown>[];
  res.json({ success: true, data: { list: rows, total: rows.length } });
}));

// 管理员建号
router.post("/users", validate(userSchema, "body"), asyncHandler(async (req, res) => {
  const db = getDb();
  const b = req.body as z.infer<typeof userSchema>;
  const dup = db.prepare("SELECT id FROM users WHERE username = ?").get(b.username);
  if (dup) throw new ApiError(409, "用户名已被占用", "USERNAME_TAKEN");
  const passwordHash = bcrypt.hashSync(b.password, 10);
  const result = db
    .prepare("INSERT INTO users (username, password_hash, real_name, email, phone, role) VALUES (?, ?, ?, ?, ?, ?)")
    .run(b.username, passwordHash, b.realName, b.email ?? null, b.phone ?? null, b.role);
  const id = Number(result.lastInsertRowid);
  audit(req, "admin.user.create", "user", id, `${b.username}(${b.role})`);
  res.status(201).json({ success: true, data: { id, username: b.username, role: b.role } });
}));

// 禁用/启用/改角色
router.put("/users/:id", validate(updateUserSchema, "body"), asyncHandler(async (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const existing = db.prepare("SELECT id, status, role FROM users WHERE id = ?").get(id) as Record<string, SqlParam> | undefined;
  if (!existing) throw new ApiError(404, "用户不存在", "USER_NOT_FOUND");
  const b = req.body as z.infer<typeof updateUserSchema>;
  if (b.status === "disabled" && id === req.user!.id) throw new ApiError(400, "不能禁用当前账号", "SELF_DISABLE");
  db.prepare("UPDATE users SET status = ?, role = ?, updated_at = datetime('now') WHERE id = ?")
    .run(b.status ?? existing.status, b.role ?? existing.role, id);
  audit(req, "admin.user.update", "user", id, `status=${b.status ?? existing.status},role=${b.role ?? existing.role}`);
  res.json({ success: true, data: { id } });
}));

// 审计日志
router.get(
  "/audit",
  validate(z.object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(200).default(50),
    userId: z.coerce.number().int().positive().optional(),
  }), "query"),
  asyncHandler(async (req, res) => {
    const q = req.query as unknown as { page: number; pageSize: number; userId?: number };
    const db = getDb();
    const where: string[] = [];
    const params: SqlParams = [];
    if (q.userId) {
      where.push("user_id = ?");
      params.push(q.userId);
    }
    const whereSql = where.length ? ` WHERE ${where.join(" AND ")}` : "";
    const total = (db.prepare(`SELECT COUNT(*) AS c FROM audit_log${whereSql}`).get(...params) as { c: number }).c;
    const list = db
      .prepare(`SELECT a.*, u.username FROM audit_log a LEFT JOIN users u ON u.id = a.user_id${whereSql} ORDER BY a.id DESC LIMIT ? OFFSET ?`)
      .all(...params, q.pageSize, (q.page - 1) * q.pageSize);
    res.json({ success: true, data: { list, total, page: q.page, pageSize: q.pageSize } });
  })
);

export default router;
