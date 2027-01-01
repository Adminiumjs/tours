/**
 * The company's roles, kept by Adminium on every read and write; no screen decides what somebody may see.
 *
 *   desk     sells and counts: bookings, till receipts, offers by phone. No void, no money back, no cost.
 *   guide    their own tours, from planned to the day after: who comes, how many are here, what the plan says. No mail address, no price.
 *   office   plans, calls off, answers, asks suppliers. Gives money back up to a limit the owner sets.
 *   money    prices and costs, payments, refunds, statements, profit. No guest's note, no phone. Books what is paid, and changes nothing else on it.
 *   owner    everything, and the only one who changes settings and legal texts, forgets a guest and exports.
 *
 * Whoever reaches many guests' addresses or gives money back signs in with a second factor.
 */
import type { Column } from "./columns.ts";
import { EARNINGS, OFFERS } from "./add-ons.ts";
import { PAGE_TABLES } from "./pages.ts";
import { DESK, GUIDE, MONEY, OFFICE, OWNER } from "./role-keys.ts";
import { TABLES, tableOf } from "./tables.ts";

type Limit = Record<string, unknown>;
type Action = "read" | "create" | "update" | "delete" | "read_pii" | "export";

const grant = (tables: string[], ...actions: Action[]) => tables.flatMap((table) => actions.map((action) => `table:@${table}:${action}`));
const columnsOf = (table: string): Column[] => tableOf(table).columns;
const known = (table: string, columns: string[]) => {
  for (const c of columns) if (!columnsOf(table).some((column) => column.ref === c)) throw new Error(`${table} has no column "${c}"`);
  return columns;
};
/** Every column of a table but some: a new column of money must be named here before the desk reads it. */
const allBut = (table: string, hidden: string[]) => {
  known(table, hidden);
  return columnsOf(table).map((c) => c.ref).filter((c) => !hidden.includes(c));
};
const pagesFor = (tables: string[]) => Object.entries(PAGE_TABLES).filter(([, table]) => tables.includes(table)).map(([ref]) => `page:@${ref}:view`);

const EVERYTHING = TABLES.map((t) => t.ref);
/** Tables with personal columns: masked for a role that may not read them. */
const PERSONAL = TABLES.filter((t) => t.columns.some((c) => c.rules?.["personal"] === true)).map((t) => t.ref);
/** What the company offers. */
const OFFER = ["programs", "program_texts", "program_prices"];
const PLACES = ["meeting_points", "vehicles", "closures"];

// ── what nobody types ────────────────────────────────────────────────────────
const WORKED_OUT = new Set(["copy", "formula", "rollup", "stamp", "code", "linkBy", "band", "sequence", "format", "legalVersion", "lookup"]);
/** A copy that only fills a gap may be typed over; one that always wins may not. */
const workedOut = (c: Column) => Object.entries(c.rules ?? {}).some(([rule, says]) => WORKED_OUT.has(rule) && !(rule === "copy" && (says as { mode?: string }).mode === undefined));
/** Written by Adminium: with what an add-on or a payment service says, or by the clock. */
const ANSWERED: Record<string, string[]> = {
  bookings: ["discount", "customer_proved", "terms_accepted_at", "reseller_told_at", "invoices_most", "invoices_left", "paper_of_booking"],
  invoices: ["currency", "no_vat", "missing", "beyond", "creditable"],
  booking_lines: ["discount"],
  booking_codes: ["code_id", "voucher_id"],
  payments: ["payment_ref", "provider", "currency", "card_balance_after"],
  refunds: ["provider_ref", "refund_state"],
  customers: ["forgotten_at"],
  departures: ["slot_id", "slot_on", "usual_guide_id", "sales_close_at", "decide_at", "auto_off_at", "free_until", "part_until", "kept_until", "ask_at", "kept_as", "heads"],
  slot_refusals: ["slot_id", "slot_on", "reason", "detail"],
};
const typed = (table: string, but: string[] = []) =>
  columnsOf(table)
    .filter((c) => c.role === undefined && !workedOut(c) && !(ANSWERED[table] ?? []).includes(c.ref) && !known(table, but).includes(c.ref))
    .map((c) => c.ref);

/** A till receipt or a voucher at the desk; a transfer is the office's to see on the account. Never "online": only a payment service writes that. */
const paidBy = (...method: string[]): Limit => ({ creatable: typed("payments", ["voided", "void_reason"]), creatableValues: { method } });
/** An invoice is never changed: what may be written on one that is out is that it is taken back, and why. */
const TAKEN_BACK: Limit = { writable: ["state", "void_reason"], writableValues: { state: ["void"] }, writableFrom: { state: ["sent"] } };
const BACK_BY_HAND: Limit = { creatable: ["payment_id", "amount", "method", "reason"] };

