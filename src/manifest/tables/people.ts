/** Who leads, who helps, who is away, and who supplies. */
import { addOnLink, at, bool, choice, createdAt, date, fk, followed, id, int, longText, money, opt, personal, photo, setting, staffUser, table, taken, text, words, type Table } from "../columns.ts";
import { EARNINGS } from "../add-ons.ts";

const RATE = { ...opt, rules: { validation: { min: 0, max: 100_000 } } };

export const GUIDES: Table = table(
  "guides",
  "Guide",
  "Guides",
  [
    id,
    createdAt,
    // Guests read who leads them, so the name is the company's to show.
    text("name", 120, "Name", { rules: { personal: false } }),
    staffUser("user_id", "Sign-in", { nullable: true, unique: true }),
    text("phone", 40, "Phone", { ...opt, rules: personal }),
    text("email", 254, "Mail", { ...opt, rules: { ...personal, normalize: "email", validation: { format: "email" } } }),
    { ref: "languages", type: "json", nullable: true, label: { "en-US": "Languages" } },
    text("licence_no", 60, "Licence number", { ...opt, rules: personal }),
    text("licence_by", 120, "Licence from", { ...opt, rules: { personal: false } }),
    date("licence_until", "Licence runs until", opt),
    bool("asks", "Is asked first", null, { nullable: true, rules: { default: { from: setting("guides_accept") } } }),
    bool("freelance", "Freelance", false),
    money("pay_tour", "Pay for a tour", RATE),
    money("pay_hour", "Pay for an hour", RATE),
    money("pay_guest", "Pay for a guest", RATE),
    addOnLink("payee_id", EARNINGS, "payees", "In Earnings"),
    text("payee_code", 40, "Code in Earnings", opt),
    photo("photo", "Photo"),
    words("about", "About", true),
    bool("active", "Works here", true),
  ],
  { keyField: "name", belongs: [{ column: "user_id" }] },
);

/** Who may lead what. */
export const PROGRAM_GUIDES: Table = table("program_guides", "Guide of a program", "Guides of programs", [id, createdAt, fk("program_id", "programs", "Program"), fk("guide_id", "guides", "Guide")], { unique: [["program_id", "guide_id"]] });

export const ANSWERS = { planned: "Planned", asked: "Asked", accepted: "Accepted", declined: "Declined" };

/** Further guides of a departure. Who leads it stands on the departure itself. */
export const DEPARTURE_GUIDES: Table = table(
  "departure_guides",
  "Further guide",
  "Further guides",
  [
    id,
    createdAt,
    fk("departure_id", "departures", "Departure"),
    fk("guide_id", "guides", "Guide"),
    staffUser("user_id", "Sign-in", { nullable: true, rules: taken("guide_id", "user_id") }),
    at("starts_at", "Starts", { ...opt, rules: followed("departure_id", "starts_at") }),
    at("ends_at", "Ends", { ...opt, rules: followed("departure_id", "ends_at") }),
    choice("role", "As", { helper: "Helper", second_leader: "Second leader" }, { default: "helper" }),
    choice("state", "State", { ...ANSWERS, worked: "Worked" }, { default: "planned", tones: { planned: "info", asked: "warn", accepted: "pos", declined: "danger", worked: "neutral" } }),
    money("pay", "Pay", RATE),
  ],
  {
    unique: [["departure_id", "guide_id"]],
    occupies: { resource: "guide_id", start: "starts_at", end: "ends_at", countWhere: { column: "state", values: ["planned", "asked", "accepted", "worked"] } },
    belongs: [{ column: "user_id" }],
  },
);

/** Shown in red on the week plan; stops nothing. */
export const GUIDE_ABSENCES: Table = table("guide_absences", "Guide away", "Guides away", [
  id,
  createdAt,
  fk("guide_id", "guides", "Guide"),
  date("from_on", "From"),
  date("to_on", "To", { rules: { notBefore: { column: "from_on" } } }),
  choice("reason", "Why", { holiday: "Holiday", other: "Other" }, { default: "holiday" }),
]);

export const SUPPLIERS: Table = table(
  "suppliers",
  "Supplier",
  "Suppliers",
  [
    id,
    createdAt,
    text("name", 120, "Name", { rules: { personal: false } }),
    choice("kind", "Kind", { transport: "Transport", food: "Food and drink", entry: "Entry", guide: "Guides", other: "Other" }, { default: "other" }),
    text("contact_name", 120, "Who to talk to", { ...opt, rules: personal }),
    text("email", 254, "Mail", { ...opt, rules: { ...personal, normalize: "email", validation: { format: "email" } } }),
    text("phone", 40, "Phone", { ...opt, rules: personal }),
    text("language", 16, "Language", opt),
    int("payment_days", "Days to pay", { default: 14, rules: { validation: { min: 0, max: 365 } } }),
    longText("note", "Note"),
    bool("active", "Works with us", true),
  ],
  { keyField: "name" },
);
