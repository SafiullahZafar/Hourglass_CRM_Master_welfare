import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Prisma } from "@/generated/prisma/client";
import { getEnv } from "./env";

const store = globalThis as unknown as { hourglassDb?: PrismaClient };

function client() {
  return (store.hourglassDb ??= new PrismaClient({
    // Prisma reads and writes times as UTC, whatever the server is set to.
    adapter: new PrismaPg({ connectionString: getEnv().DATABASE_URL, options: "-c TimeZone=UTC" }),
  }));
}

const limits = { maxWait: 5_000, timeout: 20_000 };

export type Tx = Prisma.TransactionClient;

/** Runs queries that can only see and change one business. The ID must come from the session. */
export function withBusiness<T>(businessId: string, work: (tx: Tx) => Promise<T>): Promise<T> {
  return client().$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.business_id', ${businessId}, true)`;
    return work(tx);
  }, limits);
}

/** Sees every business. Only for login, sessions, super admin and cleanup code. */
export function withSystem<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
  return client().$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.system', 'on', true)`;
    return work(tx);
  }, limits);
}

/** No scope: row-level security hides all business data. */
export function unscoped() {
  return client();
}
