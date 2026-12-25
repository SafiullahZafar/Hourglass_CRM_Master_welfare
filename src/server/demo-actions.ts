"use server";

import { redirect } from "next/navigation";
import type { FormState } from "@/lib/form-state";
import { readDemoCookie, readSessionCookie, setDemoCookie, setSessionCookie } from "./auth/session";
import { enterDemo } from "./demo";
import { getRequestInfo } from "./request";

export async function enterDemoAction(_state: FormState, form: FormData): Promise<FormState> {
  const result = await enterDemo(form.get("role"), await readDemoCookie(), await readSessionCookie(), await getRequestInfo());
  if (!result.ok) return { error: result.error };
  await setDemoCookie(result.demoToken, result.expiresAt);
  await setSessionCookie(result.sessionToken);
  redirect("/home");
}
