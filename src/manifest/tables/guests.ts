/**
 * The guests and what they booked.
 *
 * One booking is one buyer, one departure and several priced lines. Its places stand on the booking itself, so a move is one
 * changed link; lines and places have to agree before anything is paid. What a guest may still do is read from the clock and
 * from what the departure says, never from the page.
 */
import { addOnLink, among, at, bool, choice, clientKey, copied, createdAt, date, decimal, eq, fk, flag, followed, id, int, longText, money, opt, personal, saidIn, setting, stampNow, stampWho, sum, table, taken, text, guestVia, KEPT_FOR_TAX, worked, zero, type Table } from "../columns.ts";
import { OFFERS, VOUCHERS } from "../add-ons.ts";
import { ANSWERS } from "./people.ts";
import { DEPARTURE_STATES, OFF_CAUSES, ON } from "./departures.ts";
import { MARGIN_WORDS, TAX_WAYS } from "./programs.ts";

const email = (more: Record<string, unknown> = {}) => ({ ...personal, normalize: "email", validation: { format: "email" }, ...more });

export const CUSTOMERS: Table = table(
  "customers",
  "Guest",
  "Guests",
  [
    id,
    createdAt,
    text("email", 254, "Mail", { ...opt, unique: true, rules: email() }),
    text("name", 120, "Name", { ...opt, rules: personal }),
    text("phone", 40, "Phone", { ...opt, rules: personal }),
    text("language", 16, "Language", opt),
    // A guest with a phone alone is found again by the booking that put them on file.
    text("booked_ref", 16, "On file since booking", { ...opt, unique: true }),
    bool("news_ok", "May get news", false),
    at("forgotten_at", "Forgotten", opt),
  ],
  { keyField: "name" },
);

export const BOOKING_STATES = {
  held: "Being paid", offered: "Offered", awaiting_transfer: "Waits for a transfer", booked: "Booked", moving: "Changing the day", resold: "Booked by a reseller", kept: "Kept back",
  to_choose: "To choose", voucher_wanted: "Voucher on its way", voucher: "Voucher", money_back: "Money back",
  cancelled: "Cancelled", cancelled_part: "Cancelled, part kept", cancelled_late: "Cancelled late", cancelled_by_us: "Cancelled by us", lapsed: "Ran out", let_go: "Let go",
};
/** Each takes its places on the tour. */
export const COUNTED = ["held", "awaiting_transfer", "offered", "booked", "moving", "resold", "kept"];
/** The guest is coming. */
const CLOSED = among("departure_state", "called_off", "not_run", "settled");
const COMING = ["booked", "moving", "resold"];
export const OVER = ["money_back", "voucher", "lapsed", "cancelled", "cancelled_part", "cancelled_late", "cancelled_by_us"];
export const WAYS = { own_page: "Own page", desk: "Desk", reseller: "Reseller", site: "Booking site", request: "Private tour", kept: "Kept back" };
export const COLLECTS = { us: "The guest pays us", them: "The reseller collects" };

const percent = (state: string, column: string, otherwise: unknown) => ({ if: [eq("state", state), zero(column), otherwise] });