// ── desk ─────────────────────────────────────────────────────────────────────
const DEPARTURE_MONEY = ["sales", "commissions", "parts_cost", "pay_tour", "pay_hour", "pay_guest", "payee_code", "code_now", "late_code", "pay", "helpers_pay", "profit"];
/** A cancel of the company's own: the share it keeps, and why. */
const OURS = ["keep_typed", "cancelled_text"];
/** The steps of a cancel, and never a share typed or a cancel of the company's own. */
const DESK_STATES = ["held", "offered", "resold", "awaiting_transfer", "booked", "moving", "cancelled", "cancelled_part", "cancelled_late", "money_back", "voucher_wanted", "lapsed", "let_go"];
const DESK_READS = ["settings", ...OFFER, ...PLACES, "departures", "customers", "bookings", "booking_lines", "booking_people", "booking_codes", "arrivals", "payments", "refunds", "requests", "waitlist", "resellers", "messages"];
const DESK_PERMISSIONS = [
  "app:@:staff",
  ...grant(DESK_READS, "read"),
  ...grant(["customers", "bookings", "booking_people", "requests", "waitlist"], "read_pii"),
  ...grant(["customers", "bookings", "booking_lines", "booking_people", "booking_codes", "requests", "waitlist"], "create", "update"),
  ...grant(["booking_lines", "booking_people"], "delete"),
  ...grant(["arrivals", "payments"], "create"),
  ...grant(["arrivals"], "update"),
];
const DESK_LIMITS: Record<string, Limit> = {
  settings: { readable: allBut("settings", ["refund_limit", "transfer_holder", "transfer_iban", "transfer_bic"]) },
  departures: { readable: allBut("departures", DEPARTURE_MONEY) },
  bookings: { readable: allBut("bookings", ["commission", "to_settle", "settled", "share_percent", "reseller_email"]), writable: typed("bookings", OURS), writableValues: { state: DESK_STATES }, creatable: typed("bookings", OURS), creatableValues: { state: ["held", "offered"] } },
  resellers: { readable: ["id", "name", "kind", "code", "collects", "active"] },
  payments: paidBy("till", "voucher"),
  arrivals: { writable: ["taken_back"] },
  messages: { readable: ["id", "kind", "state", "booking_id", "sent_at", "error", "created_at"] },
};

// ── guide ────────────────────────────────────────────────────────────────────
const OWN = { reach: "own" };
/** Until the day after: then the row closes, and nobody's phone needs it. */
const GUIDE_READS = ["settings", ...OFFER, ...PLACES, "guides", "departures", "departure_parts", "departure_guides", "departure_notes", "bookings", "booking_lines", "booking_people", "arrivals"];
const GUIDE_PERMISSIONS = [
  "app:@:staff",
  ...grant(GUIDE_READS, "read"),
  ...grant(["bookings", "booking_people", "guides"], "read_pii"),
  ...grant(["departures", "departure_guides"], "update"),
  ...grant(["arrivals"], "create", "update"),
  ...grant(["departure_notes"], "create"),
];
const GUIDE_LIMITS: Record<string, Limit> = {
  settings: { readable: ["id", "name", "phone", "logo", "country", "currency", "settle_hours", "guides_accept"] },
  guides: { readable: allBut("guides", ["payee_code"]), rows: { read: OWN } },
  departures: {
    readable: ["id", "program_id", "title", "starts_at", "ends_at", "language", "meeting_point_id", "vehicle_id", "guide_id", "places", "minimum", "booked", "came", "enough", "private", "state", "lead_state", "off_cause", "off_text", "called_off_at", "change_text"],
    rows: { read: OWN, update: OWN },
    writable: ["lead_state"],
    writableValues: { lead_state: ["accepted", "declined"] },
    writableFrom: { lead_state: ["asked", "accepted"] },
  },
  departure_parts: { readable: ["id", "departure_id", "title", "kind", "starts", "position", "state", "reference", "note", "supplier_name", "people"], rows: { read: OWN } },
  departure_guides: { rows: { read: OWN, update: OWN }, writable: ["state"], writableValues: { state: ["accepted", "declined"] }, writableFrom: { state: ["asked", "accepted"] } },
  departure_notes: { rows: { read: OWN }, creatable: ["departure_id", "text", "for_office"] },
  bookings: {
    readable: ["id", "ref", "departure_id", "buyer_name", "phone", "note", "seats", "adults", "minors", "came", "code", "code_open", "state", "language", "guide_sees", "wants_names", "starts_at"],
    rows: { read: { reach: "own", while: { column: "guide_sees", in: [1] } } },
  },
  booking_lines: { readable: ["id", "booking_id", "label", "label_texts", "qty", "seats", "guide_sees"], rows: { read: { reach: "own", while: { column: "guide_sees", in: [1] } } } },
  booking_people: { rows: { read: { reach: "own", while: { column: "guide_sees", in: [1] } } } },
  arrivals: { rows: { read: OWN, update: OWN }, writable: ["taken_back"] },
};
/** Their own pay, as Earnings keeps it. */
const GUIDE_TABLES = [
  { addOn: EARNINGS, table: "payees", actions: ["read"], limit: { rows: { read: { reach: "own", host: { table: "guides", column: "payee_id" } } } } },
  { addOn: EARNINGS, table: "lines", actions: ["read"], limit: { rows: { read: { reach: "own", host: { table: "guides", column: "payee_id", via: "payee_id" } } } } },
];

