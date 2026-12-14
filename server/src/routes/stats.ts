import { Router } from "express";
import { z } from "zod";
import { getDb } from "../db/index.js";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import type { SqlParams } from "../db/types.js";

const router = Router();
router.use(requireAuth);

const STATUSES = ["new", "contacted", "qualifying", "proposal", "closed_won", "closed_lost", "nurturing"] as const;

// admin 看全部；顾问/客户经理仅看本人数据
function scope(owner: number | null, col: string): { sql: string; params: SqlParams } {
  return owner == null ? { sql: "", params: [] } : { sql: `WHERE ${col} = ?`, params: [owner] };
}

function parseTags(v: unknown): string[] {
  if (!v) return [];
  try {
    const arr = JSON.parse(String(v));
    return Array.isArray(arr) ? arr.map(String) : [];
  } catch {
    return [];
  }
}

// 客户筛选条件（advisor 隔离 + 来源 + 标签精确匹配 JSON 数组元素）
function clientWhere(owner: number | null, source?: string, tag?: string): { sql: string; params: SqlParams } {
  const where: string[] = [];
  const params: SqlParams = [];
  if (owner != null) {
    where.push("advisor_id = ?");
    params.push(owner);
  }
  if (source) {
    where.push("source = ?");
    params.push(source);
  }
  if (tag) {
    where.push(`tags LIKE ?`);
    params.push(`%"${tag}"%`);
  }
  return { sql: where.length ? `WHERE ${where.join(" AND ")}` : "", params };
}

// 筛选器可选项：客户来源 + 标签（按数据权限隔离）
router.get("/filters", asyncHandler(async (req, res) => {
  const db = getDb();
  const owner = req.user!.role === "admin" ? null : req.user!.id;
  const base = scope(owner, "advisor_id");

  const sourceSql = base.sql
    ? `SELECT DISTINCT source FROM clients ${base.sql} AND source IS NOT NULL`
    : "SELECT DISTINCT source FROM clients WHERE source IS NOT NULL";
  const sourceRows = db.prepare(sourceSql).all(...base.params) as { source: string }[];

  const tagSql = base.sql
    ? `SELECT tags FROM clients ${base.sql} AND tags IS NOT NULL`
    : "SELECT tags FROM clients WHERE tags IS NOT NULL";
  const tagRows = db.prepare(tagSql).all(...base.params) as { tags: string | null }[];

  const tagSet = new Set<string>();
  for (const r of tagRows) for (const t of parseTags(r.tags)) tagSet.add(t);

  res.json({
    success: true,
    data: {
      sources: sourceRows.map((r) => r.source),
      tags: [...tagSet].sort(),
    },
  });
}));