export const BOOKINGS: Table = table(
  "bookings",
  "Booking",
  "Bookings",
  [
    id,
    createdAt,
    text("ref", 16, "Number", { ...opt, unique: true, rules: { code: { length: 8, prefix: "TO-" } } }),
    fk("customer_id", "customers", "Guest", true),
    // Whoever is on file under this address: a booking written by hand finds its guest by it.
    fk("on_file_id", "customers", "On file under this address", true, { rules: { linkBy: { table: "customers", on: [{ column: "email", equals: "email" }] } } }),
    fk("by_phone_id", "customers", "On file by phone", true, { rules: { linkBy: { table: "customers", on: [{ column: "booked_ref", equals: "ref" }] } } }),
    // That there is an address or a phone, without saying which: what a rule may ask.
    at("mail_since", "Has an address since", { ...opt, rules: { stamp: { set: "now", on: { column: "email", filled: true } } } }),
    at("phone_since", "Has a phone since", { ...opt, rules: { stamp: { set: "now", on: { column: "phone", filled: true } } } }),
    // 1: nobody is on file for it and there is an address; 2: there is a phone alone.
    int("unfiled", "Guest not on file yet", { default: 0, rules: { formula: { if: [{ isNull: "customer_id" }, { if: [{ isNull: "mail_since" }, { if: [{ isNull: "phone_since" }, 0, 2] }, 1] }, 0] } } }),
    fk("program_id", "programs", "Program"),
    // Which day changes only while the places are held for it, and only to a tour that is not called off.
    fk("departure_id", "departures", "Departure", true, {
      index: true,
      rules: { changes: [{ while: { column: "state", in: ["held", "offered", "moving", "kept", "lapsed", "resold"] } }] },
    }),
    choice("way", "Booked through", WAYS, { default: "desk" }),
    // ── who ──
    text("buyer_name", 120, "Name", { ...opt, rules: personal }),
    text("email", 254, "Mail", { ...opt, rules: email() }),
    text("phone", 40, "Phone", { ...opt, rules: personal }),
    // What the guest's own page says of the two above: "m…@example.com". A link can be sent on, so they are never read there.
    text("mail_shown", 100, "Mail, as the guest's page shows it", { ...opt, rules: personal }),
    text("phone_shown", 30, "Phone, as the guest's page shows it", { ...opt, rules: personal }),
    text("company", 160, "Company", { ...opt, rules: personal }),
    text("address", 300, "Address", { ...opt, rules: personal }),
    text("tax_id", 40, "Tax number", { ...opt, rules: personal }),
    // The same address in its parts, as an invoice asks for it. `address` is from before, in one piece.
    text("street", 160, "Street", { ...opt, rules: personal }),
    text("postcode", 20, "Postcode", { ...opt, rules: personal }),
    text("town", 120, "Town", { ...opt, rules: personal }),
    text("country", 2, "Country", { ...opt, rules: personal }),
    text("their_ref", 100, "Reference for the invoice", { ...opt, rules: personal }),
    text("language", 16, "Language", opt),
    text("note", 500, "Note", { ...opt, rules: { ...personal, plainText: { digits: 20, max: 500 } } }),
    bool("news", "Wants news", false),
    // ── how many: the places, and what the lines say ──
    int("seats", "Places", { rules: { validation: { min: 1, max: 200 } } }),
    sum("line_seats", "Places of the lines", "booking_lines", "booking_id", "seats", {}, "int"),
    sum("adults", "Adults", "booking_lines", "booking_id", "adults", {}, "int"),
    sum("minors", "Children", "booking_lines", "booking_id", "minors", {}, "int"),
    flag("not_right", "Places and lines differ", { or: [{ gt: ["seats", "line_seats"] }, { lt: ["seats", "line_seats"] }, { and: [{ gt: ["minors", 0] }, { lte: ["adults", 0] }] }] }),
    bool("wants_names", "Asks for names", null, { nullable: true, rules: taken("program_id", "names_wanted") }),
    // ── what was agreed ──
    // Given before the booking stands, and kept as it was from then on.
    bool("acknowledged", "Acknowledged", false, { rules: { changes: [{ while: { column: "state", in: ["held", "offered", "kept"] } }] } }),
    at("acknowledged_at", "Acknowledged on", { ...opt, rules: stampNow("acknowledged", [true]) }),
    int("ack_version", "Version acknowledged", { ...opt, rules: { default: { from: setting("ack_version") } } }),
    text("legal_version", 30, "Terms agreed to", { ...opt, rules: { personal: false, legalVersion: { acceptedAt: "terms_accepted_at" } } }),
    at("terms_accepted_at", "Terms agreed on", opt),
    // ── its own link, and the code on the ticket ──
    text("code", 40, "Ticket code", { ...opt, unique: true, rules: { code: { length: 16 } } }),
    text("link_token", 40, "Link", { ...opt, unique: true, rules: { code: { length: 16, renew: { on: { column: "email", changed: true } } } } }),
    clientKey,
    // ── the tour's, in step with it ──
    at("starts_at", "Starts", { ...opt, rules: followed("departure_id", "starts_at") }),
    at("ends_at", "Ends", { ...opt, rules: followed("departure_id", "ends_at") }),
    text("tour_language", 16, "Language of the tour", { ...opt, rules: followed("departure_id", "language") }),
    fk("meeting_point_id", "meeting_points", "Meeting point", true, { rules: followed("departure_id", "meeting_point_id") }),
    at("sales_close_at", "Booking closes", { ...opt, rules: followed("departure_id", "sales_close_at") }),
    at("free_until", "Free to cancel until", { ...opt, rules: followed("departure_id", "free_until") }),
    at("part_until", "Part back until", { ...opt, rules: followed("departure_id", "part_until") }),
    at("free_again_until", "Free to leave until", { ...opt, rules: followed("departure_id", "free_again_until") }),
    at("kept_until", "Kept back until", { ...opt, rules: followed("departure_id", "kept_until") }),
    // A tour that changed in a way that counts: where and when it was before, and the company's words on it.
    at("changed_at", "Tour changed", { ...opt, rules: followed("departure_id", "changed_at") }),
    at("was_starts_at", "Started before", { ...opt, rules: followed("departure_id", "was_starts_at") }),
    fk("was_point_id", "meeting_points", "Met before at", true, { rules: followed("departure_id", "was_point_id") }),
    text("change_text", 500, "What changed", { ...opt, rules: followed("departure_id", "change_text") }),
    // What a page says before somebody pays: from how many it runs, and by when they are told.
    int("least", "Smallest number of guests", { ...opt, rules: followed("departure_id", "minimum") }),
    at("decide_at", "Decided by", { ...opt, rules: followed("departure_id", "decide_at") }),
    at("called_off_at", "Tour called off", { ...opt, rules: followed("departure_id", "called_off_at") }),
    choice("off_cause", "Why it was called off", OFF_CAUSES, { ...opt, rules: followed("departure_id", "off_cause") }),
    text("off_text", 500, "What the guest reads", { ...opt, rules: followed("departure_id", "off_text") }),
    choice("departure_state", "State of the tour", DEPARTURE_STATES, { ...opt, rules: followed("departure_id", "state") }),
    choice("lead_state", "The guide's answer", ANSWERS, { ...opt, rules: followed("departure_id", "lead_state") }),
    fk("departure_request_id", "requests", "Private tour for", true, { rules: followed("departure_id", "request_id") }),
    // ── the program's, as it was ──
    text("tour", 120, "Tour", { ...opt, rules: { personal: false, ...taken("program_id", "name") } }),
    // The program's words in the guest's language, where they are written.
    fk("words_id", "program_texts", "Text of the program", true, { rules: { linkBy: { table: "program_texts", on: [{ column: "program_id", equals: "program_id" }, { column: "language", equals: "language" }] } } }),
    int("part_keep", "Kept in the middle step, percent", { ...opt, rules: taken("program_id", "part_keep") }),
    int("late_keep", "Kept late, percent", { ...opt, rules: taken("program_id", "late_keep") }),
    int("party_max", "Largest party online", { ...opt, rules: taken("program_id", "max_party") }),
    decimal("tax_rate", "VAT, percent", 2, { ...opt, rules: taken("program_id", "tax_rate") }),
    choice("tax_way", "Tax", TAX_WAYS, { ...opt, rules: taken("program_id", "tax_way") }),
    // A private tour takes only the booking of its own request, and one called off or settled takes nobody new. Whoever is on
    // it already goes on: a payment that lands late, and the way from it to another day. Online, a party has a limit.
    int("wrong_tour", "Not this guest's tour", {
      default: 0,
      rules: {
        formula: {
          if: [
            { and: [CLOSED, among("state", "held", "offered", "kept")] },
            1,
            {
              if: [
                { and: [CLOSED, eq("state", "moving")] },
                { if: [{ same: ["moving_from_id", "departure_id"] }, 0, 1] },
                {
                  if: [
                    { isNull: "departure_request_id" },
                    { if: [{ and: [eq("way", "own_page"), eq("state", "held"), { gt: ["seats", { coalesce: ["party_max", 60] }] }] }, 1, 0] },
                    { if: [{ same: ["request_id", "departure_request_id"] }, 0, 1] },
                  ],
                },
              ],
            },
          ],
        },
      },
    }),
    int("off_step", "Called off: who is to be told", {
      default: 0,
      rules: { formula: { if: [eq("state", "to_choose"), 3, { if: [eq("state", "voucher_wanted"), 4, { if: [eq("departure_state", "called_off"), { if: [{ or: [eq("state", "booked"), eq("pay_step", 2)] }, 1, { if: [eq("state", "resold"), 2, 0] }] }, 0] }] }] } },
    }),
    // ── offers, moves and the list they came from ──
    fk("request_id", "requests", "Request", true),
    fk("waitlist_id", "waitlist", "From the waiting list", true),
    at("offer_until", "Offer stands until", opt),
    bool("transfer_ok", "May pay by transfer", false),
    at("pay_by", "Pay by", opt),
    at("remind_transfer_at", "Remind of the transfer on", { ...opt, rules: { stamp: { set: { moment: { column: "pay_by", minus: { days: 2 } } }, on: { columns: ["pay_by"] } } } }),
    at("move_until", "May change the day until", opt),
    at("held_until", "Held until", { ...opt, rules: { stamp: { set: { addMinutes: { minutes: setting("hold_minutes") } }, on: ["create", { column: "state", values: ["moving"] }] } } }),
    // Places a guest does not want after all: the clock lets them go at its next look, as it does when the time is up.
    bool("given_back", "Given back before it was paid", false, { rules: { changes: [{ while: { column: "state", in: ["held"] } }] } }),
    at("given_back_at", "Given back on", { ...opt, rules: stampNow("given_back", [true]) }),
    choice("state", "State", BOOKING_STATES, {
      default: "held",
      tones: { held: "info", offered: "info", awaiting_transfer: "warn", booked: "pos", moving: "info", resold: "pos", kept: "neutral", to_choose: "warn", voucher_wanted: "info", voucher: "neutral", money_back: "neutral", cancelled: "neutral", cancelled_part: "neutral", cancelled_late: "neutral", cancelled_by_us: "danger", lapsed: "neutral", let_go: "neutral" },
    }),
    choice("cancelled_by", "Cancelled by", { guest: "The guest", office: "Us" }, opt),
    text("cancelled_text", 500, "Why we cancelled, for the guest", { ...opt, rules: { personal: false } }),
    // Asked, never needed.
    text("leave_reason", 300, "Why the guest cancelled", { ...opt, rules: { ...personal, plainText: { digits: 20, max: 300 }, changes: [{ while: { column: "state", in: ["booked", "cancelled", "cancelled_part", "cancelled_late"] } }] } }),
    at("cancelled_at", "Cancelled on", { ...opt, rules: stampNow("state", ["cancelled", "cancelled_part", "cancelled_late", "cancelled_by_us"]) }),
    at("voucher_at", "Voucher asked for", { ...opt, rules: stampNow("state", ["voucher_wanted"]) }),
    // After a call-off: until when to choose, and when to remind.
    at("choose_until", "To choose until", { ...opt, rules: { stamp: { set: { moment: { column: "called_off_at", plus: { hours: setting("choose_hours") } } }, on: { column: "state", values: ["to_choose"] } } } }),
    at("choose_remind_at", "Remind to choose on", { ...opt, rules: { stamp: { set: { moment: { column: "called_off_at", plus: { hours: 60 } } }, on: { column: "state", values: ["to_choose"] } } } }),
    // The tour a guest was on when they began to look at other days: only another one than that is a new day.
    fk("moving_from_id", "departures", "Tour it was on", true, { rules: { stamp: { set: { copy: "departure_id" }, on: { column: "state", values: ["moving"] } } } }),
    int("new_day", "On another day now", { default: 0, rules: { formula: { if: [{ isNull: "moving_from_id" }, 0, { if: [{ same: ["moving_from_id", "departure_id"] }, 0, 1] }] } } }),
    // A reseller who collected the money tells its own guest: this is when it was told.
    at("reseller_told_at", "Reseller told on", opt),
    at("link_again_at", "Link sent again", opt),
    int("seats_live", "Places taken", { default: 0, rules: { formula: { if: [among("state", ...COUNTED.filter((s) => s !== "kept")), "seats", 0] } } }),
    sum("came", "Came", "arrivals", "booking_id", "people", { where: { column: "taken_back", eq: false } }, "int"),
    // The code opens nothing until the booking stands.
    flag("code_open", "Ticket is good", among("state", "booked", "moving", "resold", "to_choose")),
    // A guide reads the guest list only of a tour that is on or just over, and that they did not turn down.
    flag("guide_sees", "The guide sees it", { and: [among("departure_state", "planned", "to_decide", "going", "done"), among("lead_state", "planned", "accepted"), among("state", ...COMING)] }),
    // ── money ──
    sum("subtotal", "Sum of the lines", "booking_lines", "booking_id", "amount"),
    decimal("discount", "Discount", "currency", opt),
    // Whose discounts count, as it was when it was booked. Offers closes that with the booking, and one written by hand is put to
    // its guest a minute later: so it is not the link to the guest itself.
    fk("sold_to_id", "customers", "Guest it was sold to", true, { rules: { stamp: { set: { copy: "customer_id" }, on: "create" } } }),
    bool("customer_proved", "Address proved", null, opt),
    worked("total", "Total", { max: [0, { sub: [zero("subtotal"), zero("discount")] }] }),
    sum("paid", "Paid", "payments", "booking_id", "amount", { where: { column: "voided", eq: false } }),
    sum("refunded", "Given back", "refunds", "booking_id", "counted"),
    sum("tax", "VAT in it", "booking_lines", "booking_id", "tax"),
    // For an invoice: the net sum, and the rate only where VAT may be named.
    worked("net", "Net", { sub: [zero("total"), zero("tax")] }),
    decimal("rate_named", "VAT named on an invoice, percent", 2, { default: 0, rules: { formula: { if: [eq("tax_way", "margin"), 0, zero("tax_rate")] } } }),
    worked("due", "To pay", { if: [among("state", "held", "offered", "awaiting_transfer", "booked", "moving"), { add: [{ sub: [zero("total"), zero("paid")] }, zero("refunded")] }, 0] }),
    // What came and has not gone back; and what that means while the booking does not stand yet: 1 paid, so a rule books it;
    // 2 money is there and something is missing, so no clock lets it go and the first page of the office names it.
    worked("money_in", "Money on it", { sub: [zero("paid"), zero("refunded")] }),
    int("pay_step", "Money came before it was booked", {
      default: 0,
      rules: { announce: true, formula: { if: [{ and: [among("state", "held", "offered", "awaiting_transfer"), { gt: [{ sub: [zero("paid"), zero("refunded")] }, 0] }] }, { if: [{ and: [{ gte: [{ sub: [zero("paid"), zero("refunded")] }, zero("total")] }, eq("not_right", 0)] }, 1, 2] }, 0] } },
    }),
    // What a cancel costs in the middle and at the end, as the confirmation says it. Rounded for the guest, as the cancel itself is.
    worked("part_sum", "Kept in the middle step", { sub: [zero("total"), { div: [{ mul: [zero("total"), { sub: [100, zero("part_keep")] }] }, 100] }] }),
    worked("late_sum", "Kept late", { sub: [zero("total"), { div: [{ mul: [zero("total"), { sub: [100, zero("late_keep")] }] }, 100] }] }),
    // The share the office keeps when it cancels itself.
    int("keep_typed", "Kept, percent", { ...opt, rules: { validation: { min: 0, max: 100 } } }),
    int("keep_percent", "Share kept", {
      default: 0,
      rules: { formula: percent("cancelled_part", "part_keep", percent("cancelled_late", "late_keep", percent("cancelled_by_us", "keep_typed", { if: [among("state", ...COMING), 100, 0] }))) },
    }),
    // Half of an odd sum is rounded for the guest, so what is not kept is worked out first.
    worked("not_kept", "Not kept", { div: [{ mul: [zero("total"), { sub: [100, zero("keep_percent")] }] }, 100] }),
    worked("kept_total", "Kept", { sub: [zero("total"), zero("not_kept")] }),
    // What an invoice is for: of a cancelled one, what came and is kept; nothing where a reseller took the money, and nothing while nobody has agreed to pay.
    worked("billable", "To be invoiced", {
      if: [eq("collects", "them"), 0, { if: [among("state", "awaiting_transfer", "booked", "moving", "resold"), zero("total"), { if: [among("state", "cancelled_part", "cancelled_late", "cancelled_by_us"), { min: [zero("kept_total"), { max: [0, zero("money_in")] }] }, 0] }] }],
    }),
    // One invoice stands at a time, whoever presses: Adminium refuses the second.
    int("invoices_most", "Invoices at most", { default: 1 }),
    sum("invoices_out", "Invoices that stand", "invoices", "booking_id", "stands", { cap: true, balance: { column: "invoices_left", of: "invoices_most" } }, "int"),
    int("invoices_left", "Invoices still possible", { default: 1 }),
    // Until this version the paper was drawn from the booking itself. Nobody writes this: none is drawn so any more, and the old ones stay readable.
    int("paper_of_booking", "Invoice drawn from the booking", { default: 0 }),
    // What we earn on it. A tour called off earns nothing, whatever its booking still says.
    worked("earned", "Earned", { if: [{ and: [among("state", ...COMING), eq("departure_state", "called_off")] }, 0, zero("kept_total")] }),
    worked("give_back", "To give back", {
      if: [among("state", "to_choose", "voucher_wanted", "voucher", "held", "offered", "awaiting_transfer"), 0, { max: [0, { sub: [{ sub: [zero("paid"), zero("refunded")] }, zero("kept_total")] }] }],
    }),
    // The whole of it, before and after it went: what a mail can say however late it leaves.
    worked("back_sum", "Goes back in all", { max: [0, { sub: [zero("paid"), zero("kept_total")] }] }),
    worked("voucher_amount", "Worth as a voucher", { if: [among("state", "to_choose", "voucher_wanted", "voucher"), { sub: [zero("paid"), zero("refunded")] }, 0] }),
    // ── the reseller ──
    text("reseller_code", 32, "Reseller's code", { ...opt, rules: { personal: false, normalize: "code" } }),
    fk("reseller_id", "resellers", "Reseller", true, { rules: { lookup: { from: "reseller_code", table: "resellers", column: "code", where: [{ column: "active", eq: true }] } } }),
    text("reseller_ref", 60, "Their number", { ...opt, rules: { personal: false } }),
    choice("collects", "Who collects", COLLECTS, { ...opt, rules: taken("reseller_id", "collects") }),
    decimal("share_percent", "Reseller's share, percent", 2, { ...opt, rules: taken("reseller_id", "percent") }),
    text("reseller_email", 254, "Reseller's mail", { ...opt, rules: { personal: false, ...taken("reseller_id", "email") } }),
    worked("commission", "Commission", { div: [{ mul: [zero("earned"), zero("share_percent")] }, 100] }),
    sum("settled", "On statements", "statement_lines", "booking_id", "amount"),
    worked("to_settle", "To settle", { sub: [{ if: [eq("collects", "them"), { sub: [zero("earned"), zero("commission")] }, { if: [eq("collects", "us"), zero("commission"), 0] }] }, zero("settled")] }),
    text("made_by", 120, "Added by", { ...opt, rules: stampWho }),
  ],
  {
    keyField: "ref",
    keep: KEPT_FOR_TAX,
    capacity: { kind: "parent", via: "departure_id", size: { column: "places" }, amount: "seats", window: { closes: "sales_close_at" }, countWhere: { column: "state", values: COUNTED }, reserved: { states: ["kept"] } },
    belongs: [{ via: "departure_id" }],
    adjust: {
      by: { addOn: OFFERS },
      needs: VOUCHERS,
      lines: [{ table: "booking_lines", via: "booking_id", price: "price", quantity: "qty", discount: "discount", what: [{ column: "price_id", as: "item" }, { column: "program_id", as: "category" }] }],
      order: { discount: "discount", customer: { link: "sold_to_id", address: "email", proved: "customer_proved" }, currency: { setting: "currency" } },
      codes: { table: "booking_codes", via: "booking_id", typed: "typed", code: "code_id", voucher: "voucher_id", removed: "removed_at" },
      uses: "uses",
      frozen: { to: OVER },
      expect: "total",
    },
    postings: [
      { id: "uses", into: { addOn: OFFERS, ledger: "value", action: "redeem" }, needs: VOUCHERS, post: { on: { create: true } }, reverse: { on: { to: ["lapsed", "cancelled", "money_back", "voucher"] } }, map: {} },
      // Reserved in the guest's own save, and issued by a rule within minutes.
      { id: "voucher-instead", into: { addOn: OFFERS, ledger: "value", action: "issue" }, needs: VOUCHERS, reserve: { on: { to: ["voucher_wanted"] } }, post: { on: { to: ["voucher"] } }, reverse: { on: { to: ["to_choose", "money_back"] } }, map: { amount: "voucher_amount", to_email: "email", to_name: "buyer_name", language: "language" } },
    ],
  },
);

