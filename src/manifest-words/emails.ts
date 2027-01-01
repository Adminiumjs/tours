/**
 * The company's mails, one a kind, in every language that is written (`translations/mail`).
 *
 * The layout stands here once; a language is only its words, so none can lose a block another has. A mark such as `{N}` is
 * filled from the row the mail is about, so a translator never types a variable. No mail carries what a guest typed about
 * themselves, a guide's phone, another guest's name or a note of the house.
 */
import { marksFor } from "../i18n/format.ts";
import { LOCALES, type Labels, type Tag } from "../manifest/labels.ts";
import { MAIL_KINDS, templateKey } from "../manifest/message-kinds.ts";
import { MAIL_WORDS } from "./words.ts";

interface Block { block: string; id: string; data: Record<string, unknown>; showWhen?: { var: string } }
type Marks = Record<string, string>;
type Fact = [label: string, value: string];
/** A mail's words in one language: a label, or a sentence with its marks filled. */
interface Words {
  label: (key: string) => string;
  say: (part: string) => string;
  /** A sentence several mails have. */
  common: (key: string) => string;
}
interface Layout {
  marks: Marks;
  /** Lines of the small table under the first sentence. */
  facts?: Fact[];
  /** What staff wrote on purpose. */
  body?: string;
  /** The way to the reader's own page, and what its button says. */
  link?: { url: string; label: string };
  /** What stands between the facts and the button. */
  more?: (w: Words) => Block[];
  /** The paper the add-on Invoices draws for it: attached where the company has that add-on. */
  paper?: { kind: string; link: string };
}

const text = (id: string, para: string, when?: string): Block => ({ block: "email.text", id, data: { paras: [para], ...(when === undefined ? {} : { onlyWith: when }) } });
const facts = (id: string, lines: readonly Fact[], when?: string): Block => ({ block: "email.tax-breakdown", id, data: { lines: lines.map(([label, amount]) => ({ label, amount })), ...(when === undefined ? {} : { onlyWith: when }) } });

// What stands between a day and its hour, and between the lines of an address, is each language's own: it is put in at the end.
const [BEFORE_HOUR, COMMA] = ["{at}", "{and}"];
const day = (at: string) => `{{${at}.date}}${BEFORE_HOUR}{{${at}.time}}`;
export function joined<V>(tag: Tag, mail: V): V {
  const { comma, dayAndHour } = marksFor(tag);
  return JSON.parse(JSON.stringify(mail).replaceAll(BEFORE_HOUR, dayAndHour).replaceAll(COMMA, comma)) as V;
}
/** The booking's own page: its code rides behind the `#`, where no server log keeps it. */
const BOOKING = "{{manage_url}}#{{booking.link_token}}";
const own = (label = "open") => ({ url: BOOKING, label });

const COMMON: Marks = { "{SHOP}": "{{appName}}", "{NAME}": "{{recipient.name}}", "{PHONE}": "{{practice.phone|}}" };
const OF_BOOKING: Marks = { "{N}": "{{booking.ref}}", "{TOUR}": "{{booking.tour}}", "{WHEN}": day("booking.starts_at"), "{SEATS}": "{{booking.seats}}", "{TOTAL}": "{{booking.total.money}}", "{FREE}": day("booking.free_until"), "{PARTUNTIL}": day("booking.part_until"), "{PARTSUM}": "{{booking.part_sum.money}}", "{LATESUM}": "{{booking.late_sum.money}}" };
const BOOKED: Fact[] = [["booking", "{N}"], ["tour", "{TOUR}"], ["when", "{WHEN}"], ["seats", "{SEATS}"]];
const ON_TOUR: Layout = { marks: OF_BOOKING, facts: BOOKED, link: own() };

