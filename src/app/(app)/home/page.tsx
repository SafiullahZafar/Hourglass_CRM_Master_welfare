import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { requireBusinessUser } from "@/server/auth/session";

export const metadata: Metadata = { title: "My day" };

export default async function HomePage() {
  const user = await requireBusinessUser();
  return (
    <AppShell brand={user.business.name} userName={user.name} title="My day">
      <p>You are signed in. Employees, roles and casework will appear here as they are built.</p>
    </AppShell>
  );
}
