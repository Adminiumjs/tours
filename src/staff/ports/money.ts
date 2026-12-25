/**
 * The desk and the money: a booking sold at the desk, a private tour offered, what came in and what is still owed, and the
 * monthly statement of a reseller. The company takes the money; this app writes down what its own service, its till and its
 * bank account say.
 */
import { shownOf } from "../../data/hints.ts";
import { groupBy, idOf, num, str, yes, type Row } from "../../data/rows.ts";
import { addDays, dayIn, instantIn } from "../../i18n/format.ts";
import { newKey, refusalOf, type Condition, type StaffPort } from "../port.ts";
import { callOff } from "./calloff.ts";
import { addHelper, removeHelper, RUNNING, saveDeparture, toursBetween } from "./office.ts";

const eq = (column: string, value: unknown): Condition => ({ column, op: "eq", value });
const among = (column: string, value: readonly unknown[]): Condition => ({ column, op: "in", value });
const idsOf = (rows: readonly Row[], column = "id"): string[] => [...new Set(rows.flatMap((r) => idOf(r[column]) ?? []))];
const at = (v: unknown): number => Date.parse(String(v));
const iso = (moment: number): string => new Date(moment).toISOString();
/** Said as Adminium says it when somebody else was quicker, so a screen has one answer to both. */
const quicker = (): Error => Object.assign(new Error("The row changed while you were changing it; look again."), { status: 409, code: "ROW_CHANGED", details: null });

// ── amounts ──
/** How many decimals a currency has: two for the euro, none for the yen. */
export function digitsOf(currency: string): number {
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    return 2;
  }
}
/** An amount as a column of money takes it, in the company's own currency. */
export const exact = (port: StaffPort, amount: number): string => amount.toFixed(digitsOf(port.currency()));
const rounded = (port: StaffPort, amount: number): number => Number(exact(port, amount));

export interface DeskParty {
  tour: Row;
  name: string;
  email?: string | null;
  phone?: string | null;
  language: string;
  /** How many at each price. */
  prices: readonly { price: Row; qty: number }[];
  note?: string | null;
  /** `site`: a booking site, which is a reseller by another name. */
  reseller?: { code: string; ref?: string | null; site?: boolean };
}
/**
 * The guest on file under an address, put there when nobody is; one with a phone alone gets a row of their own.
 * Messages to a whole tour, "my data" and "forget me" all go by the file, so no booking is made without it.
 */
export async function guestOnFile(port: StaffPort, b: Row): Promise<Row> {
  const email = str(b["email"])?.trim().toLowerCase() ?? null;
  const find = async (): Promise<Row | undefined> => (email === null ? undefined : (await port.rows("customers", { where: [{ column: "email", op: "eq", value: email }], limit: 1 }))[0]);
  return (await find()) ?? (await port.save("customers", { email, name: b["buyer_name"], phone: str(b["phone"]), language: b["language"] }).catch(async (error: unknown) => {
    // Somebody else put them there a moment ago.
    const there = await find();
    if (there === undefined) throw error;
    return there;
  }));
}
const seatsOf = (prices: DeskParty["prices"]): number => prices.reduce((sum, { price, qty }) => sum + qty * (num(price["seats"]) ?? 1), 0);
async function saveParty(port: StaffPort, { tour, name, email = null, phone = null, language, prices, note = null, reseller }: DeskParty, more: Row = {}): Promise<Row> {
  const guest = str(email) === null && str(phone) === null ? null : await guestOnFile(port, { email, phone, buyer_name: str(name), language });
  return port.save(
    "bookings",
    {
      customer_id: guest?.["id"] ?? null,
      program_id: tour["program_id"], departure_id: tour["id"], buyer_name: str(name), email, phone, ...shownOf({ email, phone }), language, note, acknowledged: true, way: reseller === undefined ? "desk" : reseller.site === true ? "site" : "reseller",
      seats: seatsOf(prices),
      ...(reseller === undefined ? {} : { reseller_code: reseller.code, reseller_ref: reseller.ref ?? null }),
      ...more,
    },
    { children: { booking_lines: prices.filter((p) => p.qty > 0).map(({ price, qty }) => ({ price_id: price["id"], qty })) } },
  );
}
/** The places are held for as long as the settings say; what it costs is Adminium's to work out. */
export const holdAtDesk = (port: StaffPort, party: DeskParty): Promise<Row> => saveParty(port, party);
/** What the company's own till took; the app keeps the receipt's number and prints none. */
export const takeAtTill = (port: StaffPort, booking: Row, receipt: string, clientKey: string, amount = num(booking["due"]) ?? 0): Promise<Row> =>
  port.save("payments", { booking_id: booking["id"], amount: exact(port, amount), method: "till", till_receipt: receipt }, { clientKey });
