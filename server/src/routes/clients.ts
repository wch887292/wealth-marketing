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

const clientSchema = z.object({
  name: z.string().min(1).max(64),
  gender: z.enum(["male", "female", "other"]).optional(),
  birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  phone: z.string().max(20).optional(),
  email: z.string().email().optional(),
  relationship: z.string().max(32).optional(),
  occupation: z.string().max(64).optional(),
  annualIncome: z.number().nonnegative().optional(),
  netWorth: z.number().optional(),
  familySize: z.number().int().nonnegative().optional(),
  healthStatus: z.string().max(255).optional(),
  source: z.enum(["referral", "social", "event", "outbound", "inbound", "other"]).optional(),
  tags: z.array(z.string().max(32)).max(50).optional(),
  notes: z.string().max(2000).optional(),
});

// 生成业务编码 C+yyMM+4位序号
function nextCode(db: ReturnType<typeof getDb>, advisorId: number): string {
  const d = new Date();
  const ym = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, "0")}`;
  const prefix = `C${ym}`;
  const count = db.prepare("SELECT COUNT(*) AS c FROM clients WHERE advisor_id = ? AND code LIKE ?").get(
    advisorId,
    `${prefix}%`
  ) as { c: number };
  return `${prefix}${String(count.c + 1).padStart(4, "0")}`;
}

type ClientRow = Record<string, unknown>;

function parseClient(row: ClientRow) {
  return { ...row, tags: safeJson(row.tags) };
}

function safeJson(v: unknown): unknown[] {
  if (!v) return [];
  try {
    return JSON.parse(String(v));
  } catch {
    return [];
  }
}

// 新建客户
router.post(
  "/",
  validate(clientSchema, "body"),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const b = req.body as z.infer<typeof clientSchema>;
    const advisorId = req.user!.id;
    const code = nextCode(db, advisorId);
    const result = db
      .prepare(
        `INSERT INTO clients (code, name, gender, birth_date, phone, email, relationship, occupation,
          annual_income, net_worth, family_size, health_status, source, advisor_id, tags, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        code, b.name, b.gender ?? null, b.birthDate ?? null, b.phone ?? null, b.email ?? null,
        b.relationship ?? null, b.occupation ?? null, b.annualIncome ?? null, b.netWorth ?? null,
        b.familySize ?? 1, b.healthStatus ?? null, b.source ?? null, advisorId,
        b.tags ? JSON.stringify(b.tags) : null, b.notes ?? null
      );
    const id = Number(result.lastInsertRowid);
    audit(req, "client.create", "client", id, code);
    res.status(201).json({ success: true, data: { id, code } });
  })
);

// 分页查询（keyword 模糊 + tag 过滤；按 advisor_id 隔离）
router.get(
  "/",
  validate(z.object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    keyword: z.string().max(64).optional(),
    tag: z.string().max(32).optional(),
  }), "query"),
  asyncHandler(async (req, res) => {
    const q = req.query as unknown as { page: number; pageSize: number; keyword?: string; tag?: string };
    const db = getDb();

    const where: string[] = ["advisor_id = ?"];
    const params: SqlParams = [req.user!.id];
    if (q.keyword) {
      where.push("(name LIKE ? OR phone LIKE ? OR code LIKE ?)");
      const kw = `%${q.keyword}%`;
      params.push(kw, kw, kw);
    }
    if (q.tag) {
      where.push("tags LIKE ?");
      params.push(`%${q.tag}%`);
    }
    const whereSql = where.join(" AND ");

    const total = (db.prepare(`SELECT COUNT(*) AS c FROM clients WHERE ${whereSql}`).get(...params) as { c: number }).c;
    const list = db
      .prepare(`SELECT * FROM clients WHERE ${whereSql} ORDER BY id DESC LIMIT ? OFFSET ?`)
      .all(...params, q.pageSize, (q.page - 1) * q.pageSize) as ClientRow[];

    res.json({ success: true, data: { list: list.map(parseClient), total, page: q.page, pageSize: q.pageSize } });
  })
);

// 详情 + 其方案
router.get("/:id", asyncHandler(async (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const row = db.prepare("SELECT * FROM clients WHERE id = ?").get(id) as ClientRow | undefined;
  if (!row) throw new ApiError(404, "客户不存在", "CLIENT_NOT_FOUND");
  if (req.user!.role !== "admin" && (row.advisor_id as number) !== req.user!.id) {
    throw new ApiError(403, "无权查看该客户", "FORBIDDEN");
  }
  const plans = db.prepare("SELECT * FROM plans WHERE client_id = ? ORDER BY id DESC").all(id);
  res.json({ success: true, data: { client: parseClient(row), plans } });
}));

// 更新
router.put(
  "/:id",
  validate(clientSchema.partial(), "body"),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const id = Number(req.params.id);
    const existing = db.prepare("SELECT * FROM clients WHERE id = ?").get(id) as Record<string, SqlParam> | undefined;
    if (!existing) throw new ApiError(404, "客户不存在", "CLIENT_NOT_FOUND");
    if (req.user!.role !== "admin" && (existing.advisor_id as number) !== req.user!.id) throw new ApiError(403, "无权修改", "FORBIDDEN");

    const b = req.body as Partial<z.infer<typeof clientSchema>>;
    const tags = b.tags !== undefined ? (b.tags ? JSON.stringify(b.tags) : null) : (existing.tags ?? null);
    db.prepare(
      `UPDATE clients SET name=?, gender=?, birth_date=?, phone=?, email=?, relationship=?, occupation=?,
        annual_income=?, net_worth=?, family_size=?, health_status=?, source=?, tags=?, notes=?, updated_at=datetime('now') WHERE id=?`
    ).run(
      b.name ?? existing.name, b.gender ?? existing.gender, b.birthDate ?? existing.birth_date,
      b.phone ?? existing.phone, b.email ?? existing.email, b.relationship ?? existing.relationship,
      b.occupation ?? existing.occupation, b.annualIncome ?? existing.annual_income,
      b.netWorth ?? existing.net_worth, b.familySize ?? existing.family_size,
      b.healthStatus ?? existing.health_status, b.source ?? existing.source ?? null,
      tags, b.notes ?? existing.notes, id
    );
    audit(req, "client.update", "client", id, existing.code as string);
    res.json({ success: true, data: { id } });
  })
);

// 删除
router.delete("/:id", asyncHandler(async (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const existing = db.prepare("SELECT * FROM clients WHERE id = ?").get(id) as ClientRow | undefined;
  if (!existing) throw new ApiError(404, "客户不存在", "CLIENT_NOT_FOUND");
  if (req.user!.role !== "admin" && (existing.advisor_id as number) !== req.user!.id) throw new ApiError(403, "无权删除", "FORBIDDEN");
  db.prepare("DELETE FROM clients WHERE id = ?").run(id);
  audit(req, "client.delete", "client", id, existing.code as string);
  res.json({ success: true, data: { deleted: true } });
}));

export default router;
