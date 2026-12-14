import { Router } from "express";
import { z } from "zod";
import { getDb } from "../db/index.js";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { audit } from "../utils/audit.js";
import { ApiError } from "../utils/error.js";
import type { SqlParams } from "../db/types.js";
import type { DatabaseSync } from "node:sqlite";

const router = Router();
router.use(requireAuth);

const STATUSES = ["new", "contacted", "qualifying", "proposal", "closed_won", "closed_lost", "nurturing"] as const;
const TRANSITIONS: Record<string, string[]> = {
  new: ["contacted", "nurturing", "closed_lost"],
  contacted: ["qualifying", "nurturing", "closed_lost"],
  qualifying: ["proposal", "nurturing", "closed_lost"],
  proposal: ["closed_won", "closed_lost", "nurturing"],
  closed_won: [],
  closed_lost: ["nurturing"],
  nurturing: ["contacted", "qualifying", "closed_lost"],
};

const leadSchema = z.object({
  clientId: z.number().int().positive().optional(),
  source: z.enum(["referral", "social", "event", "outbound", "inbound", "other"]),
  channel: z.string().max(64).optional(),
  amount: z.number().nonnegative().optional(),
  status: z.enum(STATUSES).optional(),
  expectedCloseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  priority: z.enum(["low", "medium", "high", "urgent"]).optional(),
  notes: z.string().max(2000).optional(),
});

type LeadRow = {
  id: number;
  status: string;
  client_id: number | null;
  source: string;
  channel: string | null;
  amount: number | null;
  expected_close_date: string | null;
  priority: string;
  owner_id: number;
  notes: string | null;
};

type ReminderRaw = {
  id: number;
  lead_id: number;
  type: string;
  content: string | null;
  next_action: string | null;
  remind_at: string;
  created_at: string;
  lead_status: string;
  client_name: string | null;
  advisor_name: string;
};

// 非 admin 只看到本人线索；返回 null 表示不限
function ownerScope(userId: number, role: string): number | null {
  return role === "admin" ? null : userId;
}

