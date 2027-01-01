/**
 * What queues each message, and which switch of the settings holds it back.
 *
 * A mail hangs on the row it is about: "called off" on the booking's own move, "a tour changed" on the message the dialog
 * writes, since a value that only follows another row tells nobody that it moved. None carries what somebody typed about
 * themselves, a guide's phone or another guest's name.
 */
import { setting } from "./columns.ts";
import { REVIEWS } from "./add-ons.ts";
import { MAIL_KINDS, TEXT_KINDS, templateKey } from "./message-kinds.ts";
import { ON } from "./tables/departures.ts";

type Word = Record<string, unknown>;
type Producer = Word & { kind: string; link: string };

const gate = (kind: string) => ({ gate: { setting: setting(`${kind}_on`) } });
const TEXTED = { gate: { setting: setting("texts_on") } };
const gone = (column: string, ...values: (string | number)[]) => ({ column, in: values, reason: "no-longer-needed" });
const goneUnless = (column: string, all: string[], ...still: string[]) => gone(column, ...all.filter((value) => !still.includes(value)));

const ENDED = ["cancelled", "cancelled_part", "cancelled_late", "cancelled_by_us", "money_back", "voucher", "lapsed"];
const bookingTo = (to: string | string[], ...where: Word[]) => ({ onChange: { table: "bookings", column: "state", to, ...cond(where) } });
const cond = (where: Word[]) => (where.length === 0 ? {} : { where: where.length === 1 ? where[0] : where });
const TOUR_STANDS = { column: "departure_state", in: [...ON, "done"] };
/** Everybody whose booking still takes its places on that departure. */
const EVERYBODY = { each: { from: "departure_id", through: [{ table: "bookings", from: "departure_id", to: "customer_id", where: [{ column: "state", in: ["offered", "awaiting_transfer", "booked", "moving", "resold"] }] }] } };
const LEADER = { staff: { from: "guide_id", user: { table: "guides", column: "user_id" } } };
const HELPERS = { staff: { from: "id", through: [{ table: "departure_guides", from: "departure_id", to: "guide_id", where: [{ column: "state", in: ["planned", "asked", "accepted"] }] }], user: { table: "guides", column: "user_id" } } };
const TO_SUPPLIER = { recipient: { column: "supplier_email", name: "supplier_name", language: "supplier_language" } };

const DAY_BEFORE = {
  before: {
    table: "bookings",
    at: "starts_at",
    lead: { via: "program_id", table: "programs", column: "remind_hours", fallback: setting("remind_hours"), max: 168, at: "17:00" },
    where: { column: "state", eq: "booked" },
    // Whoever books this evening for tomorrow has just been told it all.
    madeAt: ["created_at"],
  },
};
const TO_CHOOSE = { due: { date: "choose_remind_at", days: 0, at: "09:00" }, dropWhen: [goneUnless("state", ["booked", "moving", "to_choose", "voucher_wanted", ...ENDED], "to_choose", "moving")] };

