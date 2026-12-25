import { AppShell } from "@/components/app-shell";
import { menuCounts } from "@/server/app/dashboard";
import { requireBusinessUser } from "@/server/auth/session";
import { withBusiness } from "@/server/db";

/** Draws the frame only. Every page and action checks its own permission. */
export default async function BusinessLayout({ children }: { children: React.ReactNode }) {
  const user = await requireBusinessUser();
  return <AppShell user={user} counts={await withBusiness(user.business.id, (tx) => menuCounts(tx, user))}>{children}</AppShell>;
}
