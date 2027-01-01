/**
 * What the public pages may read and do, one entry a door. Four browser keys: the company's page, and three that open one row
 * each by a private link: a booking, a supplier's part, a place on the waiting list.
 *
 * A stranger sees what is on sale and whether there is room. Never who leads a tour, how it sells, a private tour, a cost, a
 * supplier or a place kept back. Prices, totals and shares are Adminium's: a page sends which row and how many, no sum.
 */
import { MAKES_VOUCHERS } from "./add-ons.ts";
import { l } from "./labels.ts";
import { ON } from "./tables/departures.ts";

type Word = Record<string, unknown>;
export const LINK = "link";
export const SUPPLIER = "supplier";
export const WAITING = "waiting";
export const PUBLIC_KEYS = { [LINK]: {}, [SUPPLIER]: {}, [WAITING]: {} };

const only = (column: string, value: unknown) => ({ column, op: "eq", value });
const CUSTOMER = { claimedBy: { table: "customers", column: "customer_id" }, level: "verified" };
const STRANGER = { claimedBy: { table: "customers", column: "customer_id", optional: true }, level: "verified" };
const byAddress = (fill: Record<string, string>) => ({ identity: { table: "customers", email: "email", link: "customer_id", fill } });
const WITH_BOOKING = { level: "verified", visibleWith: { table: "bookings", via: "booking_id" } };
const LANGUAGES = ["en-US", "de-DE", "fr-FR", "da-DK", "cs-CZ", "ar-EG", "zh-CN", "zh-TW"];

/** The one consent box of a booking, never ticked beforehand. */
const NEWS = {
  consent: {
    column: "news",
    purpose: "newsletter",
    confirm: "by-country",
    wording: { version: 1, text: l("Email me about new tours of {venue}\nEvery email has a link to stop them.") },
  },
};

// ── what is on sale ──
const SETTINGS_SELECT = ["name", "street", "city", "email", "phone", "tax_id", "logo", "country", "currency", "small_trader", "transfer_ready", "choose_hours", "vouchers_on", "weather_text", "minimum_text", "ack_text", "ack_version", "page_look"];
const BANK = ["transfer_holder", "transfer_iban", "transfer_bic", "transfer_days"];
const PHOTOS = ["photo", "photo_2", "photo_3", "photo_4"];
const PROGRAM_SELECT = [
  "id", "name", "slug", "kind", "minutes", "max_party", "minimum", "languages", "age_from", "meeting_point_id", ...PHOTOS, "included", "not_included", "bring", "served_text", "pay_on_site",
  "names_wanted", "private_ok", "free_hours", "part_hours", "part_keep", "late_keep", "tax_way", "tax_rate",
];
const DEPARTURE_SELECT = ["id", "program_id", "starts_at", "ends_at", "language", "meeting_point_id", "minimum", "decide_at", "sales_close_at", "state"];

const ON_SALE = [{ column: "state", op: "in", value: ON }, only("private", 0), { column: "starts_at", op: "not-before-now" }];
const SHELF: Word[] = [
  { table: "programs", methods: ["GET"], select: PROGRAM_SELECT, filters: [{ column: "state", op: "in", value: ["on_sale"] }], pictures: PHOTOS },
  { table: "program_texts", methods: ["GET"], select: ["id", "program_id", "language", "title", "short", "long", "bring_text"], visibleWith: { table: "programs", via: "program_id" } },
  { table: "program_prices", methods: ["GET"], select: ["id", "program_id", "label", "label_texts", "age_from", "age_to", "price", "seats", "is_adult", "position"], filters: [only("active", true)], visibleWith: { table: "programs", via: "program_id" } },
  { table: "meeting_points", methods: ["GET"], select: ["id", "name", "how_to_find", "street", "postcode", "town", "place", "photo"], filters: [only("active", true)], pictures: ["photo"] },
  // A private tour is in no list, and one that is still to be decided stays on sale: how it sells is nobody's business.
  {
    table: "departures",
    methods: ["GET"],
    select: DEPARTURE_SELECT,
    filters: ON_SALE,
    filterable: ["program_id", "starts_at", "language"],
    orderable: ["starts_at"],
    pagination: { defaultLimit: 50, maxLimit: 100, order: "starts_at.asc" },
  },
  // How many are left is said only when few are.
  { table: "bookings", kind: "availability", methods: ["GET"], under: "program_id", showLeft: { below: 6 } },
];

