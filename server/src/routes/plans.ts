import { Router } from "express";
import { z } from "zod";
import { getDb } from "../db/index.js";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { audit } from "../utils/audit.js";
import { ApiError } from "../utils/error.js";
import type { SqlParams, SqlParam } from "../db/types.js";

const router = Router();
router.use(requireAuth);

const planSchema = z.object({
  clientId: z.number().int().positive(),
  title: z.string().min(1).max(128),
  category: z.enum(["life", "health", "wealth", "pension", "education", "comprehensive"]),
  insurer: z.string().max(64).optional(),
  productName: z.string().max(128).optional(),
  coverageAmount: z.number().nonnegative().optional(),
  premium: z.number().nonnegative().optional(),
  coverageYears: z.number().int().nonnegative().optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  description: z.string().max(2000).optional(),
});

type ClientMin = { advisor_id: number };

function assertClientOwner(db: ReturnType<typeof getDb>, clientId: number, userId: number, role: string) {
  const client = db.prepare("SELECT advisor_id FROM clients WHERE id = ?").get(clientId) as ClientMin | undefined;
  if (!client) throw new ApiError(404, "客户不存在", "CLIENT_NOT_FOUND");
  if (role !== "admin" && client.advisor_id !== userId) throw new ApiError(403, "无权操作该客户的方案", "FORBIDDEN");
}

// 新建方案
router.post("/", validate(planSchema, "body"), asyncHandler(async (req, res) => {
  const db = getDb();
  const b = req.body as z.infer<typeof planSchema>;
  assertClientOwner(db, b.clientId, req.user!.id, req.user!.role);
  const result = db
    .prepare(
      `INSERT INTO plans (client_id, title, category, insurer, product_name, coverage_amount, premium,
        coverage_years, start_date, end_date, description, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      b.clientId, b.title, b.category, b.insurer ?? null, b.productName ?? null, b.coverageAmount ?? null,
      b.premium ?? null, b.coverageYears ?? null, b.startDate ?? null, b.endDate ?? null, b.description ?? null,
      req.user!.id
    );
  const id = Number(result.lastInsertRowid);
  audit(req, "plan.create", "plan", id, b.title);
  res.status(201).json({ success: true, data: { id, clientId: b.clientId } });
}));

// 方案列表（可按 clientId 聚合；非 admin 限定本人客户）
router.get(
  "/",
  validate(z.object({
    clientId: z.coerce.number().int().positive().optional(),
    category: z.enum(["life", "health", "wealth", "pension", "education", "comprehensive"]).optional(),
  }), "query"),
  asyncHandler(async (req, res) => {
    const q = req.query as unknown as { clientId?: number; category?: string };
    const db = getDb();

    const where: string[] = [];
    const params: SqlParams = [];
    if (q.clientId) {
      where.push("p.client_id = ?");
      params.push(q.clientId);
      assertClientOwner(db, q.clientId, req.user!.id, req.user!.role);
    }
    if (q.category) {
      where.push("p.category = ?");
      params.push(q.category);
    }
    if (req.user!.role !== "admin") {
      where.push("c.advisor_id = ?");
      params.push(req.user!.id);
    }
    const whereSql = where.length ? ` WHERE ${where.join(" AND ")}` : "";
    const sql = `SELECT p.*, c.name AS client_name FROM plans p JOIN clients c ON c.id = p.client_id${whereSql} ORDER BY p.id DESC`;
    const list = db.prepare(sql).all(...params);
    res.json({ success: true, data: { list, total: list.length } });
  })
);

// 更新方案
router.put(
  "/:id",
  validate(planSchema.partial().omit({ clientId: true }), "body"),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const id = Number(req.params.id);
    const existing = db.prepare("SELECT * FROM plans WHERE id = ?").get(id) as Record<string, SqlParam> | undefined;
    if (!existing) throw new ApiError(404, "方案不存在", "PLAN_NOT_FOUND");
    assertClientOwner(db, existing.client_id as number, req.user!.id, req.user!.role);

    const b = req.body as Partial<z.infer<typeof planSchema>>;
    db.prepare(
      `UPDATE plans SET title=?, category=?, insurer=?, product_name=?, coverage_amount=?, premium=?,
        coverage_years=?, start_date=?, end_date=?, description=?, updated_at=datetime('now') WHERE id=?`
    ).run(
      b.title ?? existing.title, b.category ?? existing.category, b.insurer ?? existing.insurer,
      b.productName ?? existing.product_name, b.coverageAmount ?? existing.coverage_amount,
      b.premium ?? existing.premium, b.coverageYears ?? existing.coverage_years,
      b.startDate ?? existing.start_date, b.endDate ?? existing.end_date, b.description ?? existing.description, id
    );
    audit(req, "plan.update", "plan", id, existing.title as string);
    res.json({ success: true, data: { id } });
  })
);

// 删除方案
router.delete("/:id", asyncHandler(async (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const existing = db.prepare("SELECT * FROM plans WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  if (!existing) throw new ApiError(404, "方案不存在", "PLAN_NOT_FOUND");
  assertClientOwner(db, existing.client_id as number, req.user!.id, req.user!.role);
  db.prepare("DELETE FROM plans WHERE id = ?").run(id);
  audit(req, "plan.delete", "plan", id, existing.title as string);
  res.json({ success: true, data: { deleted: true } });
}));

export default router;
