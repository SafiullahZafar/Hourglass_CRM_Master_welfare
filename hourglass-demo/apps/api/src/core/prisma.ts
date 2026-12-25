import { PrismaClient } from "@prisma/client";

declare global {
  // eslint-disable-next-line no-var
  var __hourglassPrisma: PrismaClient | undefined;
}

export const prisma = globalThis.__hourglassPrisma ?? new PrismaClient();
if (process.env.NODE_ENV !== "production") {
  globalThis.__hourglassPrisma = prisma;
}
