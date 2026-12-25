/**
 * What the company still owes somebody. One sum for everybody who asks: the list of payments, the page of one booking and the
 * page of a call-off say the same.
 */
import { idOf, num, yes, type Row } from "../../data/rows.ts";
import type { Pending } from "../../manifest/pending.ts";

/** Sent, or on its way; one that could not be sent counts for nothing. */
export const went = (r: Row): boolean => r["refund_state"] !== "not-sent";
export const sumOf = (rows: readonly Row[]): number => rows.reduce((sum, r) => sum + (num(r["amount"]) ?? 0), 0);
export const PAYING = ["held", "offered", "awaiting_transfer"];
/** While a guest still pays or still chooses, nothing is owed to them. */
const OPEN = ["to_choose", "voucher_wanted", "voucher", ...PAYING];

/** What there is to give back. In a currency without cents half of an odd sum is rounded for the guest: ¥2,451 of ¥4,901. */
export function owedOf(booking: Row, refunds: readonly Row[], digits = 2): number {
  if (OPEN.includes(String(booking["state"]))) return 0;
  const cents = Math.round(((num(booking["paid"]) ?? 0) - sumOf(refunds.filter(went)) - (num(booking["kept_total"]) ?? 0)) * 100);
  const least = 10 ** (2 - Math.min(2, digits));
  return Math.max(0, Math.ceil(cents / least) * least) / 100;
}
/** Part of a payment goes back by itself too. The type turns to `true`, and asks for it here, once `part-refund` is no longer pending. */
const PARTS_GO_BACK: "part-refund" extends Pending["id"] ? false : true = false;
/** The moves after which Adminium gives back by itself what came online (`payments.ts`, `refundOn`). */
const BY_ITSELF = ["money_back", "cancelled"];
/** Paid online, and nothing of it gone back yet: Adminium sends that back whole by itself. The rest is sent by hand. */
export const goesByItself = (booking: Row, payment: Row, refunds: readonly Row[]): boolean =>
  BY_ITSELF.includes(String(booking["state"])) && payment["method"] === "online" && !yes(payment["voided"]) && (PARTS_GO_BACK || !refunds.some((r) => idOf(r["payment_id"]) === idOf(payment["id"])));

export interface OwedParts {
  /** On its way back the way it came within the minute: nobody sends anything. */
  alone: number;
  /** For somebody of the company to send. */
  hand: number;
  /** A payment service said no to some of it. */
  stuck: boolean;
}
export function partsOwed(booking: Row, payments: readonly Row[], refunds: readonly Row[], digits = 2): OwedParts {
  const [ours, back] = [payments, refunds].map((list) => list.filter((r) => idOf(r["booking_id"]) === idOf(booking["id"]))) as [Row[], Row[]];
  const owed = owedOf(booking, back, digits);
  const alone = Math.min(owed, sumOf(ours.filter((p) => goesByItself(booking, p, back))));
  const hand = Math.round((owed - alone) * 100) / 100;
  return { alone, hand, stuck: hand > 0 && back.some((r) => !went(r)) };
}