// ── office ───────────────────────────────────────────────────────────────────
/** Rates are the owner's and Money's to know. */
const GUIDE_MONEY = ["pay_tour", "pay_hour", "pay_guest", "payee_id", "payee_code"];
const PLANNED = [...OFFER, "program_parts", ...PLACES, "suppliers", "guides", "program_guides", "guide_absences", "departure_slots", "departures", "departure_parts", "departure_guides", "departure_notes"];
const SOLD = ["customers", "bookings", "booking_lines", "booking_people", "booking_codes", "arrivals", "requests", "waitlist"];
const OFFICE_PERMISSIONS = [
  "app:@:staff",
  "payments:@:refund",
  ...grant(EVERYTHING, "read"),
  ...grant(PERSONAL, "read_pii"),
  ...grant([...PLANNED, ...SOLD], "create", "update"),
  ...grant(["program_texts", "program_prices", "program_parts", "program_guides", "guide_absences", "closures", "departure_parts", "departure_guides", "departure_notes", "booking_lines", "booking_people"], "delete"),
  ...grant(["payments", "refunds", "broadcasts", "invoices", "invoice_lines"], "create"),
  ...grant(["slot_refusals"], "update"),
  "texts:@:read",
  "texts:@:reply",
  ...pagesFor(EVERYTHING.filter((t) => !["settings", "resellers", "reseller_statements"].includes(t))),
];
const OFFICE_LIMITS: Record<string, Limit> = {
  guides: { readable: allBut("guides", GUIDE_MONEY), writable: typed("guides", [...GUIDE_MONEY, "user_id"]), creatable: typed("guides", [...GUIDE_MONEY, "user_id"]) },
  departures: { readable: allBut("departures", ["pay_tour", "pay_hour", "pay_guest", "payee_code", "code_now", "late_code", "pay", "helpers_pay", "profit"]), writable: typed("departures", ["helpers_pay"]), creatable: typed("departures", ["helpers_pay"]) },
  departure_guides: { readable: allBut("departure_guides", ["pay"]), writable: typed("departure_guides", ["pay"]), creatable: typed("departure_guides", ["pay"]) },
  payments: paidBy("till", "voucher", "bank"),
  refunds: BACK_BY_HAND,
};

// ── money ────────────────────────────────────────────────────────────────────
const MONEY_PERMISSIONS = [
  "app:@:staff",
  "payments:@:refund",
  ...grant(EVERYTHING.filter((t) => !["requests", "waitlist", "booking_people", "departure_notes", "broadcasts", "arrivals"].includes(t)), "read"),
  ...grant(["customers", "bookings", "invoices", "messages", "suppliers", "guides"], "read_pii"),
  ...grant(["resellers", "reseller_statements", "statement_lines"], "create", "update"),
  ...grant(["statement_lines"], "delete"),
  ...grant(["payments", "refunds", "departure_parts", "invoices", "invoice_lines", "credits"], "create"),
  ...grant(["payments", "bookings", "invoices"], "update"),
  ...grant(["guides", "departure_guides", "departures", "departure_parts"], "update"),
  ...pagesFor(["payments", "refunds", "invoices", "credits", "resellers", "reseller_statements", "bookings", "departures"]),
];
const MONEY_LIMITS: Record<string, Limit> = {
  // A guest's own words and number are no part of the books. One move alone: the money is all here, so the booking stands.
  bookings: { readable: allBut("bookings", ["note", "leave_reason", "phone", "link_token", "code"]), writable: ["state"], writableValues: { state: ["booked"] }, writableFrom: { state: ["held", "offered", "awaiting_transfer"] } },
  customers: { readable: ["id", "name", "email"] },
  guides: { writable: GUIDE_MONEY },
  departure_guides: { writable: ["pay"] },
  departures: { writable: ["helpers_pay"] },
  // What a tour cost: a bill that came in, a price nobody entered. Whom to ask, and for how many, is the office's.
  departure_parts: { writable: ["cost", "confirmed_cost", "confirmed_basis"], creatable: ["departure_id", "title", "kind", "source", "cost_basis", "cost"] },
  payments: { ...paidBy("till", "voucher", "bank"), writable: ["voided", "void_reason"] },
  refunds: BACK_BY_HAND,
  invoices: TAKEN_BACK,
};
const EARNINGS_WHOLE = [
  // Earnings lets no app put somebody on file: that is done on its own pages.
  { addOn: EARNINGS, table: "payees", actions: ["read"] },
  { addOn: EARNINGS, table: "lines", actions: ["read"] },
];

