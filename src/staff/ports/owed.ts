/**
 * What the company still owes somebody. One sum for everybody who asks: the list of payments, the page of one booking and the
 * page of a call-off say the same.
 */
import { idOf, num, yes, type Row } from "../../data/rows.ts";
import { rounded, tidy } from "../../i18n/format.ts";
import { GIVES_BACK } from "../../manifest/payments.ts";

/** Sent, or on its way; one that could not be sent counts for nothing. */
export const went = (r: Row): boolean => r["refund_state"] !== "not-sent";
export const sumOf = (rows: readonly Row[]): number => rows.reduce((sum, r) => sum + (num(r["amount"]) ?? 0), 0);
export const PAYING = ["held", "offered", "awaiting_transfer"];
/** While a guest still pays or still chooses, nothing is owed to them. */
const OPEN = ["to_choose", "voucher_wanted", "voucher", ...PAYING];

/** What there is to give back: what was paid, less what is kept and what has gone back. */
export function owedOf(booking: Row, refunds: readonly Row[], digits: number): number {
  if (OPEN.includes(String(booking["state"]))) return 0;
  return Math.max(0, rounded((num(booking["paid"]) ?? 0) - sumOf(refunds.filter(went)) - (num(booking["kept_total"]) ?? 0), digits));
}
/** The moves after which Adminium gives back by itself what came online (`payments.ts`, `refundOn`). */
const BY_ITSELF = ["money_back", ...GIVES_BACK];
/** What of a payment has not gone back yet. */
export const leftOf = (payment: Row, refunds: readonly Row[]): number =>
  yes(payment["voided"]) ? 0 : Math.max(0, tidy((num(payment["amount"]) ?? 0) - sumOf(refunds.filter((r) => went(r) && idOf(r["payment_id"]) === idOf(payment["id"])))));
/**
 * Paid online, and Adminium sends it back by itself. It tries once: what the service said no to, and what only came after the
 * booking was cancelled, somebody sends by hand.
 */
export const goesByItself = (booking: Row, payment: Row, refunds: readonly Row[]): boolean =>
  BY_ITSELF.includes(String(booking["state"])) && payment["method"] === "online" && leftOf(payment, refunds) > 0
  && !refunds.some((r) => idOf(r["payment_id"]) === idOf(payment["id"]) && !went(r))
  && !(Date.parse(String(payment["paid_at"])) > Date.parse(String(booking["cancelled_at"])));
/** Which payments give by themselves, and how much: the newest first, each up to what it still holds. */
export function byItself(booking: Row, payments: readonly Row[], refunds: readonly Row[], digits: number): { payment: Row; amount: number }[] {
  let open = owedOf(booking, refunds, digits);
  return payments.filter((p) => goesByItself(booking, p, refunds)).sort((a, b) => Number(b["id"]) - Number(a["id"])).flatMap((payment) => {
    const amount = Math.min(open, leftOf(payment, refunds));
    open = tidy(open - amount);
    return amount > 0 ? [{ payment, amount }] : [];
  });
}

export interface OwedParts {
  /** On its way back the way it came within the minute: nobody sends anything. */
  alone: number;
  /** For somebody of the company to send. */
  hand: number;
  /** A payment service said no to some of it. */
  stuck: boolean;
}
export function partsOwed(booking: Row, payments: readonly Row[], refunds: readonly Row[], digits: number): OwedParts {
  const [ours, back] = [payments, refunds].map((list) => list.filter((r) => idOf(r["booking_id"]) === idOf(booking["id"]))) as [Row[], Row[]];
  const owed = owedOf(booking, back, digits);
  const alone = tidy(byItself(booking, ours, back, digits).reduce((sum, p) => sum + p.amount, 0));
  const hand = tidy(owed - alone);
  return { alone, hand, stuck: hand > 0 && back.some((r) => !went(r)) };
}
