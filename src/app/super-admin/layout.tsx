import { AppShell } from "@/components/app-shell";
import { requireSuperAdmin } from "@/server/auth/session";

export default async function SuperAdminLayout({ children }: { children: React.ReactNode }) {
  return <AppShell user={await requireSuperAdmin()}>{children}</AppShell>;
}
