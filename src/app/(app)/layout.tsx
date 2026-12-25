import { AppShell } from "@/components/app-shell";
import { requireBusinessUser } from "@/server/auth/session";

/** Draws the frame only. Every page and action checks its own permission. */
export default async function BusinessLayout({ children }: { children: React.ReactNode }) {
  return <AppShell user={await requireBusinessUser()}>{children}</AppShell>;
}