/** What a guest reads of a booking of theirs. */
const BOOKING_SELECT = [
  "id", "ref", "state", "way", "program_id", "departure_id", "tour", "starts_at", "ends_at", "tour_language", "meeting_point_id", "departure_state", "off_cause", "off_text", "called_off_at", "least", "decide_at", "choose_until", "changed_at", "was_starts_at", "was_point_id", "change_text",
  "buyer_name", "mail_shown", "phone_shown", "acknowledged", "given_back", "company", "address", "street", "postcode", "town", "country", "tax_id", "their_ref", "language", "seats", "came", "wants_names", "subtotal", "discount", "total", "paid", "refunded", "money_in", "pay_step", "due", "not_right", "tax_way", "tax_rate",
  "free_until", "part_until", "free_again_until", "move_until", "part_keep", "late_keep", "held_until", "offer_until", "pay_by", "transfer_ok", "give_back", "voucher_amount", "kept_total", "cancelled_at", "cancelled_text", "code",
];
/** The ticket's code only once the booking stands. */
const NO_CODE_YET = { withhold: { columns: ["code"], when: { where: [{ column: "code_open", eq: 0 }] } } };
const MAY_MOVE = ["held", "offered", "booked", "moving", "to_choose"];
const CHANGES = {
  writable: ["state", "departure_id", "cancelled_by", "leave_reason", "acknowledged", "given_back", "buyer_name", "phone", "phone_shown", "company", "address", "street", "postcode", "town", "country", "tax_id", "their_ref", "language"],
  writableValues: {
    state: ["moving", "booked", "cancelled", "cancelled_part", "cancelled_late", "money_back", "awaiting_transfer"],
    acknowledged: [true],
    given_back: [true],
    cancelled_by: ["guest"],
    language: LANGUAGES,
  },
  writableWhen: { state: MAY_MOVE },
  limits: { plainText: ["buyer_name", "street", "town", "their_ref"] },
};
/** A voucher instead of the money: a door of its own, which Adminium shuts while nothing makes one. */
const A_VOUCHER = {
  table: "bookings", methods: ["GET", "PATCH"], module: MAKES_VOUCHERS, select: ["id", "state", "voucher_amount"],
  writable: ["state"], writableValues: { state: ["voucher_wanted"] }, writableWhen: { state: ["to_choose"] },
};
/** The day picked is one of the booking's own program, and never somebody else's private tour. */
const RIGHT_TOUR = {
  agrees: [
    { column: "program_id", eq: { via: "departure_id", column: "program_id" }, when: { in: ["held"] } },
    { column: "wrong_tour", eq: { value: 0 } },
  ],
};
/** The booking's own lines, its codes and the names of its party. */
const inside = (keyed: Word): Word[] => [
  { table: "booking_lines", ...keyed, methods: ["GET"], ...WITH_BOOKING, select: ["id", "booking_id", "price_id", "label", "label_texts", "price", "qty", "seats", "amount", "discount", "net", "tax", "tax_rate"] },
  { table: "booking_people", ...keyed, methods: ["GET", "PATCH"], ...WITH_BOOKING, select: ["id", "booking_id", "name", "child"], writable: ["name", "child"], limits: { plainText: ["name"] } },
  { table: "payments", ...keyed, methods: ["GET"], ...WITH_BOOKING, select: ["id", "booking_id", "amount", "method", "paid_at", "voided"] },
  { table: "refunds", ...keyed, methods: ["GET"], ...WITH_BOOKING, select: ["id", "booking_id", "amount", "method", "refund_state", "created_at"] },
];

