import { FlaskConical } from "lucide-react";
import type { Metadata } from "next";
import { OpenButton } from "@/components/platform";
import { Card, Empty, PageHeader, Table } from "@/components/ui";
import { ago, formatDateTime } from "@/lib/dates";
import { requireSuperAdmin } from "@/server/auth/session";
import { withSystem } from "@/server/db";

export const metadata: Metadata = { title: "Demos" };

export default async function DemosPage() {
  await requireSuperAdmin();
  const demos = await withSystem((tx) => tx.business.findMany({ where: { kind: "DEMO", expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" }, select: { id: true, name: true, createdAt: true, expiresAt: true, auditLogs: { orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } } } }));
  return (
    <>
      <PageHeader title="Demos" intro="Workspaces opened by visitors, with made-up data. Each one is deleted after 24 hours." />
      <Card flush>
        <Table caption="Demos open now" columns={["Name", { label: "Started", hide: "md" }, { label: "Last used", hide: "md" }, "Deleted", { label: "Open", hidden: true, end: true }]} empty={<Empty title="No demos are open" icon={FlaskConical} />}
          rows={demos.map((d) => ({ key: d.id, cells: [<span key="n" className="font-semibold">{d.name}</span>, formatDateTime(d.createdAt), d.auditLogs[0] ? ago(d.auditLogs[0].createdAt) : "Not yet", formatDateTime(d.expiresAt), <span key="a" className="flex justify-end"><OpenButton id={d.id} name={d.name} /></span>] }))} />
      </Card>
    </>
  );
}