export const BOOKING_LINES: Table = table(
  "booking_lines",
  "Line of a booking",
  "Lines of bookings",
  [
    id,
    createdAt,
    fk("booking_id", "bookings", "Booking"),
    guestVia("booking_id"),
    fk("program_id", "programs", "Program", true, { rules: taken("booking_id", "program_id") }),
    // Empty only on an offer the office priced itself.
    fk("price_id", "program_prices", "Price", true),
    text("label", 80, "Who", { ...opt, rules: { personal: false, ...copied("price_id", "label") } }),
    { ref: "label_texts", type: "json", nullable: true, label: { "en-US": "Who, in other languages" }, rules: copied("price_id", "label_texts") },
    money("price", "Price", { ...opt, rules: { ...copied("price_id", "price"), validation: { min: 0, max: 100_000 } } }),
    // 0 where nobody of that price comes any more, and an invoice still names the line: it cannot be removed then.
    int("qty", "How many", { rules: { validation: { min: 0, max: 60 } } }),
    int("seats_each", "Places each", { ...opt, rules: { ...copied("price_id", "seats"), validation: { min: 0, max: 200 } } }),
    int("is_adult", "Adults each", { ...opt, rules: { ...copied("price_id", "is_adult"), validation: { min: 0, max: 200 } } }),
    int("seats", "Places", { default: 0, rules: { formula: { mul: ["qty", zero("seats_each")] } } }),
    int("adults", "Adults", { default: 0, rules: { formula: { mul: ["qty", zero("is_adult")] } } }),
    int("minors", "Children", { default: 0, rules: { formula: { if: [eq("is_adult", 0), "qty", 0] } } }),
    worked("amount", "Amount", { mul: ["qty", zero("price")] }),
    decimal("discount", "Discount", "currency", opt),
    decimal("tax_rate", "VAT, percent", 2, { ...opt, rules: taken("booking_id", "tax_rate") }),
    choice("tax_way", "Tax", TAX_WAYS, { ...opt, rules: taken("booking_id", "tax_way") }),
    // Under the margin scheme no VAT is shown at all.
    worked("tax", "VAT", { if: [eq("tax_way", "margin"), 0, { div: [{ mul: [{ sub: ["amount", zero("discount")] }, zero("tax_rate")] }, { add: [100, zero("tax_rate")] }] }] }),
    // The day it was done on, as an invoice has to say.
    fk("departure_id", "departures", "Departure", true, { rules: followed("booking_id", "departure_id") }),
    at("starts_at", "Starts", { ...opt, rules: followed("departure_id", "starts_at") }),
    text("tour", 120, "Tour", { ...opt, rules: { personal: false, ...followed("booking_id", "tour") } }),
    text("language", 16, "Language", { ...opt, rules: { personal: false, ...followed("booking_id", "language") } }),
    // Under the line of an invoice: the tour, and the words the law asks for where VAT may not be shown.
    text("on_paper", 240, "Under the line of an invoice", { ...opt, rules: { personal: false, formula: { if: [eq("tax_way", "margin"), saidIn("language", "tour", MARGIN_WORDS), "tour"] } } }),
    int("guide_sees", "The guide sees it", { ...opt, rules: followed("booking_id", "guide_sees") }),
    worked("net", "Net", { sub: [{ sub: ["amount", zero("discount")] }, zero("tax")] }),
  ],
  { keep: KEPT_FOR_TAX, belongs: [{ via: "booking_id" }] },
);

