"use server";

import { z } from "zod";
import type { FormState } from "@/lib/form-state";
import { invoiceTotals, money, NATIONS } from "@/lib/options";
import type { Tx } from "../../db";
import { nextReference, run, UserError } from "../action";
import { checked, choice, day, email, id, maybeId, pounds, text, time, whole } from "../fields";

export async function saveAgency(_: FormState, form: FormData) {
  const schema = z.object({ id: maybeId, name: text(120), service: text(120), nation: choice(NATIONS), area: text(120), hours: text(120), contact: text(200), eligibility: text(300), active: checked });
  return run(form, { permission: "directory.edit", schema, audit: "agency.save", target: "Agency" }, async ({ tx, data: { id: agencyId, ...data }, businessId }) => {
    const values = { ...data, verifiedAt: new Date() };
    const saved = agencyId ? await tx.agency.update({ where: { id: agencyId }, data: values }) : await tx.agency.create({ data: { ...values, businessId } });
    return { message: "Agency saved and marked as checked today", targetId: saved.id };
  });
}

/** Locks the session, so two bookings at once cannot sell the same seats. */
async function seatsLeft(tx: Tx, sessionId: string) {
  await tx.$queryRaw`SELECT 1 FROM "TrainingSession" WHERE "id" = ${sessionId}::uuid FOR UPDATE`;
  const session = await tx.trainingSession.findUnique({ where: { id: sessionId } });
  if (!session) throw new UserError("That session does not exist.");
  const { _sum } = await tx.booking.aggregate({ where: { sessionId, status: "CONFIRMED" }, _sum: { seats: true } });
  return { session, left: session.capacity - (_sum.seats ?? 0) };
}

export async function addSession(_: FormState, form: FormData) {
  const schema = z.object({ title: text(120), trainer: text(120), venue: text(120), startsAt: time, endsAt: time, capacity: whole(1, 500), pricePence: pounds }).refine((v) => v.endsAt > v.startsAt, { path: ["endsAt"], message: "This must be after the start" });
  return run(form, { permission: "training.manage", schema, audit: "training.create", target: "TrainingSession" }, async ({ tx, data, businessId }) => {
    const saved = await tx.trainingSession.create({ data: { ...data, businessId } });
    return { message: "Session added", targetId: saved.id };
  });
}

export async function addBooking(_: FormState, form: FormData) {
  const schema = z.object({ sessionId: id, organisation: text(120), contactName: text(120), contactEmail: email, seats: whole(1, 500), waitlist: checked });
  return run(form, { permission: "training.manage", schema, audit: "booking.create", target: "Booking" }, async ({ tx, data: { waitlist, ...data }, businessId }) => {
    const { left } = await seatsLeft(tx, data.sessionId);
    if (data.seats > left && !waitlist) throw new UserError(`Only ${left} seat${left === 1 ? " is" : "s are"} left. Tick the waiting list option to add them there.`);
    const status = data.seats > left ? "WAITLIST" : "CONFIRMED";
    const saved = await tx.booking.create({ data: { ...data, businessId, status, reference: await nextReference(tx, businessId, "BK") } });
    return { message: status === "CONFIRMED" ? `${data.seats} seats booked` : "Added to the waiting list", targetId: saved.id };
  });
}

export async function changeBooking(_: FormState, form: FormData) {
  const schema = z.object({ id, change: z.enum(["CANCEL", "PROMOTE"]) });
  return run(form, { permission: "training.manage", schema, audit: "booking.change", target: "Booking" }, async ({ tx, data }) => {
    const booking = await tx.booking.findUnique({ where: { id: data.id }, include: { agreement: true } });
    if (!booking || booking.status === "CANCELLED") throw new UserError("This booking is already cancelled.");
    if (data.change === "CANCEL") {
      if (booking.agreement) throw new UserError("This booking has an agreement, so it cannot be cancelled here.");
      await tx.booking.update({ where: { id: booking.id }, data: { status: "CANCELLED" } });
      return { message: "Booking cancelled and seats released", targetId: booking.id };
    }
    const { left } = await seatsLeft(tx, booking.sessionId);
    if (booking.status !== "WAITLIST" || booking.seats > left) throw new UserError(`This booking needs ${booking.seats} seats and ${left} are free.`);
    await tx.booking.update({ where: { id: booking.id }, data: { status: "CONFIRMED" } });
    return { message: "Moved from the waiting list to confirmed", targetId: booking.id };
  });
}

