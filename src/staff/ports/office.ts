/**
 * What the office does beyond single rows: a program with its prices and parts, a weekly departure, a tour on one day, and
 * the guide who leads it. Every screen of the office saves through here.
 */
import { shownOf } from "../../data/hints.ts";
import { addDays, dayIn, instantIn } from "../../i18n/format.ts";
import { groupBy, idOf, num, str, yes, type Row } from "../../data/rows.ts";
import { refusalOf, type ChildRows, type Condition, type RowsQuery, type StaffPort } from "../port.ts";
import { guestOnFile } from "./money.ts";

/** A program as its form holds it: the row, its words in each language, its prices, and what it is made of. */
export interface ProgramDraft {
  program: Row;
  texts?: readonly Row[];
  prices?: readonly Row[];
  parts?: readonly Row[];
}
/** All of a program or none of it. It stays a draft until `putOnSale`. */
export function saveProgram(port: StaffPort, { program, texts = [], prices = [], parts = [] }: ProgramDraft): Promise<Row> {
  const lists = { program_texts: texts, program_prices: prices, program_parts: parts.map((p, i) => ({ position: i, ...p })) };
  const children: ChildRows = Object.fromEntries(Object.entries(lists).filter(([, rows]) => rows.length > 0));
  return port.save("programs", program, Object.keys(children).length === 0 ? {} : { children });
}
/** What a program still lacks before guests may see it; the same as Adminium asks of the move. */
export type Lacking = "price" | "text" | "meeting-point" | "package";
export const lackingIn = (program: Row): Lacking[] => [
  ...((num(program["prices"]) ?? 0) < 1 ? (["price"] as const) : []),
  ...((num(program["texts"]) ?? 0) < 1 ? (["text"] as const) : []),
  ...(idOf(program["meeting_point_id"]) === null ? (["meeting-point"] as const) : []),
  ...((num(program["package_open"]) ?? 0) !== 0 ? (["package"] as const) : []),
];
export const putOnSale = (port: StaffPort, program: string): Promise<Row> => port.update("programs", program, { state: "on_sale" });

/** Every week on one day at one time; Adminium makes the dated tours, so many weeks ahead as the settings say. */
export const saveWeekly = (port: StaffPort, slot: { program_id: string; weekday: string; starts: string; from_on: string } & Row): Promise<Row> => port.save("departure_slots", slot);

export interface OnDay {
  program: Row;
  /** `2027-06-19` and `11:00`, on the company's wall. */
  day: string;
  starts: string;
  language: string;
  minutes?: number;
  places?: number;
  guide?: string | null;
  vehicle?: string | null;
  /** The request it is made for: a private tour, in no list. */
  request?: string;
}
/** One tour on one day, with its own copy of the program's parts. */
export async function saveDeparture(port: StaffPort, { program, day, starts, language, minutes, places, guide = null, vehicle = null, request }: OnDay): Promise<Row> {
  const from = instantIn(day, starts, port.zone());
  const to = new Date(Date.parse(from) + (minutes ?? num(program["minutes"]) ?? 60) * 60_000).toISOString();
  const made = await port.save("departures", {
    program_id: program["id"], starts_at: from, ends_at: to, language, places: places ?? num(program["places"]), guide_id: guide, vehicle_id: vehicle, ...(request === undefined ? {} : { request_id: request }),
  });
  await fillParts(port, String(made["id"]));
  return (await port.row("departures", String(made["id"]))) ?? made;
}
/** The columns a tour's part takes from the program's. */
const COPIED = ["day", "starts", "position", "kind", "title", "source", "supplier_id", "cost_basis", "group_of", "cost", "needs_confirming", "note"] as const;
/**
 * The program's parts on a tour that has none: those a supplier has to say yes to are to be asked. A tour made by hand gets
 * them when it is made; one made from a weekly departure when its page is first opened. Twice at once does it once.
 */
export async function fillParts(port: StaffPort, departure: string): Promise<Row[]> {
  const mine = [{ column: "departure_id", op: "eq" as const, value: departure }];
  const there = await port.rows("departure_parts", { where: mine, order: "position.asc" });
  const tour = there.length > 0 ? null : await port.row("departures", departure);
  if (tour === null || !port.me().can("departure_parts", "create")) return there;
  const parts = await port.rows("program_parts", { where: [{ column: "program_id", op: "eq", value: tour["program_id"] }], order: "position.asc" });
  // Asked again right before: two people open a new tour within a second more often than one thinks.
  if (parts.length > 0 && (await port.rows("departure_parts", { where: mine, limit: 1 })).length === 0) {
    const made: string[] = [];
    try {
      for (const part of parts) {
        const state = yes(part["needs_confirming"]) ? "to_ask" : "not_needed";
        const row = await port.save("departure_parts", { departure_id: departure, state, ...Object.fromEntries(COPIED.map((c) => [c, part[c] ?? null])) });
        made.push(String(row["id"]));
      }
      // Whoever wrote first keeps theirs; the other, who sees it here at the latest, takes their own away.
      const all = await port.rows("departure_parts", { where: mine });
      if (all.some((p) => !made.includes(String(p["id"])) && Number(p["id"]) < Number(made[0]))) await Promise.allSettled(made.map((id) => port.remove("departure_parts", id)));
    } catch (error) {
      // All of them or none: with half of them here, the next opening would take the tour for filled.
      await Promise.allSettled(made.map((id) => port.remove("departure_parts", id)));
      throw error;
    }
  }
  return port.rows("departure_parts", { where: mine, order: "position.asc" });
}

/** The tours of some days, from the first moment of one to the last of another. */
export const toursBetween = (port: StaffPort, from: string, to: string): Promise<Row[]> =>
  port.rows("departures", { where: [{ column: "starts_at", op: "gte", value: instantIn(from, "00:00", port.zone()) }, { column: "starts_at", op: "lt", value: instantIn(addDays(to, 1), "00:00", port.zone()) }], order: "starts_at.asc" });