// 看板总览： totals + 客户近6月增长 + 方案类别分布 + 线索漏斗
// 支持多维筛选 ?source=&tag=（按客户维度过滤，方案/线索随其关联客户重算）
router.get(
  "/overview",
  validate(z.object({
    source: z.enum(["referral", "social", "event", "outbound", "inbound", "other"]).optional(),
    tag: z.string().max(32).optional(),
  }), "query"),
  asyncHandler(async (req, res) => {
    const q = req.query as unknown as { source?: string; tag?: string };
    const db = getDb();
    const owner = req.user!.role === "admin" ? null : req.user!.id;
    const hasFilter = !!(q.source || q.tag);

    const cw = clientWhere(owner, q.source, q.tag);

    // 无筛选时沿用原作用域口径（含未挂客户的方案/线索）；有筛选时按关联客户集合过滤
    if (!hasFilter) {
      const clientScope = scope(owner, "advisor_id");
      const planScope = scope(owner, "created_by");
      const leadScope = scope(owner, "owner_id");

      const clientTotal = (db.prepare(`SELECT COUNT(*) AS c FROM clients ${clientScope.sql}`).get(...clientScope.params) as { c: number }).c;
      const leadTotal = (db.prepare(`SELECT COUNT(*) AS c FROM leads ${leadScope.sql}`).get(...leadScope.params) as { c: number }).c;
      const planTotal = (db.prepare(`SELECT COUNT(*) AS c FROM plans ${planScope.sql}`).get(...planScope.params) as { c: number }).c;

      const monthRows = db
        .prepare(`SELECT strftime('%Y-%m', created_at) AS ym, COUNT(*) AS c FROM clients ${clientScope.sql} GROUP BY ym ORDER BY ym`)
        .all(...clientScope.params) as { ym: string; c: number }[];
      const clientsByMonth = fillMonths(monthRows);

      const catRows = db
        .prepare(`SELECT category, COUNT(*) AS c FROM plans ${planScope.sql} GROUP BY category`)
        .all(...planScope.params) as { category: string; c: number }[];

      const leadRows = db
        .prepare(`SELECT status, COUNT(*) AS cnt, COALESCE(SUM(amount),0) AS total FROM leads ${leadScope.sql} GROUP BY status`)
        .all(...leadScope.params) as { status: string; cnt: number; total: number }[];

      const { totals, plansByCategory, leadByStatus } = aggregate(catRows, leadRows, clientTotal, leadTotal, planTotal);
      res.json({ success: true, data: { totals, clientsByMonth, plansByCategory, leadByStatus } });
      return;
    }

    // 筛选模式：先取命中客户 id 集合
    const idRows = db.prepare(`SELECT id FROM clients ${cw.sql}`).all(...cw.params) as { id: number }[];
    const ids = idRows.map((r) => r.id);
    const clientTotal = ids.length;
    const inClause = ids.length ? `IN (${ids.map(() => "?").join(",")})` : "IN (-1)";

    const monthRows = db
      .prepare(`SELECT strftime('%Y-%m', created_at) AS ym, COUNT(*) AS c FROM clients ${cw.sql} GROUP BY ym ORDER BY ym`)
      .all(...cw.params) as { ym: string; c: number }[];
    const clientsByMonth = fillMonths(monthRows);

    const planParams: SqlParams = [...ids];
    const planWhere = `WHERE client_id ${inClause}`;
    const planTotal = (db.prepare(`SELECT COUNT(*) AS c FROM plans ${planWhere}`).get(...planParams) as { c: number }).c;
    const catRows = db
      .prepare(`SELECT category, COUNT(*) AS c FROM plans ${planWhere} GROUP BY category`)
      .all(...planParams) as { category: string; c: number }[];

    const leadParams: SqlParams = [...ids];
    const leadWhere = `WHERE client_id ${inClause}`;
    const leadTotal = (db.prepare(`SELECT COUNT(*) AS c FROM leads ${leadWhere}`).get(...leadParams) as { c: number }).c;
    const leadRows = db
      .prepare(`SELECT status, COUNT(*) AS cnt, COALESCE(SUM(amount),0) AS total FROM leads ${leadWhere} GROUP BY status`)
      .all(...leadParams) as { status: string; cnt: number; total: number }[];

    const { totals, plansByCategory, leadByStatus } = aggregate(catRows, leadRows, clientTotal, leadTotal, planTotal);
    res.json({ success: true, data: { totals, clientsByMonth, plansByCategory, leadByStatus } });
  })
);

function fillMonths(monthRows: { ym: string; c: number }[]): { month: string; count: number }[] {
  const monthMap = new Map(monthRows.map((r) => [r.ym, r.c]));
  const out: { month: string; count: number }[] = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    out.push({ month: ym, count: monthMap.get(ym) ?? 0 });
  }
  return out;
}

function aggregate(
  catRows: { category: string; c: number }[],
  leadRows: { status: string; cnt: number; total: number }[],
  clientTotal: number,
  leadTotal: number,
  planTotal: number
) {
  const plansByCategory = catRows.map((r) => ({ category: r.category, count: r.c }));
  const leadByStatus: Record<string, { count: number; amount: number }> = {};
  for (const s of STATUSES) leadByStatus[s] = { count: 0, amount: 0 };
  let won = 0, lost = 0;
  for (const r of leadRows) {
    leadByStatus[r.status] = { count: r.cnt, amount: r.total };
    if (r.status === "closed_won") won = r.cnt;
    if (r.status === "closed_lost") lost = r.cnt;
  }
  const totalClosed = won + lost;
  const winRate = totalClosed ? Math.round((won / totalClosed) * 1000) / 10 : 0;
  return {
    totals: { clients: clientTotal, leads: leadTotal, plans: planTotal, winRate },
    plansByCategory,
    leadByStatus,
  };
}

export default router;