// 新建线索
router.post("/", validate(leadSchema, "body"), asyncHandler(async (req, res) => {
  const db = getDb();
  const b = req.body as z.infer<typeof leadSchema>;
  const status = b.status ?? "new";
  if (b.clientId) {
    const client = db.prepare("SELECT id FROM clients WHERE id = ?").get(b.clientId);
    if (!client) throw new ApiError(404, "关联客户不存在", "CLIENT_NOT_FOUND");
  }
  const result = db
    .prepare(
      `INSERT INTO leads (client_id, source, channel, amount, status, expected_close_date, priority, owner_id, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      b.clientId ?? null, b.source, b.channel ?? null, b.amount ?? null, status,
      b.expectedCloseDate ?? null, b.priority ?? "medium", req.user!.id, b.notes ?? null
    );
  const id = Number(result.lastInsertRowid);
  audit(req, "lead.create", "lead", id, b.source);
  res.status(201).json({ success: true, data: { id, status } });
}));

// 分页查询
router.get(
  "/",
  validate(z.object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    status: z.enum(STATUSES).optional(),
    priority: z.enum(["low", "medium", "high", "urgent"]).optional(),
  }), "query"),
  asyncHandler(async (req, res) => {
    const q = req.query as unknown as { page: number; pageSize: number; status?: string; priority?: string };
    const db = getDb();
    const owner = ownerScope(req.user!.id, req.user!.role);

    const where: string[] = [];
    const params: SqlParams = [];
    if (owner != null) {
      where.push("owner_id = ?");
      params.push(owner);
    }
    if (q.status) {
      where.push("status = ?");
      params.push(q.status);
    }
    if (q.priority) {
      where.push("priority = ?");
      params.push(q.priority);
    }
    const whereSql = where.length ? ` WHERE ${where.join(" AND ")}` : "";

    const total = (db.prepare(`SELECT COUNT(*) AS c FROM leads${whereSql}`).get(...params) as { c: number }).c;
    const list = db
      .prepare(`SELECT l.*, c.name AS client_name FROM leads l LEFT JOIN clients c ON c.id = l.client_id${whereSql} ORDER BY l.id DESC LIMIT ? OFFSET ?`)
      .all(...params, q.pageSize, (q.page - 1) * q.pageSize);

    res.json({ success: true, data: { list, total, page: q.page, pageSize: q.pageSize } });
  })
);

// 更新（含状态流转校验）
router.put(
  "/:id",
  validate(leadSchema.partial().omit({ source: true }), "body"),
  asyncHandler(async (req, res) => {
    const db = getDb();
    const id = Number(req.params.id);
    const owner = ownerScope(req.user!.id, req.user!.role);
    const lockParams: SqlParams = [id];
    if (owner != null) lockParams.push(owner);
    const existing = db.prepare(`SELECT * FROM leads WHERE id = ?${owner != null ? " AND owner_id = ?" : ""}`).get(...lockParams) as LeadRow | undefined;
    if (!existing) throw new ApiError(404, "线索不存在或无权操作", "LEAD_NOT_FOUND");

    const b = req.body as Partial<z.infer<typeof leadSchema>>;
    const targetStatus = b.status ?? existing.status;
    const statusChanged = b.status != null && b.status !== existing.status;
    if (statusChanged) {
      const allowed = TRANSITIONS[existing.status] || [];
      if (!allowed.includes(b.status!)) {
        throw new ApiError(400, `状态 ${existing.status} 不可流转到 ${b.status}`, "INVALID_TRANSITION");
      }
    }
    db.prepare(
      `UPDATE leads SET client_id=?, amount=?, status=?, expected_close_date=?, priority=?, notes=?, updated_at=datetime('now') WHERE id=?`
    ).run(
      b.clientId !== undefined ? b.clientId : existing.client_id,
      b.amount ?? existing.amount,
      targetStatus,
      b.expectedCloseDate ?? existing.expected_close_date,
      b.priority ?? existing.priority,
      b.notes !== undefined ? b.notes : existing.notes,
      id
    );
    if (statusChanged) {
      db.prepare(
        `INSERT INTO lead_activities (lead_id, advisor_id, type, content) VALUES (?, ?, 'status_change', ?)`
      ).run(id, req.user!.id, `状态由「${existing.status}」变更为「${targetStatus}」`);
    }
    audit(req, "lead.update", "lead", id, `status=${targetStatus}`);
    res.json({ success: true, data: { id, status: targetStatus } });
  })
);

// 校验线索归属当前用户（admin 不限），返回线索行
function assertLeadAccess(db: DatabaseSync, leadId: number, user: { id: number; role: string }): LeadRow {
  const owner = ownerScope(user.id, user.role);
  const params: SqlParams = [leadId];
  if (owner != null) params.push(owner);
  const row = db
    .prepare(`SELECT * FROM leads WHERE id = ?${owner != null ? " AND owner_id = ?" : ""}`)
    .get(...params) as LeadRow | undefined;
  if (!row) throw new ApiError(404, "线索不存在或无权操作", "LEAD_NOT_FOUND");
  return row;
}

const activitySchema = z.object({
  type: z.enum(["note", "call", "meeting", "email", "wechat", "task"]),
  content: z.string().max(2000).optional(),
  nextAction: z.string().max(500).optional(),
  remindAt: z.string().regex(/^\d{4}-\d{2}-\d{2}( \d{2}:\d{2})?$/).optional(),
});

// 查询某线索的跟进时间线
router.get("/:id/activities", asyncHandler(async (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  assertLeadAccess(db, id, req.user!);
  const list = db
    .prepare(
      `SELECT a.*, u.real_name AS advisor_name FROM lead_activities a
       JOIN users u ON u.id = a.advisor_id WHERE a.lead_id = ? ORDER BY a.created_at DESC, a.id DESC`
    )
    .all(id);
  res.json({ success: true, data: { list } });
}));

// 新增一条跟进记录
router.post("/:id/activities", validate(activitySchema, "body"), asyncHandler(async (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  assertLeadAccess(db, id, req.user!);
  const b = req.body as z.infer<typeof activitySchema>;
  const result = db
    .prepare(
      `INSERT INTO lead_activities (lead_id, advisor_id, type, content, next_action, remind_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(id, req.user!.id, b.type, b.content ?? null, b.nextAction ?? null, b.remindAt ?? null);
  const activityId = Number(result.lastInsertRowid);
  audit(req, "lead.activity.create", "lead_activity", activityId, `lead=${id}`);
  res.status(201).json({ success: true, data: { id: activityId } });
}));

// 跟进提醒：未来 7 天内 + 已逾期未结线索的提醒，按 remind_at 升序
router.get("/reminders/upcoming", asyncHandler(async (req, res) => {
  const db = getDb();
  const owner = ownerScope(req.user!.id, req.user!.role);
  const where: string[] = ["a.remind_at IS NOT NULL", "l.status NOT IN ('closed_won','closed_lost')"];
  const params: SqlParams = [];
  if (owner != null) {
    where.push("l.owner_id = ?");
    params.push(owner);
  }
  const rows = db
    .prepare(
      `SELECT a.id, a.lead_id, a.type, a.content, a.next_action, a.remind_at, a.created_at,
              l.status AS lead_status, c.name AS client_name, u.real_name AS advisor_name
       FROM lead_activities a
       JOIN leads l ON l.id = a.lead_id
       LEFT JOIN clients c ON c.id = l.client_id
       JOIN users u ON u.id = a.advisor_id
       WHERE ${where.join(" AND ")}
       ORDER BY a.remind_at ASC
       LIMIT 200`
    )
    .all(...params) as ReminderRaw[];

  const now = new Date();
  const horizon = new Date(now.getTime() + 7 * 24 * 3600 * 1000);
  const list = rows
    .map((r) => {
      const d = new Date(String(r.remind_at).replace(" ", "T"));
      const overdue = d.getTime() < now.getTime();
      return { ...r, overdue, daysLeft: Math.ceil((d.getTime() - now.getTime()) / 86400000) };
    })
    .filter((r) => r.overdue || r.daysLeft <= 7)
    .slice(0, 50);

  res.json({ success: true, data: { list, horizon: horizon.toISOString().slice(0, 10) } });
}));

// 漏斗统计
router.get("/funnel", asyncHandler(async (req, res) => {
  const db = getDb();
  const owner = ownerScope(req.user!.id, req.user!.role);
  const where = owner != null ? "WHERE owner_id = ?" : "";
  const params: SqlParams = owner != null ? [owner] : [];
  const rows = db
    .prepare(`SELECT status, COUNT(*) AS cnt, COALESCE(SUM(amount),0) AS total FROM leads ${where} GROUP BY status`)
    .all(...params) as { status: string; cnt: number; total: number }[];

  const byStatus: Record<string, { count: number; amount: number }> = {};
  for (const s of STATUSES) byStatus[s] = { count: 0, amount: 0 };
  let won = 0, lost = 0;
  for (const r of rows) {
    byStatus[r.status] = { count: r.cnt, amount: r.total };
    if (r.status === "closed_won") won = r.cnt;
    if (r.status === "closed_lost") lost = r.cnt;
  }
  const totalClosed = won + lost;
  res.json({
    success: true,
    data: {
      byStatus,
      funnel: { won, lost, totalClosed, winRate: totalClosed ? Math.round((won / totalClosed) * 1000) / 10 : 0 },
    },
  });
}));

export default router;