export const today = (port: StaffPort): string => dayIn(new Date(port.now()).toISOString(), port.zone());
/** Another guide, or none; refused (`BOOKING_TAKEN`) when they lead another tour then. */
export const giveTo = (port: StaffPort, departure: string, guide: string | null, seen?: Row): Promise<Row> =>
  // The answer of whoever had it before is not the new one's.
  port.update("departures", departure, { guide_id: guide, lead_state: "planned" }, undefined, seen);
/**
 * A booking to another day. Adminium lets the tour change only while the booking is being moved, before the save and after
 * it, so it is three saves; the place is taken by the second, and one that stops half way is booked by itself within minutes.
 */
export async function moveBooking(port: StaffPort, booking: string, departure: string): Promise<Row> {
  await port.update("bookings", booking, { state: "moving" });
  try {
    await port.update("bookings", booking, { departure_id: departure });
  } finally {
    await port.update("bookings", booking, { state: "booked" });
  }
  return (await port.row("bookings", booking))!;
}
/** Who may lead tours in this app at all, tied to the account they sign in with. */
export const tieSignIn = (port: StaffPort, guide: string, account: string | null): Promise<Row> => port.update("guides", guide, { user_id: account });
/** Asks a supplier: Adminium writes them, with a link of its own. */
export const askSupplier = (port: StaffPort, part: Row, people: number): Promise<Row> => port.update("departure_parts", String(part["id"]), { state: "asked", people });
export const nameOfTour = (tour: Row): string => str(tour["title"]) ?? str(tour["tour"]) ?? "";

// ── what a person of this role may not read is left out, never asked for ──
const eq = (column: string, value: unknown): Condition => ({ column, op: "eq", value });
const among = (column: string, value: readonly unknown[]): Condition => ({ column, op: "in", value });
const readable = (port: StaffPort, table: string, query?: RowsQuery): Promise<Row[]> => (port.me().can(table, "read") ? port.rows(table, query) : Promise.resolve([]));
const idsOf = (rows: readonly Row[], column = "id"): string[] => [...new Set(rows.flatMap((r) => idOf(r[column]) ?? []))];
export const RUNNING = ["planned", "to_decide", "going"];
/** `09:00` or `09:00:00`: a database may add the seconds. */
export const hhmm = (v: unknown): string => String(v ?? "").slice(0, 5);

/** Some days with everything that stands in the way of a plan. */
export interface Plan {
  tours: Row[];
  /** Further guides of these tours. */
  helpers: Row[];
  guides: Row[];
  /** Who may lead which program; a program with nobody named may be led by all. */
  leads: Row[];
  absences: Row[];
  vehicles: Row[];
  closures: Row[];
  /** Weekly tours that could not be made, and what they should have been. */
  refusals: Row[];
  refusedSlots: Row[];
  programs: Row[];
}
export async function readPlan(port: StaffPort, from: string, to: string): Promise<Plan> {
  // A tour of the evening before may still run into the first of these days.
  const tours = await toursBetween(port, addDays(from, -1), addDays(to, 1));
  const [helpers, guides, leads, absences, vehicles, closures, refusals, programs] = await Promise.all([
    readable(port, "departure_guides", { where: [among("departure_id", idsOf(tours))] }),
    readable(port, "guides", { order: "name.asc" }),
    readable(port, "program_guides"),
    readable(port, "guide_absences", { where: [{ column: "from_on", op: "lte", value: to }, { column: "to_on", op: "gte", value: from }] }),
    readable(port, "vehicles", { order: "name.asc" }),
    readable(port, "closures", { where: [{ column: "from_on", op: "lte", value: to }, { column: "to_on", op: "gte", value: from }] }),
    readable(port, "slot_refusals", { where: [{ column: "slot_on", op: "gte", value: from }, { column: "slot_on", op: "lte", value: to }] }),
    readable(port, "programs", { order: "name.asc" }),
  ]);
  const refusedSlots = refusals.length === 0 ? [] : await readable(port, "departure_slots", { where: [among("id", idsOf(refusals, "slot_id"))] });
  return { tours, helpers, guides, leads, absences, vehicles, closures: closures.filter((c) => yes(c["active"])), refusals, refusedSlots, programs };
}

/** What stands on the first page beside the tours: each kind only for whoever may read it. */
export interface Waiting {
  plan: Plan;
  /** Too few guests, and the hour of the decision near or past. */
  few: Row[];
  /** Parties of tours called off who have not chosen, and all parties of those tours. */
  choosing: Row[];
  offTours: Row[];
  /** How many parties each of those tours had to ask, by its id. */
  asked: Map<string, number>;
  waitlist: Row[];
  /** Bookings that do not stand yet though money came for them: something is missing, and no clock lets them go. */
  short: Row[];
  requests: Row[];
  /** Parts nobody has answered, or answered with no. */
  parts: Row[];
  /** Closed tours whose guide has no code in Earnings: their pay waits. */
  unpaid: Row[];
}
export async function readToday(port: StaffPort): Promise<Waiting> {
  const day = today(port);
  const plan = await readPlan(port, day, addDays(day, 14));
  const now = port.now();
  const [open, choosing, waitlist, requests, parts, unpaid, short] = await Promise.all([
    port.rows("departures", { where: [among("state", ["planned", "to_decide"]), eq("enough", 0), { column: "decide_at", op: "lte", value: new Date(now + 86_400_000).toISOString() }, { column: "starts_at", op: "gt", value: new Date(now).toISOString() }], order: "starts_at.asc" }),
    readable(port, "bookings", { where: [eq("state", "to_choose")] }),
    readable(port, "waitlist", { where: [eq("state", "waiting")], order: "id.asc" }),
    readable(port, "requests", { where: [eq("state", "new")], order: "id.asc" }),
    readable(port, "departure_parts", { where: [among("state", ["asked", "declined"]), among("departure_state", RUNNING)], order: "starts_at.asc" }),
    port.addOns().includes("earnings") && port.me().can("guides", "read") ? port.rows("departures", { where: [eq("pay_waits", 1)], order: "settled_at.asc" }) : [],
    readable(port, "bookings", { where: [eq("pay_step", 2)], order: "starts_at.asc" }),
  ]);
  const off = idsOf(choosing, "departure_id");
  const [offTours, parties] = off.length === 0 ? [[], []] : await Promise.all([port.rows("departures", { where: [among("id", off)] }), port.rows("bookings", { where: [among("departure_id", off), among("state", ["to_choose", "voucher_wanted", "voucher", "money_back"])] })]);
  // Whoever has a place on a tour that lies further ahead is on the list too.
  const waitedFor = idsOf(waitlist, "departure_id").filter((id) => !plan.tours.some((t) => t["id"] === id));
  const later = waitedFor.length === 0 ? [] : await port.rows("departures", { where: [among("id", waitedFor)] });
  return { plan, few: open, choosing, asked: new Map([...groupBy(parties, "departure_id")].map(([id, list]) => [id, list.length])), offTours: [...offTours, ...later], waitlist, requests, parts, unpaid, short };
}
/**
 * The parts of the tours a supplier must be asked about soon, for those made from a weekly departure that nobody has opened
 * yet: without them nobody would be asked. Falls away with parts that come with their departure.
 */
