"use server";

import { redirect } from "next/navigation";
import type { FormState } from "@/lib/form-state";
import { getRequestInfo } from "../request";
import { changePassword, login, logout } from "./service";
import { clearSessionCookie, readSessionCookie, requireSignedIn, setSessionCookie } from "./session";

export async function loginAction(_state: FormState, form: FormData): Promise<FormState> {
  const input = { email: form.get("email"), password: form.get("password") };
  const result = await login(input, await getRequestInfo(), await readSessionCookie());
  if (!result.ok) {
    return {
      error:
        result.reason === "rate_limited"
          ? "Too many attempts. Try again in 15 minutes."
          : "The email or password is not correct.",
    };
  }
  await setSessionCookie(result.token);
  redirect(result.redirectTo);
}

export async function changePasswordAction(_state: FormState, form: FormData): Promise<FormState> {
  const user = await requireSignedIn();
  const input = {
    currentPassword: form.get("currentPassword"),
    newPassword: form.get("newPassword"),
    confirmPassword: form.get("confirmPassword"),
  };
  const result = await changePassword(user, input, await getRequestInfo());
  if (!result.ok) return { error: result.message };
  await setSessionCookie(result.token);
  redirect(result.redirectTo);
}

export async function logoutAction() {
  await logout(await readSessionCookie(), await getRequestInfo());
  await clearSessionCookie();
  redirect("/login");
}
