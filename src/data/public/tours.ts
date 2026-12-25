/**
 * What is on sale, as the guests' pages show it: each tour in the reader's language, and its departures with what the page
 * may say of their places. Read through the port alone; nothing here is worked out that Adminium decides.
 */
import { addDays, dayIn, instantIn, marksFor } from "../../i18n/format.ts";
import { groupBy, idOf, num, str, wordsIn, yes, type Row } from "../rows.ts";
import type { DoorQuery, PublicPort, Room } from "./port.ts";

export interface Price {
  id: string;
  label: string;
  price: number;
  /** Places it takes: none on a lap, four for a family. */
  seats: number;
  adults: number;
  ageTo: number | null;
}
export interface Place {
  id: string;
  name: string;
  how: string;
  address: string;
  photo: string | null;
  /** Where a map opens. */
  map: string | null;
}
export interface Tour {
  id: string;
  slug: string;
  name: string;
  kind: string;
  minutes: number;
  short: string;
  long: string;
  photo: string | null;
  photos: string[];
  prices: Price[];
  /** The lowest price somebody can book at alone. */
  from: number | null;
  minimum: number | null;
  /** The most one party books online. */
  maxParty: number;
  languages: string[];
  ageFrom: number | null;
  point: Place | null;
  included: string[];
  notIncluded: string[];
  bring: string;
  served: string;
  onSite: string;
  privateOk: boolean;
  /** It asks for the names of everybody who comes. */
  names: boolean;
  freeHours: number;
  /** Null: there is no step in the middle, and a late cancel follows the free one at once. */
  partHours: number | null;
  partKeep: number;
  lateKeep: number;
  tax_way: unknown;
  tax_rate: unknown;
}
export type Free = "free" | "full" | "closed";
export interface Departure {
  id: string;
  tour: string;
  starts: string;
  ends: string;
  language: string;
  point: string | null;
  minimum: number | null;
  decideAt: string | null;
  closesAt: string | null;
  state: Free;
  /** Said only when few are left. */
  left: number | null;
}
export interface Shelf {
  tours: Tour[];
  places: Map<string, Place>;
}

