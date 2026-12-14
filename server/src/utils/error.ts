import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";

/** 统一业务错误，带 HTTP 状态码 */
export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
    this.name = "ApiError";
  }
}

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "资源不存在" } });
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof ApiError) {
    res.status(err.status).json({ success: false, error: { code: err.code || "ERROR", message: err.message } });
    return;
  }
  if (err instanceof ZodError) {
    const msg = err.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: msg } });
    return;
  }
  const e = err as { message?: string };
  console.error("[unhandled]", e?.message || err);
  res.status(500).json({ success: false, error: { code: "INTERNAL", message: "服务器内部错误" } });
}
