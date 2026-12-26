/**
 * The departures: the weekly ones, the dated ones made from them, what each is made of, and what its people write about it.
 *
 * A departure is one start of one program, on one day. When booking closes, when somebody decides on too few guests and
 * until when a guest cancels for nothing are worked out onto its own row by the timetable's rules, for one made by hand too.
 */
import { among, at, bool, choice, copied, count, createdAt, date, decimal, eq, fk, flag, followed, hhmm, id, int, longText, money, opt, setting, stampNow, stampWho, sum, table, taken, text, WEEKDAYS, worked, zero, type Table } from "../columns.ts";
import { EARNINGS, PAY } from "../add-ons.ts";
import { ANSWERS } from "./people.ts";
import { COST_BASES, PART_KINDS, SOURCES } from "./programs.ts";

export const DEPARTURE_STATES = { planned: "Planned", to_decide: "To decide", going: "It goes ahead", done: "Done", not_run: "Not run", called_off: "Called off", settled: "Closed" };
export const DEPARTURE_TONES = { planned: "info", to_decide: "warn", going: "pos", done: "neutral", not_run: "neutral", called_off: "danger", settled: "neutral" } as const;
export const OFF_CAUSES = { too_few: "Too few guests", weather: "Weather", guide: "No guide", supplier: "A supplier", other: "Something else" };
/** The tour is still ahead, or under way. */
export const ON = ["planned", "to_decide", "going"];

export const DEPARTURE_SLOTS: Table = table("departure_slots", "Weekly departure", "Weekly departures", [
  id,
  createdAt,
  fk("program_id", "programs", "Program"),
  choice("weekday", "Weekday", WEEKDAYS),
  hhmm("starts", "Starts"),
  int("minutes", "Length in minutes", { rules: { ...copied("program_id", "minutes"), validation: { min: 1, max: 1_439 } }, ...opt }),
  int("places", "Places", { rules: { ...copied("program_id", "places"), validation: { min: 1, max: 2_000 } }, ...opt }),
  text("language", 16, "Language", { default: "de-DE" }),
  fk("guide_id", "guides", "Guide", true),
  fk("vehicle_id", "vehicles", "Boat or bus", true),
  date("from_on", "From"),
  date("until_on", "Until", { ...opt, rules: { notBefore: { column: "from_on" } } }),
  // A change counts from this day: earlier tours stay as they are.
  date("changed_from", "Changed from", opt),
  bool("active", "Runs", true),
  text("made_by", 120, "Added by", { ...opt, rules: stampWho }),
]);

/** So many hours before the start: the program's own number, else the company's. */
const before = (column: string, hours: string, company: boolean, more: Record<string, unknown> = {}) => ({ column, hoursBefore: [{ via: "program_id", column: hours }, ...(company ? [setting(hours)] : [])], ...more });
const TIMETABLE = {
  slots: { table: "departure_slots", link: "slot_id", day: "slot_on", weekday: "weekday", starts: "starts", minutes: "minutes", from: "from_on", until: "until_on", active: "active", since: "changed_from" },
  time: { start: "starts_at", end: "ends_at", byHand: "time_by_hand" },
  carries: [
    { byHand: "places_by_hand", columns: [{ column: "places", from: "places" }] },
    // Whoever booked a tour in one language is not taken along in another.
    { byHand: "language_by_hand", columns: [{ column: "program_id", from: "program_id" }, { column: "language", from: "language" }], kept: true },
    { byHand: "vehicle_by_hand", columns: [{ column: "vehicle_id", from: "vehicle_id" }] },
  ],
  person: { column: "guide_id", from: "guide_id", usual: "usual_guide_id" },
  ahead: setting("weeks_ahead"),
  state: { column: "state", open: "planned", cancelled: "called_off" },
  held: ["booked"],
  closures: { table: "closures", from: "from_on", to: "to_on", active: "active" },
  refusals: {
    table: "slot_refusals", link: "slot_id", day: "slot_on", reason: "reason", detail: "detail", seen: "seen",
    reasons: [{ resource: "guide_id", value: "guide" }, { resource: "vehicle_id", value: "vehicle" }], other: "other",
  },
  // A guide's pay is read again for the tours to come.
  refresh: ["guide_id"],
  rules: [
    before("sales_close_at", "close_hours", true),
    before("decide_at", "decide_hours", true),
    before("auto_off_at", "auto_off_hours", false),
    before("free_until", "free_hours", false, { neverEarlier: true }),
    // No middle step where the program names none: a cancel then costs the late share.
    before("part_until", "part_hours", false),
    before("kept_until", "kept_until_hours", false),
    before("ask_at", "ask_hours", true),
  ],
};

