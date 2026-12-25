const LABELS: Record<string, string> = {
  "auth.login": "Signed in", "auth.logout": "Signed out", "auth.password_change": "Changed password", "auth.rate_limited": "Too many sign-in attempts", "demo.enter": "Opened the demo", "page.open": "Tried to open a page",
  "inbox.claim": "Claimed an enquiry", "inbox.release": "Released an enquiry", "inbox.duplicate": "Marked a duplicate", "inbox.simulate": "Added a practice call", "interaction.create": "Logged an interaction", "interaction.link": "Linked an interaction",
  "person.create": "Added a person", "person.view": "Opened a person record", "person.update": "Changed person details", "person.contact_safety": "Changed contact safety", "person.sensitive_update": "Changed sensitive details", "person.consent": "Recorded consent", "person.relationship": "Added a relationship",
  "case.view": "Opened a case", "case.note": "Added a case note", "case.participant": "Added a person to a case", "case.allocate_assessor": "Chose an assessor", "case.assign": "Assigned a case", "case.transfer": "Moved a case", "case.request_casework": "Asked for casework", "case.outcome": "Saved outcome answers", "case.request_closure": "Asked to close a case", "case.close": "Reviewed a closure",
  "assessment.submit": "Sent a risk assessment", "assessment.review": "Reviewed a risk assessment", "referral.create": "Recorded a referral", "referral.update": "Updated a referral", "task.create": "Added a task", "task.finish": "Finished a task", "task.reschedule": "Moved a task",
  "agency.save": "Saved an agency", "training.create": "Added a training session", "booking.create": "Booked seats", "booking.change": "Changed a booking", "booking.attendance": "Recorded attendance", "agreement.create": "Created an agreement", "agreement.accept": "Accepted an agreement",
  "invoice.create": "Created an invoice", "invoice.issue": "Issued an invoice", "invoice.payment": "Recorded a payment", "invoice.void": "Voided an invoice", "activity.create": "Added an event", "activity.resources": "Changed resources",
  "user.create": "Added an employee", "user.update": "Changed an employee", "user.status": "Blocked or unblocked an employee", "user.password_reset": "Reset a password", "role.save": "Saved a role", "role.delete": "Deleted a role",
  "form.create": "Added a form field", "form.status": "Published or retired a field", "connection.test": "Ran a practice connection", "governance.create": "Added an information request", "governance.advance": "Moved an information request", "governance.retention": "Saved a retention rule", "report.export": "Downloaded a report",
  "platform.view": "Opened the business to view it", "platform.leave": "Finished viewing the business",
  "business.create": "Created a business", "business.update": "Changed a business", "business.status": "Blocked or unblocked a business", "owner.create": "Added an owner", "owner.status": "Blocked or unblocked an owner",
};
export const auditLabel = (action: string) => LABELS[action] ?? action;

/** A short "Chrome on Windows" from a browser's user agent. */
export function browserName(agent: string) {
  const browser = /Edg\//.test(agent) ? "Edge" : /Firefox\//.test(agent) ? "Firefox" : /Chrome\//.test(agent) ? "Chrome" : /Safari\//.test(agent) ? "Safari" : "Other browser";
  const system = /Windows/.test(agent) ? "Windows" : /Android/.test(agent) ? "Android" : /iPhone|iPad/.test(agent) ? "iPhone or iPad" : /Mac OS/.test(agent) ? "Mac" : /Linux/.test(agent) ? "Linux" : "";
  return system ? `${browser} on ${system}` : browser;
}