/** The booking stands: refused while anything is still to be paid. */
export const confirm = (port: StaffPort, booking: string): Promise<Row> => port.update("bookings", booking, { state: "booked" });
/** Money sent back by transfer; what came online goes back the way it came. */
export const noteRefund = (port: StaffPort, payment: string, amount: string, reason: string): Promise<Row> => port.save("refunds", { payment_id: payment, amount, method: "bank", reason });

// ── the desk ──
export interface DeskDays {
  tours: Row[];
  /** The places kept back on them: a booking of their own each. */
  kept: Row[];
}
/** What can be sold on some days: the tours for everybody, those of today that are over too. */
export async function readDesk(port: StaffPort, from: string, days = 8): Promise<DeskDays> {
  const tours = (await toursBetween(port, from, addDays(from, days - 1))).filter((t) => num(t["private"]) !== 1 && [...RUNNING, "done"].includes(String(t["state"])));
  return { tours, kept: tours.length === 0 ? [] : await port.rows("bookings", { where: [among("departure_id", idsOf(tours)), eq("state", "kept")] }) };
}
export const pricesOf = (port: StaffPort, programs: readonly string[]): Promise<Row[]> => port.rows("program_prices", { where: [among("program_id", programs), eq("active", true)], order: "position.asc" });
export interface Room {
  /** For everybody, and beside them those kept back for booking sites. */
  free: number;
  kept: number;
}
export function roomOf(tour: Row, kept: readonly Row[]): Room {
  const back = kept.filter((k) => idOf(k["departure_id"]) === String(tour["id"])).reduce((sum, k) => sum + (num(k["seats"]) ?? 0), 0);
  return { free: Math.max(0, (num(tour["places"]) ?? 0) - (num(tour["booked"]) ?? 0) - back), kept: back };
}
/** Until when a link to pay stays open: some hours, and never past the end of booking. Null when booking is over. */
export function linkUntil(port: StaffPort, tour: Row, hours: number): { until: string; closes: boolean } | null {
  const [open, close] = [port.now() + hours * 3_600_000, at(tour["sales_close_at"] ?? tour["starts_at"])];
  if (close <= port.now() + 60_000) return null;
  return close < open ? { until: iso(close), closes: true } : { until: iso(open), closes: false };
}

/** One sale from the first press to the last: what of it is saved already, so a second try goes on where the first one broke. */
export interface Sale {
  key: string;
  began: number | null;
  booking: Row | null;
  paid: boolean;
  /** What is being sold; another party is another sale. */
  what: string;
}
export const newSale = (): Sale => ({ key: newKey(), began: null, booking: null, paid: false, what: "" });
const MADE = ["held", "offered", "booked", "resold"];
async function saleOf(port: StaffPort, party: DeskParty, sale: Sale, more: Row = {}): Promise<Row> {
  const what = JSON.stringify([party.tour["id"], party.name, party.email, party.phone, party.reseller, party.prices.map((p) => [p.price["id"], p.qty])]);
  if (sale.what !== what && !sale.paid) {
    // Something was changed after the first try: the places held for it are free again.
    if (sale.booking?.["state"] === "held") await port.update("bookings", String(sale.booking["id"]), { given_back: true }).catch(() => undefined);
    Object.assign(sale, { ...newSale(), what });
  }
  const there = async (): Promise<Row | undefined> => {
    if (sale.booking !== null) return (await port.row("bookings", String(sale.booking["id"]))) ?? undefined;
    if (sale.began === null) return undefined;
    // The last try had no answer: it may have been saved all the same.
    const since: Condition[] = [eq("departure_id", party.tour["id"]), eq("seats", seatsOf(party.prices)), { column: "created_at", op: "gte", value: iso(sale.began - 2_000) }];
    return (await port.rows("bookings", { where: since, order: "id.desc" })).find((b) => (str(b["buyer_name"]) ?? "") === (str(party.name) ?? "") && [null, port.me().name].includes(str(b["made_by"])));
  };
  const before = await there();
  if (before !== undefined && MADE.includes(String(before["state"]))) return (sale.booking = before);
  sale.began = port.now();
  try {
    return (sale.booking = await saveParty(port, party, more));
  } catch (error) {
    if (refusalOf(error) !== null) sale.began = null;
    throw error;
  }
}
/** The link to pay goes out by itself with the offer: a mail, or a text where the guest has a phone alone. */
export const sendPayLink = (port: StaffPort, party: DeskParty, until: string, sale: Sale): Promise<Row> => saleOf(port, party, sale, { state: "offered", offer_until: until });
/** Held, paid by the company's till, booked. */
export async function sellAtTill(port: StaffPort, party: DeskParty, receipt: string, sale: Sale): Promise<Row> {
  const booking = await saleOf(port, party, sale);
  if (booking["state"] === "booked") return booking;
  const id = String(booking["id"]);
  if (!sale.paid && (num(booking["due"]) ?? 0) > 0) await takeAtTill(port, booking, receipt, sale.key);
  sale.paid = true;
  return confirm(port, id);
}
/** A reseller has the money: nothing to pay here, and the guest comes. */
export async function sellForReseller(port: StaffPort, party: DeskParty, sale: Sale): Promise<Row> {
  const booking = await saleOf(port, party, sale);
  return booking["state"] === "resold" ? booking : port.update("bookings", String(booking["id"]), { state: "resold" });
}
/** Fewer places kept back, once some of them are sold. The last of them lets the rest go. */
export const lowerKept = (port: StaffPort, kept: Row, to: number): Promise<Row> =>
  port.update("bookings", String(kept["id"]), to <= 0 ? { state: "let_go" } : { seats: to }, undefined, { seats: kept["seats"] });
