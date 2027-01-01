/** What the company tells people: to everybody on a tour at once, and every single message, each a row staff can read. */
import { MAIL_KINDS, TEXT_KINDS } from "../message-kinds.ts";
import { at, bool, choice, createdAt, fk, id, int, longText, opt, personal, stampWho, table, taken, text, type Table } from "../columns.ts";

/** Written once, sent to every booking of a departure. "A tour changed" goes this way too: the dialog that changes it writes one. */
export const BROADCASTS: Table = table(
  "broadcasts",
  "Message to a tour",
  "Messages to tours",
  [
    id,
    createdAt,
    fk("departure_id", "departures", "Departure"),
    text("tour", 120, "Tour", { ...opt, rules: { personal: false, ...taken("departure_id", "title") } }),
    at("starts_at", "Tour starts", { ...opt, rules: taken("departure_id", "starts_at") }),
    choice("kind", "Kind", { message: "Message", change: "The tour changed" }, { default: "message" }),
    text("subject", 200, "Subject"),
    longText("body", "Words"),
    bool("by_text", "As a text too", false),
    text("made_by", 120, "By", { ...opt, rules: stampWho }),
    int("count", "Bookings told", { default: 0 }),
  ],
  { keyField: "subject" },
);

export const MESSAGES: Table = table("messages", "Message", "Messages", [
  id,
  createdAt,
  choice("kind", "Kind", Object.fromEntries([...MAIL_KINDS, ...TEXT_KINDS].map((k) => [k.kind, k.name]))),
  choice("state", "State", { queued: "Waiting to go", held: "Held", sent: "Sent", failed: "Couldn't send", skipped: "Not sent" }, { default: "queued", tones: { queued: "info", held: "warn", sent: "pos", failed: "danger", skipped: "neutral" } }),
  fk("customer_id", "customers", "To", true),
  fk("booking_id", "bookings", "Booking", true),
  fk("departure_id", "departures", "Departure", true),
  fk("departure_part_id", "departure_parts", "Part", true),
  fk("departure_guide_id", "departure_guides", "Further guide", true),
  fk("request_id", "requests", "Request", true),
  fk("waitlist_id", "waitlist", "Waiting", true),
  fk("payment_id", "payments", "Payment", true),
  fk("refund_id", "refunds", "Money given back", true),
  fk("invoice_id", "invoices", "Invoice", true),
  fk("credit_id", "credits", "Credit note", true),
  fk("statement_id", "reseller_statements", "Statement", true),
  fk("broadcast_id", "broadcasts", "Message to a tour", true),
  text("to_address", 254, "Sent to", { ...opt, rules: personal }),
  text("language", 16, "Language", opt),
  at("due_at", "Due at", opt),
  at("sent_at", "Sent at", opt),
  text("error", 300, "Why", opt),
  text("skip_reason", 40, "Why not sent", opt),
  text("subject_override", 300, "Subject sent", opt),
  longText("body_override", "Words sent"),
  text("repeat_key", 64, "Repeat key", opt),
  text("was", 1_000, "Before the change", opt),
  text("text_reason", 40, "Why a text didn't go", opt),
  text("made_by", 120, "Queued by", { ...opt, rules: stampWho }),
]);
