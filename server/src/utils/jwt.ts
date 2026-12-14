import jwt from "jsonwebtoken";
import crypto from "node:crypto";
import { config } from "../config.js";

export interface AccessTokenPayload {
  sub: number;
  username: string;
  role: string;
}

export function signAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign(payload, config.jwt.accessSecret, { expiresIn: config.jwt.accessTtl } as jwt.SignOptions);
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  return jwt.verify(token, config.jwt.accessSecret) as unknown as AccessTokenPayload;
}

/** 刷新令牌：不透明随机串，落库 users.refresh_token，登出即失效 */
export function generateRefreshToken(): string {
  return crypto.randomBytes(48).toString("hex");
}

export function hashRefreshToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}
