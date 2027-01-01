/**
 * A party's way through the guests' pages, over the port alone: the price, the places held, paying, another day, cancelling.
 * What may be done and until when stands on the booking's own row as Adminium worked it out; Adminium checks it once more.
 */
import { digitsOf, rounded, tidy } from "../../i18n/format.ts";
import { shownOf } from "../hints.ts";
import { plainEnough } from "../plain.ts";
import { idOf, num, str, yes, type Row } from "../rows.ts";
import { isRefusal, isSoldOut, type Door, type PublicPort, type Quote } from "./port.ts";
import type { Departure, Price, Tour } from "./tours.ts";

// ── the party ──
export type Party = Readonly<Record<string, number>>;
export const placesOf = (prices: readonly Price[], party: Party): number => prices.reduce((n, p) => n + p.seats * (party[p.id] ?? 0), 0);
/** Places taken and laps: how many people come. */
export const peopleOf = (prices: readonly Price[], party: Party): number => prices.reduce((n, p) => n + Math.max(1, p.seats) * (party[p.id] ?? 0), 0);
export type PartyFault = "empty" | "alone" | "large" | "left";
/** What is wrong with a party before Adminium is asked. `left`: places on the departure, where few are. */
export function faultOf(prices: readonly Price[], party: Party, { max, left }: { max: number; left: number | null }): PartyFault | null {
  const seats = placesOf(prices, party);
  const adults = prices.reduce((n, p) => n + p.adults * (party[p.id] ?? 0), 0);
  if (seats === 0) return peopleOf(prices, party) === 0 ? "empty" : "alone";
  if (adults === 0 && prices.some((p) => p.adults > 0)) return "alone";
  if (left !== null && seats > left) return "left";
  return seats > max ? "large" : null;
}

// ── who books ──
export interface Who {
  name: string;
  email: string;
  phone: string;
  acknowledged: boolean;
  news: boolean;
}
export type WhoFault = "name" | "digits" | "email" | "acknowledged";
export function faultsOf(who: Who, asks: { acknowledged: boolean }): WhoFault[] {
  const out: WhoFault[] = [];
  if (who.name.trim() === "") out.push("name");
  // Adminium takes no digits in a name, so that nobody mails an advertisement in the company's.
  else if (/\d/.test(who.name)) out.push("digits");
  if (!isMail(who.email)) out.push("email");
  if (asks.acknowledged && !who.acknowledged) out.push("acknowledged");
  return out;
}
export const isMail = (v: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());

export interface Order {
  departure: Pick<Departure, "id" | "tour">;
  prices: readonly Price[];
  party: Party;
  codes: readonly string[];
  language: string;
  /** The tour asks for names: a line for each person is made, and filled in on the booking's own page. */
  names?: boolean;
}
const childrenOf = (o: Order): Record<string, Row[]> => ({
  booking_lines: o.prices.flatMap((p) => ((o.party[p.id] ?? 0) > 0 ? [{ price_id: p.id, qty: o.party[p.id]! }] : [])),
  ...(o.names === true ? { booking_people: o.prices.flatMap((p) => Array.from({ length: Math.max(1, p.seats) * (o.party[p.id] ?? 0) }, (_, i) => ({ child: i % Math.max(1, p.seats) >= p.adults }))).slice(0, 60) } : {}),
  ...(o.codes.length === 0 ? {} : { booking_codes: o.codes.map((typed) => ({ typed })) }),
});
const valuesOf = (o: Order): Row => ({ program_id: o.departure.tour, departure_id: o.departure.id, language: o.language, seats: placesOf(o.prices, o.party) });
/** What it costs, line by line, and whether there is room. Nothing is kept by asking. */
export const priceOf = (port: PublicPort, o: Order): Promise<Quote> => port.quote("book", valuesOf(o), childrenOf(o));
/** The price as text, as Adminium compares it with its own. */
export const exact = (amount: unknown, currency: string): string => (num(amount) ?? 0).toFixed(digitsOf(currency));
/** Holds the places for whoever books: from here on the clock runs. `key` belongs to this press, so a lost answer books nobody twice. */
export async function hold(port: PublicPort, o: Order, who: Who, { expect, key, terms }: { expect: string; key: string; terms: string | null }): Promise<Row> {
  const values = {
    ...valuesOf(o), buyer_name: who.name.trim(), email: who.email.trim(), ...(who.phone.trim() === "" ? {} : { phone: who.phone.trim() }), ...shownOf({ email: who.email, ...(who.phone.trim() === "" ? {} : { phone: who.phone }) }),
    ...(who.acknowledged ? { acknowledged: true } : {}), ...(who.news ? { news: true } : {}), ...(terms === null ? {} : { legal_version: terms }),
  };
  return (await port.make("book", values, { children: childrenOf(o), expect, clientKey: key })).row;
}

