/**
 * The add-ons the app works with. None is required: a company can sell at its desk and by transfer with the app alone.
 *
 *   Stripe, PayPal   bookings paid online, on the company's own account. Without one no open tour is sold online.
 *   Offers           discount codes, vouchers taken as payment, and a voucher instead of the money after a call-off.
 *   Earnings         what guides and resellers are owed.
 *   Invoices         an invoice for a booking.
 *   Forms            how was it?, after the tour.
 *   Public holidays  days to close on.
 */
import { l } from "./labels.ts";

export const RANGE = "^1.0.59";
/** The one that prints a credit note's own figures and says why a line names no VAT. */
const INVOICES_RANGE = "^1.0.70";
export const OFFERS = "offers";
export const EARNINGS = "earnings";
/** Parts of the app that switch on with an add-on. */
export const VOUCHERS = "vouchers";
export const PAY = "pay";
export const INVOICES = "invoices";
export const REVIEWS = "reviews";

/** Closed by itself while Offers is not connected: whatever only works with it names this part of the app. The owner's own switch is in Settings. */
export const MAKES_VOUCHERS = "vouchers-instead";
export const MODULES = [{ id: MAKES_VOUCHERS, label: l("A voucher instead of the money"), default: "always", feature: VOUCHERS }];

export const ADD_ONS = {
  suggests: [
    { key: "payments-stripe", range: RANGE, checked: true, reason: l("Bookings paid online by card") },
    { key: "payments-paypal", range: RANGE, checked: false, reason: l("Bookings paid online through PayPal") },
    { key: OFFERS, range: RANGE, checked: true, reason: l("Vouchers and discount codes") },
    { key: EARNINGS, range: RANGE, checked: false, reason: l("What guides and resellers are owed") },
    { key: "invoices", range: INVOICES_RANGE, checked: false, reason: l("Invoices for bookings, also as e-invoices") },
    { key: "forms", range: RANGE, checked: false, reason: l("Reviews after a tour") },
    { key: "holiday-calendars", range: RANGE, checked: false, reason: l("Public holidays to close on") },
  ],
  features: [
    { id: VOUCHERS, label: l("Vouchers and codes"), requires: [OFFERS] },
    { id: PAY, label: l("Pay and commissions"), requires: [EARNINGS] },
    { id: INVOICES, label: l("Invoices"), requires: ["invoices"] },
    { id: REVIEWS, label: l("Reviews"), requires: ["forms"] },
  ],
};
