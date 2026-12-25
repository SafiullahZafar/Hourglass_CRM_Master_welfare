import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { requireSuperAdmin } from "@/server/auth/session";
import { withSystem } from "@/server/db";

export const metadata: Metadata = { title: "Super admin" };

export default async function SuperAdminPage() {
  const user = await requireSuperAdmin();
  const businesses = await withSystem((tx) =>
    tx.business.findMany({
      where: { kind: "REAL" },
      orderBy: { name: "asc" },
      select: { id: true, name: true, status: true, _count: { select: { users: true } } },
    }),
  );
  return (
    <AppShell brand="Safeguarding CRM" userName={user.name} title="Businesses">
      {businesses.length === 0 ? (
        <p>No businesses yet.</p>
      ) : (
        <table className="w-full border border-slate-200 bg-white text-left">
          <thead>
            <tr className="border-b border-slate-200">
              <th scope="col" className="px-4 py-3">Name</th>
              <th scope="col" className="px-4 py-3">Status</th>
              <th scope="col" className="px-4 py-3">Users</th>
            </tr>
          </thead>
          <tbody>
            {businesses.map((b) => (
              <tr key={b.id} className="border-b border-slate-100 last:border-0">
                <td className="px-4 py-3">{b.name}</td>
                <td className="px-4 py-3">{b.status === "ACTIVE" ? "Active" : "Blocked"}</td>
                <td className="px-4 py-3">{b._count.users}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </AppShell>
  );
}
