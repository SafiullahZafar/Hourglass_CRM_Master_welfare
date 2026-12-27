import { CalendarDays, FileBarChart, type LucideIcon, Mail, MessageCircle, MessageSquareText, Moon, Phone, Plug } from "lucide-react";
import type { Metadata } from "next";
import { ActionForm } from "@/components/form";
import { Badge, Notice, PageHeader } from "@/components/ui";
import { formatDateTime } from "@/lib/dates";
import { CONNECTORS } from "@/lib/options";
import { runConnector } from "@/server/app/actions/admin";
import { requirePermission } from "@/server/auth/session";
import { withBusiness } from "@/server/db";

export const metadata: Metadata = { title: "Connections" };
const icons: Record<string, LucideIcon> = { "Circle Cloud": Phone, "Microsoft 365": Mail, "Tawk.to": MessageCircle, SMS: MessageSquareText, Eventbrite: CalendarDays, "Out-of-hours service": Moon, Reporting: FileBarChart };

export default async function ConnectionsPage() {
  const user = await requirePermission("connection.manage");
  const runs = await withBusiness(user.business.id, (tx) => tx.connectorRun.findMany({ orderBy: { createdAt: "desc" }, distinct: ["connector"] }));
  return (
    <>
      <PageHeader title="Connections" intro="Other systems Hourglass uses." />
      <Notice tone="amber" icon={Plug} title="Practice mode">None of these are connected yet. A practice run only writes a line in this system, and nothing leaves it.</Notice>
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {CONNECTORS.map(([name, purpose]) => {
          const last = runs.find((r) => r.connector === name);
          const Icon = icons[name];
          return (
            <li key={name} className="flex flex-col rounded-2xl border border-line bg-surface p-5 shadow-card">
              <div className="mb-4 flex items-start justify-between"><span className="flex size-11 items-center justify-center rounded-xl bg-brand-soft text-ink"><Icon className="size-5" aria-hidden /></span><Badge tone={!last ? "neutral" : last.status === "SUCCESS" ? "green" : "red"}>{!last ? "Not run yet" : last.status === "SUCCESS" ? "Practice run worked" : "Practice run failed"}</Badge></div>
              <h2 className="text-lg font-bold">{name}</h2><p className="text-muted">{purpose}</p>
              <p className="mb-5 mt-3 flex-1 text-sm text-muted">{last ? `${formatDateTime(last.createdAt)}. ${last.detail}` : "Run a practice to see the result here."}</p>
              <ActionForm action={runConnector} small variant="secondary" submitLabel={last?.status === "FAILED" ? "Try again" : "Practice run"} className=""><input type="hidden" name="connector" value={name} /></ActionForm>
            </li>
          );
        })}
      </ul>
    </>
  );
}
