/**
 * What the office does beyond single rows: a program with its prices and parts, a weekly departure, a tour on one day, and
 * the guide who leads it. Every screen of the office saves through here.
 */
import { addDays, dayIn, instantIn } from "../../i18n/format.ts";
import { idOf, num, str, yes, type Row } from "../../data/rows.ts";
import type { ChildRows, StaffPort } from "../port.ts";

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
  if ((await port.rows("departure_parts", { where: mine, limit: 1 })).length === 0) {
    const made: string[] = [];
    try {
      for (const part of parts) {
        const state = yes(part["needs_confirming"]) ? "to_ask" : "not_needed";
        const row = await port.save("departure_parts", { departure_id: departure, people: num(tour["booked"]) ?? 0, state, ...Object.fromEntries(COPIED.map((c) => [c, part[c] ?? null])) });
        made.push(String(row["id"]));
      }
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
export const giveTo = (port: StaffPort, departure: string, guide: string | null, seen?: Row): Promise<Row> => port.update("departures", departure, { guide_id: guide }, undefined, seen);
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
