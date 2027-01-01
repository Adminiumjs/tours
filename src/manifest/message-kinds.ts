/** Everything the company tells somebody: a message is a mail or a text, so each text is a kind of its own. */
export interface Kind {
  kind: string;
  name: string;
}
const kind = (key: string, name: string): Kind => ({ kind: key, name });

export const GUEST_MAILS: Kind[] = [
  kind("booked", "Booked"),
  kind("offer", "An offer"),
  kind("transfer_how", "How to transfer"),
  kind("transfer_reminder", "A transfer is missing"),
  kind("lapsed", "An offer ran out"),
  kind("payment_received", "Payment received"),
  kind("day_before", "The day before"),
  kind("changed", "A tour changed"),
  kind("called_off", "Called off"),
  kind("choose_reminder", "Still to choose"),
  kind("moved", "Another day"),
  kind("cancelled", "Cancelled"),
  kind("money_back", "Money back"),
  kind("invoice_sent", "An invoice"),
  kind("credit_note", "A credit note"),
  kind("waitlist_joined", "On the waiting list"),
  kind("request_received", "Request received"),
  kind("request_declined", "Request declined"),
  kind("message", "Message to a tour"),
  kind("review_ask", "How was it?"),
  kind("link_again", "Link sent again"),
];
export const GUIDE_MAILS: Kind[] = [kind("guide_asked", "Guide: will you lead it?"), kind("guide_changed", "Guide: a tour changed"), kind("guide_off", "Guide: called off"), kind("guide_tomorrow", "Guide: tomorrow")];
export const PARTNER_MAILS: Kind[] = [
  kind("part_ask", "Supplier: a request"),
  kind("part_changed", "Supplier: a new number"),
  kind("part_off", "Supplier: called off"),
  kind("statement", "Reseller: a statement"),
  kind("reseller_off", "Reseller: called off"),
];
export const MAIL_KINDS: Kind[] = [...GUEST_MAILS, ...GUIDE_MAILS, ...PARTNER_MAILS];
export const TEXT_KINDS: Kind[] = [
  kind("offer_text", "Text: an offer"),
  kind("day_before_text", "Text: the day before"),
  kind("changed_text", "Text: a tour changed"),
  kind("called_off_text", "Text: called off"),
  kind("choose_reminder_text", "Text: still to choose"),
  kind("message_text", "Text: message to a tour"),
];
/** `day_before` → `tours-day-before`. */
export const templateKey = (key: string): string => `tours-${key.replaceAll("_", "-")}`;