// ── owner ────────────────────────────────────────────────────────────────────
const NEVER_BY_HAND = ["messages", "slot_refusals"];
const OWNER_PERMISSIONS = [
  "app:@:staff",
  "privacy:@:people",
  "legal:@:edit",
  "payments:@:refund",
  // The company's name, address and tax number, handed to the add-on that prints them. The owner alone: its settings name an account too.
  "addOn:invoices:settings",
  ...grant(EVERYTHING, "read", "export"),
  ...grant(PERSONAL, "read_pii"),
  ...grant(EVERYTHING.filter((t) => !NEVER_BY_HAND.includes(t)), "create"),
  ...grant(EVERYTHING.filter((t) => !["messages", "refunds", "broadcasts", "invoice_lines", "credits"].includes(t)), "update"),
  ...grant(["program_texts", "program_prices", "program_parts", "program_guides", "guide_absences", "closures", "meeting_points", "vehicles", "departure_parts", "departure_guides", "departure_notes", "booking_lines", "booking_people", "statement_lines"], "delete"),
  "texts:@:read",
  "texts:@:reply",
  ...pagesFor(EVERYTHING),
];
/** The name a voucher's mail is signed with. */
const OFFERS_NAME = { addOn: OFFERS, table: "settings", actions: ["read", "update"], limit: { readable: ["id", "from_name"], writable: ["from_name"] } };
const OWNER_LIMITS: Record<string, Limit> = {
  payments: { ...paidBy("till", "voucher", "bank"), writable: ["voided", "void_reason"] },
  refunds: BACK_BY_HAND,
  invoices: TAKEN_BACK,
};

/** The public holidays to close on, where that add-on is there. */
const HOLIDAYS = { addOn: "holiday-calendars", table: "holidays", actions: ["read"] };

interface Role { key: string; name: string; secondFactor?: true; permissions: string[]; limits: Record<string, Limit>; tables?: unknown[] }
const WRITTEN: Role[] = [
  { key: DESK, name: "Desk", permissions: DESK_PERMISSIONS, limits: DESK_LIMITS },
  { key: GUIDE, name: "Guide", permissions: GUIDE_PERMISSIONS, limits: GUIDE_LIMITS, tables: GUIDE_TABLES },
  { key: OFFICE, name: "Office", secondFactor: true, permissions: OFFICE_PERMISSIONS, limits: OFFICE_LIMITS, tables: [HOLIDAYS] },
  { key: MONEY, name: "Money", secondFactor: true, permissions: MONEY_PERMISSIONS, limits: MONEY_LIMITS, tables: EARNINGS_WHOLE },
  { key: OWNER, name: "Owner", secondFactor: true, permissions: OWNER_PERMISSIONS, limits: OWNER_LIMITS, tables: [...EARNINGS_WHOLE, OFFERS_NAME, HOLIDAYS] },
];

/** Whoever writes a table whole writes every column but those Adminium works out. */
export const ROLES = WRITTEN.map((role) => {
  const limits: Record<string, Limit> = { ...role.limits };
  for (const { ref } of TABLES) {
    for (const [action, list] of [["create", "creatable"], ["update", "writable"]] as const) {
      if (!role.permissions.includes(`table:@${ref}:${action}`) || limits[ref]?.[list] !== undefined) continue;
      limits[ref] = { ...limits[ref], [list]: typed(ref) };
    }
  }
  return { ...role, limits };
});
