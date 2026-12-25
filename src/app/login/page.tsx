import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { FormPage } from "@/components/form-page";
import { TextField } from "@/components/text-field";
import { loginAction } from "@/server/auth/actions";
import { homeFor } from "@/server/auth/service";
import { getCurrentUser } from "@/server/auth/session";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect(homeFor(user));
  return (
    <FormPage title="Sign in" intro="Use the account your administrator gave you.">
      <ActionForm action={loginAction} submitLabel="Sign in">
        <TextField label="Email" name="email" type="email" autoComplete="username" />
        <TextField label="Password" name="password" type="password" autoComplete="current-password" />
      </ActionForm>
    </FormPage>
  );
}
