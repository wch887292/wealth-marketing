import type { Request } from "express";
import { getDb } from "../db/index.js";

/** 审计留痕：失败不影响主流程 */
export function audit(req: Request, action: string, resource?: string, resourceId?: string | number, detail?: string): void {
  try {
    getDb()
      .prepare("INSERT INTO audit_log (user_id, action, resource, resource_id, detail, ip) VALUES (?, ?, ?, ?, ?, ?)")
      .run(req.user?.id ?? null, action, resource ?? null, resourceId != null ? String(resourceId) : null, detail ?? null, req.ip ?? null);
  } catch (e) {
    console.warn("[audit] failed:", (e as Error).message);
  }
}
