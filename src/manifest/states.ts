/**
 * The life of each row: which move is allowed, from where, on which condition and until when, and the ones Adminium makes by
 * itself when a moment has passed. A page only offers what stands here; it decides nothing.
 */
import { setting } from "./columns.ts";
import { MONEY, OFFICE, OWNER } from "./role-keys.ts";
import { ON, PART_STATES } from "./tables/departures.ts";
import { OVER } from "./tables/guests.ts";

type Word = Record<string, unknown>;
const is = (column: string, eq: string | number | boolean) => ({ column, eq });
const to = (state: string, requires?: Word, more: Word = {}) => (requires === undefined ? { to: state, ...more } : { to: state, requires, ...more });
const where = (...conditions: Word[]) => ({ where: conditions });

/** Nobody booked, too few, or a cause that is not "too few guests": a storm calls off a full tour too. */
const MAY_BE_OFF = to("called_off", where(is("may_be_off", 1)));
const TOUR_ON = { column: "departure_state", in: ON };
const RIGHT = is("not_right", 0);
const PAID = { column: "due", lte: 0 };
/** Until when a cancel costs nothing: after a big change until later than before. The later of the two counts. */
const FREE = { column: "free_again_until", or: [{ column: "free_until" }], latest: true };

/** Money on a booking keeps it: only a person lets it go, and gives the money back. */
const NO_MONEY = where({ column: "money_in", lte: 0 });
/** Part of the money is there when the tour is called off: the guest chooses, as everybody does. */
const PART_PAID_OFF = to("to_choose", where(is("departure_state", "called_off"), { column: "money_in", gt: 0 }));
const BY_US = to("cancelled_by_us", undefined, { roles: [OFFICE, OWNER] });
/** Money that came and was not enough goes back when the office lets the places go. */
const NOT_ENOUGH = to("cancelled_by_us", where({ column: "money_in", gt: 0 }), { roles: [OFFICE, OWNER] });
/** Nobody came together: the tour is over without having run. */
const NOT_RUN = to("not_run", { ...where(is("empty", 1)), time: { after: { column: "starts_at" } } });

/** Whoever only began to book is nobody again. */
const NOBODY = { buyer_name: null, email: null, phone: null, mail_shown: null, phone_shown: null };

