import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { requestIdMiddleware, requestId } from "./core/requestId.js";
import { errorHandler } from "./core/errors.js";
import { prisma } from "./core/prisma.js";
import { authRouter } from "./modules/auth/routes.js";
import { homeRouter } from "./modules/home/routes.js";
import { inboxRouter } from "./modules/inbox/routes.js";
import { interactionsRouter } from "./modules/interactions/routes.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(
    cors({
      origin: [`http://127.0.0.1:${process.env.WEB_PORT ?? "5173"}`, `http://localhost:${process.env.WEB_PORT ?? "5173"}`],
      credentials: true,
    })
  );
  app.use(express.json());
  app.use(cookieParser());
  app.use(requestIdMiddleware);

  app.get("/api/health", async (_req, res) => {
    try {
      await prisma.$queryRawUnsafe("SELECT 1");
      res.json({ data: { status: "ok", dbBackend: process.env.DEMO_DB_BACKEND ?? "unknown" }, requestId: requestId(res) });
    } catch {
      res.status(503).json({ error: { code: "DB_UNAVAILABLE", message: "Database is not ready" }, requestId: requestId(res) });
    }
  });

  app.use("/api/auth", authRouter);
  app.use("/api", homeRouter);
  app.use("/api", inboxRouter);
  app.use("/api", interactionsRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: { code: "NOT_FOUND", message: "Not found" }, requestId: requestId(res) });
  });

  app.use(errorHandler);
  return app;
}