/** The payment a receipt's number was used for, and by whom. */
export async function receiptUsed(port: StaffPort, receipt: string): Promise<{ payment: Row; name: string | null } | null> {
  const [payment] = await port.rows("payments", { where: [eq("till_receipt", receipt), eq("voided", false)], limit: 1 });
  if (payment === undefined) return null;
  const booking = idOf(payment["booking_id"]);
  return { payment, name: booking === null ? null : str((await port.row("bookings", booking))?.["buyer_name"]) };
}
/** Who that could be: by the address, the phone, or the start of a name. */
export async function knownGuests(port: StaffPort, name: string, contact: string): Promise<Row[]> {
  const like = (x: string) => `%${x.replace(/[%_\\]/g, "")}%`;
  const [who, how, digits] = [name.trim(), contact.trim().toLowerCase(), contact.replace(/\D/g, "")];
  const asked = await Promise.all([
    how.includes("@") ? port.rows("customers", { where: [eq("email", how)], limit: 1 }) : digits.length < 5 ? [] : port.rows("customers", { where: [{ column: "phone", op: "ilike", value: `%${[...digits].join("%")}%` }], limit: 3 }),
    who.length < 3 ? [] : port.rows("customers", { where: [{ column: "name", op: "ilike", value: like(who) }], order: "id.desc", limit: 3 }),
  ]);
  return [...new Map(asked.flat().map((g) => [String(g["id"]), g])).values()].slice(0, 3);
}
/** The links to pay this desk has sent today: who has paid by now, and whose time is over. */
export const linksOfToday = (port: StaffPort): Promise<Row[]> =>
  port.rows("bookings", { where: [among("way", ["desk", "reseller"]), { column: "offer_until", op: "not_null" }, { column: "created_at", op: "gte", value: instantIn(dayIn(iso(port.now()), port.zone()), "00:00", port.zone()) }], order: "id.desc", limit: 8 });

// ── a private tour ──
const LIVE = ["held", "offered", "awaiting_transfer", "booked", "moving"];
export interface RequestPage {
  request: Row;
  program: Row | null;
  prices: Row[];
  parts: Row[];
  slots: Row[];
  /** The tour made for it, and its further guides. */
  tour: Row | null;
  helpers: Row[];
  /** The last offer, whatever became of it. */
  offer: Row | null;
}
export const readRequests = async (port: StaffPort): Promise<Row[]> => {
  const all = await port.rows("requests", { order: "id.desc", limit: 200 });
  const rank = (r: Row) => (r["state"] === "new" ? 0 : r["state"] === "offered" ? 1 : 2);
  // What waits for an answer first, the one that has waited longest on top; then what waits for them; then the rest, the last one first.
  return [...all].sort((a, b) => rank(a) - rank(b) || (a["state"] === "new" ? at(a["created_at"]) - at(b["created_at"]) : at(b["created_at"]) - at(a["created_at"])));
};
export async function readRequest(port: StaffPort, id: string): Promise<RequestPage | null> {
  const request = await port.row("requests", id);
  if (request === null) return null;
  const program = String(request["program_id"]);
  const under = [eq("program_id", program)];
  const may = (table: string) => port.me().can(table, "read");
  const [programs, prices, parts, slots, tours, offers] = await Promise.all([
    port.row("programs", program), pricesOf(port, [program]), may("program_parts") ? port.rows("program_parts", { where: under, order: "position.asc" }) : [], may("departure_slots") ? port.rows("departure_slots", { where: under }) : [],
    port.rows("departures", { where: [eq("request_id", id)], order: "id.desc" }), port.rows("bookings", { where: [eq("request_id", id)], order: "id.desc" }),
  ]);
  const offer = offers.find((b) => LIVE.includes(String(b["state"]))) ?? offers[0] ?? null;
  const tour = tours.find((t) => offer !== null && t["id"] === idOf(offer["departure_id"])) ?? tours.find((t) => RUNNING.includes(String(t["state"]))) ?? null;
  return { request, program: programs, prices, parts, slots, tour, helpers: tour === null || !may("departure_guides") ? [] : await port.rows("departure_guides", { where: [eq("departure_id", tour["id"])] }), offer };
}
/** Written down for somebody who called. */
export async function writeRequest(port: StaffPort, values: Row): Promise<Row> {
  const guest = await guestOnFile(port, values);
  return port.save("requests", { ...values, customer_id: guest["id"] });
}
export interface Group { starts: string; people: number; guide: Row | null }
export interface OfferDraft {
  page: RequestPage;
  day: string;
  /** One group, or two that start one after the other: one tour, one price and one link either way. */
  groups: readonly Group[];
  vehicle: string | null;
  language: string;
  price: number;
  /** What the line of the booking says: "Group of 28". */
  label: string;
  /** For the guides, where there are two groups. */
  note: string | null;
  until: string;
  /** They may pay by transfer, and until when. */
  payBy: string | null;
}
const minutes = (starts: string): number => Number(starts.slice(0, 2)) * 60 + Number(starts.slice(3, 5));
/** From the first group's start to the end of the last one's. */
export const lengthOf = (groups: readonly Group[], program: Row): number => Math.max(...groups.map((g) => minutes(g.starts))) - Math.min(...groups.map((g) => minutes(g.starts))) + (num(program["minutes"]) ?? 60);
/**
 * The request is taken first, so that two people never answer it both; then the tour in the plan, its guides, and the offer
 * itself, which sends its mail. A step that breaks is taken up by the next try: a tour made for this request is used again.
 */