/** Where they meet, when the tour has a place. */
const meeting = ({ label }: Words): Block[] => [
  facts("place", [[label("meet"), "{{booking.meeting_point.name}}"]], "booking.meeting_point_id"),
  // A place can be on file by its name alone.
  facts("street", [[label("street"), `{{booking.meeting_point.street|}}${COMMA}{{booking.meeting_point.town|}}`]], "booking.meeting_point.street"),
];
const lines = ({ label }: Words): Block[] => [
  { block: "email.rows", id: "lines", data: { from: { link: "booking", table: "booking_lines", via: "booking_id", orderBy: "id", limit: 20 }, row: { title: "{{row.qty}} × {{row.label}}", amount: "{{row.amount.money}}" } } },
  facts("discount", [[label("discount"), "{{booking.discount.money}}"]], "booking.discount"),
  facts("total", [[label("total"), "{{booking.total.money}}"], [label("paid"), "{{booking.paid.money}}"]]),
];
const terms = ({ say }: Words): Block[] => [{ ...text("terms", `${say("terms")}\n{{booking.legal.terms}}`), showWhen: { var: "booking.legal.terms" } }];
/** What a cancel costs, step by step and to the cent, and that nobody may simply withdraw: the law wants both in the confirmation. */
const steps = ({ common }: Words): Block[] => [
  text("free", common("steps.free"), "booking.free_until"),
  text("part", common("steps.part"), "booking.part_until"),
  text("late", common("steps.late")),
  text("no-withdrawal", common("steps.noWithdrawal"), "practice.no_withdrawal"),
];
const included = ({ say }: Words): Block[] => [
  text("included", `${say("included")}\n{{booking.words.included_text}}`, "booking.words.included_text"),
];
const again = ({ say }: Words): Block[] => [text("call", say("call"), "practice.phone"), { block: "email.text", id: "page", data: { paras: [say("page")], onlyWithout: "practice.phone" } }];
const why = ({ label }: Words): Block[] => [facts("why", [[label("why"), "{{booking.off_cause.label}}"]], "booking.off_cause"), text("words", "{{booking.off_text}}", "booking.off_text")];

const OF_DEPARTURE: Marks = { "{TOUR}": "{{departure.title}}", "{WHEN}": day("departure.starts_at"), "{SEATS}": "{{departure.booked}}" };
// Whoever leads or helps is greeted without a name: Adminium has none for a mail to its own people.
const LEADS: Layout = { marks: OF_DEPARTURE, facts: [["tour", "{TOUR}"], ["when", "{WHEN}"], ["guests", "{SEATS}"]] };
const OF_PART: Marks = { "{PART}": "{{part.title}}", "{TOUR}": "{{part.tour}}", "{WHEN}": day("part.starts_at"), "{PEOPLE}": "{{part.people|0}}" };
const PART: Layout = { marks: OF_PART, facts: [["part", "{PART}"], ["tour", "{TOUR}"], ["when", "{WHEN}"], ["people", "{PEOPLE}"]], link: { url: "{{booking_url}}part#{{part.link_token}}", label: "answer" } };
const OF_CAST: Marks = { "{TOUR}": "{{broadcast.tour}}", "{WHEN}": day("broadcast.starts_at"), "{SUBJECT}": "{{broadcast.subject}}" };
const CAST: Layout = { marks: OF_CAST, facts: [["tour", "{TOUR}"], ["when", "{WHEN}"]], body: "{{broadcast.body}}" };