export async function fillAhead(port: StaffPort, tours: readonly Row[]): Promise<number> {
  if (!port.me().can("departure_parts", "create")) return 0;
  const soon = new Date(port.now() + 86_400_000).toISOString();
  const open = tours.filter((t) => RUNNING.includes(String(t["state"])) && t["slot_id"] !== null && String(t["ask_at"] ?? "") !== "" && Date.parse(String(t["ask_at"])) <= Date.parse(soon));
  if (open.length === 0) return 0;
  const [there, wanted] = await Promise.all([port.rows("departure_parts", { where: [among("departure_id", idsOf(open))] }), port.rows("program_parts", { where: [among("program_id", idsOf(open, "program_id"))] })]);
  const [have, needs] = [new Set(there.map((p) => String(p["departure_id"]))), new Set(wanted.map((p) => String(p["program_id"])))];
  let filled = 0;
  for (const tour of open) {
    if (have.has(String(tour["id"])) || !needs.has(String(tour["program_id"]))) continue;
    await fillParts(port, String(tour["id"]));
    filled += 1;
  }
  return filled;
}

/** Who is on file in Earnings, for whoever may read that; null where there is no Earnings, or not for them. */
export const payees = async (port: StaffPort): Promise<Row[] | null> => {
  const { roles } = port.me();
  return port.addOns().includes("earnings") && (roles.includes("owner") || roles.includes("money")) ? port.rows("earnings/payees", { order: "name.asc" }) : null;
};

// ── one departure ──
export interface TourPage {
  tour: Row;
  parts: Row[];
  bookings: Row[];
  notes: Row[];
  helpers: Row[];
  broadcasts: Row[];
  suppliers: Row[];
  place: Row | null;
  request: Row | null;
  /** The messages of a call-off and of a change of the day. */
  told: Row[];
  /** Where parties came from who were moved here, by the tour's id. */
  from: Row[];
  plan: Plan;
}
export async function readTour(port: StaffPort, id: string): Promise<TourPage | null> {
  const tour = await port.row("departures", id);
  if (tour === null) return null;
  const day = dayIn(String(tour["starts_at"]), port.zone());
  const mine = [eq("departure_id", id)];
  const [parts, bookings, notes, helpers, broadcasts, suppliers, requests, plan] = await Promise.all([
    port.me().can("departure_parts", "read") ? (RUNNING.includes(String(tour["state"])) ? fillParts(port, id) : port.rows("departure_parts", { where: mine, order: "position.asc" })) : [],
    readable(port, "bookings", { where: mine, order: "id.asc" }),
    readable(port, "departure_notes", { where: mine, order: "id.asc" }),
    readable(port, "departure_guides", { where: mine }),
    readable(port, "broadcasts", { where: mine, order: "id.asc" }),
    readable(port, "suppliers"),
    idOf(tour["request_id"]) === null ? [] : readable(port, "requests", { where: [eq("id", tour["request_id"])] }),
    readPlan(port, day, day),
  ]);
  const cameFrom = idsOf(bookings.filter((b) => idOf(b["moving_from_id"]) !== id), "moving_from_id");
  const [from, told, places] = await Promise.all([
    cameFrom.length === 0 ? [] : port.rows("departures", { where: [among("id", cameFrom)] }),
    bookings.length > 0 && (tour["state"] === "called_off" || cameFrom.length > 0) ? readable(port, "messages", { where: [among("booking_id", idsOf(bookings)), among("kind", ["called_off", "called_off_text", "moved"])] }) : [],
    idOf(tour["meeting_point_id"]) === null ? [] : readable(port, "meeting_points", { where: [eq("id", tour["meeting_point_id"])] }),
  ]);
  return { tour, parts, bookings, notes, helpers, broadcasts, suppliers, place: places[0] ?? null, request: requests[0] ?? null, told, from, plan };
}
/** Two guides change places: each takes the other's tour. All of it or none: a step that is refused puts back what was. */
export async function swapGuides(port: StaffPort, one: Row, other: Row): Promise<void> {
  const [a, b] = [String(one["id"]), String(other["id"])];
  const [guideA, guideB] = [idOf(one["guide_id"]), idOf(other["guide_id"])];
  await giveTo(port, a, null, { guide_id: guideA });
  try {
    await giveTo(port, b, guideA, { guide_id: guideB });
    try {
      await giveTo(port, a, guideB);
    } catch (error) {
      await giveTo(port, b, guideB).catch(() => undefined);
      throw error;
    }
  } catch (error) {
    await giveTo(port, a, guideA).catch(() => undefined);
    throw error;
  }
}
/** Another time on the same or another day, and as long as before. By hand from then on: the weekly departure leaves it alone. */
export function moveTour(port: StaffPort, tour: Row, day: string, starts: string): Promise<Row> {
  const from = instantIn(day, starts, port.zone());
  const long = Date.parse(String(tour["ends_at"])) - Date.parse(String(tour["starts_at"]));
  return port.update("departures", String(tour["id"]), { starts_at: from, ends_at: new Date(Date.parse(from) + long).toISOString(), time_by_hand: true }, undefined, { starts_at: tour["starts_at"] });
}
export async function addHelper(port: StaffPort, departure: string, guide: Row): Promise<Row> {
  const made = await port.save("departure_guides", { departure_id: departure, guide_id: guide["id"], role: "helper" });
  return yes(guide["asks"]) ? port.update("departure_guides", String(made["id"]), { state: "asked" }) : made;
}
export const removeHelper = (port: StaffPort, helper: string): Promise<void> => port.remove("departure_guides", helper);
export const writeNote = (port: StaffPort, departure: string, text: string): Promise<Row> => port.save("departure_notes", { departure_id: departure, text });
/**
 * Another name, phone, address or language of a party. Adminium writes to the guest on file, so a booking with a new address
 * belongs to the guest of that address from then on, and whoever read the old one sees it no longer.
 */
