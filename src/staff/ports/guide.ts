/** What a guide does on the way: their tours, who comes, who is here. Every screen of the guide saves through here. */
import { groupBy, idOf, num, str, yes, type Row } from "../../data/rows.ts";
import { refusalOf, type StaffPort } from "../port.ts";

/** Their own tours from now on; Adminium gives a guide no others. */
export const myTours = (port: StaffPort): Promise<Row[]> => port.rows("departures", { where: [{ column: "ends_at", op: "gte", value: new Date(port.now() - 24 * 3_600_000).toISOString() }], order: "starts_at.asc" });

export interface Party {
  booking: Row;
  lines: Row[];
  people: Row[];
  /** How many of them are here. */
  here: number;
  /** Who counted them and when, the first one first; what was taken back is not among them. */
  ticks: Row[];
}
/** Everybody booked on a tour, by name, with what they booked and who came. */
export async function guestList(port: StaffPort, departure: string): Promise<Party[]> {
  const bookings = (await port.rows("bookings", { where: [{ column: "departure_id", op: "eq", value: departure }], order: "buyer_name.asc" })).filter((b) => yes(b["guide_sees"]));
  const under = [{ column: "booking_id", op: "in" as const, value: bookings.map((b) => b["id"]) }];
  const [lines, people, ticks] = await Promise.all([port.rows("booking_lines", { where: under }), port.rows("booking_people", { where: under }), port.rows("arrivals", { where: under })]);
  const [linesOf, peopleOf, ticksOf] = [groupBy(lines.filter((l) => num(l["qty"]) !== 0), "booking_id"), groupBy(people, "booking_id"), groupBy(ticks.filter((a) => !yes(a["taken_back"])), "booking_id")];
  return bookings.map((booking) => {
    const id = String(booking["id"]);
    return { booking, lines: linesOf.get(id) ?? [], people: peopleOf.get(id) ?? [], here: num(booking["came"]) ?? 0, ticks: ticksOf.get(id) ?? [] };
  });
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

// ── a number that holds on two phones ──
export interface Count {
  booking: string;
  /** How many of the party are here, all in all. */
  people: number;
  /** How many the phone showed when it was pressed. */
  seen: number;
}
const ticksOf = async (port: StaffPort, booking: string): Promise<Row[]> => (await port.rows("arrivals", { where: [{ column: "booking_id", op: "eq", value: booking }], order: "id.asc" })).filter((a) => !yes(a["taken_back"]));
const sum = (ticks: readonly Row[]): number => ticks.reduce((n, a) => n + (num(a["people"]) ?? 0), 0);
/**
 * Brings a party to the number a guide says, and answers the number that stands then. Adminium adds arrivals up, so what is
 * sent is the difference to what is there at that moment: two guides who both count a party of four make four, not eight.
 * Where two phones differ the higher number stands. Only a number lowered by somebody who saw the count as it is takes
 * people back.
 *
 * Sent again after a lost answer it finds its own work done. Two phones in the same second both write: then the later of
 * the two takes back what is too much. A tick that the other one changed under our hands: the party is read again.
 */
export async function bringTo(port: StaffPort, count: Count, clientKey: string, at?: number): Promise<number> {
  for (let tries = 0; ; tries += 1)
    try {
      return await bringOnce(port, count, clientKey, at);
    } catch (error) {
      if (tries === 2 || refusalOf(error)?.code !== "ROW_CHANGED") throw error;
    }
}
async function bringOnce(port: StaffPort, { booking, people, seen }: Count, clientKey: string, at?: number): Promise<number> {
  const before = await ticksOf(port, booking);
  let here = sum(before);
  const target = people < seen && here <= seen ? people : Math.max(people, here);
  for (const tick of [...before].reverse()) {
    if (here <= target) break;
    await port.update("arrivals", String(tick["id"]), { taken_back: true });
    here -= num(tick["people"]) ?? 0;
  }
  if (here >= target) return here;
  const mine = await countIn(port, booking, target - here, clientKey, at);
  const after = await ticksOf(port, booking);
  if (sum(after) <= target) return sum(after);
  const others = after.filter((a) => (num(a["id"]) ?? 0) < (num(mine["id"]) ?? 0));
  const missing = Math.max(0, target - sum(others));
  if (missing >= (num(mine["people"]) ?? 0)) return target;
  await port.update("arrivals", String(mine["id"]), { taken_back: true });
  if (missing > 0) await countIn(port, booking, missing, `${clientKey}-2`, at);
  return Math.max(target, sum(others));
}

// ── a ticket that is not on the list ──
/**
 * What stands on a booking after `TO-`, as somebody types it: no code has the letters O, I or L, so whoever reads one means
 * the nought or the one, and a `TO` in front is never part of it.
 */
export const lettersOf = (typed: string): string => typed.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^TO/, "").replaceAll("O", "0").replace(/[IL]/g, "1");
const LETTERS = /^[0-9A-HJKMNP-Z]+$/;
/** Looks like one of this app's own codes: sixteen letters and digits, none that can be mistaken for another. */
export const oursByLook = (code: string): boolean => code.trim().length === 16 && LETTERS.test(code.trim().toUpperCase());
/** The parties whose booking number begins with what is typed so far. */
export const partiesBy = (parties: readonly Party[], typed: string): Party[] => {
  const letters = lettersOf(typed);
  return letters === "" ? [] : parties.filter((p) => lettersOf(str(p.booking["ref"]) ?? "").startsWith(letters));
};
export interface Elsewhere {
  booking: Row;
  tour: Row | null;
}
/** A code asked of Adminium: the booking and its tour, as far as whoever asks may see it. */
export async function whoseIs(port: StaffPort, typed: string): Promise<Elsewhere | null> {
  const code = typed.trim().toUpperCase();
  const letters = lettersOf(typed);
  const where = oursByLook(code) ? { column: "code", op: "eq" as const, value: code } : letters.length >= 4 && letters.length <= 8 && LETTERS.test(letters) ? { column: "ref", op: "ilike" as const, value: `TO-${letters}%` } : null;
  if (where === null) return null;
  const found = await port.rows("bookings", { where: [where], limit: 2 });
  // Four letters that fit two bookings say nothing.
  if (found.length !== 1) return null;
  const tour = idOf(found[0]!["departure_id"]);
  return { booking: found[0]!, tour: tour === null ? null : await port.row("departures", tour) };
}