export async function sendOffer(port: StaffPort, { page, day, groups, vehicle, language, price, label, note, until, payBy }: OfferDraft): Promise<Row> {
  const { request } = page;
  const [id, program] = [String(request["id"]), page.program!];
  const now = await readRequest(port, id);
  if (now === null || String(now.request["state"]) !== String(request["state"])) throw quicker();
  if (now.offer !== null && LIVE.includes(String(now.offer["state"]))) throw quicker();
  if (request["state"] !== "offered") await port.update("requests", id, { state: "offered" }, undefined, { state: request["state"] });
  const people = groups.reduce((sum, g) => sum + g.people, 0);
  const [first, ...others] = [...groups].sort((a, b) => a.starts.localeCompare(b.starts)) as [Group, ...Group[]];
  const places = Math.max(people, num(program["places"]) ?? 0);
  const long = lengthOf(groups, program);
  const guide = idOf(first.guide?.["id"]);
  const there = now.tour !== null && RUNNING.includes(String(now.tour["state"])) && (num(now.tour["booked"]) ?? 0) === 0 ? now.tour : null;
  let tour: Row;
  if (there === null) tour = await saveDeparture(port, { program, day, starts: first.starts, language, minutes: long, places, guide, vehicle, request: id });
  else {
    const from = instantIn(day, first.starts, port.zone());
    tour = await port.update("departures", String(there["id"]), { starts_at: from, ends_at: iso(at(from) + long * 60_000), language, places, guide_id: guide, vehicle_id: vehicle });
  }
  const tourId = String(tour["id"]);
  const helpers = there === null ? [] : now.helpers;
  const wanted = others.flatMap((g) => (g.guide === null || idOf(g.guide["id"]) === guide ? [] : [g.guide]));
  for (const h of helpers) if (!wanted.some((g) => g["id"] === idOf(h["guide_id"]))) await removeHelper(port, String(h["id"]));
  for (const g of wanted) if (!helpers.some((h) => idOf(h["guide_id"]) === g["id"])) await addHelper(port, tourId, g);
  if (note !== null && (await port.rows("departure_notes", { where: [eq("departure_id", tourId), eq("text", note)], limit: 1 })).length === 0) await port.save("departure_notes", { departure_id: tourId, text: note });
  const guest = idOf(request["customer_id"]) ?? String((await guestOnFile(port, request))["id"]);
  const contact = { email: request["email"], phone: request["phone"] };
  return port.save(
    "bookings",
    {
      customer_id: guest, request_id: id, program_id: program["id"], departure_id: tourId, way: "request", state: "offered", buyer_name: request["buyer_name"], ...contact, ...shownOf(contact), language: request["language"] ?? language, seats: people,
      offer_until: until, transfer_ok: payBy !== null, pay_by: payBy,
    },
    { children: { booking_lines: [{ label, price: exact(port, price), qty: 1, seats_each: people, is_adult: people }] } },
  );
}
/** The tour of an offer that came to nothing leaves the plan: guide and boat are free again. */
export async function freeTour(port: StaffPort, tour: Row | null): Promise<void> {
  if (tour === null || !RUNNING.includes(String(tour["state"]))) return;
  await callOff(port, String(tour["id"]), "other", null);
}
export async function takeBackOffer(port: StaffPort, { offer }: RequestPage): Promise<void> {
  await port.update("bookings", String(offer!["id"]), { state: "lapsed" }, undefined, { state: offer!["state"] });
  await freeTour(port, await port.row("departures", String(offer!["departure_id"])));
}
/** Until when they may pay: of an offer, or of the transfer they have announced. */
export const moreTime = (port: StaffPort, offer: Row, until: string): Promise<Row> =>
  port.update("bookings", String(offer["id"]), offer["state"] === "awaiting_transfer" ? { pay_by: until } : { offer_until: until }, undefined, { state: offer["state"] });