export async function recordAttendance(_: FormState, form: FormData) {
  return run(form, { permission: "training.manage", schema: z.object({ id, attended: whole(0, 500) }), audit: "booking.attendance", target: "Booking" }, async ({ tx, data }) => {
    const booking = await tx.booking.findFirst({ where: { id: data.id, status: "CONFIRMED" } });
    if (!booking) throw new UserError("Only confirmed bookings have attendance.");
    if (data.attended > booking.seats) throw new UserError(`Only ${booking.seats} seats were booked.`);
    await tx.booking.update({ where: { id: booking.id }, data: { attended: data.attended } });
    return { message: "Attendance saved", targetId: booking.id };
  });
}

export async function createAgreement(_: FormState, form: FormData) {
  return run(form, { permission: "agreement.manage", schema: z.object({ bookingId: id, deliverables: text(1000) }), audit: "agreement.create", target: "Agreement" }, async ({ tx, data, businessId }) => {
    const booking = await tx.booking.findFirst({ where: { id: data.bookingId, status: "CONFIRMED" }, include: { session: true, agreement: true } });
    if (!booking) throw new UserError("Choose a confirmed booking.");
    if (booking.agreement) throw new UserError("This booking already has an agreement.");
    // The price is copied, so later changes to the session do not alter the agreement.
    const saved = await tx.agreement.create({
      data: { businessId, bookingId: booking.id, organisation: booking.organisation, seats: booking.seats, unitPence: booking.session.pricePence, deliverables: data.deliverables, startsAt: new Date(), endsAt: booking.session.endsAt, reference: await nextReference(tx, businessId, "AG") },
    });
    return { message: `${saved.reference} created`, targetId: saved.id };
  });
}

export async function acceptAgreement(_: FormState, form: FormData) {
  return run(form, { permission: "agreement.manage", schema: z.object({ id }), audit: "agreement.accept", target: "Agreement" }, async ({ tx, data }) => {
    const { count } = await tx.agreement.updateMany({ where: { id: data.id, status: "DRAFT" }, data: { status: "ACCEPTED", acceptedAt: new Date() } });
    if (!count) throw new UserError("This agreement is not a draft.");
    return { message: "Agreement marked as accepted", targetId: data.id };
  });
}

export async function createInvoice(_: FormState, form: FormData) {
  return run(form, { permission: "invoice.manage", schema: z.object({ agreementId: id }), audit: "invoice.create", target: "Invoice" }, async ({ tx, data, businessId }) => {
    const agreement = await tx.agreement.findFirst({ where: { id: data.agreementId, status: "ACCEPTED" }, include: { invoice: true } });
    if (!agreement) throw new UserError("Only accepted agreements can be invoiced.");
    const invoice = agreement.invoice ?? (await tx.invoice.create({
      data: { businessId, agreementId: agreement.id, organisation: agreement.organisation, description: "Training places", quantity: agreement.seats, unitPence: agreement.unitPence, number: await nextReference(tx, businessId, "INV") },
    }));
    return { redirectTo: `/invoices/${invoice.id}`, targetId: invoice.id };
  });
}