export async function changeWho(port: StaffPort, booking: Row, said: Row): Promise<Row> {
  const patch: Row = { ...said, ...shownOf(said) };
  const id = String(booking["id"]);
  const seen = Object.fromEntries(Object.keys(patch).map((k) => [k, booking[k] ?? null]));
  const now = await port.update("bookings", id, patch, undefined, seen);
  const guest = idOf(booking["customer_id"]);
  if ("email" in patch) return str(patch["email"]) === null && guest === null ? now : port.update("bookings", id, { customer_id: str(patch["email"]) === null ? null : (await guestOnFile(port, { ...booking, ...patch }))["id"] });
  const theirs = Object.fromEntries(Object.entries(patch).filter(([k]) => k === "phone" || k === "language"));
  if (guest !== null && Object.keys(theirs).length > 0) await port.update("customers", guest, theirs);
  return now;
}

// ── what a supplier is asked ──
/**
 * Once more, with the number of today. One who said yes is asked anew, with a link of its own; one who is silent gets the
 * same question again.
 */
export const askAgain = (port: StaffPort, part: Row, people: number): Promise<Row> =>
  port.update("departure_parts", String(part["id"]), part["state"] === "asked" ? { people, new_number_at: new Date(port.now()).toISOString() } : { state: "asked", people }, undefined, { state: part["state"] });
/** What was said on the phone. */
export const answerFor = (port: StaffPort, part: Row, said: "confirmed" | "declined"): Promise<Row> => port.update("departure_parts", String(part["id"]), { state: said }, undefined, { state: part["state"] });
export async function anotherSupplier(port: StaffPort, part: Row, supplier: string, people: number): Promise<Row> {
  const id = String(part["id"]);
  // The old one is told it is off, and their link opens nothing of the new one's.
  if (["asked", "confirmed"].includes(String(part["state"]))) await port.update("departure_parts", id, { state: "cancelled" }, undefined, { state: part["state"] });
  await port.update("departure_parts", id, { ...(part["state"] === "to_ask" ? {} : { state: "to_ask" }), supplier_id: supplier, confirmed_cost: null, confirmed_basis: null, reference: null, supplier_note: null });
  return port.update("departure_parts", id, { state: "asked", people });
}
export interface Orders { part: Row; tour: Row | null }
/** What is still ahead of the suppliers, the next first: all of it, or of one. */
export async function ordersOf(port: StaffPort, supplier: string | null = null): Promise<Orders[]> {
  const parts = await port.rows("departure_parts", { where: [supplier === null ? eq("source", "supplier") : eq("supplier_id", supplier), among("departure_state", RUNNING), { column: "starts_at", op: "gte", value: new Date(port.now()).toISOString() }], order: "starts_at.asc", limit: 2000 });
  const tours = parts.length === 0 ? [] : await port.rows("departures", { where: [among("id", idsOf(parts, "departure_id"))] });
  return parts.map((part) => ({ part, tour: tours.find((t) => t["id"] === idOf(part["departure_id"])) ?? null }));
}

// ── a guide who is away ──
export interface HandOver { tour: Row; guide: string }
export interface HandedOver { tour: Row; error: unknown }
/** The days away, and each tour to whoever was picked for it. One that is refused stays and says why; the others are handed over. */
export async function handOver(port: StaffPort, list: readonly HandOver[]): Promise<HandedOver[]> {
  const out: HandedOver[] = [];
  for (const { tour, guide } of list)
    out.push(await giveTo(port, String(tour["id"]), guide, { guide_id: tour["guide_id"] }).then((now) => ({ tour: now, error: null }), (error: unknown) => ({ tour, error })));
  return out;
}
export const setAway = (port: StaffPort, guide: string, from: string, to: string, reason: "holiday" | "other", id: string | null = null): Promise<Row> =>
  id === null ? port.save("guide_absences", { guide_id: guide, from_on: from, to_on: to, reason }) : port.update("guide_absences", id, { from_on: from, to_on: to, reason });
/** What has to be known to say who may lead what: a tour with nobody named may be led by everybody. */
export interface Leading { programs: readonly Row[]; guides: readonly Row[]; leads: readonly Row[] }
const namedFor = (program: string, leads: readonly Row[]): Row[] => leads.filter((l) => idOf(l["program_id"]) === program);
/** The tours nobody could lead any more once this guide does not: they cannot be unticked, for "nobody named" means everybody. */
export function lastToLead(guide: string | null, wanted: readonly string[], { programs, guides, leads }: Leading): Row[] {
  return programs.filter((p) => {
    const id = String(p["id"]);
    if (wanted.includes(id)) return false;
    const named = namedFor(id, leads);
    return named.length === 0 ? !guides.some((g) => g["id"] !== guide && yes(g["active"])) : named.every((l) => idOf(l["guide_id"]) === guide);
  });
}
/** Which tours a guide may lead, as ticked. Whoever is unticked at a tour open to everybody leaves all the others named. */
export async function setLeads(port: StaffPort, guide: string, wanted: readonly string[], all: Leading): Promise<void> {
  const stuck = new Set(lastToLead(guide, wanted, all).map((p) => p["id"]));
  for (const p of all.programs) {
    const id = String(p["id"]);
    const named = namedFor(id, all.leads);
    const mine = named.find((l) => idOf(l["guide_id"]) === guide);
    if (wanted.includes(id)) {
      if (named.length > 0 && mine === undefined) await port.save("program_guides", { guide_id: guide, program_id: id });
    } else if (stuck.has(p["id"])) continue;
    else if (mine !== undefined) await port.remove("program_guides", String(mine["id"]));
    else if (named.length === 0) for (const g of all.guides) if (g["id"] !== guide && yes(g["active"])) await port.save("program_guides", { guide_id: String(g["id"]), program_id: id });
  }
}

