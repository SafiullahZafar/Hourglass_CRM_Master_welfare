import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { FormPage } from "@/components/form-page";
import { TextField } from "@/components/text-field";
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
      <ActionForm action={changePasswordAction} submitLabel="Save new password">
        <TextField label="Current password" name="currentPassword" type="password" autoComplete="current-password" />
        <TextField label="New password" name="newPassword" type="password" autoComplete="new-password" minLength={12} hint="At least 12 characters." />
        <TextField label="Repeat new password" name="confirmPassword" type="password" autoComplete="new-password" />
      </ActionForm>
    </FormPage>
  );
}
