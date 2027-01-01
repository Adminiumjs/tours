/**
 * The invoices of bookings, where the company has the add-on Invoices.
 *
 * An invoice holds what was sold as it stood on the day it was written: the booking goes on changing, the invoice never does.
 * It is for the whole of a booking, or for what is kept of a cancelled one; what is off afterwards is a credit note, and a
 * wrong one is taken back whole. Every sum is Adminium's, from the booking's own lines: nobody types one.
 */
import { at, bool, choice, clientKey, createdAt, date, decimal, eq, fk, flag, guestVia, id, int, KEPT_FOR_TAX, money, opt, personal, setting, stampNow, stampWho, sum, table, taken, text, worked, zero, type Table } from "../columns.ts";
import { TAX_WAYS } from "./programs.ts";

/** As it stood on that day, and kept with the invoice by law: no copy of the guest's record. */
const AS_IT_WAS = { ...opt, rules: { personal: false } };
const number = (prefix: string) => text("number", 24, "Number", { ...opt, unique: true, rules: { personal: false, format: { from: "number_seq", prefixSetting: setting(prefix), pad: 4 } } });
const WHO = text("made_by", 120, "By", { ...opt, rules: stampWho });
/** None at all under the margin scheme, where no rate may be named; 0 where the company charges no VAT. */
const rateSold = { div: [{ if: [eq("no_vat", true), 0, zero("rate_sold")] }, { if: [eq("tax_way", "margin"), 0, 1] }] };
/** The VAT inside a price. */
const taxIn = (gross: unknown, rate: string) => ({ div: [{ mul: [gross, zero(rate)] }, { add: [100, zero(rate)] }] });

export const INVOICES: Table = table(
  "invoices",
  "Invoice",
  "Invoices",
  [
    id,
    createdAt,
    { ...clientKey, rules: { retryKey: true } },
    // Taken as the row is made, inside its save: none twice, none skipped.
    int("number_seq", "Running number", { ...opt, rules: { sequence: { gapless: true, startSetting: setting("invoice_first_number") } } }),
    number("invoice_prefix"),
    fk("booking_id", "bookings", "Booking"),
    guestVia("booking_id"),
    text("booking_ref", 16, "Booking's number", { ...opt, rules: taken("booking_id", "ref") }),
    choice("state", "State", { sent: "Issued", void: "Taken back" }, { default: "sent", tones: { sent: "info", void: "neutral" } }),
    date("issued_on", "Date", { ...opt, rules: { stamp: { set: "today", on: "create" } } }),
    // Empty where nothing was left to pay on that day: the words say so then.
    date("due_on", "Due", opt),
    text("terms", 200, "Payment", AS_IT_WAS),
    date("service_from", "Tour on", opt),
    date("service_to", "Tour until", opt),
    // ── the buyer ──
    bool("business", "Business customer", false),
    int("buyer_private", "Private customer", { default: 1, rules: { formula: { if: [eq("business", true), 0, 1] } } }),
    text("buyer_name", 160, "Buyer", AS_IT_WAS),
    text("buyer_street", 300, "Buyer's street", AS_IT_WAS),
    text("buyer_postcode", 20, "Buyer's postcode", AS_IT_WAS),
    text("buyer_town", 120, "Buyer's town", AS_IT_WAS),
    text("buyer_country", 2, "Buyer's country", AS_IT_WAS),
    text("buyer_tax_id", 40, "Buyer's tax number", AS_IT_WAS),
    text("buyer_reference", 100, "Buyer's reference", AS_IT_WAS),
    text("order_number", 60, "Buyer's order number", AS_IT_WAS),
    text("buyer_email", 254, "Buyer's mail", { ...opt, semantic: "email", rules: { ...personal, ...taken("booking_id", "email") } }),
    text("currency", 3, "Currency", { ...opt, rules: { default: { from: "connection.currency" } } }),
    // ── the booking, as it was ──
    choice("tax_way", "Tax", TAX_WAYS, { ...opt, rules: taken("booking_id", "tax_way") }),
    decimal("rate_sold", "VAT of the booking, percent", 2, { ...opt, rules: taken("booking_id", "tax_rate") }),
    // As the company's settings say on that day, whatever rate its tours still carry.
    bool("no_vat", "Charges no VAT", null, { nullable: true, rules: { personal: false, default: { from: setting("small_trader") } } }),
    decimal("rate", "VAT, percent", 2, { ...opt, rules: { formula: rateSold } }),
    money("billable", "To be invoiced", { ...opt, rules: taken("booking_id", "billable") }),
    // Its lines come to exactly that: a cent more leaves the first of these below nothing, a cent less the second, and Adminium refuses both.
    worked("least", "To be invoiced, below nothing", { sub: [0, zero("billable")] }),
    sum("total", "Total", "invoice_lines", "invoice_id", "gross", { cap: true, balance: { column: "missing", of: "billable" } }),
    sum("below", "Total, below nothing", "invoice_lines", "invoice_id", "below", { cap: true, balance: { column: "beyond", of: "least" } }),
    money("missing", "Not yet on it", { default: 0 }),
    money("beyond", "More than is to be invoiced", { default: 0 }),
    flag("may_be_made", "May be written", { gt: ["billable", 0] }),
    int("lines_count", "Lines", { default: 0, rules: { rollup: { from: "invoice_lines", via: "invoice_id", count: true } } }),
    sum("net", "Net", "invoice_lines", "invoice_id", "net"),
    sum("tax", "VAT", "invoice_lines", "invoice_id", "tax"),
    // All credit notes together take off no more than was invoiced: Adminium refuses the one that would, also of two written at once.
    sum("credited", "Credited", "credits", "invoice_id", "amount", { cap: true, balance: { column: "creditable", of: "total" } }),
    money("creditable", "Left to credit", { default: 0 }),
    // What is paid is the booking's: here is only what was open on the day the invoice was written.
    money("open", "To pay on that day", { ...opt, rules: taken("booking_id", "due") }),
    // One at a time for a booking: a second one has to wait until the first is taken back, or credit notes took off all of it.
    int("stands", "Stands", { default: 1, rules: { formula: { if: [{ and: [eq("state", "sent"), { gt: [{ sub: [zero("total"), zero("credited")] }, 0] }] }, 1, 0] } } }),
    text("void_reason", 300, "Why it was taken back", { ...opt, rules: { requiredWhen: { column: "state", in: ["void"] } } }),
    at("voided_at", "Taken back on", { ...opt, rules: stampNow("state", ["void"]) }),
    WHO,
  ],
  { keyField: "number", keep: KEPT_FOR_TAX },
);

