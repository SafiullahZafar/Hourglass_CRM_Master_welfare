import { CheckCircle2, CircleAlert, FileText, PoundSterling } from "lucide-react";
import type { Metadata } from "next";
import { InvoiceBadge, invoiceState } from "@/components/invoice-badge";
import { Card, Empty, LinkButton, PageHeader, StatGrid, StatTile, Table, Tabs, TextLink } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import { invoiceTotals, money } from "@/lib/options";
import type { Search } from "@/server/app/queries";
import { requirePermission } from "@/server/auth/session";
import { withBusiness } from "@/server/db";

export const metadata: Metadata = { title: "Invoices" };
const VIEWS = [["all", "All"], ["OVERDUE", "Overdue"], ["UNPAID", "Unpaid"], ["PART", "Part paid"], ["PAID", "Paid"], ["DRAFT", "Draft"], ["VOID", "Void"]] as const;

export default async function InvoicesPage({ searchParams }: { searchParams: Search }) {
  const user = await requirePermission("invoice.manage");
  const wanted = (await searchParams).view;
  const view = VIEWS.find(([v]) => v === wanted)?.[0] ?? "all";
  const all = (await withBusiness(user.business.id, (tx) => tx.invoice.findMany({ orderBy: { number: "desc" }, include: { payments: true } }))).map((i) => ({ ...i, ...invoiceTotals(i), state: invoiceState(i) }));
  const rows = all.filter((i) => view === "all" || i.state === view);
  const issued = all.filter((i) => i.status === "ISSUED");
  const sum = (list: typeof all, key: "total" | "paid" | "balance") => money(list.reduce((n, i) => n + i[key], 0));
  return (
    <>
      <PageHeader title="Invoices" intro="Amounts are worked out from accepted agreements. Nothing is emailed or charged."><LinkButton href="/agreements" variant="secondary">Start from an agreement</LinkButton></PageHeader>
      <StatGrid>
        <StatTile icon={FileText} label="Invoiced" value={sum(issued, "total")} /><StatTile icon={CheckCircle2} label="Paid" value={sum(issued, "paid")} tone="green" />
        <StatTile icon={PoundSterling} label="Still owed" value={sum(issued, "balance")} tone="blue" /><StatTile icon={CircleAlert} label="Overdue" value={sum(all.filter((i) => i.state === "OVERDUE"), "balance")} tone="red" />
      </StatGrid>
      <Tabs label="Invoice status" items={VIEWS.map(([v, label]) => ({ href: `/invoices?view=${v}`, label, active: view === v, count: v === "all" ? all.length : all.filter((i) => i.state === v).length }))} />
      <Card flush>
        <Table caption="Invoices" columns={["Invoice", { label: "Issued", hide: "lg" }, { label: "Due", hide: "md" }, { label: "Total", end: true, hide: "md" }, { label: "Balance", end: true }, "Status"]} empty={<Empty title="No invoices here" />}
          rows={rows.map((i) => ({ key: i.id, cells: [<TextLink key="n" href={`/invoices/${i.id}`} sub={i.number}>{i.organisation}</TextLink>, formatDate(i.issuedAt), formatDate(i.dueAt), money(i.total), <strong key="b">{i.status === "VOID" ? "None" : money(i.balance)}</strong>, <InvoiceBadge key="s" invoice={i} />] }))} />
      </Card>
    </>
  );
}