/** Several things in one text: one a line. */
const lines = (text: string): string[] => text.split("\n").map((x) => x.replace(/^[-*•]\s*/, "").trim()).filter((x) => x !== "");
const sameLanguage = (a: unknown, b: string): boolean => String(a).split("-")[0] === b.split("-")[0];
/** The text in the reader's language, else in English, else the first there is. */
const textFor = (rows: readonly Row[], locale: string): Row => rows.find((r) => r["language"] === locale) ?? rows.find((r) => sameLanguage(r["language"], locale)) ?? rows.find((r) => sameLanguage(r["language"], "en")) ?? rows[0] ?? {};
/** Read as JSON or as a list, whichever the database gives. */
function listOf(v: unknown): string[] {
  if (Array.isArray(v)) return v.map(String);
  if (typeof v !== "string") return [];
  try {
    return listOf(JSON.parse(v));
  } catch {
    return [];
  }
}
/** A map of the reader's own, asked by the address: the page itself asks no map service anything. */
export function mapOf(row: Row): string | null {
  let place: unknown = row["place"];
  if (typeof place === "string") {
    try {
      place = JSON.parse(place);
    } catch {
      place = null;
    }
  }
  const { lat, lng, by } = (place ?? {}) as { lat?: unknown; lng?: unknown; by?: unknown };
  // A place known only as its town is the middle of it: the street says more.
  const [y, x] = by === "exact" ? [num(lat), num(lng)] : [null, null];
  const words = marksFor("en-US").said(str(row["street"]), [row["postcode"], row["town"]].map(str).filter((p) => p !== null).join(" "));
  const to = y !== null && x !== null ? `${String(y)},${String(x)}` : words;
  return to === "" ? null : `https://www.openstreetmap.org/${y !== null && x !== null ? `?mlat=${String(y)}&mlon=${String(x)}#map=17/${String(y)}/${String(x)}` : `search?query=${encodeURIComponent(to)}`}`;
}
export const placeOf = (port: PublicPort, row: Row, locale: string): Place => ({
  id: String(row["id"]),
  name: str(row["name"]) ?? "",
  how: wordsIn(row["how_to_find"], locale),
  address: marksFor(locale).said(str(row["street"]), [row["postcode"], row["town"]].map(str).filter((p) => p !== null).join(" ")),
  photo: port.picture("places", row, "photo"),
  map: mapOf(row),
});
export function labelIn(row: Row, locale: string): string {
  const own = row["label_texts"] === null || row["label_texts"] === undefined ? "" : wordsIn(row["label_texts"], locale);
  const texts = typeof row["label_texts"] === "string" && row["label_texts"].startsWith("{") ? (JSON.parse(row["label_texts"]) as object) : (row["label_texts"] ?? {});
  // The label itself is in the company's language: only a text in the reader's own stands before it.
  return Object.keys(texts).some((tag) => sameLanguage(tag, locale)) && own !== "" ? own : (str(row["label"]) ?? own);
}
export async function readShelf(port: PublicPort, locale: string): Promise<Shelf> {
  const [programs, texts, prices, places] = await Promise.all([port.rows("programs"), port.rows("texts"), port.rows("prices"), port.rows("places")]);
  const [said, asked] = [groupBy(texts, "program_id"), groupBy(prices, "program_id")];
  const points = new Map(places.map((p) => [String(p["id"]), placeOf(port, p, locale)]));
  const tours = programs.map((p): Tour => {
    const text = textFor(said.get(String(p["id"])) ?? [], locale);
    const list = (asked.get(String(p["id"])) ?? [])
      .sort((a, b) => (num(a["position"]) ?? 0) - (num(b["position"]) ?? 0) || Number(a["id"]) - Number(b["id"]))
      .map((x): Price => ({ id: String(x["id"]), label: labelIn(x, locale), price: num(x["price"]) ?? 0, seats: num(x["seats"]) ?? 1, adults: num(x["is_adult"]) ?? 0, ageTo: num(x["age_to"]) }));
    // A price somebody can really book at: a child does not come alone.
    const real = list.filter((x) => x.adults > 0).map((x) => x.price).filter((x) => x > 0);
    const photos = ["photo", "photo_2", "photo_3", "photo_4"].map((c) => port.picture("programs", p, c)).filter((x) => x !== null);
    return {
      id: String(p["id"]), slug: str(p["slug"]) ?? String(p["id"]), name: str(text["title"]) ?? str(p["name"]) ?? "", kind: str(p["kind"]) ?? "other", minutes: num(p["minutes"]) ?? 0,
      short: str(text["short"]) ?? "", long: str(text["long"]) ?? "", photo: photos[0] ?? null, photos, prices: list, from: real.length === 0 ? null : Math.min(...real),
      minimum: num(p["minimum"]), maxParty: num(p["max_party"]) ?? 12, languages: listOf(p["languages"]), ageFrom: num(p["age_from"]), point: points.get(idOf(p["meeting_point_id"]) ?? "") ?? null,
      included: lines(wordsIn(p["included"], locale)), notIncluded: lines(wordsIn(p["not_included"], locale)), bring: str(text["bring_text"]) ?? wordsIn(p["bring"], locale), served: wordsIn(p["served_text"], locale), onSite: wordsIn(p["pay_on_site"], locale),
      privateOk: yes(p["private_ok"]), names: yes(p["names_wanted"]), freeHours: num(p["free_hours"]) ?? 0, partHours: num(p["part_hours"]), partKeep: num(p["part_keep"]) ?? 100, lateKeep: num(p["late_keep"]) ?? 100, tax_way: p["tax_way"], tax_rate: p["tax_rate"],
    };
  });
  return { tours, places: points };
}