export const declineRequest = (port: StaffPort, request: Row, words: string): Promise<Row> => port.update("requests", String(request["id"]), { state: "declined", answer_text: words }, undefined, { state: request["state"] });

export interface TourCost {
  /** One line for each part and each guide, as far as this person may see them. */
  lines: { kind: "part" | "guide"; name: string; amount: number; people: boolean }[];
  total: number;
}
/** What a tour for so many costs, by the parts of its program and what its guides get. */
export function costOf(parts: readonly Row[], groups: readonly Group[], program: Row): TourCost {
  const people = groups.reduce((sum, g) => sum + g.people, 0);
  const hours = (num(program["minutes"]) ?? 60) / 60;
  const times = (p: Row) => (p["cost_basis"] === "person" ? people : p["cost_basis"] === "group" ? Math.ceil(people / Math.max(1, num(p["group_of"]) ?? 1)) : 1);
  const lines: TourCost["lines"] = [
    ...groups.flatMap(({ guide, people: led }) => (guide === null || guide["pay_tour"] === undefined ? [] : [{ kind: "guide" as const, name: str(guide["name"]) ?? "", amount: (num(guide["pay_tour"]) ?? 0) + (num(guide["pay_hour"]) ?? 0) * hours + (num(guide["pay_guest"]) ?? 0) * led, people: false }])),
    ...parts.filter((p) => num(p["cost"]) !== null).map((p) => ({ kind: "part" as const, name: str(p["title"]) ?? "", amount: num(p["cost"])! * times(p), people: p["cost_basis"] === "person" })),
  ].filter((l) => l.amount > 0);
  return { lines, total: lines.reduce((sum, l) => sum + l.amount, 0) };
}

// ── what came in, what goes back ──
/** One transfer, as the account shows it. */
export const noteTransfer = (port: StaffPort, booking: string, amount: number, clientKey: string): Promise<Row> => port.save("payments", { booking_id: booking, amount: exact(port, amount), method: "bank" }, { clientKey });
/** The money is here: written down, and the booking stands when nothing is open. Paid in part, it goes on waiting for the rest. */
export async function moneyIsHere(port: StaffPort, booking: Row, amount: number, clientKey: string): Promise<Row> {
  const id = String(booking["id"]);
  await noteTransfer(port, id, amount, clientKey);
  const now = (await port.row("bookings", id))!;
  return PAYING.includes(String(now["state"])) && (num(now["due"]) ?? 0) <= 0 && port.me().can("bookings", "update") ? confirm(port, id) : now;
}
export const PAYING = ["held", "offered", "awaiting_transfer"];
export const voidPayment = (port: StaffPort, payment: string, reason: string): Promise<Row> => port.update("payments", payment, { voided: true, void_reason: reason }, undefined, { voided: false });

/** Sent, or on its way; one that could not be sent counts for nothing. */
const went = (r: Row): boolean => r["refund_state"] !== "not-sent";
const sumOf = (rows: readonly Row[]): number => rows.reduce((sum, r) => sum + (num(r["amount"]) ?? 0), 0);
/** While a guest still pays or still chooses, nothing is owed to them. */
const OPEN = ["to_choose", "voucher_wanted", "voucher", ...PAYING];
/**
 * What the company still has to give back. Counted from the refunds themselves: one that failed later has given nobody
 * anything, whatever the booking adds up.
 */