export const LAYOUTS: Record<string, Layout> = {
  booked: { ...ON_TOUR, more: (w) => [...meeting(w), ...lines(w), { block: "email.image", id: "code", data: { qr: "{{booking.code.qr}}", size: 160 } }, text("code-text", "{{booking.code.grouped}}"), ...included(w), ...steps(w), ...terms(w)] },
  offer: { marks: { ...OF_BOOKING, "{UNTIL}": day("booking.offer_until") }, facts: [...BOOKED, ["total", "{TOTAL}"], ["until", "{UNTIL}"]], link: own("pay"), more: ({ say }) => [{ block: "email.text", id: "others", data: { paras: [say("others")], onlyWithout: "booking.departure_request_id" } }, text("alone", say("alone"), "booking.departure_request_id")] },
  transfer_how: {
    marks: { ...OF_BOOKING, "{UNTIL}": "{{booking.pay_by.date}}" },
    facts: [["amount", "{{booking.due.money}}"], ["holder", "{{practice.transfer_holder|}}"], ["iban", "{{practice.transfer_iban|}}"], ["bic", "{{practice.transfer_bic|}}"], ["reference", "{N}"], ["until", "{UNTIL}"]],
    link: own(),
  },
  transfer_reminder: { marks: { ...OF_BOOKING, "{UNTIL}": "{{booking.pay_by.date}}" }, facts: [["amount", "{{booking.due.money}}"], ["iban", "{{practice.transfer_iban|}}"], ["reference", "{N}"], ["until", "{UNTIL}"]], link: own() },
  lapsed: { marks: OF_BOOKING, facts: BOOKED, more: (w) => [...why(w), ...again(w)] },
  payment_received: { marks: { "{N}": "{{payment.booking_ref}}", "{AMOUNT}": "{{payment.amount.money}}" }, facts: [["booking", "{N}"], ["amount", "{AMOUNT}"]] },
  day_before: { ...ON_TOUR, more: meeting },
  changed: CAST,
  called_off: { marks: { ...OF_BOOKING, "{UNTIL}": day("booking.choose_until") }, facts: BOOKED, more: why, link: own("choose") },
  choose_reminder: { marks: { ...OF_BOOKING, "{UNTIL}": day("booking.choose_until") }, facts: [...BOOKED, ["until", "{UNTIL}"]], link: own("choose") },
  moved: { ...ON_TOUR, more: (w) => [...meeting(w), ...steps(w)] },
  cancelled: { marks: OF_BOOKING, facts: [...BOOKED, ["paid", "{{booking.paid.money}}"], ["kept", "{{booking.kept_total.money}}"], ["back", "{{booking.back_sum.money}}"]], more: () => [text("words", "{{booking.cancelled_text}}", "booking.cancelled_text")], link: own() },
  money_back: { marks: { "{N}": "{{refund.booking_ref}}", "{AMOUNT}": "{{refund.amount.money}}" }, facts: [["booking", "{N}"], ["amount", "{AMOUNT}"]] },
  invoice_sent: {
    marks: { "{N}": "{{invoice.number}}", "{TOTAL}": "{{invoice.total.money}}", "{OPEN}": "{{invoice.open.money}}", "{UNTIL}": "{{invoice.due_on}}", "{REF}": "{{invoice.booking_ref}}" },
    facts: [["invoice", "{N}"], ["booking", "{REF}"], ["total", "{TOTAL}"]],
    more: ({ say }) => [text("open", say("open"), "invoice.due_on")],
    paper: { kind: "invoice", link: "invoice" },
  },
  credit_note: {
    marks: { "{N}": "{{credit.number}}", "{INVOICE}": "{{credit.invoice_number}}", "{AMOUNT}": "{{credit.amount.money}}" },
    facts: [["credit", "{N}"], ["invoice", "{INVOICE}"], ["amount", "{AMOUNT}"], ["why", "{{credit.reason}}"]],
    paper: { kind: "credit-note", link: "credit" },
  },
  waitlist_joined: { marks: { "{TOUR}": "{{waiting.tour}}", "{WHEN}": day("waiting.starts_at"), "{SEATS}": "{{waiting.seats}}" }, facts: [["tour", "{TOUR}"], ["when", "{WHEN}"], ["seats", "{SEATS}"]], link: { url: "{{booking_url}}waiting#{{waiting.link_token}}", label: "leave" } },
  request_received: { marks: { "{TOUR}": "{{request.tour}}", "{SEATS}": "{{request.people}}" }, facts: [["tour", "{TOUR}"], ["people", "{SEATS}"]] },
  request_declined: { marks: { "{TOUR}": "{{request.tour}}" }, more: () => [text("words", "{{request.answer_text}}", "request.answer_text")] },
  message: CAST,
  review_ask: ON_TOUR,
  link_again: ON_TOUR,
  guide_asked: { marks: {} },
  guide_changed: LEADS,
  guide_off: { ...LEADS, more: ({ label }) => [facts("why", [[label("why"), "{{departure.off_cause.label}}"]], "departure.off_cause")] },
  guide_tomorrow: { ...LEADS, facts: [...LEADS.facts!, ["openParts", "{{departure.open_parts}}"]] },
  part_ask: { ...PART, more: () => [text("note", "{{part.note}}", "part.note")] },
  part_changed: PART,
  part_off: { marks: OF_PART, facts: PART.facts! },
  statement: { marks: { "{N}": "{{statement.number}}", "{MONTH}": "{{statement.month}}", "{AMOUNT}": "{{statement.total_sent.money}}" }, facts: [["statement", "{N}"], ["month", "{MONTH}"], ["amount", "{AMOUNT}"]], more: () => [
    { block: "email.rows", id: "lines", data: { from: { link: "statement", table: "statement_lines", via: "statement_id", orderBy: "id", limit: 50 }, row: { title: "{{row.booking_ref}}", meta: "{{row.kind.label}}", amount: "{{row.amount.money}}" } } },
  ] },
  reseller_off: { marks: { ...OF_BOOKING, "{THEIRS}": "{{booking.reseller_ref|}}" }, facts: [...BOOKED, ["theirs", "{THEIRS}"]], more: why },
};