/** Only where the program asks; gone a month after the tour. */
export const BOOKING_PEOPLE: Table = table(
  "booking_people",
  "Name in a party",
  "Names in parties",
  [id, createdAt, fk("booking_id", "bookings", "Booking"), guestVia("booking_id"), text("name", 120, "Name", { ...opt, rules: { ...personal, plainText: true } }), bool("child", "Child", false), int("guide_sees", "The guide sees it", { ...opt, rules: followed("booking_id", "guide_sees") })],
  { keyField: "name", belongs: [{ via: "booking_id" }] },
);

/** Codes typed with a booking: Offers answers them inside the save. */
export const BOOKING_CODES: Table = table(
  "booking_codes",
  "Code of a booking",
  "Codes of bookings",
  [id, createdAt, fk("booking_id", "bookings", "Booking"), guestVia("booking_id"), text("typed", 64, "Code"), addOnLink("code_id", OFFERS, "codes", "Discount code"), addOnLink("voucher_id", OFFERS, "vouchers", "Voucher"), at("removed_at", "Taken off", opt)],
  // Why a booking cost less, or what else paid for it: part of the books as the booking is.
  { keyField: "typed", keep: KEPT_FOR_TAX },
);

/** Counted at the start, part of a party at a time, on a phone that may have no signal. */
export const ARRIVALS: Table = table(
  "arrivals",
  "Arrival",
  "Arrivals",
  [
    id,
    createdAt,
    fk("booking_id", "bookings", "Booking"),
    guestVia("booking_id"),
    fk("departure_id", "departures", "Departure", true, { rules: taken("booking_id", "departure_id") }),
    int("people", "People", { rules: { validation: { min: 1, max: 200 } } }),
    { ...clientKey, rules: { retryKey: true } },
    text("made_by", 120, "By", { ...opt, rules: stampWho }),
    at("came_at", "Came at", opt),
    choice("departure_state", "State of the tour", DEPARTURE_STATES, { ...opt, rules: followed("departure_id", "state") }),
    // The pay is counted when the tour is closed: from then on nobody's tick changes any more.
    bool("taken_back", "Taken back", false, { rules: { changes: [{ while: { column: "departure_state", in: [...ON, "done"] } }] } }),
  ],
  // How many came, and who counted them: a guide's pay is worked out from it, so it stays with the books. It names no guest.
  { keep: KEPT_FOR_TAX, belongs: [{ via: "departure_id" }, { via: "booking_id" }] },
);