// ── a program ──
export interface ProgramPage {
  program: Row;
  texts: Row[];
  prices: Row[];
  parts: Row[];
  slots: Row[];
  leads: Row[];
}
export async function readProgram(port: StaffPort, id: string): Promise<ProgramPage | null> {
  const program = await port.row("programs", id);
  if (program === null) return null;
  const under = { where: [eq("program_id", id)] };
  const [texts, prices, parts, slots, leads] = await Promise.all([
    port.rows("program_texts", under), port.rows("program_prices", { ...under, order: "position.asc" }), readable(port, "program_parts", { ...under, order: "position.asc" }), readable(port, "departure_slots", under), readable(port, "program_guides", under),
  ]);
  return { program, texts, prices: prices.filter((p) => yes(p["active"])), parts, slots, leads };
}
/** A name as an address of the page: `fjord-trip`. A name without Latin letters gets one of its own. */
export function slugOf(name: string): string {
  const plain = name.replace(/ß/g, "ss").replace(/æ/gi, "ae").replace(/ø/gi, "o").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  return plain === "" ? `tour-${crypto.randomUUID().slice(0, 6)}` : plain;
}
/** Tries the name's own address, then with a number behind it: two tours may be called the same. */
export async function saveUnderSlug(port: StaffPort, draft: ProgramDraft): Promise<Row> {
  const slug = slugOf(String(draft.program["name"]));
  for (let n = 1; ; n += 1) {
    try {
      return await saveProgram(port, { ...draft, program: { ...draft.program, slug: n === 1 ? slug : `${slug}-${String(n)}` } });
    } catch (error) {
      const r = refusalOf(error);
      if (n >= 9 || r === null || !(r.column === "slug" || r.code === "UNIQUE_VIOLATION" || r.code === "CONFLICT")) throw error;
    }
  }
}
export async function saveText(port: StaffPort, program: string, language: string, values: Row): Promise<Row> {
  const [there] = await port.rows("program_texts", { where: [eq("program_id", program), eq("language", language)], limit: 1 });
  return there === undefined ? port.save("program_texts", { program_id: program, language, ...values }) : port.update("program_texts", String(there["id"]), values);
}
/** What is included, in one language or the next best: a mail prints the text of its tour, and cannot look for another. */
export function includedFor(included: unknown, language: string): string | null {
  const v: unknown = typeof included === "string" && included.trimStart().startsWith("{") ? JSON.parse(included) : included;
  const words = typeof v === "object" && v !== null ? (v as Record<string, string>) : {};
  return str(words[language]) ?? str(words["en-US"]) ?? Object.values(words).find((x) => str(x) !== null) ?? null;
}
/** The prices as the form holds them. One somebody has booked at is taken off the page and kept in the books. */
export async function savePrices(port: StaffPort, program: string, list: readonly Row[]): Promise<void> {
  const there = await port.rows("program_prices", { where: [eq("program_id", program)] });
  for (const [position, { id, ...values }] of list.entries()) await (idOf(id) === null ? port.save("program_prices", { program_id: program, ...values, position }) : port.update("program_prices", String(id), { ...values, position }));
  for (const old of there.filter((o) => yes(o["active"]) && !list.some((p) => idOf(p["id"]) === o["id"])))
    await port.remove("program_prices", String(old["id"])).catch(() => port.update("program_prices", String(old["id"]), { active: false }));
}
const COPY_NOT = new Set(["id", "created_at", "program_id", "slug", "state", "prices", "texts", "dear_prices", "package_open", "over_limit"]);
/** The same tour once more, as a draft of its own, with its words, prices, parts and pictures. */
export async function copyProgram(port: StaffPort, { program, texts, prices, parts }: ProgramPage, name: string): Promise<Row> {
  const plain = (row: Row): Row => Object.fromEntries(Object.entries(row).filter(([k, v]) => !COPY_NOT.has(k) && v !== null && v !== undefined));
  return saveUnderSlug(port, { program: { ...plain(program), name }, texts: texts.map(plain), prices: prices.map(plain), parts: parts.map(plain) });
}
/** The parts of the departures to come that came from this part of the program; those a supplier has priced keep their price. */
export async function partsAhead(port: StaffPort, program: string, part: Row): Promise<{ tours: Row[]; parts: Row[] }> {
  const tours = await port.rows("departures", { where: [eq("program_id", program), among("state", RUNNING), { column: "starts_at", op: "gt", value: new Date(port.now()).toISOString() }], order: "starts_at.asc" });
  const all = tours.length === 0 ? [] : await port.rows("departure_parts", { where: [among("departure_id", idsOf(tours))] });
  return { tours, parts: all.filter((p) => p["title"] === part["title"] && p["kind"] === part["kind"] && p["confirmed_cost"] === null) };
}
/** Nobody was asked for these yet, or said no: they can come from somebody else. */
export const openTo = (parts: readonly Row[]): Row[] => parts.filter((p) => ["not_needed", "to_ask", "declined"].includes(String(p["state"])));
/** The tours to come take a part from whoever brings it now; one that has to say yes is asked in time, as for a new tour. */
export async function supplierAhead(port: StaffPort, parts: readonly Row[], part: Row): Promise<void> {
  const state = yes(part["needs_confirming"]) ? "to_ask" : "not_needed";
  const values = Object.fromEntries((["source", "supplier_id", "cost", "cost_basis", "group_of", "needs_confirming", "note"] as const).map((c) => [c, part[c] ?? null]));
  const one = async (p: Row): Promise<void> => {
    const id = String(p["id"]);
    // A no can only be asked anew; from there it may need nobody.
    if (p["state"] === "declined") await port.update("departure_parts", id, { ...values, state: "to_ask" });
    if (p["state"] !== "declined" || state !== "to_ask") await port.update("departure_parts", id, { ...values, ...(p["state"] === state ? {} : { state }) });
  };
  for (let i = 0; i < parts.length; i += 4) await Promise.all(parts.slice(i, i + 4).map(one));
}
/** A few at a time: a year of departures is hundreds of rows, and Adminium counts what one person asks in a minute. */
export async function costAhead(port: StaffPort, parts: readonly Row[], values: Row): Promise<void> {
  for (let i = 0; i < parts.length; i += 4) await Promise.all(parts.slice(i, i + 4).map((p) => port.update("departure_parts", String(p["id"]), values)));
}
/** A new part on the tours to come that have their parts already; the others take it with the rest. */
export async function addAhead(port: StaffPort, tours: readonly Row[], part: Row): Promise<number> {
  const there = groupBy(await port.rows("departure_parts", { where: [among("departure_id", idsOf(tours))] }), "departure_id");
  const open = tours.filter((t) => there.has(String(t["id"])));
  for (const tour of open) await port.save("departure_parts", { departure_id: tour["id"], state: yes(part["needs_confirming"]) ? "to_ask" : "not_needed", ...Object.fromEntries(COPIED.map((c) => [c, part[c] ?? null])) });
  return open.length;
}