export async function issueInvoice(_: FormState, form: FormData) {
  return run(form, { permission: "invoice.manage", schema: z.object({ id, discountPence: pounds, taxPercent: whole(0, 100), dueAt: day }), audit: "invoice.issue", target: "Invoice" }, async ({ tx, data }) => {
    const invoice = await tx.invoice.findUnique({ where: { id: data.id } });
    if (!invoice || invoice.status !== "DRAFT") throw new UserError("This invoice has already been issued.");
    if (data.discountPence > invoice.quantity * invoice.unitPence) throw new UserError("The discount is more than the invoice.");
    if (data.dueAt.getTime() < Date.now() - 86_400_000) throw new UserError("The due date has already passed.");
    await tx.invoice.updateMany({ where: { id: invoice.id, status: "DRAFT" }, data: { status: "ISSUED", discountPence: data.discountPence, taxBasisPoints: data.taxPercent * 100, issuedAt: new Date(), dueAt: data.dueAt } });
    return { message: "Invoice issued. Nothing was emailed.", targetId: invoice.id };
  });
}

export async function recordPayment(_: FormState, form: FormData) {
  return run(form, { permission: "invoice.manage", schema: z.object({ id, reference: text(60), amountPence: pounds.refine((v) => v > 0, "Enter more than zero") }), audit: "invoice.payment", target: "Invoice" }, async ({ tx, data, businessId }) => {
    await tx.$queryRaw`SELECT 1 FROM "Invoice" WHERE "id" = ${data.id}::uuid FOR UPDATE`;
    const invoice = await tx.invoice.findFirst({ where: { id: data.id, status: "ISSUED" }, include: { payments: true } });
    if (!invoice) throw new UserError("Only issued invoices can be paid.");
    const { balance } = invoiceTotals(invoice);
    if (data.amountPence > balance) throw new UserError(`The balance is only ${money(balance)}.`);
    await tx.payment.create({ data: { businessId, invoiceId: invoice.id, reference: data.reference, amountPence: data.amountPence } });
    return { message: `${money(data.amountPence)} recorded`, targetId: invoice.id };
  });
}

export async function voidInvoice(_: FormState, form: FormData) {
  return run(form, { permission: "invoice.manage", schema: z.object({ id, reason: text(500) }), audit: "invoice.void", target: "Invoice" }, async ({ tx, data }) => {
    await tx.$queryRaw`SELECT 1 FROM "Invoice" WHERE "id" = ${data.id}::uuid FOR UPDATE`;
    const { count } = await tx.invoice.updateMany({ where: { id: data.id, status: { in: ["DRAFT", "ISSUED"] }, payments: { none: {} } }, data: { status: "VOID", voidReason: data.reason } });
    if (!count) throw new UserError("An invoice with payments cannot be voided.");
    return { message: "Invoice voided", targetId: data.id };
  });
}

export async function addActivity(_: FormState, form: FormData) {
  return run(form, { permission: "activity.manage", schema: z.object({ title: text(120), type: text(60), nation: choice(NATIONS), location: text(120), startsAt: time, attendees: whole(0, 100_000) }), audit: "activity.create", target: "Activity" }, async ({ tx, data, businessId }) => {
    const saved = await tx.activity.create({ data: { ...data, businessId } });
    return { message: "Event added", targetId: saved.id };
  });
}

export async function changeResources(_: FormState, form: FormData) {
  return run(form, { permission: "activity.manage", schema: z.object({ activityId: id, resource: text(80), change: whole(-100_000, 100_000).refine((v) => v !== 0, "Enter a number other than zero"), reason: text(300) }), audit: "activity.resources", target: "Activity" }, async ({ tx, data, businessId }) => {
    await tx.$queryRaw`SELECT 1 FROM "Activity" WHERE "id" = ${data.activityId}::uuid FOR UPDATE`;
    if (!(await tx.activity.findUnique({ where: { id: data.activityId } }))) throw new UserError("That event does not exist.");
    const { _sum } = await tx.resourceEntry.aggregate({ where: { activityId: data.activityId, resource: data.resource }, _sum: { change: true } });
    if ((_sum.change ?? 0) + data.change < 0) throw new UserError(`Only ${_sum.change ?? 0} were recorded, so the total cannot go below zero.`);
    await tx.resourceEntry.create({ data: { ...data, businessId } });
    return { message: "Resources updated", targetId: data.activityId };
  });
}
