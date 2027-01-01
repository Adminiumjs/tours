/**
 * The papers the add-on Invoices draws: an invoice, a credit note, and what cancels an invoice that was taken back. With
 * e-invoices switched on there, each is made once, as it is issued, and stays as it went out. Without the add-on the app
 * writes none.
 *
 * `BOOKS` is what makes them that: which tables hold invoices and credit notes, and when one is issued.
 */
import { INVOICES } from "./add-ons.ts";
import { l } from "./labels.ts";

const col = (column: string) => ({ column });
/** Of the invoice a credit note is written on. */
const its = (column: string) => ({ via: "invoice_id", column });

/** Who buys, and for which day: the same on all three, as the invoice holds it. */
const buyer = (from: (column: string) => Record<string, string>) => ({
  customerName: from("buyer_name"),
  customerLines: from("buyer_street"),
  customerPostcode: from("buyer_postcode"),
  customerCity: from("buyer_town"),
  customerCountry: from("buyer_country"),
  customerPrivate: from("buyer_private"),
  customerEmail: from("buyer_email"),
  customerTaxNumber: from("buyer_tax_id"),
  buyerReference: from("buyer_reference"),
  serviceFrom: from("service_from"),
  serviceTo: from("service_to"),
  currency: from("currency"),
});
const LINES = {
  collection: {
    table: "invoice_lines",
    via: "invoice_id",
    orderBy: "position",
    columns: { desc: "title", options: "tour", qty: "pieces", rate: "net_price", price: "net_unit", amount: "net", taxRate: "rate", tax: "tax", exemptReason: "exempt_reason" },
  },
};
const SUMS = { subtotal: col("net"), tax: col("tax"), total: col("total") };
const paper = { addOn: "invoices", feature: INVOICES, issuedTo: col("customer_id") };

export const DOCUMENTS = [
  {
    ...paper,
    kind: "invoice",
    table: "invoices",
    name: l("Invoice"),
    mapping: {
      ...buyer(col),
      ...SUMS,
      number: col("number"),
      issuedAt: col("issued_on"),
      dueAt: col("due_on"),
      terms: col("terms"),
      poNumber: col("order_number"),
      status: col("state"),
      voidedOn: col("voided_at"),
      credited: col("credited"),
      items: LINES,
      credits: { collection: { table: "credits", via: "invoice_id", orderBy: "number_seq", columns: { number: "number", issuedOn: "credited_on", amount: "amount", reason: "reason" } } },
      // How it was paid in the guest's own words: "till" and "online" are ours, and the invoice may speak Danish.
      payments: { collection: { table: "payments", via: "booking_id", of: "booking_id", orderBy: "id", columns: { paidOn: "paid_at", amount: "amount", method: "on_paper" }, unless: "voided" } },
    },
  },
  {
    ...paper,
    kind: "credit-note",
    table: "credits",
    name: l("Credit note"),
    mapping: {
      ...buyer(its),
      number: col("number"),
      issuedAt: col("credited_on"),
      references: its("number"),
      referenceDate: its("issued_on"),
      amount: col("amount"),
      reason: col("reason"),
      // What it takes back is the app's own sum: printed as it is, and never divided anew.
      net1: col("net"),
      tax1: col("tax"),
      taxRate1: col("rate"),
      items: { collection: { ...LINES.collection, of: "invoice_id" } },
    },
  },
  {
    ...paper,
    kind: "credit-note",
    table: "invoices",
    name: l("Cancellation"),
    where: { column: "state", in: ["void"] },
    mapping: { ...buyer(col), ...SUMS, issuedAt: col("voided_at"), references: col("number"), referenceDate: col("issued_on"), reason: col("void_reason"), items: LINES },
  },
  /**
   * How an invoice was drawn up to 0.1.5: from the booking itself. It stays so that whoever could open one of those papers
   * still can: with its mapping gone, Adminium would show it to administrators alone. No booking meets the condition, so
   * none is drawn this way again.
   */
  {
    kind: "invoice",
    addOn: "invoices",
    table: "bookings",
    name: l("Invoice as it was drawn before"),
    feature: INVOICES,
    where: { column: "paper_of_booking", in: [1] },
    mapping: {
      reference: { column: "ref" },
      customerName: { column: "buyer_name" },
      customerLines: { column: "address" },
      customerTaxNumber: { column: "tax_id" },
      customerEmail: { column: "email" },
      items: { collection: { table: "booking_lines", via: "booking_id", orderBy: "id", columns: { date: "starts_at", desc: "label", options: "on_paper", qty: "qty", rate: "price", discount: "discount", amount: "amount" } } },
      subtotal: { column: "net" },
      taxRate: { column: "rate_named" },
      tax: { column: "tax" },
      total: { column: "total" },
      payments: { collection: { table: "payments", via: "booking_id", orderBy: "id", columns: { paidOn: "paid_at", amount: "amount", method: "on_paper" }, unless: "voided" } },
    },
  },
];

export const BOOKS = {
  invoices: {
    table: "invoices",
    document: {
      number: "number",
      day: "issued_on",
      due: "due_on",
      currency: "currency",
      when: { column: "state", in: ["sent"] },
      void: { column: "state", in: ["void"] },
      net: "net",
      tax: "tax",
      total: "total",
      lines: { part: "invoice_lines", net: "net", tax: "tax", rate: "rate", exempt: "exempt_reason" },
    },
    credits: { part: "credits", number: "number", day: "credited_on", amount: "amount" },
  },
};