// ── weekly departures ──
export interface WeeklyDraft {
  program: Row;
  weekdays: readonly string[];
  times: readonly { starts: string; guide: string | null }[];
  from: string;
  until: string | null;
  vehicle: string | null;
  places: number;
  language: string;
}
/** One row for each weekday and time. `done` keeps what was saved, so a second try after a broken one makes none twice. */
export async function makeWeekly(port: StaffPort, d: WeeklyDraft, done: Set<string> = new Set()): Promise<void> {
  for (const weekday of d.weekdays)
    for (const { starts, guide } of d.times) {
      const key = `${weekday}/${starts}`;
      if (done.has(key)) continue;
      await saveWeekly(port, { program_id: String(d.program["id"]), weekday, starts, from_on: d.from, until_on: d.until, minutes: num(d.program["minutes"]), places: d.places, language: d.language, guide_id: guide, vehicle_id: d.vehicle, active: true });
      done.add(key);
    }
}
/** The tours made from some weekly departures from a day on: those with guests keep their time whatever the plan becomes. */
export const toursOfSlots = (port: StaffPort, slots: readonly string[], from: string): Promise<Row[]> =>
  slots.length === 0 ? Promise.resolve([]) : port.rows("departures", { where: [among("slot_id", slots), among("state", RUNNING), { column: "starts_at", op: "gte", value: instantIn(from, "00:00", port.zone()) }], order: "starts_at.asc" });
/** Decided, or waiting for a decision: Adminium's timetable leaves such a tour alone, so whoever changes the plan changes it too. */
const decided = (tour: Row): boolean => tour["state"] !== "planned";
const held = (tour: Row): boolean => (num(tour["booked"]) ?? 0) > 0;
/** No more after a day. Adminium takes the later ones with no guest away, and those already decided are called off; the others stay. */
export async function endWeekly(port: StaffPort, slots: readonly Row[], after: string): Promise<void> {
  for (const s of slots) await port.update("departure_slots", String(s["id"]), after < String(s["from_on"]).slice(0, 10) ? { active: false } : { until_on: after });
  for (const tour of (await toursOfSlots(port, idsOf(slots), addDays(after, 1))).filter((x) => decided(x) && !held(x)))
    await port.update("departures", String(tour["id"]), { state: "called_off", off_cause: "other", off_text: null, called_off_at: new Date(port.now()).toISOString() }, undefined, { state: tour["state"], booked: tour["booked"] });
}
/** What a weekly departure gives its tours, and what stays on one of them when that changes. */
export type Carried = "starts" | "guide_id" | "vehicle_id" | "places" | "language";
/**
 * What of a change a tour does not take: its guests keep the hour and the language they booked, whoever stands in for the
 * usual guide goes on, and what somebody changed on that one day stays.
 */
export function staysOn(tour: Row, values: Row): Carried[] {
  const stays: Record<Carried, boolean> = {
    starts: held(tour) || yes(tour["time_by_hand"]), language: held(tour) || yes(tour["language_by_hand"]), guide_id: idOf(tour["guide_id"]) !== idOf(tour["usual_guide_id"]),
    vehicle_id: yes(tour["vehicle_by_hand"]), places: yes(tour["places_by_hand"]),
  };
  return (Object.keys(stays) as Carried[]).filter((c) => c in values && stays[c]);
}
/** The days a change of weekly departures meets from a day on: the tours, and those called off, which nothing takes the place of. */
export const daysOfSlots = (port: StaffPort, slots: readonly string[], from: string): Promise<Row[]> =>
  slots.length === 0 ? Promise.resolve([]) : port.rows("departures", { where: [among("slot_id", slots), among("state", [...RUNNING, "called_off"]), { column: "starts_at", op: "gte", value: instantIn(from, "00:00", port.zone()) }], order: "starts_at.asc" });
/** The first day a change can hold from: today, or the day an earlier change begins, for one row says one thing at a time. */
export const changeableFrom = (port: StaffPort, slots: readonly Row[]): string => slots.reduce((day, s) => { const since = str(s["changed_from"])?.slice(0, 10) ?? day; return since > day ? since : day; }, today(port));
/**
 * Another time, guide, boat, language or number of places from a day on. It stays the same weekly departure, so no day gets a
 * second tour, whether the one that is there stays or was called off. Only a day no tour is made for yet begins a new one.
 * `left` takes the tours that could not follow: their guide or boat is on another one.
 */