/** In a sentence that runs from right to left a phone number keeps its own direction, or its groups are read backwards. */
const RIGHT_TO_LEFT: Marks = { "{PHONE}": `\u2066${COMMON["{PHONE}"]!}\u2069` };
export const fill = (words: string, marks: Marks, tag: Tag): string => words.replace(/\{[A-Z]+\}/g, (mark) => marks[mark] ?? (tag.startsWith("ar") ? RIGHT_TO_LEFT[mark] : undefined) ?? COMMON[mark] ?? mark);

function letter(kind: string, tag: Tag) {
  const w = MAIL_WORDS[tag];
  const layout = LAYOUTS[kind]!;
  const say = (part: string) => fill(w[`${kind}.${part}`]!, layout.marks, tag);
  // A language still to be written says a label in English.
  const label = (key: string) => (w[`label.${key}`] ?? MAIL_WORDS["en-US"][`label.${key}`])!;
  const common = (key: string) => fill(w[key]!, layout.marks, tag);
  const blocks: Block[] = [
    { block: "email.heading", id: "heading", data: { text: say("heading") } },
    { block: "email.text", id: "body", data: { paras: [say("body")] } },
  ];
  if (layout.body !== undefined) blocks.push({ block: "email.text", id: "words", data: { paras: [layout.body] } });
  if (layout.facts !== undefined) blocks.push(facts("facts", layout.facts.map(([key, value]) => [label(key), fill(value, layout.marks, tag)])));
  if (layout.more !== undefined) blocks.push(...layout.more({ label, say, common }));
  if (layout.paper !== undefined) blocks.push({ block: "email.text", id: "attached", data: { paras: [say("attached")], withAttachment: true } });
  if (layout.link !== undefined) blocks.push({ block: "email.button", id: "page", data: { label: label(layout.link.label), url: layout.link.url } });
  return joined(tag, { subject: say("subject"), preheader: say("preheader"), blocks, footer: "{{practice.mail_foot|}}" });
}
/** The languages a mail is written in: a language with a kind's words missing is left out, and Adminium sends the English one. */
const writtenIn = (kind: string) => LOCALES.filter((tag) => ["subject", "preheader", "heading", "body"].every((part) => MAIL_WORDS[tag][`${kind}.${part}`] !== undefined));

export const emailTemplates = (l: (label: string) => Labels) =>
  MAIL_KINDS.map(({ kind, name }) => ({ key: templateKey(kind), name: l(name), ...(LAYOUTS[kind]!.paper === undefined ? {} : { attach: { ...LAYOUTS[kind]!.paper, optional: true } }), locales: Object.fromEntries(writtenIn(kind).map((tag) => [tag, letter(kind, tag)])) }));