/** Whether a call-off is answered with a voucher here: the company wants to, and what makes them is there. */
export const givesVouchers = (port: PublicPort): boolean => yes(port.company()["vouchers_on"]) && port.opens("my_voucher");

// ── one booking, by its link or signed in ──
export interface Doors {
  booking: Door;
  /** A voucher instead of the money: shut while nothing makes one. */
  voucher: Door;
  lines: Door;
  names: Door;
  payments: Door;
  refunds: Door;
  days: Door;
}
export const BY_LINK: Doors = { booking: "own_booking", voucher: "own_voucher", lines: "own_lines", names: "own_names", payments: "own_payments", refunds: "own_refunds", days: "other_days" };
export const SIGNED_IN: Doors = { booking: "my_bookings", voucher: "my_voucher", lines: "my_lines", names: "my_names", payments: "my_payments", refunds: "my_refunds", days: "departures" };
export interface Booking {
  row: Row;
  id: string;
  doors: Doors;
  lines: Row[];
  names: Row[];
  payments: Row[];
  refunds: Row[];
}
/** The booking on show: the one picked from a list of one's own, else the one a private link opened; null when neither is there. */
export async function readBooking(port: PublicPort, picked: string | null): Promise<Booking | null> {
  const doors = picked !== null && port.holds("customer") ? SIGNED_IN : BY_LINK;
  if (doors === BY_LINK && !port.holds("link")) return null;
  const all = await port.rows(doors.booking);
  const row = picked === null ? all[0] : all.find((r) => String(r["id"]) === picked);
  if (row === undefined) return null;
  const id = String(row["id"]);
  const below = async (door: Door) => (await port.rows(door)).filter((r) => String(r["booking_id"]) === id);
  const [lines, names, payments, refunds] = await Promise.all([below(doors.lines), below(doors.names), below(doors.payments), below(doors.refunds)]);
  return { row, id, doors, lines: lines.filter((l) => num(l["qty"]) !== 0), names, payments, refunds };
}
export const stateOf = (b: Pick<Booking, "row">): string => str(b.row["state"]) ?? "";
export const at = (b: Pick<Booking, "row">, column: string): number | null => {
  const v = str(b.row[column]);
  return v === null ? null : Date.parse(v);
};
const latest = (...all: (number | null)[]): number | null => all.reduce((a, b) => (a === null ? b : b === null ? a : Math.max(a, b)), null);
/** Free until then: the tour's own hour, or later where the tour was changed in a way that counts. */
export const freeUntil = (b: Pick<Booking, "row">): number | null => latest(at(b, "free_again_until"), at(b, "free_until"));
/** Another day until then: the office may have allowed it for longer. */
export const moveUntil = (b: Pick<Booking, "row">): number | null => latest(at(b, "move_until"), freeUntil(b));

