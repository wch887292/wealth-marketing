import type { NextFunction, Request, Response } from "express";
import { getDb } from "../db/index.js";
import { verifyAccessToken } from "../utils/jwt.js";
import { ApiError } from "../utils/error.js";
import type { AccessTokenPayload } from "../utils/jwt.js";

export interface AuthUser {
  id: number;
  username: string;
  role: string;
  realName: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

/** 校验 access token 并核对账号状态 */
export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) throw new ApiError(401, "未提供认证令牌", "UNAUTHORIZED");

  let payload: AccessTokenPayload;
  try {
    payload = verifyAccessToken(token);
  } catch {
    throw new ApiError(401, "令牌无效或已过期", "TOKEN_INVALID");
  }

  const row = getDb()
    .prepare("SELECT id, username, role, real_name, status FROM users WHERE id = ?")
    .get(payload.sub) as { id: number; username: string; role: string; real_name: string; status: string } | undefined;

  if (!row) throw new ApiError(401, "用户不存在", "USER_NOT_FOUND");
  if (row.status !== "active") throw new ApiError(403, "账号已被禁用", "USER_DISABLED");

  req.user = { id: row.id, username: row.username, role: row.role, realName: row.real_name };
  next();
}

/** RBAC 角色门禁 */
export function requireRole(...roles: string[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) throw new ApiError(401, "未认证", "UNAUTHORIZED");
    if (!roles.includes(req.user.role)) throw new ApiError(403, "权限不足", "FORBIDDEN");
    next();
  };
}
