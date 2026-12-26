/** What came in, what went back, and what stands between the company and those who sell for it. */
import { addOnLink, among, at, bool, choice, clientKey, createdAt, date, decimal, eq, fk, followed, guestVia, id, int, KEPT_FOR_TAX, longText, money, opt, saidIn, stampNow, stampWho, sum, table, taken, text, worked, zero, type Table } from "../columns.ts";
import { OFFERS, VOUCHERS } from "../add-ons.ts";
import { COLLECTS } from "./guests.ts";

const AMOUNT = { rules: { validation: { min: 0.01, max: 1_000_000 } } };

/** How something was paid, as a guest reads it on an invoice in their own language. */
const PAID_WORDS = {
  online: { "en-US": "Online", "fr-FR": "En ligne", "ar-EG": "عبر الإنترنت", "zh-CN": "在线支付", "zh-TW": "線上付款" },
  bank: { "en-US": "Bank transfer", "de-DE": "Überweisung", "fr-FR": "Virement", "da-DK": "Overførsel", "cs-CZ": "Převod", "ar-EG": "تحويل بنكي", "zh-CN": "银行转账", "zh-TW": "銀行轉帳" },
  till: { "en-US": "Till receipt", "de-DE": "Kassenbon", "fr-FR": "Ticket de caisse", "da-DK": "Kassebon", "cs-CZ": "Účtenka z pokladny", "ar-EG": "إيصال الكاشير", "zh-CN": "收银小票", "zh-TW": "收銀收據" },
  voucher: { "en-US": "Voucher", "de-DE": "Gutschein", "fr-FR": "Bon", "cs-CZ": "Poukaz", "ar-EG": "قسيمة", "zh-CN": "代金券", "zh-TW": "兌換券" },
};
const paidIn = (way: keyof typeof PAID_WORDS, before: string) => saidIn("language", before, PAID_WORDS[way]);

export const PAYMENTS: Table = table(
  "payments",
  "Payment",
  "Payments",
  [
    id,
    createdAt,
    fk("booking_id", "bookings", "Booking"),
    guestVia("booking_id"),
    text("booking_ref", 16, "Booking's number", { ...opt, rules: taken("booking_id", "ref") }),
    money("amount", "Amount", AMOUNT),
    choice("method", "How", { online: "Online", bank: "Bank transfer", till: "Till receipt", voucher: "Voucher" }, { default: "till" }),
    text("language", 16, "Language", { ...opt, rules: { personal: false, ...followed("booking_id", "language") } }),
    // Behind a receipt's or the booking's number, never a voucher's code: whoever holds that can spend it.
    text("on_paper", 160, "How, on an invoice", { ...opt, rules: { personal: false, formula: { if: [among("method", "online", "bank"), { if: [eq("method", "online"), paidIn("online", "booking_ref"), paidIn("bank", "booking_ref")] }, { if: [eq("method", "till"), paidIn("till", "till_receipt"), paidIn("voucher", "booking_ref")] }] } } }),
    at("paid_at", "Paid on", { ...opt, rules: { stamp: { set: "now", on: "create" } } }),
    text("till_receipt", 40, "Receipt number", { ...opt, rules: { personal: false, requiredWhen: { column: "method", in: ["till"] } } }),
    text("card_code", 64, "Voucher's code", { ...opt, rules: { requiredWhen: { column: "method", in: ["voucher"] } } }),
    { ...addOnLink("card_id", OFFERS, "gift_cards", "Voucher"), rules: { addOnLink: { addOn: OFFERS, table: "gift_cards" }, lookup: { from: "card_code", table: { addOn: OFFERS, table: "gift_cards" }, column: "code", where: [{ column: "status", eq: "active" }] } } },
    money("card_balance_after", "Left on the voucher", opt),
    bool("voided", "Void", false),
    at("voided_at", "Void since", { ...opt, rules: stampNow("voided", [true]) }),
    longText("void_reason", "Why void"),
    text("payment_ref", 64, "Reference", { ...opt, unique: true, rules: { personal: false } }),
    text("provider", 64, "Service", opt),
    text("currency", 3, "Currency", opt),
    { ...clientKey, rules: { retryKey: true } },
    text("made_by", 120, "By", { ...opt, rules: stampWho }),
  ],
  {
    keep: KEPT_FOR_TAX,
    postings: [
      {
        id: "card", into: { addOn: OFFERS, ledger: "value", action: "spend" }, needs: VOUCHERS, via: "booking_id",
        post: { on: { create: true } }, reverse: { on: { column: "voided_at", set: true, own: true } },
        map: { card: "card_id", due: { parent: "due" }, amount: "amount", balance_after: "card_balance_after" },
        only: { column: "card_code", set: true },
      },
    ],
  },
);

