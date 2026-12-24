/**
 * How a booking is paid: online on the company's own account, or written down by hand as a transfer or its own till's receipt.
 * Adminium moves no money itself, and there is no other way by hand than these two.
 *
 * What goes back by itself goes back whole. A cancel that keeps a share waits for the office: `pending.ts`, "part-refund".
 */
const PAYABLE_IN = ["held", "offered", "awaiting_transfer"];
const back = (from: string, to: string, ...by: string[]) => ({ from: [from], to, by });

export const PAYMENTS = {
  handWays: ["bank-transfer", "till-receipt"],
  payables: [
    {
      table: "bookings",
      label: "ref",
      amount: { column: "total" },
      currency: { setting: { table: "settings", column: "currency" } },
      due: { column: "due" },
      payments: {
        kind: "table",
        table: "payments",
        link: "booking_id",
        amount: "amount",
        paidAt: "paid_at",
        method: { column: "method", values: { "*": "online", "bank-transfer": "bank", "till-receipt": "till" } },
        receipt: "till_receipt",
        voided: "voided",
        reference: "payment_ref",
        provider: "provider",
        currency: "currency",
      },
      status: { column: "state", paid: "booked", from: PAYABLE_IN },
      customerEmail: "email",
      // Never a booking whose lines and places differ. A payment under way while the tour is called off still lands: a condition on
      // the tour would leave the money with nobody. The booking then stands for a minute and its guest chooses like everybody else.
      payableWhen: [{ column: "state", in: PAYABLE_IN }, { column: "not_right", eq: 0 }],
      returnTo: "/b",
      receipt: "engine",
      refunds: {
        model: "rows",
        table: "refunds",
        payment: "payment_id",
        amount: "amount",
        when: [{ column: "method", eq: "online" }],
        providerRef: "provider_ref",
        state: "refund_state",
        auto: { values: { method: "online" } },
      },
      refundOn: { moves: [{ from: ["to_choose"], to: "money_back", by: ["customer", "system", "staff"] }, back("booked", "cancelled", "customer", "staff")] },
      instantOnly: true,
    },
  ],
};
