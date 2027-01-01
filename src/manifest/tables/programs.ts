/** What the company offers: a program, its words, its prices, and what it is made of. */
import { bool, choice, count, createdAt, decimal, fk, flag, hhmm, id, int, longText, money, opt, photo, sum, table, text, words, type Table } from "../columns.ts";
import { PERCENT } from "./setup.ts";

export const PROGRAM_KINDS = { walk: "Walk", boat: "Boat trip", bus: "Bus trip", tasting: "Tasting", workshop: "Workshop", other: "Other" };
export const PROGRAM_STATES = { draft: "Draft", on_sale: "On sale", paused: "Paused", ended: "Ended" };
/**
 * What an invoice says in place of VAT under the margin scheme. The law fixes the words of each language, so they are
 * written here and not left to a translation that may still be missing.
 */
export const MARGIN_WORDS = {
  "en-US": "Margin scheme for travel agents",
  "de-DE": "Sonderregelung für Reisebüros",
  "fr-FR": "Régime particulier des agences de voyages",
  "da-DK": "Fortjenstmargenordning for rejsebureauer",
  "cs-CZ": "Zvláštní režim pro cestovní kanceláře",
  "ar-EG": "نظام هامش الربح لوكالات السفر",
  "zh-CN": "旅行社差额征税制度",
  "zh-TW": "旅行社差額課稅制度",
};
/** On the line of an invoice for what is kept of a cancelled booking. */
export const KEPT_WORDS = {
  "en-US": "Kept after the cancellation",
  "de-DE": "Einbehalten nach der Stornierung",
  "fr-FR": "Montant retenu après l’annulation",
  "da-DK": "Beholdt efter afbestillingen",
  "cs-CZ": "Ponecháno po zrušení",
  "ar-EG": "مبلغ محتفظ به بعد الإلغاء",
  "zh-CN": "取消后保留的金额",
  "zh-TW": "取消後保留的金額",
};
/** On an invoice with nothing left to pay. */
export const PAID_WORDS = {
  "en-US": "Paid in full. There is nothing left to pay.",
  "de-DE": "Vollständig bezahlt. Es ist nichts mehr zu zahlen.",
  "fr-FR": "Entièrement payée. Il ne reste rien à payer.",
  "da-DK": "Betalt fuldt ud. Der er ikke mere at betale.",
  "cs-CZ": "Plně uhrazeno. Nezbývá nic k zaplacení.",
  "ar-EG": "مدفوعة بالكامل. لا يوجد مبلغ متبقٍ للدفع.",
  "zh-CN": "已全额付清，无需再付款。",
  "zh-TW": "已全額付清，無需再付款。",
};
export const TAX_WAYS = { normal: "Normal VAT", margin: "Margin scheme" };
export const PART_KINDS = { guide: "Guide", transport: "Transport", entry: "Entry", food: "Food and drink", other: "Other" };
export const SOURCES = { ours: "Ours", supplier: "From a supplier" };
export const COST_BASES = { person: "For each person", tour: "For the tour", group: "For each group" };

const HOURS = { rules: { validation: { min: 0, max: 8_760 } } };
/** Its own hours, else the company's. */
const own = (ref: string, label: string) => int(ref, label, { ...opt, ...HOURS });

