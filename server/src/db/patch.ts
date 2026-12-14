import type { DatabaseSync } from "node:sqlite";

// 幂等补丁：clients 表新增 source（客户来源）列
// 与 migrations.ts 解耦，服务启动时在 getDb() 之后执行
export function ensureClientSourceColumn(db: DatabaseSync): void {
  const cols = db.prepare("PRAGMA table_info(clients)").all() as { name: string }[];
  if (!cols.some((c) => c.name === "source")) {
    db.exec("ALTER TABLE clients ADD COLUMN source TEXT");
    console.log("[db] patched: clients.source column added");
  }
}