const FREE: Record<Room["state"], Free> = { on: "free", soon: "closed", ended: "closed", soldout: "full" };
const departureOf = (row: Row, room: ReadonlyMap<string, Room>, now: number): Departure => {
  const id = String(row["id"]);
  const closes = str(row["sales_close_at"]);
  const said = room.get(id);
  // One the availability does not name is not for sale; and a clock on this page may be past the hour before the next answer.
  const state = said === undefined || (closes !== null && Date.parse(closes) <= now) ? "closed" : FREE[said.state];
  return {
    id, tour: String(row["program_id"]), starts: String(row["starts_at"]), ends: String(row["ends_at"]), language: str(row["language"]) ?? "", point: idOf(row["meeting_point_id"]), minimum: num(row["minimum"]), decideAt: str(row["decide_at"]), closesAt: closes,
    state, left: state === "free" ? (said?.left ?? null) : null,
  };
};
export interface Span { from: string; days: number }
/** The departures of these tours in a span of days on the company's wall. */
export async function readDepartures(port: PublicPort, tours: readonly string[], { from, days }: Span): Promise<Departure[]> {
  if (tours.length === 0) return [];
  const [first, last] = [instantIn(from, "00:00", port.zone()), instantIn(addDays(from, days), "00:00", port.zone())];
  const where = [{ column: "starts_at", op: "gte" as const, value: first }, { column: "starts_at", op: "lte" as const, value: new Date(Date.parse(last) - 1).toISOString() }, ...(tours.length === 1 ? [{ column: "program_id", op: "eq" as const, value: tours[0]! }] : [])];
  const [rows, room] = await Promise.all([port.rows("departures", { where, order: "starts_at.asc" }), port.room(tours)]);
  const now = port.now();
  return rows.filter((r) => tours.includes(String(r["program_id"]))).map((r) => departureOf(r, room, now));
}
/** The next departures of one tour from now on, whichever day they are. */
export async function readNext(port: PublicPort, tour: string, limit = 25): Promise<Departure[]> {
  const [rows, room] = await Promise.all([port.rows("departures", { where: [{ column: "program_id", op: "eq", value: tour }], order: "starts_at.asc", limit }), port.room([tour])]);
  const now = port.now();
  return rows.map((r) => departureOf(r, room, now));
}
/** One departure by its number, or null when it is not on sale any more. */
export async function readDeparture(port: PublicPort, id: string, tours: readonly string[], near?: { tour: string }): Promise<Departure | null> {
  const find = async (where: DoorQuery["where"]) => (await port.rows("departures", { where, order: "starts_at.asc" })).find((r) => String(r["id"]) === id);
  // Somebody who picked it a minute ago knows its tour; only an address opened by itself looks through them all.
  const row = (near === undefined ? undefined : await find([{ column: "program_id", op: "eq", value: near.tour }])) ?? (await find([{ column: "starts_at", op: "gte", value: new Date(port.now()).toISOString() }]));
  if (row === undefined || !tours.includes(String(row["program_id"]))) return null;
  return departureOf(row, await port.room([String(row["program_id"])]), port.now());
}

/** What stands under a day in the calendar. */
export type DayWord = { is: "none" | "closed" | "full" | "free" } | { is: "left" | "small"; n: number } | { is: "own" };
/** `party`: how many must fit, for somebody who moves; `own`: the departure they have. */
export function wordOf(list: readonly Departure[], { party = 1, own = null }: { party?: number; own?: string | null } = {}): DayWord {
  const others = list.filter((d) => d.id !== own);
  const open = others.filter((d) => d.state === "free");
  const fits = open.filter((d) => d.left === null || d.left >= party);
  if (fits.length > 0) return fits.some((d) => d.left === null) ? { is: "free" } : { is: "left", n: Math.max(...fits.map((d) => d.left!)) };
  if (others.length < list.length) return { is: "own" };
  if (open.length > 0) return { is: "small", n: Math.max(...open.map((d) => d.left!)) };
  return { is: others.length === 0 ? "none" : others.some((d) => d.state === "full") ? "full" : "closed" };
}
export const byDay = (list: readonly Departure[], zone: string): Map<string, Departure[]> => {
  const out = new Map<string, Departure[]>();
  for (const d of list) {
    const day = dayIn(d.starts, zone);
    out.set(day, [...(out.get(day) ?? []), d]);
  }
  return out;
};