export const PUBLIC_ACCESS: Word[] = [
  // ── the company's page ──
  { table: "settings", methods: ["GET"], everySurface: true, select: SETTINGS_SELECT, pictures: ["logo"] },
  ...SHELF,
  // ── booking, without an account; the dry run is the price shown ──
  {
    table: "bookings",
    methods: ["POST"],
    ...STRANGER,
    humanCheck: true,
    select: ["id", "ref", "state", "seats", "line_seats", "not_right", "subtotal", "discount", "total", "due", "held_until"],
    writable: ["program_id", "departure_id", "buyer_name", "email", "phone", "mail_shown", "phone_shown", "language", "seats", "note", "news", "acknowledged", "legal_version", "reseller_code", "client_key"],
    writableValues: { language: LANGUAGES },
    requires: ["departure_id", "email", "buyer_name", "seats"],
    ...byAddress({ name: "buyer_name", phone: "phone", language: "language" }),
    ...NEWS,
    shareLink: "link_token",
    ...RIGHT_TOUR,
    anonymous: { perValue: { columns: ["email"], n: 20 }, perIpHour: 20, perKeyHour: 600, plainText: ["buyer_name"] },
    children: {
      booking_lines: {
        via: "booking_id",
        writable: ["price_id", "qty"],
        select: ["id", "label", "label_texts", "price", "qty", "amount", "discount"],
        requires: ["price_id", "qty"],
        min: 1,
        max: 12,
        sumMax: { column: "qty", max: 60 },
        agrees: [{ column: "price_id", path: ["program_id"], eq: { parent: "program_id" } }],
      },
      booking_people: { via: "booking_id", writable: ["name", "child"], select: ["id"], max: 60, plainText: ["name"] },
      booking_codes: { via: "booking_id", writable: ["typed"], select: ["id", "typed"], max: 3 },
    },
    dryRun: true,
    expect: "total",
    clientKey: "client_key",
    defaults: { way: "own_page" },
  },
  // ── the waiting list, and a tour of their own ──
  {
    table: "waitlist",
    methods: ["POST"],
    ...STRANGER,
    humanCheck: true,
    select: ["id", "state"],
    writable: ["departure_id", "email", "name", "language", "seats"],
    writableValues: { language: LANGUAGES },
    requires: ["departure_id", "email", "seats"],
    ...byAddress({ name: "name", language: "language" }),
    anonymous: { perValue: { columns: ["email"], n: 5 }, perIpHour: 10, perKeyHour: 300, plainText: ["name"] },
  },
  {
    table: "requests",
    methods: ["POST"],
    ...STRANGER,
    humanCheck: true,
    select: ["id", "state"],
    writable: ["program_id", "buyer_name", "email", "phone", "language", "people", "wish_on", "wish_on_2", "note"],
    writableValues: { language: LANGUAGES },
    requires: ["program_id", "buyer_name", "email", "people", "wish_on"],
    ...byAddress({ name: "buyer_name", phone: "phone", language: "language" }),
    anonymous: { perValue: { columns: ["email"], n: 3 }, perIpHour: 5, perKeyHour: 100, plainText: ["buyer_name"] },
  },
  // ── signed in: every booking of a proved address ──
  {
    table: "customers",
    methods: ["GET", "PATCH"],
    // The first is what Adminium calls them by in its own mails.
    select: ["name", "id", "email", "phone", "language", "news_ok"],
    writable: ["name", "phone", "language"],
    writableValues: { language: LANGUAGES },
    limits: { plainText: ["name"] },
    claim: { verify: "email-link", email: "email" },
    humanCheck: true,
    download: true,
    forget: { columns: ["email", "name", "phone", "language", "news_ok"], stamp: "forgotten_at", links: true, copies: true },
  },
  { table: "bookings", name: "my_bookings", methods: ["GET", "PATCH"], ...CUSTOMER, select: BOOKING_SELECT, ...CHANGES, ...RIGHT_TOUR, ...NO_CODE_YET, newLink: { column: "link_token", kind: "link_again" } },
  { ...A_VOUCHER, name: "my_voucher", ...CUSTOMER },
  ...inside({}).map((entry) => ({ ...entry, visibleWith: { table: "bookings", via: "booking_id", entry: "my_bookings" } })),

  // ── one booking, by its own link ──
  { table: "settings", key: LINK, methods: ["GET"], level: "verified", select: [...SETTINGS_SELECT, ...BANK] },
  // The days a guest may move to; what else is on sale the page reads as everybody does.
  { table: "departures", key: LINK, level: "verified", methods: ["GET"], select: DEPARTURE_SELECT, filters: ON_SALE, pagination: { defaultLimit: 50, maxLimit: 100, order: "starts_at.asc" } },
  { table: "bookings", key: LINK, name: "own", methods: ["GET", "PATCH"], claim: { by: "token", column: "link_token", own: true, address: "email" }, select: BOOKING_SELECT, ...CHANGES, ...RIGHT_TOUR, ...NO_CODE_YET },
  { ...A_VOUCHER, key: LINK, name: "own_voucher", claimedBy: { table: "bookings", column: "id" }, level: "verified" },
  ...inside({ key: LINK }).map((entry) => ({ ...entry, visibleWith: { table: "bookings", via: "booking_id", entry: "own" } })),

  // ── one part, by the supplier's link: what, when, how many; never a guest, a price of ours or another supplier ──
  {
    table: "departure_parts",
    key: SUPPLIER,
    methods: ["GET", "PATCH"],
    claim: { by: "token", column: "link_token", own: true, address: "supplier_email" },
    select: ["id", "tour", "title", "kind", "state", "starts", "starts_at", "people", "note", "meeting_point_id", "people_before", "yes_at", "reference", "confirmed_cost", "confirmed_basis", "supplier_note", "called_off_at"],
    writable: ["state", "reference", "confirmed_cost", "confirmed_basis", "supplier_note"],
    writableValues: { state: ["confirmed", "declined"], confirmed_basis: ["all", "person"] },
    writableWhen: { state: ["asked"] },
    // What another supplier said before them is not theirs to read.
    withhold: { columns: ["yes_at"], when: { where: [{ column: "people_before", eq: 0 }] } },
  },
  // Where they bring it; guests read the same.
  { table: "meeting_points", key: SUPPLIER, methods: ["GET"], level: "verified", select: ["id", "name", "street", "postcode", "town"] },
  { table: "settings", key: SUPPLIER, methods: ["GET"], level: "verified", select: ["name", "email", "phone", "currency"] },

  // ── one place on the waiting list, by the link in its mail ──
  {
    table: "waitlist",
    key: WAITING,
    methods: ["GET", "PATCH"],
    claim: { by: "token", column: "link_token", own: true, address: "email" },
    select: ["id", "tour", "starts_at", "seats", "state"],
    writable: ["state"],
    writableValues: { state: ["left"] },
    writableWhen: { state: ["waiting", "offered"] },
  },
  { table: "settings", key: WAITING, methods: ["GET"], level: "verified", select: ["name", "email", "phone"] },
];