/** What a tour's own part takes from the program's; `state` with it: what a supplier has to say yes to begins as "to ask". */
export const PART_OF_PROGRAM = ["day", "starts", "position", "kind", "title", "source", "supplier_id", "cost_basis", "group_of", "cost", "state", "note"] as const;

export const DEPARTURES: Table = table(
  "departures",
  "Departure",
  "Departures",
  [
    id,
    createdAt,
    // Where it came from: the weekly one and the day it stands for; both empty for one made by hand.
    fk("slot_id", "departure_slots", "Weekly departure", true),
    date("slot_on", "Day of the weekly departure", opt),
    fk("program_id", "programs", "Program"),
    text("title", 120, "Tour", { ...opt, rules: { personal: false, ...taken("program_id", "name") } }),
    // A private tour is one request's and no other's; while somebody is booked it stays with it.
    fk("request_id", "requests", "Private tour for", true, { rules: { changes: [{ while: { column: "has_bookings", in: [0] } }] } }),
    at("starts_at", "Starts"),
    at("ends_at", "Ends", { rules: { notBefore: { column: "starts_at" } } }),
    text("language", 16, "Language", { default: "de-DE" }),
    fk("meeting_point_id", "meeting_points", "Meeting point", true, { rules: copied("program_id", "meeting_point_id") }),
    fk("guide_id", "guides", "Guide", true),
    fk("usual_guide_id", "guides", "Usually with", true),
    fk("vehicle_id", "vehicles", "Boat or bus", true),
    int("places", "Places", { rules: { validation: { min: 1, max: 2_000 } } }),
    int("minimum", "Guests needed", { ...opt, rules: { ...copied("program_id", "minimum"), validation: { min: 1, max: 2_000 } } }),
    int("kept_back", "Places kept back", { ...opt, rules: { ...copied("program_id", "kept_back"), validation: { min: 0, max: 200 } } }),
    choice("lead_state", "The guide's answer", ANSWERS, { default: "planned", tones: { planned: "info", asked: "warn", accepted: "pos", declined: "danger" } }),
    // ── changed by hand: a change of the weekly departure leaves these alone ──
    bool("time_by_hand", "Time changed by hand", false),
    bool("places_by_hand", "Places changed by hand", false),
    bool("vehicle_by_hand", "Boat or bus changed by hand", false),
    bool("language_by_hand", "Language changed by hand", false),
    // ── called off: written in the save that says so, and by nothing else ──
    at("called_off_at", "Called off", opt),
    choice("off_cause", "Why", OFF_CAUSES, opt),
    text("off_by", 120, "Called off by", { ...opt, rules: { stamp: { set: "user-name", on: { column: "state", values: ["called_off"] } } } }),
    text("off_text", 500, "What guests read", opt),
    // ── a big change opens a free way out until then ──
    at("free_again_until", "Free to leave until", opt),
    text("change_text", 500, "What changed", opt),
    // Where and when it was before, and when that ended, all written with the change: a guest reads them.
    at("was_starts_at", "Started before", opt),
    fk("was_point_id", "meeting_points", "Met before at", true),
    at("changed_at", "Changed on", opt),
    // ── worked out from the start, never typed ──
    at("sales_close_at", "Booking closes", opt),
    at("decide_at", "Decided on", opt),
    at("auto_off_at", "Called off by itself", opt),
    at("free_until", "Free to cancel until", opt),
    at("part_until", "Part back until", opt),
    at("kept_until", "Kept back until", opt),
    at("ask_at", "Suppliers are asked", opt),
    choice("state", "State", DEPARTURE_STATES, { default: "planned", tones: DEPARTURE_TONES }),
    // Who let it go ahead, and when; and when its list was closed.
    at("going_at", "Goes ahead since", { ...opt, rules: { stamp: { set: "now", on: { column: "state", values: ["going"] }, clearOnBack: true } } }),
    text("going_by", 120, "Let go ahead by", { ...opt, rules: { stamp: { set: "user-name", on: { column: "state", values: ["going"] }, clearOnBack: true } } }),
    at("settled_at", "Closed on", { ...opt, rules: stampNow("state", ["settled"]) }),
    // ── who is on it ──
    sum("booked", "Booked", "bookings", "departure_id", "seats_live", {}, "int"),
    sum("came", "Came", "arrivals", "departure_id", "people", { where: { column: "taken_back", eq: false } }, "int"),
    // The same number, heard by the rule that passes it on to the parts: a total alone tells nobody that it moved.
    int("booked_now", "Booked, passed on", { default: 0, rules: { announce: true, formula: zero("booked") } }),
    int("heads", "Guests the parts count with", { default: 0 }),
    count("open_parts", "Parts not confirmed", "departure_parts", "departure_id", { where: { column: "open", eq: 1 } }),
    flag("has_bookings", "Somebody is booked", { gt: ["booked", 0] }),
    int("private", "Private tour", { default: 0, rules: { formula: { if: [{ isNull: "request_id" }, 0, 1] } } }),
    // Heard by the rule that lets a tour go ahead: a total alone tells nobody that it moved.
    int("enough", "Enough guests", { default: 0, rules: { announce: true, formula: { if: [{ isNull: "request_id" }, { if: [{ gte: [zero("booked"), zero("minimum")] }, 1, 0] }, 1] } } }),
    flag("undecided", "Too few, and not decided", { and: [eq("state", "to_decide"), eq("enough", 0)] }),
    // Nobody is on it and nobody came: once it is over a rule ends it as "not run", and it is never closed and paid.
    // Whatever its state: a move is judged on the row as it will be.
    flag("empty", "Nobody is on it", { and: [{ lte: [zero("booked"), 0] }, { lte: [zero("came"), 0] }] }),
    flag("unused", "Nobody was on it", { and: [among("state", "to_decide", "going", "done"), { lte: [zero("booked"), 0] }, { lte: [zero("came"), 0] }] }),
    flag("may_be_off", "May be called off", { or: [eq("booked", 0), eq("enough", 0), { neq: ["off_cause", "too_few"] }] }),
    // Places for booking sites are a booking of their own, made with the departure.
    flag("keeps", "Keeps places back", { gt: [zero("kept_back"), 0] }),
    choice("kept_as", "Kept as", { kept: "Kept back" }, { default: "kept" }),
    // ── money: planned first, then real ──
    sum("sales", "Sales", "bookings", "departure_id", "earned"),
    sum("commissions", "Commissions", "bookings", "departure_id", "commission"),
    sum("parts_cost", "Parts", "departure_parts", "departure_id", "cost_now"),
    money("pay_tour", "Pay for a tour", { ...opt, rules: taken("guide_id", "pay_tour") }),
    money("pay_hour", "Pay for an hour", { ...opt, rules: taken("guide_id", "pay_hour") }),
    money("pay_guest", "Pay for a guest", { ...opt, rules: taken("guide_id", "pay_guest") }),
    text("payee_code", 40, "Code in Earnings", { ...opt, rules: { personal: false, ...taken("guide_id", "payee_code") } }),
    // The code came after the tour was closed: the pay goes out then, once. `code_now` keeps in step with the guide's own row.
    text("code_now", 40, "The guide's code by now", { ...opt, rules: { personal: false, ...followed("guide_id", "payee_code") } }),
    text("late_code", 40, "Paid later to", { ...opt, rules: { personal: false, changes: [{ while: { column: "state", in: ["settled"] } }] } }),
    int("pay_waits", "The guide's pay waits for a code", { default: 0, rules: { formula: { if: [{ and: [eq("state", "settled"), { isNull: "payee_code" }, { isNull: "late_code" }] }, { if: [{ isNull: "guide_id" }, 0, 1] }, 0] } } }),
    int("code_due", "The code is there now", { default: 0, rules: { formula: { if: [{ and: [eq("state", "settled"), { isNull: "payee_code" }, { isNull: "late_code" }] }, { if: [{ isNull: "code_now" }, 0, 1] }, 0] } } }),
    bool("ask_lead", "The guide is asked first", null, { nullable: true, rules: taken("guide_id", "asks") }),
    decimal("hours", "Hours", 2, { ...opt, rules: { formula: { hoursBetween: ["starts_at", "ends_at"] } } }),
    // Nobody leads a tour that was called off or did not run.
    worked("pay", "The guide's pay", { if: [among("state", "called_off", "not_run"), 0, { add: [zero("pay_tour"), { mul: [zero("pay_hour"), zero("hours")] }, { mul: [zero("pay_guest"), zero("came")] }] }] }),
    // Written by whoever plans the further guides: what they get, added up.
    money("helpers_pay", "Further guides' pay", { default: 0, rules: { validation: { min: 0, max: 100_000 } } }),
    worked("profit", "Left over", { sub: [{ sub: [zero("sales"), zero("commissions")] }, { add: [zero("parts_cost"), zero("pay"), { if: [eq("state", "not_run"), 0, zero("helpers_pay")] }] }] }),
  ],
  {
    keyField: "title",
    unique: [["slot_id", "slot_on"]],
    occupies: { resource: ["guide_id", "vehicle_id"], start: "starts_at", end: "ends_at", countWhere: { column: "state", values: ["planned", "to_decide", "going", "done", "settled"] } },
    timetable: TIMETABLE,
    fromTemplate: { column: "program_id", tasks: "program_parts", children: "departure_parts", copy: [...PART_OF_PROGRAM] },
    // A guide reaches the tours they lead, and those they help on while the plan says so.
    belongs: [
      { column: "guide_id", person: "user_id" },
      { through: { table: "departure_guides", link: "departure_id", on: "id", user: "user_id", while: { column: "state", in: ["planned", "asked", "accepted", "worked"] } } },
    ],
    // Once, when the guest list is closed: the phone's arrivals are in by then. The tour of a guide without a code in Earnings
    // closes all the same: the first page names the guide, and their pay goes out when the code is typed.
    postings: [
      { id: "tour-pay", into: { addOn: EARNINGS, ledger: "earnings", action: "credit" }, needs: PAY, only: { column: "payee_code", set: true }, post: { on: { to: ["settled"] } }, map: { code: "payee_code", amount: "pay", on: "starts_at", kind: { value: "tour" }, label: "title" } },
      { id: "tour-pay-late", into: { addOn: EARNINGS, ledger: "earnings", action: "credit" }, needs: PAY, post: { on: { column: "late_code", set: true } }, map: { code: "late_code", amount: "pay", on: "starts_at", kind: { value: "tour" }, label: "title" } },
    ],
  },
);

