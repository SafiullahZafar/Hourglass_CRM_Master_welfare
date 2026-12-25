import { FlaskConical } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm, Field } from "@/components/form";
import { FormPage } from "@/components/form-page";
import { button } from "@/components/ui";
import { loginAction } from "@/server/auth/actions";
import { homeFor } from "@/server/auth/service";
import { getCurrentUser } from "@/server/auth/session";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect(homeFor(user));
  return (
    <FormPage
      title="Sign in"
      intro="Use the account your administrator gave you."
      footer={
        <div className="mt-10 border-t border-line pt-8">
          <p className="font-bold">Just looking around?</p>
          <p className="mb-4 mt-1 text-muted">Open a private demo with made-up data. No account needed.</p>
          <Link href="/demo" className={`${button("secondary")} w-full`}><FlaskConical className="size-5 text-teal" aria-hidden />Try demo</Link>
        </div>
      }
    >
      <ActionForm action={loginAction} submitLabel="Sign in" full>
        <Field label="Email" name="email" type="email" autoComplete="username" />
        <Field label="Password" name="password" type="password" autoComplete="current-password" />
      </ActionForm>
    </FormPage>
  );
}