export function owedOf(booking: Row, refunds: readonly Row[], digits = 2): number {
  if (OPEN.includes(String(booking["state"]))) return 0;
  const cents = Math.round(((num(booking["paid"]) ?? 0) - sumOf(refunds.filter(went)) - (num(booking["kept_total"]) ?? 0)) * 100);
  // Half of ¥4,901: nobody can send half a yen, so the guest gets the whole one.
  const least = 10 ** (2 - Math.min(2, digits));
  return Math.max(0, Math.ceil(cents / least) * least) / 100;
}
export interface Owed {
  booking: Row;
  refunds: Row[];
  payments: Row[];
  owed: number;
}
/** Everybody who is still owed money, whoever waits longest first; and what is on its way to them. */
export async function readOwed(port: StaffPort): Promise<{ owed: Owed[]; onWay: Row[] }> {
  const [open, failed, onWay] = await Promise.all([
    port.rows("bookings", { where: [{ column: "give_back", op: "gt", value: 0 }], order: "id.asc" }),
    port.rows("refunds", { where: [eq("refund_state", "not-sent")] }),
    port.rows("refunds", { where: [among("refund_state", ["asked", "pending"])], order: "id.desc" }),
  ]);
  const more = idsOf(failed, "booking_id").filter((id) => !open.some((b) => b["id"] === id));
  const bookings = [...open, ...(more.length === 0 ? [] : await port.rows("bookings", { where: [among("id", more)] }))];
  if (bookings.length === 0) return { owed: [], onWay };
  const of = [among("booking_id", idsOf(bookings))];
  const [refunds, payments] = await Promise.all([port.rows("refunds", { where: of }), port.rows("payments", { where: of })]);
  const [back, came] = [groupBy(refunds, "booking_id"), groupBy(payments, "booking_id")];
  const list = bookings.map((booking) => { const id = String(booking["id"]); return { booking, refunds: back.get(id) ?? [], payments: came.get(id) ?? [], owed: owedOf(booking, back.get(id) ?? [], digitsOf(port.currency())) }; });
  const since = (o: Owed) => at(o.booking["cancelled_at"] ?? o.booking["called_off_at"] ?? o.payments.at(-1)?.["paid_at"] ?? o.booking["created_at"]);
  return { owed: list.filter((o) => o.owed > 0).sort((a, b) => since(a) - since(b)), onWay };
}
/** Offers whose guests said they would transfer the money, the first deadline on top. */
export const awaited = (port: StaffPort): Promise<Row[]> => port.rows("bookings", { where: [eq("state", "awaiting_transfer")], order: "pay_by.asc" });
export const paymentsOf = (port: StaffPort, from: string, to: string): Promise<Row[]> =>
  port.rows("payments", { where: [{ column: "paid_at", op: "gte", value: instantIn(from, "00:00", port.zone()) }, { column: "paid_at", op: "lt", value: instantIn(addDays(to, 1), "00:00", port.zone()) }], order: "paid_at.desc" });
/** By a booking's number or a receipt's, whenever that was. */
export async function findPayments(port: StaffPort, word: string): Promise<Row[]> {
  const like = `%${word.trim().replace(/[%_\\]/g, "")}%`;
  const found = await Promise.all(["booking_ref", "till_receipt"].map((column) => port.rows("payments", { where: [{ column, op: "ilike", value: like }], order: "paid_at.desc", limit: 50 })));
  return [...new Map(found.flat().map((p) => [String(p["id"]), p])).values()].sort((a, b) => at(b["paid_at"]) - at(a["paid_at"]));
}

/** What of a payment has not gone back yet. */
export const leftOf = (payment: Row, refunds: readonly Row[]): number =>
  yes(payment["voided"]) ? 0 : Math.max(0, Math.round(((num(payment["amount"]) ?? 0) - sumOf(refunds.filter((r) => went(r) && idOf(r["payment_id"]) === String(payment["id"])))) * 100) / 100);
/** What came online goes back first, the way it came; a voucher last, as nobody paid money with it here. */
const first = (p: Row): number => (p["method"] === "online" ? 0 : p["method"] === "voucher" ? 2 : 1);
/** The payments an amount comes from, of each kind the last one first. */
export function splitBack(amount: number, payments: readonly Row[], refunds: readonly Row[]): { payment: Row; amount: number }[] {
  let open = Math.round(amount * 100);
  return [...payments].sort((a, b) => first(a) - first(b) || Number(b["id"]) - Number(a["id"])).flatMap((payment) => {
    const take = Math.min(open, Math.round(leftOf(payment, refunds) * 100));
    open -= take;
    return take > 0 ? [{ payment, amount: take / 100 }] : [];
  });
}
/**
 * Money given back. `online` goes back on the service it was paid with, by Adminium; everything else somebody sends by
 * transfer and writes down here. `seen` are the refunds the screen showed: another one since then means somebody else was
 * quicker, or that the last try did arrive (`mine`).
 */
export async function giveBack(port: StaffPort, booking: string, amount: number, online: boolean, reason: string, seen: readonly Row[], mine: Set<string>): Promise<void> {
  const [payments, refunds] = await Promise.all([port.rows("payments", { where: [eq("booking_id", booking)] }), port.rows("refunds", { where: [eq("booking_id", booking)] })]);
  const since = refunds.filter((r) => !seen.some((s) => s["id"] === r["id"]));
  const steps = splitBack(amount, payments, seen);
  const key = (payment: unknown, sum: unknown) => `${String(payment)}/${String(num(sum))}`;
  const known = since.filter((r) => mine.has(key(idOf(r["payment_id"]), r["amount"])) && [null, port.me().name].includes(str(r["made_by"])));
  if (known.length < since.length) throw quicker();
  for (const { payment, amount: part } of steps) {
    const step = key(payment["id"], part);
    if (known.some((r) => key(idOf(r["payment_id"]), r["amount"]) === step)) continue;
    mine.add(step);
    const method = online && payment["method"] === "online" ? "online" : "bank";
    try {
      await port.save("refunds", { payment_id: payment["id"], amount: exact(port, part), method, reason });
    } catch (error) {
      if (refusalOf(error) !== null) mine.delete(step);
      throw error;
    }
  }
}

