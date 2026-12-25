import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";

export class AppError extends Error {
  status: number;
  code: string;
  fieldErrors?: Record<string, string[]>;

  constructor(status: number, code: string, message: string, fieldErrors?: Record<string, string[]>) {
    super(message);
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export function notFound(message = "Not found"): AppError {
  return new AppError(404, "NOT_FOUND", message);
}
export function forbidden(message = "Forbidden"): AppError {
  return new AppError(403, "FORBIDDEN", message);
}
export function unauthorized(message = "Unauthorized"): AppError {
  return new AppError(401, "UNAUTHORIZED", message);
}
export function conflict(code: string, message: string): AppError {
  return new AppError(409, code, message);
}
export function validationFailed(fieldErrors: Record<string, string[]>): AppError {
  return new AppError(422, "VALIDATION_FAILED", "Validation failed", fieldErrors);
}

export function zodToFieldErrors(err: ZodError): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const issue of err.issues) {
    const key = issue.path.join(".") || "_root";
    out[key] = out[key] ?? [];
    out[key].push(issue.message);
  }
  return out;
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  const requestId = (res.locals.requestId as string) ?? "unknown";
  if (err instanceof ZodError) {
    res.status(422).json({ error: { code: "VALIDATION_FAILED", message: "Validation failed", fieldErrors: zodToFieldErrors(err) }, requestId });
    return;
  }
  if (err instanceof AppError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message, fieldErrors: err.fieldErrors }, requestId });
    return;
  }
  // eslint-disable-next-line no-console
  console.error(`[requestId=${requestId}]`, err);
  res.status(500).json({ error: { code: "INTERNAL", message: "Something went wrong" }, requestId });
}