export async function changeWeekly(port: StaffPort, slot: Row, day: string, values: Row, left: Row[] = []): Promise<Row> {
  const id = String(slot["id"]);
  const [now, first] = [today(port), changeableFrom(port, [slot])];
  const from = day > first ? day : first;
  const weeks = num((await port.rows("settings", { limit: 1 }))[0]?.["weeks_ahead"]) ?? 12;
  if (from > addDays(now, weeks * 7) && from > String(slot["from_on"]).slice(0, 10)) return laterWeekly(port, slot, from, values);
  const tours = await toursOfSlots(port, [id], from);
  // Adminium would take their guests along to the new hour.
  const promised = "starts" in values ? tours.filter((x) => held(x) && !yes(x["time_by_hand"])) : [];
  const mark = (on: boolean) => Promise.all(promised.map((x) => port.update("departures", String(x["id"]), { time_by_hand: on })));
  await mark(true);
  const next = await port.update("departure_slots", id, { ...values, ...(from > now ? { changed_from: from } : {}) }).catch(async (error: unknown) => {
    await mark(false);
    throw error;
  });
  for (const tour of tours.filter(decided)) {
    const stays = staysOn(tour, values);
    const patch: Row = Object.fromEntries((["guide_id", "vehicle_id", "places", "language"] as const).filter((c) => c in values && !stays.includes(c)).map((c) => [c, values[c]]));
    if ("guide_id" in patch) patch["lead_state"] = "planned";
    if ("starts" in values && !stays.includes("starts")) {
      const starts = instantIn(dayIn(String(tour["starts_at"]), port.zone()), hhmm(values["starts"]), port.zone());
      Object.assign(patch, { starts_at: starts, ends_at: new Date(Date.parse(starts) + Date.parse(String(tour["ends_at"])) - Date.parse(String(tour["starts_at"]))).toISOString() });
    }
    if (Object.keys(patch).length === 0) continue;
    await port.update("departures", String(tour["id"]), patch, undefined, { state: tour["state"] }).catch((error: unknown) => {
      if (refusalOf(error) === null) throw error;
      left.push(tour);
    });
  }
  return next;
}
/** From a day no tour is made for yet: the old one ends the day before, and a new one begins. */
async function laterWeekly(port: StaffPort, slot: Row, from: string, values: Row): Promise<Row> {
  const id = String(slot["id"]);
  const until = str(slot["until_on"])?.slice(0, 10) ?? null;
  await port.update("departure_slots", id, { until_on: addDays(from, -1) });
  try {
    return await saveWeekly(port, {
      program_id: String(slot["program_id"]), weekday: String(slot["weekday"]), starts: hhmm(slot["starts"]), minutes: slot["minutes"], places: slot["places"], language: slot["language"], guide_id: slot["guide_id"], vehicle_id: slot["vehicle_id"],
      until_on: until, active: true, ...values, from_on: from,
    });
  } catch (error) {
    await port.update("departure_slots", id, { until_on: until });
    throw error;
  }
}

// ── bookings ──
/** By a name, a code, or the last digits of a phone; without a word the next ones from today on. */
export async function findBookings(port: StaffPort, word: string): Promise<Row[]> {
  const w = word.trim();
  if (w === "") return port.rows("bookings", { where: [{ column: "starts_at", op: "gte", value: instantIn(today(port), "00:00", port.zone()) }, among("state", ["held", "offered", "awaiting_transfer", "booked", "moving", "resold", "to_choose"])], order: "starts_at.asc", limit: 40 });
  // A star is what stands for anything in Adminium's own search too; one somebody types is a letter.
  const like = `%${w.replace(/[%_\\]/g, "")}%`;
  const digits = w.replace(/\D/g, "");
  const asked = await Promise.all([
    port.rows("bookings", { where: [{ column: "buyer_name", op: "ilike", value: like }], order: "starts_at.desc", limit: 40 }),
    port.rows("bookings", { where: [{ column: "ref", op: "ilike", value: like }], order: "starts_at.desc", limit: 40 }),
    // Whoever keeps the books reads no phone numbers.
    digits.length < 3 ? [] : port.rows("bookings", { where: [{ column: "phone", op: "ilike", value: `%${[...digits].join("%")}%` }], order: "starts_at.desc", limit: 40 }).catch(() => []),
  ]);
  return [...new Map(asked.flat().map((b) => [String(b["id"]), b])).values()].sort((a, b) => String(a["starts_at"]).localeCompare(String(b["starts_at"])));
}
export interface BookingPage {
  booking: Row;
  lines: Row[];
  tour: Row | null;
  program: Row | null;
  payments: Row[];
  refunds: Row[];
  prices: Row[];
  reseller: Row | null;
  messages: Row[];
  /** Who comes, by name, where the tour asks for names. */
  people: Row[];
  changes: Change[];
}
export async function readBooking(port: StaffPort, id: string): Promise<BookingPage | null> {
  const booking = await port.row("bookings", id);
  if (booking === null) return null;
  const under = { where: [eq("booking_id", id)] };
  const tour = idOf(booking["departure_id"]);
  const [lines, payments, refunds, program, prices, tours, resellers, messages, people, changes] = await Promise.all([
    readable(port, "booking_lines", under), readable(port, "payments", under), readable(port, "refunds", under), port.row("programs", String(booking["program_id"])), readable(port, "program_prices", { where: [eq("program_id", booking["program_id"])], order: "position.asc" }),
    tour === null ? [] : port.rows("departures", { where: [eq("id", tour)] }), idOf(booking["reseller_id"]) === null ? [] : readable(port, "resellers", { where: [eq("id", booking["reseller_id"])] }), readable(port, "messages", under), readable(port, "booking_people", under), changesOf(port, id),
  ]);
  return { booking, lines, tour: tours[0] ?? null, program, payments, refunds, prices, reseller: resellers[0] ?? null, messages, people, changes };
}
/** Another day, or another number of people: what became of a booking after it was made, by whom and when. */
export interface Change { at: string; who: string; seats?: readonly [number, number]; day?: readonly [string | null, string | null] }
async function changesOf(port: StaffPort, id: string): Promise<Change[]> {
  if (port.source === "sample") return [];
  const { connectionId, table } = await port.place("bookings");
  type Entry = { createdAt: number; actorLabel: string; changes: { before?: Row; after?: Row } | null };
  // Adminium keeps it beside every row. Without it the page still says all the rest.
  const { entries } = await port.call<{ entries: Entry[] }>("GET", `/api/v1/data/${encodeURIComponent(connectionId)}/${encodeURIComponent(table)}/${encodeURIComponent(id)}/history?limit=100`).catch(() => ({ entries: [] as Entry[] }));
  return entries.flatMap(({ createdAt, actorLabel, changes }) => {
    const [was, is] = [changes?.before, changes?.after];
    if (was === undefined || is === undefined || was === null || is === null) return [];
    const said = { at: new Date(createdAt).toISOString(), who: actorLabel };
    const [from, to] = [num(was["seats"]), num(is["seats"])];
    return [
      ...(from !== null && to !== null && from !== to ? [{ ...said, seats: [from, to] as const }] : []),
      ...(idOf(was["departure_id"]) !== null && idOf(is["departure_id"]) !== null && idOf(was["departure_id"]) !== idOf(is["departure_id"]) ? [{ ...said, day: [str(was["starts_at"]), str(is["starts_at"])] as const }] : []),
    ];
  });
}