export const PART_STATES = { not_needed: "Nobody to ask", to_ask: "To ask", asked: "Asked", confirmed: "Confirmed", declined: "Declined", cancelled: "Cancelled" };
/** What a departure is really made of: its own copy of the program's parts. */
export const DEPARTURE_PARTS: Table = table(
  "departure_parts",
  "Part of a departure",
  "Parts of departures",
  [
    id,
    createdAt,
    fk("departure_id", "departures", "Departure"),
    int("day", "Day", { default: 1, rules: { validation: { min: 1, max: 1 } } }),
    hhmm("starts", "At", true),
    int("position", "Order", { default: 0 }),
    choice("kind", "Kind", PART_KINDS, { default: "other" }),
    text("title", 160, "Part", { rules: { personal: false } }),
    choice("source", "Whose", SOURCES, { default: "ours" }),
    // Another supplier only while none is asked: the old one's link must not open what the new one is told.
    fk("supplier_id", "suppliers", "Supplier", true, { rules: { requiredWhen: { column: "source", in: ["supplier"] }, changes: [{ while: { column: "state", in: ["not_needed", "to_ask", "declined", "cancelled"] } }] } }),
    choice("cost_basis", "Costs", COST_BASES, { default: "person" }),
    int("group_of", "People in a group", { ...opt, rules: { requiredWhen: { column: "cost_basis", in: ["group"] }, validation: { min: 1, max: 2_000 } } }),
    money("cost", "Cost", { ...opt, rules: { validation: { min: 0, max: 100_000 } } }),
    longText("note", "Note for the supplier"),
    // ── the tour's, in step ──
    text("tour", 120, "Tour", { ...opt, rules: { personal: false, ...taken("departure_id", "title") } }),
    at("ask_at", "Ask on", { ...opt, rules: followed("departure_id", "ask_at") }),
    at("starts_at", "Tour starts", { ...opt, rules: followed("departure_id", "starts_at") }),
    at("called_off_at", "Tour called off", { ...opt, rules: followed("departure_id", "called_off_at") }),
    choice("departure_state", "State of the tour", DEPARTURE_STATES, { ...opt, rules: followed("departure_id", "state") }),
    flag("departure_on", "The tour is on", among("departure_state", ...ON)),
    // ── the supplier's ──
    text("supplier_email", 254, "Asked at", { ...opt, rules: { personal: true, ...taken("supplier_id", "email") } }),
    text("supplier_name", 120, "Supplier's name", { ...opt, rules: { personal: false, ...taken("supplier_id", "name") } }),
    text("supplier_language", 16, "Supplier's language", { ...opt, rules: taken("supplier_id", "language") }),
    fk("meeting_point_id", "meeting_points", "Meeting point", true, { rules: followed("departure_id", "meeting_point_id") }),
    int("booked_now", "Booked now", { ...opt, rules: followed("departure_id", "heads") }),
    // How many were booked when the supplier was asked; the office sees it differ from today's number.
    int("people", "People asked for", { ...opt, rules: { validation: { min: 0, max: 2_000 } } }),
    // What a part is counted with: today's guests, and once a supplier was asked the number they know.
    int("heads", "People counted", { default: 0, rules: { formula: { if: [among("state", "not_needed", "to_ask"), zero("booked_now"), zero("people")] } } }),
    money("confirmed_cost", "Price confirmed", { ...opt, rules: { validation: { min: 0, max: 100_000 } } }),
    choice("confirmed_basis", "Confirmed", { all: "For everything", person: "For each person" }, opt),
    text("reference", 80, "Their reference", { ...opt, rules: { personal: false, plainText: { digits: 12, max: 80 } } }),
    text("supplier_note", 300, "Their note", { ...opt, rules: { personal: false, plainText: { digits: 20, max: 200 } } }),
    // On a tour that did not run only what a supplier said yes to, or sent a bill for.
    money("cost_now", "Costs now", {
      ...opt,
      rules: {
        formula: {
          if: [
            { isNull: "confirmed_cost" },
            { if: [{ and: [eq("departure_state", "not_run"), among("state", "not_needed", "to_ask", "asked", "declined", "cancelled")] }, 0, { if: [eq("cost_basis", "person"), { mul: [zero("cost"), "heads"] }, { if: [eq("cost_basis", "group"), { mul: [zero("cost"), { ceil: [{ div: ["heads", { coalesce: ["group_of", 1] }] }, 0] }] }, zero("cost")] }] }] },
            { if: [eq("confirmed_basis", "person"), { mul: ["confirmed_cost", "heads"] }, "confirmed_cost"] },
          ],
        },
      },
    }),
    choice("state", "State", PART_STATES, { default: "not_needed", tones: { not_needed: "neutral", to_ask: "warn", asked: "info", confirmed: "pos", declined: "danger", cancelled: "neutral" } }),
    flag("unasked", "Still to be asked", eq("state", "to_ask")),
    // Nobody is asked for nobody: the first guest sets it off.
    flag("nobody_yet", "Nobody booked yet", { lte: [zero("booked_now"), 0] }),
    flag("open", "Not confirmed", among("state", "to_ask", "asked", "declined")),
    at("asked_at", "Asked", { ...opt, rules: stampNow("state", ["asked"]) }),
    at("answered_at", "Answered", { ...opt, rules: stampNow("state", ["confirmed", "declined"]) }),
    // What they last said yes to, and when. Another supplier on the same part is told nothing of it.
    int("yes_people", "People they said yes to", { ...opt, rules: { stamp: { set: { copy: "people" }, on: { column: "state", values: ["confirmed"] } } } }),
    fk("yes_supplier_id", "suppliers", "Supplier who said yes", true, { rules: { stamp: { set: { copy: "supplier_id" }, on: { column: "state", values: ["confirmed"] } } } }),
    at("yes_at", "Said yes on", { ...opt, rules: stampNow("state", ["confirmed"]) }),
    int("people_before", "People before", { default: 0, rules: { formula: { if: [{ same: ["yes_supplier_id", "supplier_id"] }, zero("yes_people"), 0] } } }),
    at("new_number_at", "New number sent", opt),
    // The supplier's own way in: another one each time they are asked.
    text("link_token", 40, "Link", { ...opt, unique: true, rules: { code: { length: 16, renew: { on: { column: "state", values: ["asked"] } } } } }),
  ],
  { keyField: "title", belongs: [{ via: "departure_id" }] },
);

export const DEPARTURE_NOTES: Table = table(
  "departure_notes",
  "Note on a departure",
  "Notes on departures",
  [id, createdAt, fk("departure_id", "departures", "Departure"), at("starts_at", "Tour starts", { ...opt, rules: followed("departure_id", "starts_at") }), text("text", 1_000, "Note"), text("made_by", 120, "By", { ...opt, rules: stampWho }), bool("for_office", "For the office", false)],
  { keyField: "text", belongs: [{ via: "departure_id" }] },
);