export const STATES: Record<string, Word> = {
  programs: {
    column: "state",
    initial: "draft",
    moves: {
      draft: [to("on_sale", where({ column: "prices", gte: 1 }, { column: "texts", gte: 1 }, { column: "meeting_point_id", isNull: false }, is("package_open", 0)))],
      on_sale: ["paused", "ended"],
      paused: [to("on_sale", where({ column: "prices", gte: 1 }, is("package_open", 0))), "ended"],
      ended: [],
    },
  },
  departures: {
    column: "state",
    initial: "planned",
    moves: {
      planned: ["to_decide", "going", MAY_BE_OFF],
      to_decide: ["going", NOT_RUN, MAY_BE_OFF],
      going: ["done", NOT_RUN, MAY_BE_OFF, to("planned", undefined, { undo: true })],
      done: [to("settled", where(is("empty", 0))), NOT_RUN],
      settled: [],
      not_run: [],
      // A wrong closure is taken back in one tap, while nobody is on the tour and it still lies ahead.
      called_off: [to("planned", { ...where({ column: "booked", lte: 0 }), time: { before: { column: "starts_at" } } }, { undo: true, clears: ["called_off_at", "off_cause", "off_text"] })],
    },
    timed: [
      { from: "planned", to: "to_decide", at: { column: "decide_at" } },
      { from: "to_decide", to: "going", at: { column: "starts_at" } },
      { from: "going", to: "done", at: { column: "ends_at" } },
      { from: "done", to: "settled", at: { column: "ends_at", plus: { hours: setting("settle_hours") } } },
    ],
  },
  departure_parts: {
    column: "state",
    initial: "not_needed",
    moves: { not_needed: ["to_ask"], to_ask: ["asked", "confirmed", "cancelled", "not_needed"], asked: ["confirmed", "declined", "cancelled"], confirmed: ["asked", "cancelled"], declined: ["to_ask"], cancelled: ["to_ask"] } satisfies Partial<Record<keyof typeof PART_STATES, string[]>>,
    starts: ["to_ask"],
    timed: ["to_ask", "asked", "confirmed"].map((from) => ({ from, to: "cancelled", at: { column: "called_off_at" } })),
  },
  departure_guides: {
    column: "state",
    initial: "planned",
    moves: { planned: ["worked", "asked"], asked: ["accepted", "declined", "planned"], accepted: ["worked", "declined"], declined: ["asked", "planned"], worked: [] },
    timed: [
      { from: "planned", to: "worked", at: { column: "ends_at" } },
      { from: "accepted", to: "worked", at: { column: "ends_at" } },
    ],
  },
  bookings: {
    column: "state",
    initial: "held",
    starts: ["kept", "offered"],
    moves: {
      held: [to("booked", where(PAID, RIGHT)), to("lapsed", { ...NO_MONEY, noPaymentInFlight: true }), PART_PAID_OFF, NOT_ENOUGH, to("offered", where(RIGHT)), to("resold", where(is("collects", "them"), RIGHT))],
      offered: [to("awaiting_transfer", { ...where(is("transfer_ok", true)), setting: [{ table: "settings", column: "transfer_ready", eq: 1 }] }), to("booked", where(PAID, RIGHT)), to("lapsed", NO_MONEY), PART_PAID_OFF, NOT_ENOUGH],
      awaiting_transfer: [to("booked", where(PAID, RIGHT)), to("lapsed", NO_MONEY), PART_PAID_OFF, NOT_ENOUGH],
      // Three ways to cancel, each open for its own stretch of time on Adminium's clock: nobody reaches a better one late.
      booked: [
        to("to_choose", where(is("departure_state", "called_off"))),
        to("cancelled", { ...where(TOUR_ON), time: { before: FREE } }),
        to("cancelled_part", { ...where(TOUR_ON), time: { after: FREE, before: { column: "part_until" } } }),
        to("cancelled_late", { ...where(TOUR_ON), time: { after: { column: "part_until", or: [{ column: "free_again_until" }, { column: "free_until" }], latest: true }, before: { column: "starts_at" } } }),
        BY_US,
        to("moving", { ...where(TOUR_ON), time: { before: { column: "move_until", or: [{ column: "free_again_until" }, { column: "free_until" }], latest: true } } }),
      ],
      moving: ["booked"],
      to_choose: ["money_back", { to: "voucher_wanted", requires: { setting: [{ ...setting("vouchers_on"), eq: true }] } }, "moving"],
      voucher_wanted: ["voucher", "to_choose", "money_back"],
      resold: [BY_US],
      kept: ["let_go"],
      ...Object.fromEntries([...OVER, "let_go"].map((state) => [state, []])),
    },
    timed: [
      // Never paid: the places are free again, and so is whoever typed their name.
      { from: "held", to: "lapsed", at: { column: "given_back_at", or: [{ column: "held_until" }] }, waitsForPayment: true, set: { departure_id: null, ...NOBODY } },
      { from: "awaiting_transfer", to: "lapsed", at: { column: "called_off_at", or: [{ column: "pay_by" }] }, waitsForPayment: true },
      { from: "offered", to: "lapsed", at: { column: "called_off_at", or: [{ column: "offer_until" }] }, waitsForPayment: true },
      { from: "moving", to: "booked", at: { column: "held_until" } },
      { from: "booked", to: "to_choose", at: { column: "called_off_at" } },
      // Counted from the call-off, so looking at other days never buys more time.
      { from: "to_choose", to: "money_back", at: { column: "called_off_at", plus: { hours: setting("choose_hours") } } },
      // A rule makes the voucher within minutes, and only while Offers is there. Where nothing makes one the money goes back.
      { from: "voucher_wanted", to: "money_back", at: { column: "voucher_at", plus: { hours: 6 } } },
      { from: "kept", to: "let_go", at: { column: "kept_until" } },
    ],
    effects: [
      { on: { to: "booked" }, via: "waitlist_id", set: { state: "claimed" } },
      { on: { to: "lapsed" }, via: "waitlist_id", set: { state: "missed" } },
      { on: { to: "booked" }, via: "request_id", set: { state: "booked" } },
      { on: { to: "lapsed" }, via: "request_id", set: { state: "lapsed" } },
    ],
    lock: { when: OVER, except: ["buyer_name", "email", "phone", "mail_shown", "phone_shown"] },
  },
  waitlist: {
    column: "state",
    initial: "waiting",
    moves: { waiting: ["offered", "left", "removed"], offered: ["claimed", "missed", "left"], claimed: [], missed: ["waiting"], left: [], removed: [] },
  },
  requests: {
    column: "state",
    initial: "new",
    moves: { new: ["offered", "declined"], offered: ["booked", "lapsed", "declined"], booked: [], declined: [], lapsed: ["offered"] },
  },
  invoices: {
    column: "state",
    initial: "sent",
    // One with a credit note on it is not taken back whole as well: a part of it would go back twice.
    moves: { sent: [to("void", where({ column: "credited", lte: 0 }), { roles: [MONEY, OWNER] })], void: [] },
    create: { requires: where(is("may_be_made", 1)) },
    lock: { when: ["sent", "void"], except: ["void_reason"] },
    // One save makes the invoice with its lines: a line joins only one that has none yet (`linkable`).
    children: { invoice_lines: { via: "invoice_id", createIn: ["sent"] }, credits: { via: "invoice_id", createIn: ["sent"] } },
    noDelete: { when: "numbered" },
  },
  invoice_lines: { column: "state", initial: "written", moves: { written: [] }, lock: { when: ["written"] }, noDelete: { when: ["written"] } },
  credits: { column: "state", initial: "written", moves: { written: [] }, create: { requires: where(is("more_than_nothing", 1)) }, lock: { when: ["written"] }, noDelete: { when: ["written"] } },
  reseller_statements: {
    column: "state",
    initial: "draft",
    moves: { draft: [to("sent", where(is("open_sum", 0)))], sent: ["agreed", "draft"], agreed: ["settled"], settled: [] },
  },
};
