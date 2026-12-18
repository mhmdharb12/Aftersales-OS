// WhatsApp message catalogue (blueprint M01–M24), English. These are the seed values;
// at runtime templates are read from the message_templates table so they can be edited
// and translated (Arabic rows) without a deploy.

export interface TemplateSeed {
  code: string;
  trigger: string;
  body: string;
  wabaButton?: string;
}

// Formatting: **bold** and line breaks. The Beeper bridge turns Markdown into WhatsApp bold; the WABA
// sender (production) maps **x** to WhatsApp's *x*. Links sit on their own line so WhatsApp previews them.
const LINE = "━━━━━━━━━━━━";

export const TEMPLATES: TemplateSeed[] = [
  { code: "M01", trigger: "Slot booked (sent with the token card image)", wabaButton: "Manage booking",
    body: `Hi {name}, your visit is booked ✅\n\n**Date:** {date}\n**Time:** {time}\n**Place:** {tenant} Service Center, {branch}\n**Token:** {token}\n\n📅 **Add to your calendar:**\n{calendar}\n\n📍 **Location:**\n{map}\n\nWhen you arrive, just reply **HERE** to this chat and we'll put you in the queue.` },
  { code: "M02H", trigger: "5 min before the slot, and again at the slot if not arrived (reply HERE checks in)",
    body: `👋 **Your visit is {when}**\n\n**Token:** {token}\n\nAt the service center? Reply **HERE** and we'll put you in the queue.` },
  { code: "M02", trigger: "1 day and 1 hour before slot", wabaButton: "Directions",
    body: `⏰ **Reminder**\n\nYour service visit is **{when} at {time}**.\n**Token:** {token}\n\nShow your QR code to the advisor when you arrive.` },
  { code: "M03", trigger: "Token issued, people ahead (sent with the token card image)", body:
    `Welcome {name} 👋\n\n**Your token: {token}**\n**People ahead:** {ahead}\n**Estimated wait:** about {wait} min\n\nWe'll message you when it's your turn. Show this QR code to the advisor.` },
  { code: "M03N", trigger: "Token issued, nobody ahead (sent with the token card image)", body:
    `Welcome {name} 👋\n\n**Your token: {token}**\n\nYou're next. Please go to the service desk now and show this QR code to the advisor.` },
  { code: "M04", trigger: "Checked in + tagged", wabaButton: "Track my repair",
    body: `We've received your **{product}** ✅\n\n**Job number:** {job}\n\n${LINE}\n**Track every step here:**\n{link}\n${LINE}\n\nReply to this chat anytime to talk to our team.` },
  { code: "M05", trigger: "Inspection started", wabaButton: "Track",
    body: `🔍 **Inspection started**\n\nOur technician is now checking your {product}. We'll update you as soon as we know what's needed.` },
  { code: "M25", trigger: "Inspection done", wabaButton: "Track",
    body: `✅ **Inspection done**\n\nWe've checked your {product}. Our team is preparing the next step: we'll confirm if it's covered by warranty, or send you a quote shortly.` },
  { code: "M06", trigger: "Warranty claim sent (not used: claims now go to the brand after the repair)", wabaButton: "Track",
    body: `🛡️ **Warranty check**\n\nYour {product} looks eligible for warranty. We'll update you within {sla} working days.` },
  { code: "M07", trigger: "Covered by warranty", wabaButton: "Track",
    body: `🛡️ **Covered by warranty**\n\nGood news: the repair on your {product} is covered by your {brand} warranty. There's **nothing to pay**, and the repair starts now.` },
  { code: "M08", trigger: "Warranty rejected (not used in the current flow)", wabaButton: "Review quote",
    body: `**Warranty update**\n\n{brand} could not cover this repair.\n**Reason:** {reason}\n\nYou can still repair it. Review the quote here:\n{link}` },
  { code: "M09", trigger: "Quote sent", wabaButton: "Review quote",
    body: `📄 **Your repair quote is ready**\n\n**Job:** {job}\n**Total:** {total} AED\n\nChoose what you'd like us to fix and sign here:\n{link}` },
  { code: "M10", trigger: "Quote not answered (24h, 72h)", wabaButton: "Review quote",
    body: `⏳ **Reminder**\n\nYour quote for {product} is waiting for your approval:\n{link}` },
  { code: "M11", trigger: "Quote approved", wabaButton: "Pay now",
    body: `Thank you {name} ✅\n\n**You approved:** {items}\n**Total:** {total} AED\n\nPay here to start the repair:\n{link}\n\nOr pay at the counter.` },
  { code: "M12", trigger: "Quote declined", wabaButton: "Track",
    body: `Noted, we won't carry out the repair.\n\nYour **{product}** is ready to collect at no charge.\nDetails:\n{link}` },
  { code: "M13", trigger: "Waiting for parts", wabaButton: "Track",
    body: `📦 **Waiting for a part**\n\nWe're waiting for **{part}** for your {product}.\n**Expected:** {date}` },
  { code: "M14", trigger: "Parts delayed", wabaButton: "Track",
    body: `📦 **Part delayed**\n\nThe part for your {product} is delayed.\n**New expected date:** {date}\n\nSorry for the wait.` },
  { code: "M15", trigger: "Repair started", wabaButton: "Track", body: `🔧 **Repair started**\n\nOur technician has started repairing your {product}.` },
  { code: "M16", trigger: "Repair done", wabaButton: "Track",
    body: `✅ **Repair done**\n\nYour {product} is now going through a final quality check.` },
  { code: "M17", trigger: "Quality check passed", body: `✅ **Quality check passed**\n\nYour {product} passed our quality check.` },
  { code: "M18", trigger: "Ready for collection", wabaButton: "Directions",
    body: `🎉 **Ready to collect**\n\nYour **{product}** is ready at {tenant} Service Center, {branch}.\n**Opening hours:** {hours}\n\nAt the desk we'll send you a collection code.` },
  { code: "M19", trigger: "Not collected (day 3, 7, 14)", wabaButton: "Directions",
    body: `📍 **Your {product} is waiting for you**\n\n{tenant} Service Center, {branch}\nDetails:\n{link}` },
  { code: "M20", trigger: "Paid", wabaButton: "Receipt",
    body: `💳 **Payment received**\n\n**Amount:** {total} AED\n**Job:** {job}\n\nYour repair is now scheduled.\nReceipt:\n{link}` },
  { code: "M21", trigger: "At the collection desk", body: `🔐 **Your collection code: {OTP}**\n\nShare it with our advisor only at the desk.` },
  { code: "M22", trigger: "Collected", body: `Thank you for choosing {tenant} 🙏\n\nYou've collected your **{product}**.` },
  { code: "M23", trigger: "1 hour after collection", wabaButton: "Rate us",
    body: `⭐ **How did we do?**\n\nRate your service in 10 seconds:\n{link}` },
  { code: "M24", trigger: "Not repairable", wabaButton: "Track",
    body: `After inspection, your **{product}** can't be repaired.\n**Reason:** {reason}\n\nIt's ready to collect at no charge:\n{link}` },
];

/** Replaces {placeholders}; unknown ones are left visible so gaps show up in testing. */
export function render(body: string, vars: Record<string, string | number | undefined>) {
  return body.replace(/\{(\w+)\}/g, (m, k) => (vars[k] === undefined ? m : String(vars[k])));
}