export const PRODUCERS: Producer[] = [
  // ── a booking ──
  // Paid while the tour was being called off: that mail says it all, and this one would only confuse.
  { kind: "booked", link: "booking_id", ...bookingTo("booked", TOUR_STANDS) },
  { kind: "moved", link: "booking_id", ...gate("moved"), repeatBy: "departure_id", ...bookingTo("booked", { column: "new_day", eq: 1 }, TOUR_STANDS) },
  ...(["offer", "offer_text"] as const).flatMap((kind): Producer[] => {
    const switched = kind === "offer" ? gate("offer") : TEXTED;
    return [
      { kind, link: "booking_id", ...switched, ...bookingTo("offered") },
      { kind, link: "booking_id", ...switched, onCreate: { table: "bookings", where: { column: "state", eq: "offered" } } },
    ];
  }),
  { kind: "transfer_how", link: "booking_id", ...gate("transfer_how"), ...bookingTo("awaiting_transfer") },
  { kind: "transfer_reminder", link: "booking_id", ...gate("transfer_reminder"), ...bookingTo("awaiting_transfer"), due: { date: "remind_transfer_at", days: 0, at: "09:00" }, dropWhen: [{ column: "state", in: ["booked"], reason: "paid" }, gone("state", ...ENDED)] },
  // Only an offer runs out in writing: whoever left a checkout is told nothing.
  { kind: "lapsed", link: "booking_id", ...gate("lapsed"), ...bookingTo("lapsed", { column: "offer_until", isNull: false }) },
  { kind: "payment_received", link: "payment_id", ...gate("payment_received"), onCreate: { table: "payments", where: { column: "method", eq: "bank" } } },
  { kind: "day_before", link: "booking_id", ...gate("day_before"), ...DAY_BEFORE },
  { kind: "day_before_text", link: "booking_id", ...TEXTED, ...DAY_BEFORE },
  // Once for each call-off: a tour put back on and called off again is told again.
  { kind: "called_off", link: "booking_id", repeatBy: "called_off_at", ...bookingTo("to_choose") },
  { kind: "called_off_text", link: "booking_id", repeatBy: "called_off_at", ...TEXTED, ...bookingTo("to_choose") },
  { kind: "choose_reminder", link: "booking_id", repeatBy: "called_off_at", ...gate("choose_reminder"), ...bookingTo("to_choose"), ...TO_CHOOSE },
  { kind: "choose_reminder_text", link: "booking_id", repeatBy: "called_off_at", ...TEXTED, ...bookingTo("to_choose"), ...TO_CHOOSE },
  { kind: "cancelled", link: "booking_id", ...bookingTo(["cancelled", "cancelled_part", "cancelled_late", "cancelled_by_us"]) },
  { kind: "money_back", link: "refund_id", ...gate("money_back"), onCreate: { table: "refunds" } },
  // Whoever finds the mistake at once takes it back before it is sent.
  { kind: "invoice_sent", link: "invoice_id", ...gate("invoice_sent"), onCreate: { table: "invoices" }, holdSeconds: 30, dropWhen: [{ column: "state", eq: "void", reason: "void" }] },
  { kind: "credit_note", link: "credit_id", ...gate("credit_note"), onCreate: { table: "credits" }, holdSeconds: 30 },
  { kind: "link_again", link: "booking_id", repeat: true, onChange: { table: "bookings", columns: ["link_again_at"], changed: true, where: { column: "link_again_at", isNull: false } } },
  { kind: "review_ask", link: "booking_id", gate: { feature: REVIEWS, setting: setting("review_ask_on") }, onCreate: { table: "arrivals", via: "booking_id" }, due: { date: "ends_at", days: 1, at: "10:00" }, dropWhen: [{ column: "came", lte: 0, reason: "no-longer-needed" }] },
  // ── the waiting list and requests ──
  { kind: "waitlist_joined", link: "waitlist_id", ...gate("waitlist_joined"), recipient: { column: "email", name: "name", language: "language" }, onCreate: { table: "waitlist" } },
  { kind: "request_received", link: "request_id", ...gate("request_received"), onCreate: { table: "requests" } },
  { kind: "request_declined", link: "request_id", ...gate("request_declined"), onChange: { table: "requests", column: "state", to: "declined" } },
  // ── to everybody on a tour ──
  { kind: "changed", link: "broadcast_id", ...gate("changed"), ...EVERYBODY, onCreate: { table: "broadcasts", where: { column: "kind", eq: "change" } } },
  { kind: "changed_text", link: "broadcast_id", ...TEXTED, ...EVERYBODY, onCreate: { table: "broadcasts", where: [{ column: "kind", eq: "change" }, { column: "by_text", eq: true }] } },
  { kind: "message", link: "broadcast_id", ...EVERYBODY, onCreate: { table: "broadcasts", where: { column: "kind", eq: "message" } } },
  { kind: "message_text", link: "broadcast_id", ...TEXTED, ...EVERYBODY, onCreate: { table: "broadcasts", where: [{ column: "kind", eq: "message" }, { column: "by_text", eq: true }] } },
  // ── guides, at the address they sign in with ──
  { kind: "guide_asked", link: "departure_id", repeatBy: "guide_id", ...LEADER, onChange: { table: "departures", column: "lead_state", to: "asked" } },
  { kind: "guide_asked", link: "departure_guide_id", ...LEADER, onChange: { table: "departure_guides", column: "state", to: "asked" } },
  { kind: "guide_changed", link: "departure_id", ...gate("guide_changed"), repeat: true, ...LEADER, onChange: { table: "departures", columns: ["guide_id", "starts_at", "meeting_point_id", "vehicle_id"], changed: true, where: { column: "state", in: ON } } },
  { kind: "guide_changed", link: "departure_id", ...gate("guide_changed"), repeat: true, ...HELPERS, onChange: { table: "departures", columns: ["starts_at", "meeting_point_id", "vehicle_id"], changed: true, where: { column: "state", in: ON } } },
  { kind: "guide_off", link: "departure_id", ...LEADER, onChange: { table: "departures", column: "state", to: "called_off" } },
  { kind: "guide_off", link: "departure_id", ...HELPERS, onChange: { table: "departures", column: "state", to: "called_off" } },
  { kind: "guide_tomorrow", link: "departure_id", ...gate("guide_tomorrow"), ...LEADER, before: { table: "departures", at: "starts_at", lead: { via: "program_id", table: "programs", column: "remind_hours", fallback: setting("remind_hours"), max: 168, at: "18:00" }, where: { column: "state", in: ON } } },
  // ── suppliers and resellers ──
  { kind: "part_ask", link: "departure_part_id", ...gate("part_ask"), repeatBy: "link_token", ...TO_SUPPLIER, onChange: { table: "departure_parts", column: "state", to: "asked" } },
  { kind: "part_changed", link: "departure_part_id", repeat: true, ...TO_SUPPLIER, onChange: { table: "departure_parts", columns: ["new_number_at"], changed: true, where: { column: "new_number_at", isNull: false } } },
  { kind: "part_off", link: "departure_part_id", ...gate("part_off"), ...TO_SUPPLIER, onChange: { table: "departure_parts", column: "state", to: "cancelled", where: { column: "asked_at", isNull: false } } },
  { kind: "statement", link: "statement_id", repeat: true, recipient: { column: "email", name: "reseller_name", language: "language" }, onChange: { table: "reseller_statements", column: "state", to: "sent" } },
  { kind: "reseller_off", link: "booking_id", ...gate("reseller_off"), recipient: { column: "reseller_email" }, onChange: { table: "bookings", columns: ["reseller_told_at"], changed: true, where: { column: "reseller_told_at", isNull: false } } },
];