/** What a cancel now would cost, by the steps the guest agreed to: the state it leads to, and the share kept. */
export type CancelStep = { state: "cancelled" | "cancelled_part" | "cancelled_late"; keep: number };
export function cancelStep(booking: Row, now: number): CancelStep | null {
  const at = (column: string) => (str(booking[column]) === null ? null : Date.parse(String(booking[column])));
  const free = Math.max(at("free_until") ?? 0, at("free_again_until") ?? 0);
  if (booking["state"] !== "booked" || !RUNNING.includes(String(booking["departure_state"])) || now >= (at("starts_at") ?? 0)) return null;
  if (now < free) return { state: "cancelled", keep: 0 };
  if (now < (at("part_until") ?? 0)) return { state: "cancelled_part", keep: num(booking["part_keep"]) ?? 0 };
  return { state: "cancelled_late", keep: num(booking["late_keep"]) ?? 100 };
}
/** Until when they may look for another day for nothing. */
export const mayMove = (booking: Row, now: number): boolean => {
  const ends = ["move_until", "free_again_until", "free_until"].flatMap((c) => (str(booking[c]) === null ? [] : [Date.parse(String(booking[c]))]));
  return booking["state"] === "booked" && RUNNING.includes(String(booking["departure_state"])) && ends.length > 0 && now < Math.max(...ends);
};
export const cancelBooking = (port: StaffPort, booking: Row, step: CancelStep): Promise<Row> => port.update("bookings", String(booking["id"]), { state: step.state, cancelled_by: "office" }, undefined, { state: booking["state"] });
/** The company cancels one party itself, and says what it keeps. */
/** The company's own cancel of one party: the share it keeps, and what the guest reads of why. */
export const cancelByUs = (port: StaffPort, booking: Row, keep: number, text = ""): Promise<Row> =>
  port.update("bookings", String(booking["id"]), { state: "cancelled_by_us", cancelled_by: "office", keep_typed: keep, ...(text.trim() === "" ? {} : { cancelled_text: text.trim() }) }, undefined, { state: booking["state"] });
export const letMoveUntil = (port: StaffPort, booking: string, until: string): Promise<Row> => port.update("bookings", booking, { move_until: until });
export const linkAgain = (port: StaffPort, booking: string): Promise<Row> => port.update("bookings", booking, { link_again_at: new Date(port.now()).toISOString() });
/** Everybody of a tour that was called off, with what they chose. */
export const partiesOfOff = (port: StaffPort, departure: string): Promise<Row[]> => port.rows("bookings", { where: [eq("departure_id", departure), among("state", ["to_choose", "voucher_wanted", "voucher", "money_back"])], order: "buyer_name.asc" });
/** The days a party of so many could go on instead: the same tour, open, with room for them. */
export async function daysFor(port: StaffPort, booking: Row): Promise<Row[]> {
  const tours = await port.rows("departures", { where: [eq("program_id", idOf(booking["program_id"])), among("state", RUNNING), { column: "starts_at", op: "gt", value: new Date(port.now()).toISOString() }], order: "starts_at.asc", limit: 200 });
  return tours.filter((t) => t["id"] !== idOf(booking["departure_id"]) && num(t["private"]) !== 1 && (num(t["booked"]) ?? 0) + (num(booking["seats"]) ?? 0) <= (num(t["places"]) ?? 0));
}
/** For somebody who called instead of choosing on their page. */
/** Whether a guest may be given a voucher instead of the money: the company wants to, and what makes them is there. */
export const givesVouchers = (port: StaffPort, company: Row): boolean => yes(company["vouchers_on"]) && port.addOns().includes("offers");
export const chooseFor = (port: StaffPort, booking: string, what: "money_back" | "voucher_wanted"): Promise<Row> => port.update("bookings", booking, { state: what });
export async function moveToChosen(port: StaffPort, booking: Row, departure: string): Promise<Row> {
  return moveBooking(port, String(booking["id"]), departure);
}
/** Another number of people at the prices of the tour. The places are taken first, so a full tour refuses before anything is changed. */
export async function changeParty(port: StaffPort, page: Pick<BookingPage, "booking" | "lines" | "prices">, counts: ReadonlyMap<string, number>): Promise<Row> {
  const id = String(page.booking["id"]);
  const seatsOf = (price: Row) => num(price["seats"]) ?? 1;
  const seats = page.prices.reduce((sum, p) => sum + (counts.get(String(p["id"])) ?? 0) * seatsOf(p), 0);
  const was = num(page.booking["seats"]) ?? 0;
  if (seats > was) await port.update("bookings", id, { seats }, undefined, { seats: page.booking["seats"] });
  for (const price of page.prices) {
    const [line, qty] = [page.lines.find((l) => idOf(l["price_id"]) === price["id"]), counts.get(String(price["id"])) ?? 0];
    if (line === undefined ? qty === 0 : num(line["qty"]) === qty) continue;
    if (line === undefined) await port.save("booking_lines", { booking_id: id, price_id: price["id"], qty });
    else if (qty > 0) await port.update("booking_lines", String(line["id"]), { qty });
    else await port.remove("booking_lines", String(line["id"]));
  }
  if (seats < was) await port.update("bookings", id, { seats });
  return (await port.row("bookings", id))!;
}