// ── resellers and their statements ──
export const readResellers = (port: StaffPort): Promise<Row[]> => port.rows("resellers", { order: "name.asc" });
export const saveReseller = (port: StaffPort, id: string | null, values: Row): Promise<Row> => (id === null ? port.save("resellers", values) : port.update("resellers", id, values));

export interface StatementLine {
  booking: Row;
  amount: number;
  /** Something that was on an earlier statement and is another sum by now. */
  correction: boolean;
}
export interface Statement {
  reseller: Row;
  /** The first day of its month. */
  month: string;
  /** Its row, once it was sent or begun. */
  row: Row | null;
  lines: StatementLine[];
  total: number;
  /** It was sent: nothing on it is worked out any more. */
  sent: boolean;
  /** What has changed since then and comes on the next one. */
  since: number;
}
/** We take the money and owe them their share, or they take it and owe us the rest. */
export const weOwe = (s: { reseller: Row; row?: Row | null }): boolean => (s.row?.["collects"] ?? s.reseller["collects"]) !== "them";
const monthAfter = (month: string): string => `${addDays(`${month.slice(0, 7)}-28`, 5).slice(0, 7)}-01`;
/** It can go out once its last tour is over. */
export const monthOver = (port: StaffPort, month: string): boolean => dayIn(iso(port.now()), port.zone()) >= monthAfter(month);
/**
 * The statements of one month, as they were sent, or as they would be sent now: every booking of tours up to the end of that
 * month that is not settled yet. A booking on an earlier statement comes again only with the difference.
 */
export async function readStatements(port: StaffPort, month: string, only: string | null = null): Promise<Statement[]> {
  const [resellers, rows] = await Promise.all([port.rows("resellers", { ...(only === null ? {} : { where: [eq("id", only)] }), order: "name.asc" }), port.rows("reseller_statements", { where: [eq("month", month), ...(only === null ? [] : [eq("reseller_id", only)])] })]);
  if (resellers.length === 0) return [];
  const [open, own] = await Promise.all([
    port.rows("bookings", { where: [among("reseller_id", idsOf(resellers)), { column: "to_settle", op: "neq", value: 0 }, { column: "starts_at", op: "lt", value: instantIn(monthAfter(month), "00:00", port.zone()) }], order: "starts_at.asc" }),
    rows.length === 0 ? [] : port.rows("statement_lines", { where: [among("statement_id", idsOf(rows))], order: "id.asc" }),
  ]);
  const missing = idsOf(own, "booking_id").filter((id) => !open.some((b) => b["id"] === id));
  const bookings = new Map([...open, ...(missing.length === 0 ? [] : await port.rows("bookings", { where: [among("id", missing)] }))].map((b) => [String(b["id"]), b]));
  const earlier = bookings.size === 0 ? [] : await port.rows("statement_lines", { where: [among("booking_id", [...bookings.keys()])] });
  return resellers.map((reseller): Statement => {
    const row = rows.find((r) => idOf(r["reseller_id"]) === reseller["id"]) ?? null;
    const mine = row === null ? [] : own.filter((l) => idOf(l["statement_id"]) === row["id"]);
    const sent = row !== null && (row["state"] !== "draft" || str(row["sent_at"]) !== null);
    const lines: StatementLine[] = [];
    if (sent) for (const l of mine) lines.push({ booking: bookings.get(String(idOf(l["booking_id"]))) ?? {}, amount: num(l["amount"]) ?? 0, correction: l["kind"] === "correction" });
    else
      for (const b of bookings.values()) {
        if (idOf(b["reseller_id"]) !== reseller["id"]) continue;
        const begun = mine.find((l) => idOf(l["booking_id"]) === b["id"]);
        const amount = rounded(port, (num(b["to_settle"]) ?? 0) + (num(begun?.["amount"]) ?? 0));
        if (amount !== 0) lines.push({ booking: b, amount, correction: earlier.some((l) => idOf(l["booking_id"]) === b["id"] && l["id"] !== begun?.["id"]) });
      }
    lines.sort((a, b) => at(a.booking["starts_at"]) - at(b.booking["starts_at"]));
    const since = !sent ? 0 : lines.reduce((sum, l) => sum + rounded(port, num(l.booking["to_settle"]) ?? 0), 0);
    return { reseller, month, row, lines, total: rounded(port, lines.reduce((sum, l) => sum + l.amount, 0)), sent, since: rounded(port, since) };
  });
}
/**
 * The statement goes out: its lines are written to match what the screen showed, and then, in one save, the sum and "sent".
 * Adminium refuses that save unless the sum is the sum of the lines, so nobody gets a paper whose rows do not add up.
 */
