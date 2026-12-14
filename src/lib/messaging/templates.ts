// WhatsApp message catalogue (blueprint M01–M24), English. These are the seed values;
// at runtime templates are read from the message_templates table so they can be edited
// and translated (Arabic rows) without a deploy.

export interface TemplateSeed {
  code: string;
  trigger: string;
  body: string;
  wabaButton?: string;
}

export const TEMPLATES: TemplateSeed[] = [
  { code: "M01", trigger: "Slot booked", wabaButton: "Manage booking",
    body: "Hi {name}, your {tenant} Service Center visit is booked for {date} at {time}, {branch}. Your token is {token}: show the QR code to the advisor when you arrive. Manage booking: {link}" },
  { code: "M02", trigger: "1 day and 1 hour before slot", wabaButton: "Directions",
    body: "Reminder: your service visit is {when} at {time}. Show token {token} at arrival. Directions: {map}" },
  { code: "M03", trigger: "Token issued", body:
    "Welcome {name}. Your token is {token}. {ahead} people ahead, about {wait} min. We'll message you when it's your turn; show this QR code to the advisor: {link}" },
  { code: "M04", trigger: "Checked in + tagged", wabaButton: "Track my repair",
    body: "We've received your {brand} {product}. Job number {job}. Track every step here: {link}. Reply to this chat anytime to talk to our team." },
  { code: "M05", trigger: "Inspection started", wabaButton: "Track",
    body: "Our technician has started inspecting your {product}. We'll update you as soon as we know what's needed." },
  { code: "M06", trigger: "Warranty claim sent", wabaButton: "Track",
    body: "Good news: your {product} looks eligible for warranty. We've sent the claim to {brand} and will update you within {sla} working days." },
  { code: "M07", trigger: "Warranty approved", wabaButton: "Track",
    body: "{brand} has approved your warranty claim. The repair is free of charge and starts now." },
  { code: "M08", trigger: "Warranty rejected", wabaButton: "Review quote",
    body: "{brand} could not approve the warranty claim. Reason: {reason}. You can still repair it: review and approve the quote here: {link}" },
  { code: "M09", trigger: "Quote sent", wabaButton: "Review quote",
    body: "Your repair quote for {job} is ready: {total} AED. Choose what you'd like us to fix and sign here: {link}" },
  { code: "M10", trigger: "Quote not answered (24h, 72h)", wabaButton: "Review quote",
    body: "Friendly reminder: your quote for {product} is waiting for your approval: {link}" },
  { code: "M11", trigger: "Quote approved", wabaButton: "Pay now",
    body: "Thanks {name}, you approved {items} ({total} AED). Pay here to start the repair: {link}, or pay at the counter." },
  { code: "M12", trigger: "Quote declined", wabaButton: "Track",
    body: "Noted, we won't carry out the repair. Your {product} is ready to collect at no charge. Details: {link}" },
  { code: "M13", trigger: "Waiting for parts", wabaButton: "Track",
    body: "We're waiting for a part ({part}) for your {product}. Expected arrival: {date}." },
  { code: "M14", trigger: "Parts delayed", wabaButton: "Track",
    body: "Update: the part for your {product} is delayed. New expected date: {date}. Sorry for the wait." },
  { code: "M15", trigger: "Repair started", wabaButton: "Track", body: "Our technician has started repairing your {product}." },
  { code: "M16", trigger: "Repair done", wabaButton: "Track",
    body: "The repair on your {product} is done. It's now going through a quality check." },
  { code: "M17", trigger: "Quality check passed", body: "Your {product} passed our quality check." },
  { code: "M18", trigger: "Ready for collection", wabaButton: "Directions",
    body: "Your {product} is ready to collect at {tenant} Service Center, {branch}. Opening hours: {hours}. We'll send you a collection code at the desk." },
  { code: "M19", trigger: "Not collected (day 3, 7, 14)", wabaButton: "Directions",
    body: "Your {product} is waiting for you at {tenant} Service Center, {branch}. Collection details: {link}" },
  { code: "M20", trigger: "Paid", wabaButton: "Receipt",
    body: "Payment received: {total} AED for {job}. Your repair is now scheduled. Receipt: {link}" },
  { code: "M21", trigger: "At the collection desk", body: "Your collection code is {OTP}. Share it with our advisor only at the desk." },
  { code: "M22", trigger: "Collected", body: "You've collected your {product}. Thank you for choosing {tenant}." },
  { code: "M23", trigger: "1 hour after collection", wabaButton: "Rate us",
    body: "How did we do? Rate your service in 10 seconds: {link}" },
  { code: "M24", trigger: "Not repairable", wabaButton: "Track",
    body: "After inspection, your {product} can't be repaired. Reason: {reason}. It's ready to collect at no charge: {link}" },
];

/** Replaces {placeholders}; unknown ones are left visible so gaps show up in testing. */
export function render(body: string, vars: Record<string, string | number | undefined>) {
  return body.replace(/\{(\w+)\}/g, (m, k) => (vars[k] === undefined ? m : String(vars[k])));
}