// ── their days ──
export interface Days {
  tours: Row[];
  /** Where each begins, by the meeting point's id. */
  points: Row[];
  parts: Row[];
  /** Their own rows as a further guide. */
  helps: Row[];
  /** Their own row, with the day the licence ends. */
  self: Row | null;
}
export async function myDays(port: StaffPort, guide: string): Promise<Days> {
  const [tours, points, helps, self] = await Promise.all([myTours(port), port.rows("meeting_points"), port.rows("departure_guides", { where: [{ column: "guide_id", op: "eq", value: guide }] }), port.row("guides", guide)]);
  const helped = new Set(helps.filter((h) => h["state"] !== "declined").map((h) => String(h["departure_id"])));
  const mine = tours.filter((d) => (String(d["guide_id"]) === guide && d["lead_state"] !== "declined") || helped.has(String(d["id"])));
  const next = mine.find((d) => Date.parse(String(d["ends_at"])) > port.now());
  const parts = next === undefined ? [] : await port.rows("departure_parts", { where: [{ column: "departure_id", op: "eq", value: next["id"] }], order: "position.asc" });
  return { tours: mine, points, parts, helps, self };
}
/** The same for a tour somebody else leads. */
export const answerHelp = (port: StaffPort, row: string, coming: boolean): Promise<Row> => port.update("departure_guides", row, { state: coming ? "accepted" : "declined" });

// ── notes ──
export const notesOf = (port: StaffPort, departure: string): Promise<Row[]> => port.rows("departure_notes", { where: [{ column: "departure_id", op: "eq", value: departure }], order: "id.asc" });
/** A note keeps no key for a second try, so its words are looked for first: the same words twice on a tour are one note. */
export async function noteOnce(port: StaffPort, departure: string, text: string): Promise<Row> {
  const there = (await notesOf(port, departure)).find((n) => n["text"] === text && n["made_by"] === port.me().name);
  return there ?? writeNote(port, departure, text, true);
}

// ── their pay ──
export interface Paid {
  id: string;
  on: string;
  amount: number;
  label: string;
  kind: string;
  why: string | null;
  tour: Row | null;
}
export interface Pay {
  lines: Paid[];
  /** Led and over, and not counted yet. */
  open: Row[];
  self: Row | null;
}
/** What Earnings holds for the guide who is signed in, and what is still to come; null while no Earnings is attached. */
export async function myPay(port: StaffPort, guide: string, since: string): Promise<Pay | null> {
  if (!port.addOns().includes("earnings")) return null;
  const [lines, tours, self] = await Promise.all([
    port.rows("earnings/lines", { order: "on.desc" }),
    port.rows("departures", { where: [{ column: "guide_id", op: "eq", value: guide }, { column: "starts_at", op: "gte", value: since }, { column: "starts_at", op: "lte", value: new Date(port.now()).toISOString() }], order: "starts_at.desc" }),
    port.row("guides", guide),
  ]);
  const byId = new Map(tours.map((d) => [String(d["id"]), d]));
  return {
    lines: lines.map((l) => ({ id: String(l["id"]), on: String(l["on"]).slice(0, 10), amount: num(l["amount"]) ?? 0, label: str(l["label"]) ?? "", kind: str(l["kind"]) ?? "", why: str(l["why"]), tour: byId.get(String(l["source_row"])) ?? null })),
    open: tours.filter((d) => d["state"] === "done"),
    self,
  };
}
