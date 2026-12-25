import type { Metadata } from "next";
import { ActionForm, Field } from "@/components/form";
import { FormPage } from "@/components/form-page";
import { changePasswordAction } from "@/server/auth/actions";
import { requireSignedIn } from "@/server/auth/session";

export const metadata: Metadata = { title: "Change password" };

export default async function ChangePasswordPage() {
  const user = await requireSignedIn();
  return (
    <FormPage
      title="Change password"
      intro={
        user.mustChangePassword
          ? "Your password is temporary. Choose your own to continue."
          : "This signs you out on all your other devices."
      }
    >
      <ActionForm action={changePasswordAction} submitLabel="Save new password" full>
        <Field label="Current password" name="currentPassword" type="password" autoComplete="current-password" />
        <Field label="New password" name="newPassword" type="password" autoComplete="new-password" minLength={12} hint="At least 12 characters." />
        <Field label="Repeat new password" name="confirmPassword" type="password" autoComplete="new-password" />
      </ActionForm>
    </FormPage>
  );
}