export const INVOICE_LINES: Table = table(
  "invoice_lines",
  "Line of an invoice",
  "Lines of invoices",
  [
    id,
    createdAt,
    // Only the invoice's own save writes its lines: its total is added up after the last of them.
    fk("invoice_id", "invoices", "Invoice", false, { rules: { linkable: { where: [{ column: "lines_count", lte: 0 }] } } }),
    fk("booking_id", "bookings", "Booking", true, { rules: taken("invoice_id", "booking_id") }),
    guestVia("booking_id"),
    choice("state", "State", { written: "Written" }, { default: "written" }),
    int("position", "Position", { default: 0 }),
    // Empty on the one line of a cancelled booking: what is kept of it.
    fk("booking_line_id", "booking_lines", "Line of the booking", true, { rules: { linkable: { same: [{ column: "booking_id", as: "invoice_id.booking_id" }] } } }),
    // In the guest's language, by whoever writes the invoice.
    text("title", 200, "Text", { rules: { personal: false } }),
    text("tour", 120, "Tour", { ...opt, rules: { personal: false } }),
    int("quantity", "How many", { ...opt, rules: taken("booking_line_id", "qty") }),
    int("pieces", "How many on paper", { default: 1, rules: { formula: { coalesce: ["quantity", 1] } } }),
    money("sold", "Sold for", { ...opt, rules: taken("booking_line_id", "amount") }),
    decimal("discount", "Discount", "currency", { ...opt, rules: taken("booking_line_id", "discount") }),
    money("kept", "Kept of the booking", { ...opt, rules: taken("invoice_id", "billable") }),
    worked("gross", "With VAT", { if: [{ isNull: "booking_line_id" }, zero("kept"), { sub: [zero("sold"), zero("discount")] }] }),
    worked("below", "With VAT, below nothing", { sub: [0, "gross"] }),
    choice("tax_way", "Tax", TAX_WAYS, { ...opt, rules: taken("invoice_id", "tax_way") }),
    decimal("rate", "VAT, percent", 2, { ...opt, rules: taken("invoice_id", "rate") }),
    worked("tax", "VAT", taxIn("gross", "rate")),
    worked("net", "Net", { sub: ["gross", "tax"] }),
    worked("net_price", "Price of one without VAT", { div: ["net", "pieces"] }),
    // To four places: three times a price rounded to the cent is not always the line's sum.
    decimal("net_unit", "Exact price of one without VAT", 4, { ...opt, rules: { formula: { round: [{ div: ["net", "pieces"] }, 4] } } }),
    // What the law wants to read where no VAT is named.
    text("exempt_reason", 240, "Why no VAT is named", { ...opt, rules: { personal: false, requiredWhen: { column: "tax_way", in: ["margin"] } } }),
  ],
  { keyField: "title", keep: KEPT_FOR_TAX },
);

/** Something taken off an invoice that is out: numbered on its own, and never changed. */
export const CREDITS: Table = table(
  "credits",
  "Credit note",
  "Credit notes",
  [
    id,
    createdAt,
    { ...clientKey, rules: { retryKey: true } },
    int("number_seq", "Running number", { ...opt, rules: { sequence: { gapless: true, start: 1 } } }),
    number("credit_prefix"),
    fk("invoice_id", "invoices", "Invoice"),
    text("invoice_number", 24, "Number of the invoice", { ...opt, rules: { personal: false, ...taken("invoice_id", "number") } }),
    fk("booking_id", "bookings", "Booking", true, { rules: taken("invoice_id", "booking_id") }),
    guestVia("booking_id"),
    choice("state", "State", { written: "Written" }, { default: "written" }),
    date("credited_on", "Date", { ...opt, rules: { stamp: { set: "today", on: "create" } } }),
    money("amount", "Amount", { rules: { validation: { min: 0, max: 100_000_000 } } }),
    flag("more_than_nothing", "Takes something off", { gt: ["amount", 0] }),
    text("reason", 300, "Reason"),
    decimal("rate", "VAT, percent", 2, { ...opt, rules: taken("invoice_id", "rate") }),
    money("invoiced", "Invoiced", { ...opt, rules: taken("invoice_id", "total") }),
    money("invoiced_tax", "VAT invoiced", { ...opt, rules: taken("invoice_id", "tax") }),
    // All of an invoice gives back exactly its VAT, whatever its lines were rounded to.
    worked("tax", "VAT", { if: [{ gte: ["amount", zero("invoiced")] }, zero("invoiced_tax"), taxIn("amount", "rate")] }),
    worked("net", "Net", { sub: ["amount", "tax"] }),
    WHO,
  ],
  { keyField: "number", keep: KEPT_FOR_TAX },
);