/** What a cancel costs, before there is a booking and after: when each step ends, and what it keeps. */
export interface Cuts { free: number | null; part: number | null; partKeep: number; lateKeep: number }
export function cutsOf(d: Pick<Departure, "starts">, tour: Pick<Tour, "freeHours" | "partHours" | "partKeep" | "lateKeep">): Cuts {
  const starts = Date.parse(d.starts);
  const before = (hours: number) => starts - hours * 3_600_000;
  const middle = tour.partHours !== null && tour.partHours < tour.freeHours;
  return { free: before(tour.freeHours), part: middle ? before(tour.partHours!) : null, partKeep: tour.partKeep, lateKeep: tour.lateKeep };
}
export function cutsIn(b: Pick<Booking, "row">): Cuts {
  const [free, part] = [freeUntil(b), at(b, "part_until")];
  return { free, part: part !== null && (free === null || part > free) ? part : null, partKeep: num(b.row["part_keep"]) ?? 100, lateKeep: num(b.row["late_keep"]) ?? 100 };
}

export type Step = "cancelled" | "cancelled_part" | "cancelled_late";
export interface CancelStep {
  /** The move that is open for it. */
  move: Step;
  /** The last moment of the step; null for the last one, which ends with the start. */
  until: number | null;
  back: number;
  kept: number;
}
/** To the places the currency has, as Adminium keeps a share: what goes back is rounded, what is kept is the rest. */
function split(paid: number, percent: number, digits: number): { back: number; kept: number } {
  const back = rounded((paid * (100 - percent)) / 100, digits);
  return { back, kept: tidy(paid - back) };
}
/** The steps of a cancel, dearer one after the other, with what each keeps. A tour with no step in the middle has two. */
export function stepsOf(b: Pick<Booking, "row">, digits: number): CancelStep[] {
  const paid = Math.max(0, (num(b.row["paid"]) ?? 0) - (num(b.row["refunded"]) ?? 0));
  const { free, part, partKeep, lateKeep } = cutsIn(b);
  const out: CancelStep[] = [{ move: "cancelled", until: free, back: paid, kept: 0 }];
  if (part !== null) out.push({ move: "cancelled_part", until: part, ...split(paid, partKeep, digits) });
  out.push({ move: "cancelled_late", until: null, ...split(paid, lateKeep, digits) });
  return out;
}
/** Which of them is open now; null once the tour has begun, or when it is not a booking to cancel. */
export function stepNow(b: Pick<Booking, "row">, now: number, digits: number): CancelStep | null {
  const starts = at(b, "starts_at");
  if (stateOf(b) !== "booked" || (starts !== null && now >= starts)) return null;
  return stepsOf(b, digits).find((s) => s.until === null || now < s.until) ?? null;
}
/** `why` is the guest's to say or to leave. */
export const cancel = (port: PublicPort, b: Pick<Booking, "id" | "doors">, step: Step, why = ""): Promise<Row> =>
  port.change(b.doors.booking, b.id, { state: step, cancelled_by: "guest", ...(why.trim() === "" ? {} : { leave_reason: why.trim() }) });
/** What the company may keep as plain words: no address of a page, and hardly a number. */
export const plainWhy = (why: string): boolean => plainEnough(why, 20) && why.length <= 300;
/**
 * Places held and not wanted any more: they are free again at once, and within a minute whoever typed their name is nobody.
 * While a payment is on its way nothing is given back: false, and the quarter of an hour decides.
 */
export async function giveBack(port: PublicPort, b: Pick<Booking, "id" | "doors">): Promise<boolean> {
  try {
    await port.change(b.doors.booking, b.id, { given_back: true, departure_id: null });
    return true;
  } catch (error) {
    if (isRefusal(error)) return false;
    throw error;
  }
}
/** That somebody read what the law asks to be read, on an offer the office made: kept with its moment, before it is paid. */
export const acknowledge = (port: PublicPort, b: Pick<Booking, "id" | "doors" | "row">): Promise<unknown> => (yes(b.row["acknowledged"]) ? Promise.resolve(null) : port.change(b.doors.booking, b.id, { acknowledged: true }));
/** Another name, or another phone, which goes in whole and comes back as its last digits. A phone that is not typed stays. */
export async function changeSelf(port: PublicPort, b: Pick<Booking, "id" | "doors">, { name, phone }: { name: string; phone: string }): Promise<void> {
  const [said, number] = [name.trim(), phone.trim()];
  await port.change(b.doors.booking, b.id, { buyer_name: said, ...(number === "" ? {} : { phone: number, ...shownOf({ phone: number }) }) });
}