const ALL = [...MAIL_KINDS, ...TEXT_KINDS].map((k) => k.kind);

export const OUTBOX = {
  table: "messages",
  columns: { kind: "kind", status: "state", to: "to_address", language: "language", due: "due_at", sentAt: "sent_at", error: "error", skipReason: "skip_reason", subjectOverride: "subject_override", bodyOverride: "body_override", repeatKey: "repeat_key", was: "was", textReason: "text_reason" },
  links: {
    customer: "customer_id", booking: "booking_id", departure: "departure_id", part: "departure_part_id", helper: "departure_guide_id", request: "request_id",
    waiting: "waitlist_id", payment: "payment_id", refund: "refund_id", invoice: "invoice_id", credit: "credit_id", statement: "statement_id", broadcast: "broadcast_id",
  },
  recipient: {
    via: "customer_id", table: "customers", email: "email", name: "name", language: "language", phone: "phone",
    // Booked at the desk for somebody who is not on file.
    fallback: { via: "booking_id", email: "email", name: "buyer_name", language: "language", phone: "phone" },
  },
  settings: { table: "settings", name: "name", phone: "phone", replyTo: "email" },
  // A booking's own link opens it on the company's page; its code rides behind the `#`, where no server log keeps it.
  pages: { manage: "/b", booking: "/" },
  kinds: Object.fromEntries(ALL.map((kind) => [kind, templateKey(kind)])),
  channels: Object.fromEntries(TEXT_KINDS.map((k) => [k.kind, "sms"])),
  classes: Object.fromEntries(ALL.map((kind) => [kind, "service"])),
  purposes: { review_ask: "surveys" },
  waiting: ["offer_text", "changed_text", "called_off_text"],
  producers: PRODUCERS,
};
