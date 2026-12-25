import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Area, Field, FormDialog, FormGrid } from "@/components/form";
import { InvoiceBadge } from "@/components/invoice-badge";
import { Logo } from "@/components/logo";
import { PrintButton } from "@/components/print-button";
import { Card, Empty, PageHeader } from "@/components/ui";
import { addDays, formatDate, formatDateTime, toDateInput } from "@/lib/dates";
import { invoiceTotals, money } from "@/lib/options";
import { issueInvoice, recordPayment, voidInvoice } from "@/server/app/actions/operations";
import { isUuid } from "@/server/app/queries";
import { requirePermission } from "@/server/auth/session";
import { withBusiness } from "@/server/db";

export const metadata: Metadata = { title: "Invoice" };

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("invoice.manage");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const i = await withBusiness(user.business.id, (tx) => tx.invoice.findUnique({ where: { id }, include: { payments: { orderBy: { createdAt: "asc" } }, agreement: { select: { reference: true } } } }));
  if (!i) notFound();
  const t = invoiceTotals(i);
  const hidden = <input type="hidden" name="id" value={id} />;
  const lines: [string, string][] = [["Subtotal", money(t.subtotal)], ...(i.discountPence ? [["Discount", `-${money(i.discountPence)}`] as [string, string]] : []), [`Tax (${i.taxBasisPoints / 100}%)`, money(t.tax)], ["Total", money(t.total)], ["Paid", money(t.paid)]];
  return (
    <>
      <div className="no-print">
        <PageHeader title={i.number} back={["/invoices", "Invoices"]} intro={i.organisation}>
          <PrintButton />
          {!i.payments.length && ["DRAFT", "ISSUED"].includes(i.status) && <FormDialog trigger="Void" title={`Void ${i.number}`} intro="The number is kept, but nothing is owed." action={voidInvoice} submitLabel="Void invoice" variant="danger">{hidden}<Area name="reason" label="Reason" maxLength={500} /></FormDialog>}
          {i.status === "DRAFT" && <FormDialog triggerVariant="primary" trigger="Issue invoice" title={`Issue ${i.number}`} intro="Amounts cannot change after this." action={issueInvoice} submitLabel="Issue invoice">{hidden}<FormGrid><Field name="discountPence" label="Discount (£)" inputMode="decimal" defaultValue="0.00" /><Field name="taxPercent" label="Tax (%)" type="number" min={0} max={100} defaultValue={0} hint="Sample setting. Check with your accountant." /><Field name="dueAt" label="Payment due" type="date" defaultValue={toDateInput(addDays(30))} /></FormGrid></FormDialog>}
          {i.status === "ISSUED" && t.balance > 0 && <FormDialog triggerVariant="primary" trigger="Record payment" title="Record a payment" intro={`${money(t.balance)} is still owed.`} action={recordPayment} submitLabel="Record payment">{hidden}<FormGrid><Field name="amountPence" label="Amount (£)" inputMode="decimal" defaultValue={(t.balance / 100).toFixed(2)} /><Field name="reference" label="Payment reference" maxLength={60} /></FormGrid></FormDialog>}
        </PageHeader>
      </div>
      <div className="grid items-start gap-6 xl:grid-cols-[1fr_20rem]">
        <article className="rounded-2xl border border-line bg-white p-6 shadow-card sm:p-10 print:border-0 print:p-0 print:shadow-none">
          <header className="mb-10 flex flex-wrap items-start justify-between gap-6"><Logo /><div className="sm:text-right"><p className="text-2xl font-bold">Invoice</p><p className="text-muted">{i.number}</p><div className="mt-2"><InvoiceBadge invoice={i} /></div></div></header>
          {user.business.isDemo && <p className="mb-8 rounded-lg border-2 border-dashed border-amber-400 bg-amber-50 py-2 text-center font-bold text-amber-900">Demo. No payment is due.</p>}
          {i.status === "VOID" && <p className="mb-8 rounded-lg bg-red-50 px-4 py-3 text-red-900"><strong>Void.</strong> {i.voidReason}</p>}
          <dl className="mb-10 grid gap-5 sm:grid-cols-4">{[["For", i.organisation], ["Agreement", i.agreement.reference], ["Issued", formatDate(i.issuedAt)], ["Due", formatDate(i.dueAt)]].map(([k, v]) => <div key={k}><dt className="text-sm text-muted">{k}</dt><dd className="font-semibold">{v}</dd></div>)}</dl>
          <table className="w-full text-left"><thead><tr className="border-b-2 border-navy"><th className="py-2.5">Description</th><th className="py-2.5 text-right">Quantity</th><th className="hidden py-2.5 text-right sm:table-cell">Price</th><th className="py-2.5 text-right">Amount</th></tr></thead>
            <tbody><tr className="border-b border-line"><td className="py-4">{i.description}</td><td className="py-4 text-right">{i.quantity}</td><td className="hidden py-4 text-right sm:table-cell">{money(i.unitPence)}</td><td className="py-4 text-right">{money(t.subtotal)}</td></tr></tbody></table>
          <dl className="ml-auto mt-6 max-w-xs space-y-2">{lines.map(([k, v]) => <div key={k} className={`flex justify-between ${k === "Total" ? "border-t border-line pt-2 font-bold" : ""}`}><dt>{k}</dt><dd>{v}</dd></div>)}<div className="flex justify-between border-t-2 border-navy pt-3 text-xl font-bold"><dt>Balance</dt><dd>{i.status === "VOID" ? money(0) : money(t.balance)}</dd></div></dl>
        </article>
        <Card title="Payments" flush className="no-print">{i.payments.length ? <ul>{i.payments.map((p) => <li key={p.id} className="flex justify-between gap-3 border-b border-line px-5 py-3.5 last:border-0"><span><span className="font-semibold">{p.reference}</span><span className="block text-sm text-muted">{formatDateTime(p.createdAt)}</span></span><strong>{money(p.amountPence)}</strong></li>)}</ul> : <Empty title="No payments yet" />}</Card>
      </div>
    </>
  );
}
