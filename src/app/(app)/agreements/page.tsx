import type { Metadata } from "next";
import { ActionForm } from "@/components/form";
import { Badge, Card, Empty, LinkButton, PageHeader, Table, Two } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import { money } from "@/lib/options";
import { acceptAgreement, createInvoice } from "@/server/app/actions/operations";
import { can, requirePermission } from "@/server/auth/session";
import { withBusiness } from "@/server/db";

export const metadata: Metadata = { title: "Agreements" };

export default async function AgreementsPage() {
  const user = await requirePermission("agreement.manage");
  const rows = await withBusiness(user.business.id, (tx) => tx.agreement.findMany({ orderBy: { createdAt: "desc" }, include: { invoice: { select: { id: true, number: true } } } }));
  const invoices = can(user, "invoice.manage");
  return (
    <>
      <PageHeader title="Agreements" intro="What was promised, to whom, and at what price. The price is fixed when the agreement is made."><LinkButton href="/training" variant="secondary">Start from a booking</LinkButton></PageHeader>
      <Card flush>
        <Table caption="Service agreements" columns={["Organisation", { label: "What is provided", hide: "xl" }, { label: "Dates", hide: "lg" }, { label: "Value", end: true }, { label: "Status", hide: "md" }, { label: "Next step", hidden: true, end: true }]} empty={<Empty title="No agreements yet">Create one from a confirmed training booking.</Empty>}
          rows={rows.map((a) => ({ key: a.id, cells: [
            <Two key="o" sub={a.reference}>{a.organisation}</Two>, <span key="d" className="block max-w-sm">{a.deliverables}</span>, <span key="t">{formatDate(a.startsAt)}<span className="block text-sm text-muted">to {formatDate(a.endsAt)}</span></span>, <Two key="v" sub={`${a.seats} × ${money(a.unitPence)}`}>{money(a.seats * a.unitPence)}</Two>,
            <Badge key="s" tone={a.status === "ACCEPTED" ? "green" : "amber"}>{a.status === "ACCEPTED" ? "Accepted" : "Draft"}</Badge>,
            <span key="n" className="flex justify-end">{a.status === "DRAFT" ? <ActionForm action={acceptAgreement} small variant="secondary" submitLabel="Mark accepted" className=""><input type="hidden" name="id" value={a.id} /></ActionForm>
              : a.invoice && invoices ? <LinkButton href={`/invoices/${a.invoice.id}`} small variant="secondary">{a.invoice.number}</LinkButton>
              : invoices ? <ActionForm action={createInvoice} small submitLabel="Create invoice" className=""><input type="hidden" name="agreementId" value={a.id} /></ActionForm> : null}</span>,
          ] }))} />
      </Card>
    </>
  );
}