export const REFUNDS: Table = table(
  "refunds",
  "Money given back",
  "Money given back",
  [
    id,
    createdAt,
    fk("payment_id", "payments", "Payment"),
    fk("booking_id", "bookings", "Booking", true, { rules: taken("payment_id", "booking_id") }),
    guestVia("booking_id"),
    text("booking_ref", 16, "Booking's number", { ...opt, rules: taken("payment_id", "booking_ref") }),
    money("amount", "Amount", AMOUNT),
    choice("method", "How", { online: "Online", bank: "Bank transfer" }, { default: "bank" }),
    text("provider_ref", 64, "Reference", { ...opt, unique: true, rules: { personal: false } }),
    choice("refund_state", "State", { asked: "Asked", pending: "On its way", done: "Done", "not-sent": "Not sent" }, { ...opt, tones: { asked: "info", pending: "info", done: "pos", "not-sent": "danger" } }),
    // One the bank or the service did not send has given nobody anything.
    worked("counted", "Counts as given back", { if: [eq("refund_state", "not-sent"), 0, "amount"] }),
    longText("reason", "Why"),
    text("made_by", 120, "By", { ...opt, rules: stampWho }),
  ],
  { keep: KEPT_FOR_TAX },
);

export const RESELLERS: Table = table(
  "resellers",
  "Reseller",
  "Resellers",
  [
    id,
    createdAt,
    text("name", 120, "Name", { rules: { personal: false } }),
    choice("kind", "Kind", { hotel: "Hotel", tourist_office: "Tourist office", site: "Booking site", other: "Other" }, { default: "hotel" }),
    text("email", 254, "Mail", { ...opt, rules: { personal: false, normalize: "email", validation: { format: "email" } } }),
    text("language", 16, "Language", opt),
    text("code", 32, "Code in their link", { ...opt, unique: true, rules: { personal: false, normalize: "code" } }),
    choice("collects", "Who collects", COLLECTS, { default: "us" }),
    choice("terms", "Terms", { percent: "A share of the price", net_price: "A net price" }, { default: "percent" }),
    decimal("percent", "Their share, percent", 2, { default: 0, rules: { validation: { min: 0, max: 100 } } }),
    text("payee_code", 40, "Code in Earnings", { ...opt, rules: { personal: false } }),
    bool("active", "Sells for us", true),
  ],
  { keyField: "name" },
);

/** One a month for each reseller, by the month of the tours; what changes later comes as a correction on the next. */
export const RESELLER_STATEMENTS: Table = table(
  "reseller_statements",
  "Statement",
  "Statements",
  [
    id,
    createdAt,
    fk("reseller_id", "resellers", "Reseller"),
    date("month", "Month"),
    int("number", "Running number", { ...opt, rules: { sequence: { start: 1 } } }),
    text("invoice_no", 40, "Invoice number", { ...opt, unique: true, rules: { personal: false } }),
    text("payee_code", 40, "Code in Earnings", { ...opt, rules: { personal: false, ...taken("reseller_id", "payee_code") } }),
    text("email", 254, "Sent to", { ...opt, rules: { personal: false, ...taken("reseller_id", "email") } }),
    text("reseller_name", 120, "Reseller's name", { ...opt, rules: { personal: false, ...taken("reseller_id", "name") } }),
    text("language", 16, "Language", { ...opt, rules: taken("reseller_id", "language") }),
    choice("collects", "Who collects", COLLECTS, { ...opt, rules: taken("reseller_id", "collects") }),
    sum("amount", "Sum of the lines", "statement_lines", "statement_id", "amount"),
    money("total_sent", "Sum sent", opt),
    // The sum that is sent is the sum of the lines, to the cent.
    worked("open_sum", "Not in the sum sent", { sub: [zero("amount"), zero("total_sent")] }),
    choice("state", "State", { draft: "Draft", sent: "Sent", agreed: "Agreed", settled: "Settled" }, { default: "draft", tones: { draft: "neutral", sent: "info", agreed: "pos", settled: "neutral" } }),
    at("sent_at", "Sent on", { ...opt, rules: stampNow("state", ["sent"]) }),
    at("agreed_at", "Agreed on", { ...opt, rules: stampNow("state", ["agreed"]) }),
    at("settled_at", "Settled on", { ...opt, rules: stampNow("state", ["settled"]) }),
  ],
  {
    unique: [["reseller_id", "month"]],
    keep: KEPT_FOR_TAX,
    postings: [{ id: "commission", into: { addOn: "earnings", ledger: "earnings", action: "credit" }, needs: "pay", post: { on: { to: ["agreed"] } }, map: { code: "payee_code", amount: "total_sent", on: "month" }, only: { column: "collects", eq: "us" } }],
  },
);

export const STATEMENT_LINES: Table = table(
  "statement_lines",
  "Line of a statement",
  "Lines of statements",
  [
    id,
    createdAt,
    fk("statement_id", "reseller_statements", "Statement"),
    fk("booking_id", "bookings", "Booking"),
    text("booking_ref", 16, "Booking's number", { ...opt, rules: taken("booking_id", "ref") }),
    choice("kind", "Kind", { sale: "Sale", correction: "Correction" }, { default: "sale" }),
    money("amount", "Amount", { rules: { validation: { min: -1_000_000, max: 1_000_000 } } }),
  ],
  { unique: [["statement_id", "booking_id"]], keep: KEPT_FOR_TAX },
);