export async function sendStatement(port: StaffPort, shown: Statement, invoice: string | null = null): Promise<Row> {
  const [now] = await readStatements(port, shown.month, String(shown.reseller["id"]));
  if (now === undefined || now.sent !== shown.sent || now.total !== shown.total || now.lines.length !== shown.lines.length) throw quicker();
  let row = now.row;
  const said = invoice === null ? {} : { invoice_no: invoice };
  if (!now.sent) {
    const kindOf = (l: StatementLine) => (l.correction ? "correction" : "sale");
    if (row === null) row = await port.save("reseller_statements", { reseller_id: now.reseller["id"], month: now.month }, now.lines.length === 0 ? {} : { children: { statement_lines: now.lines.map((l) => ({ booking_id: l.booking["id"], kind: kindOf(l), amount: exact(port, l.amount) })) } });
    else {
      // Begun and not sent: its lines are put in step first.
      const there = await port.rows("statement_lines", { where: [eq("statement_id", row["id"])] });
      for (const l of there) if (!now.lines.some((x) => x.booking["id"] === idOf(l["booking_id"]))) await port.remove("statement_lines", String(l["id"]));
      for (const l of now.lines) {
        const line = there.find((x) => idOf(x["booking_id"]) === l.booking["id"]);
        if (line === undefined) await port.save("statement_lines", { statement_id: row["id"], booking_id: l.booking["id"], kind: kindOf(l), amount: exact(port, l.amount) });
        else if (num(line["amount"]) !== l.amount) await port.update("statement_lines", String(line["id"]), { amount: exact(port, l.amount) });
      }
    }
  } else if (row!["state"] !== "draft") row = await port.update("reseller_statements", String(row!["id"]), { state: "draft" }, undefined, { state: row!["state"] });
  return port.update("reseller_statements", String(row!["id"]), { state: "sent", ...(now.sent ? {} : { total_sent: exact(port, now.total), ...said }) }, undefined, { state: "draft" });
}
/** They said yes to it; and later, the money went or came. */
export const agreeStatement = (port: StaffPort, statement: Row): Promise<Row> => port.update("reseller_statements", String(statement["id"]), { state: "agreed" }, undefined, { state: "sent" });
export const settleStatement = (port: StaffPort, statement: Row): Promise<Row> => port.update("reseller_statements", String(statement["id"]), { state: "settled" }, undefined, { state: "agreed" });
/**
 * What a line's share was taken from. Worked out from the line, as the booking may be worth something else by now; a cent of
 * a share is several cents of its sum, so the booking's own sums are taken where they fit.
 */
export function saleOfLine({ booking, amount }: StatementLine): number {
  const share = num(booking["share_percent"]) ?? 0;
  const factor = booking["collects"] === "them" ? 1 - share / 100 : share / 100;
  if (factor === 0) return 0;
  const sale = Math.abs(amount) / factor;
  const known = [num(booking["earned"]) ?? 0, num(booking["total"]) ?? 0].find((x) => Math.abs(x - sale) <= 0.0051 / factor);
  return Math.sign(amount) * (known ?? Math.round(sale * 100) / 100);
}

// ── a bill ──
/** Drawn by the add-on Invoices from the booking as it is; asked for again, it is the same paper while nothing has changed. */
export const drawInvoice = (port: StaffPort, booking: string, locale: string): Promise<{ id: string; contentUrl: string; printUrl?: string | null }> =>
  port.call("POST", "/api/v1/apps/tours/documents/render", { ref: "bookings", kind: "invoice", pk: { id: booking }, locale });
/**
 * Whether who collects the money may still change: not while a booking of theirs is open, as the sums of both ways would
 * then stand on one statement.
 */
export const mayChangeWay = async (port: StaffPort, reseller: string): Promise<boolean> => {
  const theirs = eq("reseller_id", reseller);
  const open = await Promise.all([port.rows("bookings", { where: [theirs, { column: "to_settle", op: "neq", value: 0 }], limit: 1 }), port.rows("bookings", { where: [theirs, among("state", ["held", "offered", "awaiting_transfer", "moving", "to_choose"])], limit: 1 })]);
  return open.every((rows) => rows.length === 0);
};
/** What a booking carries when somebody types none: the name, short and plain. */
export const codeFor = (name: string, taken: readonly string[]): string => {
  const plain = name.normalize("NFD").replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 12) || "RESELLER";
  for (let i = 1; ; i += 1) {
    const code = i === 1 ? plain : `${plain}${String(i)}`;
    if (!taken.includes(code)) return code;
  }
};
