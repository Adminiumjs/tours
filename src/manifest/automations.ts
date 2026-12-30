/**
 * What happens by itself, each rule one the owner can switch off. The ones that write are few and said in full; the rest tell
 * staff. Nothing here calls a tour off in silence: that needs the program's own switch, and everybody booked is told.
 */
import { MAKES_VOUCHERS } from "./add-ons.ts";
import { l } from "./labels.ts";
import { MONEY, OFFICE, OWNER } from "./role-keys.ts";

type Word = Record<string, unknown>;
const node = (id: string, kind: string, title: string, more: Word = {}) => ({ id, kind, title: l(title), ...more });
const empty = (field: string) => ({ left: { field }, op: "is_empty" });
const filled = (field: string) => ({ left: { field }, op: "not_empty" });
const is = (field: string, right: string | number) => ({ left: { field }, op: "is", right });
const span = (field: string, op: "within_last" | "within_next" | "more_than_ago", amount: number, unit: "minutes" | "hours" | "days") => ({ left: { field }, op, right: { amount, unit } });
const updated = (table: string, changedColumn: string, ...when: Word[]) => ({ kind: "record", event: "updated", table, changedColumn, when });
const created = (table: string, ...when: Word[]) => ({ kind: "record", event: "created", table, ...(when.length === 0 ? {} : { when }) });
/** On the clock, over the rows of a table that meet `where`: `once` for each of them, or every time. */
const every = (everyMinutes: "5" | "15" | "60", table: string, once: boolean, ...where: Word[]) => ({ kind: "schedule", schedule: { kind: "interval", everyMinutes }, forEach: { table, where, once } });

const rule = (key: string, name: string, trigger: Word, title: string, action: Word) => ({
  key,
  name: l(name),
  enabled: true,
  trigger,
  graph: { version: 1, nodes: [node("t", "trigger", name), node("a", "action", title, { action })] },
});
/**
 * A rule by the clock that looks again before it acts. Its rows are found at the tick and acted on a moment later: whoever
 * decided in between (a guest who took the voucher, the office that lets a tour go ahead) is never overruled by it.
 */
const stillSo = (key: string, name: string, trigger: Word, again: Word, title: string, action: Word) => {
  const one = rule(key, name, trigger, title, action);
  const [first, last] = [one.graph.nodes[0]!, one.graph.nodes[1]!];
  return { ...one, graph: { version: 1, nodes: [first, node("still", "condition", name, { condition: again }), last] } };
};
const set = (values: Word) => ({ kind: "record.update", values });
/** A number or a mark reads the same in every language, and Adminium wants title and message in the same ones. */
const inEach = (title: Word, body: string) => ({ ...Object.fromEntries(Object.keys(title).map((tag) => [tag, body])), ...l(body) });
const tell = (roles: string[], title: string, body?: string, urgent = false) => ({ kind: "notification", to: { roles }, title: l(title), ...(body === undefined ? {} : { body: inEach(l(title), body) }), ...(urgent ? { urgent: true } : {}) });

const WHOEVER_PLANS = [OFFICE, OWNER];
const NOW = { now: true };
const TOUR = "{{record.title}}";
const GO = "Let it go ahead";
const MAKE_IT = "Make the voucher";
const BOOK_IT = "Book it";
const PASS_ON = "Pass the number on";

