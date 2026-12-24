/** What a guide does on the way: their tours, who comes, who is here. Every screen of the guide saves through here. */
import { groupBy, num, yes, type Row } from "../../data/rows.ts";
import type { StaffPort } from "../port.ts";

/** Their own tours from now on; Adminium gives a guide no others. */
export const myTours = (port: StaffPort): Promise<Row[]> => port.rows("departures", { where: [{ column: "ends_at", op: "gte", value: new Date(port.now() - 24 * 3_600_000).toISOString() }], order: "starts_at.asc" });

export interface Party {
  booking: Row;
  lines: Row[];
  people: Row[];
  /** How many of them are here. */
  here: number;
}
/** Everybody booked on a tour, by name, with what they booked and who came. */
export async function guestList(port: StaffPort, departure: string): Promise<Party[]> {
  const bookings = (await port.rows("bookings", { where: [{ column: "departure_id", op: "eq", value: departure }], order: "buyer_name.asc" })).filter((b) => yes(b["guide_sees"]));
  const under = [{ column: "booking_id", op: "in" as const, value: bookings.map((b) => b["id"]) }];
  const [lines, people] = await Promise.all([port.rows("booking_lines", { where: under }), port.rows("booking_people", { where: under })]);
  const [linesOf, peopleOf] = [groupBy(lines, "booking_id"), groupBy(people, "booking_id")];
  return bookings.map((booking) => ({ booking, lines: linesOf.get(String(booking["id"])) ?? [], people: peopleOf.get(String(booking["id"])) ?? [], here: num(booking["came"]) ?? 0 }));
}
/** So many of a party are here. The key makes a tick sent again after a lost signal the same tick. */
export const countIn = (port: StaffPort, booking: string, people: number, clientKey: string, at?: number): Promise<Row> =>
  port.save("arrivals", { booking_id: booking, people, ...(at === undefined ? {} : { came_at: new Date(at).toISOString() }) }, { clientKey });
/** The last tick of a party taken back. */
export async function takeBack(port: StaffPort, booking: string): Promise<Row | null> {
  const [last] = (await port.rows("arrivals", { where: [{ column: "booking_id", op: "eq", value: booking }], order: "id.desc" })).filter((a) => !yes(a["taken_back"]));
  return last === undefined ? null : port.update("arrivals", String(last["id"]), { taken_back: true });
}
/** Whose ticket a code is, on this tour: the booking, or null when it is none of its. */
export const ticketOf = (parties: readonly Party[], code: string): Party | null => parties.find((p) => String(p["booking"]["code"] ?? "").toUpperCase() === code.trim().toUpperCase() && code.trim() !== "") ?? null;
/** Yes or no to a tour they were asked for. */
export const answerAsk = (port: StaffPort, departure: string, yes: boolean): Promise<Row> => port.update("departures", departure, { lead_state: yes ? "accepted" : "declined" });
export const writeNote = (port: StaffPort, departure: string, text: string, forOffice: boolean): Promise<Row> => port.save("departure_notes", { departure_id: departure, text, for_office: forOffice });
