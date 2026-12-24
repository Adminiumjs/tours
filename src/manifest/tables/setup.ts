/** What a company sets up once: itself, where its tours meet, what it drives and sails, and the days nothing runs. */
import { addOnLink, bool, choice, createdAt, date, fk, id, int, longText, money, opt, photo, stampWho, table, text, words, type Table } from "../columns.ts";

/** A share, in whole percent. */
export const PERCENT = { rules: { validation: { min: 0, max: 100 } } };
const hours = (ref: string, label: string, value: number, max = 8_760) => int(ref, label, { default: value, rules: { validation: { min: 0, max } } });
const on = (kind: string, label: string, value = true) => bool(`${kind}_on`, label, value);

export const SETTINGS: Table = table(
  "settings",
  "Company settings",
  "Company settings",
  [
    id,
    createdAt,
    text("name", 120, "Name of the company"),
    text("street", 160, "Street", { ...opt, rules: { personal: false } }),
    text("city", 160, "Postcode and town", { ...opt, rules: { personal: false } }),
    text("email", 254, "Mail", { ...opt, rules: { personal: false, validation: { format: "email" } } }),
    text("phone", 40, "Phone", { ...opt, rules: { personal: false } }),
    text("tax_id", 40, "Tax number", { ...opt, rules: { personal: false } }),
    photo("logo", "Logo"),
    text("country", 2, "Country", { default: "DE" }),
    text("currency", 3, "Currency", { default: "EUR" }),
    bool("eu_on", "Sells inside the EU", true),
    bool("small_trader", "Charges no VAT", false),
    bool("margin_reason_needed", "Ask why a tour is no package", true),
    choice("page_look", "Look of the guests' page", { line: "Line", soft: "Soft", poster: "Poster" }, { default: "line" }),
    // ── a transfer goes here ──
    text("transfer_holder", 120, "Account holder", { ...opt, rules: { personal: false } }),
    text("transfer_iban", 40, "IBAN", { ...opt, rules: { personal: false } }),
    text("transfer_bic", 16, "BIC", { ...opt, rules: { personal: false } }),
    int("transfer_days", "Days to pay a transfer", { default: 7, rules: { validation: { min: 1, max: 60 } } }),
    // ── times: a program may have its own ──
    int("weeks_ahead", "Weeks planned ahead", { default: 12, rules: { validation: { min: 1, max: 52 } } }),
    int("hold_minutes", "Minutes to pay", { default: 15, rules: { validation: { min: 5, max: 120 } } }),
    hours("close_hours", "Booking closes, hours before", 2),
    hours("decide_hours", "Decide on too few guests, hours before", 48),
    hours("ask_hours", "Ask suppliers, hours before", 168),
    hours("choose_hours", "Hours to choose after a call-off", 72, 336),
    hours("offer_hours", "An offer stands, hours", 48, 720),
    hours("desk_offer_hours", "An offer by phone stands, hours", 2, 48),
    hours("settle_hours", "Guest lists close, hours after a tour", 24, 168),
    hours("remind_hours", "Remind guests, hours before", 24, 168),
    // ── what is switched on ──
    bool("guides_accept", "Guides are asked first", false),
    bool("vouchers_on", "A voucher instead of the money", true),
    bool("reseller_on", "Works with resellers", false),
    money("refund_limit", "The office gives back alone up to", { ...opt, rules: { validation: { min: 0, max: 100_000 } } }),
    // ── words on every page ──
    words("weather_text", "Weather", true),
    words("minimum_text", "Too few guests", true),
    words("ack_text", "Acknowledgement", true),
    int("ack_version", "Version of the acknowledgement", { default: 1, rules: { validation: { min: 1, max: 10_000 } } }),
    // ── which messages go ──
    on("offer", "Mail: an offer"),
    on("transfer_how", "Mail: how to transfer"),
    on("transfer_reminder", "Mail: a transfer is missing"),
    on("lapsed", "Mail: an offer ran out"),
    on("payment_received", "Mail: payment received"),
    on("day_before", "Mail: the day before"),
    on("changed", "Mail: a tour changed"),
    on("choose_reminder", "Mail: still to choose"),
    on("moved", "Mail: another day"),
    on("money_back", "Mail: money back"),
    on("waitlist_joined", "Mail: on the waiting list"),
    on("request_received", "Mail: request received"),
    on("request_declined", "Mail: request declined"),
    on("review_ask", "Mail: how was it?", false),
    on("guide_changed", "Mail to guides: a tour changed"),
    on("guide_tomorrow", "Mail to guides: tomorrow"),
    on("part_ask", "Mail to suppliers: a request"),
    on("part_off", "Mail to suppliers: called off"),
    on("reseller_off", "Mail to resellers: called off"),
    on("texts", "Texts to guests", false),
  ],
  { keyField: "name" },
);

export const MEETING_POINTS: Table = table(
  "meeting_points",
  "Meeting point",
  "Meeting points",
  [
    id,
    createdAt,
    text("name", 120, "Name"),
    words("how_to_find", "How to find it", true),
    text("street", 160, "Street", { ...opt, rules: { personal: false } }),
    text("postcode", 16, "Postcode", { ...opt, rules: { personal: false } }),
    text("town", 120, "Town", { ...opt, rules: { personal: false } }),
    { ref: "place", type: "json", nullable: true, label: { "en-US": "On the map" }, rules: { place: true } },
    photo("photo", "Photo"),
    bool("active", "In use", true),
  ],
  { keyField: "name" },
);

/** What the company sails or drives itself: so one boat is not on two tours. Nothing here is for hire. */
export const VEHICLES: Table = table(
  "vehicles",
  "Boat or bus",
  "Boats and buses",
  [
    id,
    createdAt,
    text("name", 120, "Name"),
    choice("kind", "Kind", { boat: "Boat", bus: "Bus", other: "Other" }, { default: "boat" }),
    int("places", "Places", { rules: { validation: { min: 1, max: 2_000 } } }),
    longText("note", "Note"),
    bool("active", "In use", true),
  ],
  { keyField: "name" },
);

/** Days with no tours: typed, or taken from a holiday calendar. */
export const CLOSURES: Table = table(
  "closures",
  "Day without tours",
  "Days without tours",
  [
    id,
    createdAt,
    date("from_on", "From"),
    date("to_on", "To", { rules: { notBefore: { column: "from_on" } } }),
    text("reason", 120, "Reason", { rules: { personal: false } }),
    addOnLink("holiday_id", "holiday-calendars", "holidays", "Public holiday"),
    bool("active", "Closed", true),
    text("made_by", 120, "By", { ...opt, rules: stampWho }),
  ],
  { keyField: "reason" },
);

/** A weekly departure that could not be made, and what stood in its way. */
export const SLOT_REFUSALS: Table = table(
  "slot_refusals",
  "Departure not made",
  "Departures not made",
  [
    id,
    createdAt,
    fk("slot_id", "departure_slots", "Weekly departure"),
    date("slot_on", "Day"),
    choice("reason", "In the way", { guide: "The guide", vehicle: "The boat or bus", other: "Something else" }),
    text("detail", 200, "Details", opt),
    bool("seen", "Seen", false),
  ],
  { unique: [["slot_id", "slot_on"]] },
);