export const PROGRAMS: Table = table(
  "programs",
  "Program",
  "Programs",
  [
    id,
    createdAt,
    text("name", 120, "Name", { rules: { personal: false } }),
    text("slug", 80, "Address on the page", { unique: true, rules: { normalize: "trim" } }),
    choice("kind", "Kind", PROGRAM_KINDS, { default: "walk" }),
    // Never a night, and never a whole day: longer would be a package.
    int("minutes", "Length in minutes", { rules: { validation: { min: 1, max: 1_439 } } }),
    int("places", "Places", { rules: { validation: { min: 1, max: 2_000 } } }),
    int("max_party", "Largest party online", { default: 12, rules: { validation: { min: 1, max: 60 } } }),
    int("minimum", "Guests needed", { ...opt, rules: { validation: { min: 1, max: 2_000 } } }),
    { ref: "languages", type: "json", nullable: true, label: { "en-US": "Languages" } },
    int("age_from", "From age", { ...opt, rules: { validation: { min: 0, max: 99 } } }),
    fk("meeting_point_id", "meeting_points", "Meeting point", true),
    // Adminium shows a visitor at most four pictures of a row; the first is the cover.
    photo("photo", "Photo"),
    photo("photo_2", "Second photo"),
    photo("photo_3", "Third photo"),
    photo("photo_4", "Fourth photo"),
    words("included", "Included", true),
    words("not_included", "Not included", true),
    words("bring", "To bring", true),
    words("served_text", "Food and drink served", true),
    words("pay_on_site", "To pay on the spot", true),
    bool("names_wanted", "Asks for names", false),
    bool("private_ok", "Can be booked as a private tour", true),
    // ── times ──
    own("close_hours", "Booking closes, hours before"),
    own("decide_hours", "Decide on too few guests, hours before"),
    own("ask_hours", "Ask suppliers, hours before"),
    // Filled: too few guests call the tour off by themselves. Empty: a person decides.
    own("auto_off_hours", "Call off by itself, hours before"),
    own("remind_hours", "Remind guests, hours before"),
    // ── cancelling ──
    int("free_hours", "Free to cancel, hours before", { default: 24, ...HOURS }),
    own("part_hours", "Part of the money back, hours before"),
    int("part_keep", "Kept then, percent", { default: 50, ...PERCENT }),
    int("late_keep", "Kept after that, percent", { default: 100, ...PERCENT }),
    // ── places for booking sites ──
    int("kept_back", "Places kept back", { default: 0, rules: { validation: { min: 0, max: 200 } } }),
    int("kept_until_hours", "Kept back until, hours before", { default: 24, ...HOURS }),
    // ── tax and package law ──
    choice("tax_way", "Tax", TAX_WAYS, { default: "normal" }),
    // Empty until somebody answered: 0 is an answer, and nobody's guess.
    decimal("tax_rate", "VAT, percent", 2, { ...opt, rules: { validation: { min: 0, max: 50 } } }),
    int("services", "Kinds of service sold", { default: 1, rules: { validation: { min: 1, max: 9 } } }),
    longText("no_package_reason", "Why this is no package"),
    choice("state", "State", PROGRAM_STATES, { default: "draft", tones: { draft: "neutral", on_sale: "pos", paused: "warn", ended: "neutral" } }),
    // ── worked out: what must be there before it goes on sale ──
    count("prices", "Prices", "program_prices", "program_id", { where: { column: "active", eq: true } }),
    count("texts", "Languages written", "program_texts", "program_id"),
    sum("dear_prices", "Prices over the limit", "program_prices", "program_id", "over_limit", {}, "int"),
    flag("package_open", "Needs a reason why it is no package", { and: [{ gt: ["services", 1] }, { gt: [{ coalesce: ["dear_prices", 0] }, 0] }, { isNull: "no_package_reason" }] }),
  ],
  { keyField: "name" },
);

export const PROGRAM_TEXTS: Table = table(
  "program_texts",
  "Text of a program",
  "Texts of programs",
  [
    id,
    createdAt,
    fk("program_id", "programs", "Program"),
    text("language", 16, "Language"),
    text("title", 160, "Title", { rules: { personal: false } }),
    text("short", 300, "In one sentence", opt),
    longText("long", "Text"),
    longText("bring_text", "To bring"),
    // What a mail can print: the program's own list is one text for all languages, which only a page can take apart.
    longText("included_text", "Included, as the confirmation says it"),
  ],
  { keyField: "title", unique: [["program_id", "language"]] },
);

export const PROGRAM_PRICES: Table = table(
  "program_prices",
  "Price",
  "Prices",
  [
    id,
    createdAt,
    fk("program_id", "programs", "Program"),
    // In the company's own language, as a mail prints it; the pages read the others beside it.
    text("label", 80, "Who", { rules: { personal: false } }),
    words("label_texts", "Who, in other languages", true),
    int("age_from", "From age", { ...opt, rules: { validation: { min: 0, max: 99 } } }),
    int("age_to", "To age", { ...opt, rules: { notBefore: { column: "age_from" }, validation: { min: 0, max: 99 } } }),
    money("price", "Price", { rules: { validation: { min: 0, max: 100_000 } } }),
    // None on a lap, four for a family.
    int("seats", "Places it takes", { default: 1, rules: { validation: { min: 0, max: 20 } } }),
    int("is_adult", "Adults in it", { default: 1, rules: { validation: { min: 0, max: 20 } } }),
    int("position", "Order", { default: 0 }),
    bool("active", "On sale", true),
    // Above this, two kinds of service sold together may be a package.
    flag("over_limit", "Over the limit for packages", { gt: ["price", 500] }),
  ],
);

/** The pattern of what a departure is made of. */
export const PROGRAM_PARTS: Table = table(
  "program_parts",
  "Part of a program",
  "Parts of programs",
  [
    id,
    createdAt,
    fk("program_id", "programs", "Program"),
    int("day", "Day", { default: 1, rules: { validation: { min: 1, max: 1 } } }),
    hhmm("starts", "At", true),
    int("position", "Order", { default: 0 }),
    choice("kind", "Kind", PART_KINDS, { default: "other" }),
    text("title", 160, "Part", { rules: { personal: false } }),
    choice("source", "Whose", SOURCES, { default: "ours" }),
    fk("supplier_id", "suppliers", "Supplier", true, { rules: { requiredWhen: { column: "source", in: ["supplier"] } } }),
    choice("cost_basis", "Costs", COST_BASES, { default: "person" }),
    int("group_of", "People in a group", { ...opt, rules: { requiredWhen: { column: "cost_basis", in: ["group"] }, validation: { min: 1, max: 2_000 } } }),
    money("cost", "Cost", { ...opt, rules: { validation: { min: 0, max: 100_000 } } }),
    // What the part of a new tour begins as.
    choice("state", "The supplier has to say yes", { not_needed: "Nobody to ask", to_ask: "To ask" }, { default: "not_needed" }),
    longText("note", "Note for the supplier"),
  ],
  { keyField: "title" },
);

