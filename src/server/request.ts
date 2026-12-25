import "server-only";
import { headers } from "next/headers";
import type { RequestInfo } from "./audit";
import { getEnv } from "./env";

/** Each trusted proxy appends one address, so anything further left may be forged by the visitor. */
export function clientIp(forwardedFor: string | null, trustedHops: number): string {
  if (trustedHops === 0) return "direct";
  const parts = (forwardedFor ?? "").split(",").map((p) => p.trim()).filter(Boolean);
  return parts.at(-trustedHops)?.slice(0, 64) ?? "unknown";
}

export async function getRequestInfo(): Promise<RequestInfo> {
  const h = await headers();
  return {
    ip: clientIp(h.get("x-forwarded-for"), getEnv().TRUSTED_PROXY_HOPS),
    userAgent: (h.get("user-agent") ?? "unknown").slice(0, 300),
  };
}
