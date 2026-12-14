import type { NextFunction, Request, RequestHandler, Response } from "express";
import { ZodType, ZodError } from "zod";

type Source = "body" | "query" | "params";

/**
 * zod 入参校验中间件。
 * 校验通过 → 把 result.data 写回对应位置；失败 → 抛 ZodError 给 errorHandler。
 */
export function validate(schema: ZodType, source: Source = "body"): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      const data = schema.parse(req[source]);
      (req as unknown as Record<string, unknown>)[source] = data;
      next();
    } catch (e) {
      if (e instanceof ZodError) {
        const err = Object.assign(new ZodError(e.issues), {
          status: 400,
          code: "VALIDATION_ERROR",
          message: e.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
          name: "ApiError",
        }) as unknown as Error;
        next(err);
        return;
      }
      next(e);
    }
  };
}
