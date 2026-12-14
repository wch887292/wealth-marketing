// 冒烟测试：启动 app（不 listen），用 supertest 风格直接调用 express 路由
// 这里采用最简做法：导出 app + 手动 http 触发
import http from "node:http";
import app from "../src/index.js";

const server = http.createServer(app);
await new Promise<void>((resolve) => server.listen(0, resolve));
const addr = server.address() as { port: number };
const base = `http://127.0.0.1:${addr.port}`;

function call(method: string, path: string, body?: unknown, token?: string) {
  return fetch(`${base}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => ({})) }));
}

let pass = 0, fail = 0;
function check(name: string, cond: boolean, extra?: unknown) {
  if (cond) {
    pass++;
    console.log(`  ✅ ${name}`);
  } else {
    fail++;
    console.log(`  ❌ ${name}`, extra ?? "");
  }
}

// 1. 健康检查
const health = await call("GET", "/health");
check("GET /health 200", health.status === 200, health.body);

// 2. 登录 admin（种子账号）
const login = await call("POST", "/api/auth/login", { username: "admin", password: "Admin@123" });
check("admin 登录 200 + 双 token", login.status === 200 && login.body.data?.accessToken && login.body.data?.refreshToken, login.body);
const token = login.body.data?.accessToken as string;

// 3. 错误密码
const badLogin = await call("POST", "/api/auth/login", { username: "admin", password: "wrongpass" });
check("错误密码 401", badLogin.status === 401, badLogin.body);

// 4. /me
const me = await call("GET", "/api/auth/me", undefined, token);
check("GET /me 200 role=admin", me.status === 200 && me.body.data?.user?.role === "admin", me.body);

// 5. 无 token 访问客户列表 → 401
const noTok = await call("GET", "/api/clients");
check("无 token 访问 401", noTok.status === 401, noTok.body);

// 6. 新建客户
const createC = await call("POST", "/api/clients", { name: "测试客户", phone: "13800000000", annualIncome: 200000, tags: ["高净值"] }, token);
check("POST /clients 201 + code", createC.status === 201 && /C\d{4}\d{4}$/.test(String(createC.body.data?.code)), createC.body);
const clientId = createC.body.data?.id as number;

// 7. 客户列表（隔离，admin）
const listC = await call("GET", "/api/clients?keyword=测试", undefined, token);
check("GET /clients keyword=测试 total>=1", listC.status === 200 && listC.body.data?.total >= 1, listC.body);

// 8. 客户详情带方案
const detail = await call("GET", `/api/clients/${clientId}`, undefined, token);
check("GET /clients/:id 200", detail.status === 200 && detail.body.data?.client?.id === clientId, detail.body);

// 9. 新建方案
const createP = await call("POST", "/api/plans", { clientId, title: "综合规划", category: "comprehensive", coverageAmount: 1000000, premium: 50000 }, token);
check("POST /plans 201", createP.status === 201, createP.body);

// 10. 按客户查方案
const plans = await call("GET", `/api/plans?clientId=${clientId}`, undefined, token);
check("GET /plans?clientId total>=1", plans.status === 200 && plans.body.data?.total >= 1, plans.body);

// 11. 新建线索
const createL = await call("POST", "/api/leads", { clientId, source: "referral", amount: 500000, priority: "high" }, token);
check("POST /leads 201 status=new", createL.status === 201 && createL.body.data?.status === "new", createL.body);
const leadId = createL.body.data?.id as number;

// 12. 状态流转 new->contacted 合法
const l1 = await call("PUT", `/api/leads/${leadId}`, { status: "contacted" }, token);
check("lead new->contacted 200", l1.status === 200, l1.body);

// 13. 非法流转 contacted->closed_won 应 400
const l2 = await call("PUT", `/api/leads/${leadId}`, { status: "closed_won" }, token);
check("非法流转 contacted->closed_won 400", l2.status === 400, l2.body);

// 14. 漏斗统计
const funnel = await call("GET", "/api/leads/funnel", undefined, token);
check("funnel 200 byStatus", funnel.status === 200 && funnel.body.data?.byStatus?.contacted?.count >= 1, funnel.body);

// 14b. 新增跟进记录
const act = await call("POST", `/api/leads/${leadId}/activities`, { type: "call", content: "电话沟通需求", nextAction: "发送方案", remindAt: "2026-11-05 10:00" }, token);
check("POST /leads/:id/activities 201", act.status === 201, act.body);

// 14c. 查询跟进时间线（含状态变更自动留痕）
const acts = await call("GET", `/api/leads/${leadId}/activities`, undefined, token);
check("GET /leads/:id/activities 200 含>=2条", acts.status === 200 && (acts.body.data?.list?.length ?? 0) >= 2, acts.body);

// 14d. 看板统计总览
const stats = await call("GET", "/api/stats/overview", undefined, token);
check("GET /stats/overview 200 totals/clientsByMonth", stats.status === 200 && typeof stats.body.data?.totals?.clients === "number" && Array.isArray(stats.body.data?.clientsByMonth), stats.body);

// 14b. 跟进提醒（未来7天+逾期）
const reminders = await call("GET", "/api/leads/reminders/upcoming", undefined, token);
check(
  "reminders 200 list",
  reminders.status === 200 && Array.isArray(reminders.body.data?.list),
  reminders.body
);

// 14c. 看板筛选可选项（来源/标签）
const statFilters = await call("GET", "/api/stats/filters", undefined, token);
check(
  "stats filters 200",
  statFilters.status === 200 && Array.isArray(statFilters.body.data?.sources) && Array.isArray(statFilters.body.data?.tags),
  statFilters.body
);

// 14d. 看板多维筛选（按客户来源过滤，结构完整）
const overviewF = await call("GET", "/api/stats/overview?source=referral", undefined, token);
check(
  "stats overview filtered 200",
  overviewF.status === 200 && typeof overviewF.body.data?.totals?.clients === "number" && Array.isArray(overviewF.body.data?.clientsByMonth),
  overviewF.body
);

// 15. admin 用户列表
const users = await call("GET", "/api/admin/users", undefined, token);
check("admin 用户列表 200", users.status === 200 && users.body.data?.total >= 1, users.body);

// 16. 审计日志
const auditLog = await call("GET", "/api/admin/audit", undefined, token);
check("admin 审计日志 200", auditLog.status === 200 && auditLog.body.data?.list?.length >= 1, auditLog.body);

// 17. refresh 流程
const refreshed = await call("POST", "/api/auth/refresh", { refreshToken: login.body.data?.refreshToken });
check("refresh 换发 access 200", refreshed.status === 200 && refreshed.body.data?.accessToken, refreshed.body);

// 18. 登出后 refresh 失效
await call("POST", "/api/auth/logout", undefined, token);
const refreshed2 = await call("POST", "/api/auth/refresh", { refreshToken: login.body.data?.refreshToken });
check("登出后 refresh 失效 401", refreshed2.status === 401, refreshed2.body);

server.close();
console.log(`\n[smoke] ${pass} 通过 / ${fail} 失败`);
if (fail > 0) process.exit(1);