export const WAITLIST: Table = table(
  "waitlist",
  "Waiting",
  "Waiting list",
  [
    id,
    createdAt,
    fk("departure_id", "departures", "Departure"),
    fk("customer_id", "customers", "Guest", true),
    text("email", 254, "Mail", { rules: email() }),
    text("name", 120, "Name", { ...opt, rules: personal }),
    text("language", 16, "Language", opt),
    int("seats", "Places", { rules: { validation: { min: 1, max: 60 } } }),
    text("link_token", 40, "Link", { ...opt, unique: true, rules: { code: { length: 16 } } }),
    text("tour", 120, "Tour", { ...opt, rules: { personal: false, ...taken("departure_id", "title") } }),
    at("starts_at", "Tour starts", { ...opt, rules: followed("departure_id", "starts_at") }),
    choice("state", "State", { waiting: "Waiting", offered: "Offered", claimed: "Booked", missed: "Missed", left: "Left", removed: "Taken off" }, { default: "waiting", tones: { waiting: "info", offered: "warn", claimed: "pos", missed: "neutral", left: "neutral", removed: "neutral" } }),
  ],
  { keyField: "email" },
);

/** Somebody asks for a tour of their own; the office answers with a day, a price and a link to pay. */
export const REQUESTS: Table = table(
  "requests",
  "Request",
  "Requests",
  [
    id,
    createdAt,
    fk("program_id", "programs", "Program"),
    fk("customer_id", "customers", "Guest", true),
    text("buyer_name", 120, "Name", { rules: personal }),
    text("email", 254, "Mail", { rules: email() }),
    text("phone", 40, "Phone", { ...opt, rules: personal }),
    text("language", 16, "Language", opt),
    int("people", "People", { rules: { validation: { min: 1, max: 2_000 } } }),
    date("wish_on", "Day wished for"),
    date("wish_on_2", "Or this day", opt),
    text("note", 500, "Note", { ...opt, rules: { ...personal, plainText: { digits: 20, max: 500 } } }),
    longText("answer_text", "What we answered"),
    text("tour", 120, "Tour", { ...opt, rules: { personal: false, ...taken("program_id", "name") } }),
    choice("state", "State", { new: "New", offered: "Offered", booked: "Booked", declined: "Declined", lapsed: "Ran out" }, { default: "new", tones: { new: "warn", offered: "info", booked: "pos", declined: "neutral", lapsed: "neutral" } }),
    at("declined_at", "Declined on", { ...opt, rules: stampNow("state", ["declined"]) }),
  ],
  { keyField: "buyer_name" },
);
