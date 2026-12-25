import type { NextFunction, Request, Response } from "express";
import { v4 as uuid } from "uuid";

export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const id = uuid();
  res.locals.requestId = id;
  res.setHeader("X-Request-Id", id);
  next();
}

export function requestId(res: Response): string {
  return (res.locals.requestId as string) ?? "unknown";
}