export const AUTOMATIONS = [
  // ── moves ──
  rule("enough-guests", "Enough guests came together", updated("departures", "enough", is("state", "to_decide"), is("enough", 1)), GO, set({ state: "going" })),
  rule("enough-at-deciding", "Enough guests on the day of the decision", updated("departures", "state", is("state", "to_decide"), is("enough", 1)), GO, set({ state: "going" })),
  stillSo("call-off-by-itself", "Too few guests, where the program calls off by itself", every("5", "departures", false, is("undecided", 1), span("auto_off_at", "within_last", 2, "days")), is("undecided", 1), "Call it off", set({ state: "called_off", off_cause: "too_few", called_off_at: NOW })),
  // Nobody was on it when it was over: it did not run and costs nothing.
  rule("nobody-came", "A tour nobody booked did not run", every("5", "departures", false, is("unused", 1), span("ends_at", "within_last", 60, "days")), "End it as not run", set({ state: "not_run" })),
  // Paid, whoever wrote the money down: booked at once, and once more by the clock where that did not go through.
  rule("book-paid", "The money for a booking is all there", updated("bookings", "pay_step", is("pay_step", 1)), BOOK_IT, set({ state: "booked" })),
  rule("book-paid-later", "A booking that is paid and not booked yet", every("5", "bookings", false, is("pay_step", 1)), BOOK_IT, set({ state: "booked" })),
  // A second way to every guest, beside the clock's: neither waits for the other. The clock's may be first and the guest have
  // chosen already: asked again then, they would lose the voucher they took.
  stillSo("call-off-guests", "Guests of a tour called off may choose", every("5", "bookings", false, is("off_step", 1)), is("off_step", 1), "Let them choose", set({ state: "to_choose" })),
  // The voucher instead of the money: at once, and once more by the clock where that did not go through.
  { ...rule("make-voucher", "A guest took a voucher instead of the money", updated("bookings", "state", is("state", "voucher_wanted")), MAKE_IT, set({ state: "voucher" })), module: MAKES_VOUCHERS },
  { ...rule("make-voucher-later", "A voucher that was not made yet", every("5", "bookings", false, is("off_step", 4)), MAKE_IT, set({ state: "voucher" })), module: MAKES_VOUCHERS },
  rule("call-off-resellers", "Resellers of a tour called off are told", every("5", "bookings", true, is("off_step", 2)), "Tell the reseller", set({ reseller_told_at: NOW })),
  stillSo("ask-suppliers", "Suppliers are asked in time", every("15", "departure_parts", false, is("unasked", 1), is("departure_on", 1), is("nobody_yet", 0), span("ask_at", "within_last", 60, "days")), is("unasked", 1), "Ask, with today's number", set({ state: "asked", people: "{{record.departure_id.booked}}" })),
  rule("ask-guide", "Another guide is asked first", updated("departures", "guide_id", is("ask_lead", "true"), is("state", "planned")), "Ask the guide", set({ lead_state: "asked" })),
  rule("ask-guide-new", "The guide of a new tour is asked first", created("departures", is("ask_lead", "true")), "Ask the guide", set({ lead_state: "asked" })),
  // ── the parts of a tour count with who is booked, until a supplier is asked ──
  rule("count-heads", "The parts of a tour count with the guests booked", updated("departures", "booked_now"), PASS_ON, set({ heads: "{{record.booked}}" })),
  // ── a guide's code in Earnings came after their tour was closed: the pay goes out now ──
  rule("pay-late", "A guide's code came after the tour was closed", every("5", "departures", false, is("code_due", 1)), "Pay the guide", set({ late_code: "{{record.code_now}}" })),
  // ── a guest is on file, whoever wrote the booking (`issues.ts` puts them there) ──
  ...(["on_file_id", "by_phone_id"] as const).flatMap((found) => [
    rule(`guest-known-${found === "on_file_id" ? "mail" : "phone"}`, "A booking for somebody on file is tied to them", created("bookings", empty("customer_id"), filled(found)), "Tie the booking to them", set({ customer_id: `{{record.${found}}}` })),
    rule(`guest-found-${found === "on_file_id" ? "mail" : "phone"}`, "A booking whose guest is on file by now is tied to them", updated("bookings", found, empty("customer_id"), filled(found)), "Tie the booking to them", set({ customer_id: `{{record.${found}}}` })),
  ]),
  // ── told to staff ──
  rule("tell-to-decide", "A tour has too few guests", updated("departures", "state", is("state", "to_decide"), is("enough", 0)), "Tell the office", tell(WHOEVER_PLANS, "Too few guests: decide", `${TOUR} {{record.slot_on|}}: {{record.booked}} / {{record.minimum}}`)),
  rule("tell-silent", "A supplier has not answered for three days", every("60", "departure_parts", true, is("state", "asked"), span("asked_at", "more_than_ago", 3, "days")), "Tell the office", tell(WHOEVER_PLANS, "A supplier has not answered", "{{record.title}}")),
  rule("tell-declined", "A supplier says no", updated("departure_parts", "state", is("state", "declined")), "Tell the office", tell(WHOEVER_PLANS, "A supplier said no", "{{record.title}}", true)),
  rule("tell-guide-no", "A guide says no", updated("departures", "lead_state", is("lead_state", "declined")), "Tell the office", tell(WHOEVER_PLANS, "A guide said no", TOUR, true)),
  rule("tell-helper-no", "A further guide says no", updated("departure_guides", "state", is("state", "declined")), "Tell the office", tell(WHOEVER_PLANS, "A guide said no", "{{departure_id.title}}", true)),
  rule("tell-request", "Somebody asks for a private tour", created("requests"), "Tell the office", tell(WHOEVER_PLANS, "A private tour is asked for", "{{record.tour}}: {{record.people}}")),
  rule("tell-not-made", "A weekly departure could not be made", created("slot_refusals"), "Tell the office", tell(WHOEVER_PLANS, "A departure could not be made", "{{record.detail|-}}")),
  rule("tell-licence", "A guide's licence runs out", every("60", "guides", true, span("licence_until", "within_next", 60, "days")), "Tell the office", tell(WHOEVER_PLANS, "A licence runs out soon", "{{record.name}}")),
  rule("tell-not-chosen", "A guest has not chosen, and the time is nearly over", every("60", "bookings", true, is("off_step", 3), span("choose_until", "within_next", 12, "hours")), "Tell the office", tell(WHOEVER_PLANS, "A guest still has to choose", "{{record.ref}}")),
  rule("tell-given-back", "Money is given back by hand", created("refunds", is("method", "bank")), "Tell the owner", tell([OWNER, MONEY], "Money was given back by hand", "{{booking_id.ref}}")),
  rule("tell-statements", "Statements are due on the first", { kind: "schedule", schedule: { kind: "monthly", dayOfMonth: 1, time: "09:00" }, forEach: { table: "resellers", where: [is("active", "true")], once: false } }, "Tell the office", tell([MONEY, OWNER], "A statement is due", "{{record.name}}")),
];
