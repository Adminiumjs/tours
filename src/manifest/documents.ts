/** An invoice of a booking, drawn by the add-on Invoices from what was sold: asked for at the desk, or long after the tour. */
import { INVOICES } from "./add-ons.ts";
import { l } from "./labels.ts";

export const DOCUMENTS = [
  {
    kind: "invoice",
    addOn: "invoices",
    table: "bookings",
    name: l("Invoice"),
    feature: INVOICES,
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
      // How it was paid in the guest's own words: "till" and "online" are ours, and the invoice may speak Danish.
      payments: { collection: { table: "payments", via: "booking_id", orderBy: "id", columns: { paidOn: "paid_at", amount: "amount", method: "on_paper" }, unless: "voided" } },
    },
  },
];