export interface Before { starts: string | null; point: string | null; words: string }
/**
 * What the tour was before the office changed it, for a guest who was on it by then and may leave free of charge. Whoever
 * booked it as it is now is told nothing: their places are held since after the change.
 */
export function changedFrom(b: Pick<Booking, "row">, now: number): Before | null {
  const [until, changed, held] = [at(b, "free_again_until"), at(b, "changed_at"), at(b, "held_until")];
  if (until === null || until <= now || (changed !== null && held !== null && held > changed + 15 * 60_000)) return null;
  const starts = str(b.row["was_starts_at"]);
  const point = idOf(b.row["was_point_id"]);
  return { starts: starts === str(b.row["starts_at"]) ? null : starts, point: point === idOf(b.row["meeting_point_id"]) ? null : point, words: str(b.row["change_text"]) ?? "" };
}

// ── another day: three saves, and each may be the last one that went through ──
export type Moved = "taken" | "full";
/** From a booking that stands: its old day stays its own until the last step. */
export const startMove = (port: PublicPort, b: Pick<Booking, "id" | "doors" | "row">): Promise<unknown> => (stateOf(b) === "moving" ? Promise.resolve(null) : port.change(b.doors.booking, b.id, { state: "moving" }));
/** Holds the places on a day. When it has just filled up, everything stays as it was. */
export async function takeDay(port: PublicPort, b: Pick<Booking, "id" | "doors">, departure: string): Promise<Moved> {
  try {
    await port.change(b.doors.booking, b.id, { departure_id: departure });
    return "taken";
  } catch (error) {
    if (isSoldOut(error) || (isRefusal(error) && error.status === 409)) return "full";
    throw error;
  }
}
/**
 * The whole move for one press. A day that has just filled up leaves the booking on its old one, which it never gave up:
 * then it only has to be set back to booked.
 */
export async function moveTo(port: PublicPort, b: Pick<Booking, "id" | "doors" | "row">, departure: string): Promise<Moved> {
  await startMove(port, b);
  const how = await takeDay(port, b, departure);
  await finishMove(port, b);
  return how;
}
export const finishMove = (port: PublicPort, b: Pick<Booking, "id" | "doors">): Promise<Row> => port.change(b.doors.booking, b.id, { state: "booked" });

// ── paying ──
/** Where to pay; "" when it is paid by this alone. A booking with nothing left to pay is booked by saying so. */
export async function payFor(port: PublicPort, b: Pick<Booking, "id" | "doors">, due: number): Promise<string> {
  if (due > 0) return port.pay(b.doors.booking, b.id);
  await port.change(b.doors.booking, b.id, { state: "booked" });
  return "";
}
export type Standing = "booked" | "checking" | "confirming" | "unpaid" | "over" | "gone";
/**
 * How a held booking stands after somebody was at the payment page. A payment that is on its way is waited for even when
 * the fifteen minutes are over: Adminium frees no places under it.
 */
export async function standingOf(port: PublicPort, b: Pick<Booking, "id" | "doors" | "row">): Promise<Standing> {
  const state = stateOf(b);
  if (["booked", "moving", "resold"].includes(state)) return "booked";
  if (!["held", "offered", "awaiting_transfer"].includes(state)) return state === "lapsed" ? "over" : "gone";
  const said = await port.payment(b.doors.booking, b.id);
  if (said === "confirming" || said === "paid") return "confirming";
  if (said === "open") return "checking";
  const until = at(b, "held_until");
  return state === "held" && until !== null && port.now() >= until ? "over" : "unpaid";
}
export const departureOfRow = (row: Row): string | null => idOf(row["departure_id"]);
export const calledOff = (row: Row): boolean => row["departure_state"] === "called_off";
export const wantsNames = (row: Row): boolean => yes(row["wants_names"]);
