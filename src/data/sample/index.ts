/**
 * The made-up company: Lotsenweg Touren in Kiel, on Friday 11 June 2027 at 09:40. `company.ts` holds what everything stands
 * on; each part of the app adds its own rows (`guest.ts`, `office.ts` …).
 *
 *   sampleWorld()   the company in memory, for a page on the sample
 *   buildSample()   the file an operator adds from Adminium, in the `adminium.sample/1` format
 *
 * Dates in the file count from that Friday, so a sample added on any day keeps each date's weekday. Every address is on
 * example.com, which Adminium never sends to.
 */
import { addDays, instantIn } from "../../i18n/format.ts";
import { TABLES } from "../../manifest/tables.ts";
import type { SamplePerson } from "../../staff/sample.ts";
import type { Row } from "../rows.ts";
import { fillsGap, type Rows } from "../worked.ts";
import { World } from "../world.ts";
import { drawInto } from "./pictures.ts";
import { calloffRows } from "./calloff.ts";
import { companyRows, tour } from "./company.ts";
import { earlierRows } from "./figures.ts";
import { guestRows } from "./guest.ts";
import { guideRows } from "./guide.ts";
import { CLOCK, daysTo, Link, Person, Sample, SAMPLE_ZONE, TODAY } from "./maker.ts";
import { moneyRows } from "./money.ts";
import { officeRows } from "./office.ts";
import { TEAM } from "./team.ts";
import { Said } from "./words.ts";

export { SAMPLE_ZONE };
export { SAMPLE_FILE } from "./file.ts";
export const SAMPLE_FORMAT = "adminium.sample/1";
export const SAMPLE_MOMENT = Date.parse(instantIn(CLOCK.slice(0, 10), CLOCK.slice(11), SAMPLE_ZONE));
/** Who may be at the screen: the team, the owner first. */
export const SAMPLE_PEOPLE: readonly SamplePerson[] = TEAM.map((p) => ({ id: p.key, name: p.name, email: p.email, roles: [p.role] }));

/** Tables in the order their rows can point at each other: whoever is named comes first. */
const ORDER = [
  "settings", "meeting_points", "vehicles", "suppliers", "programs", "program_texts", "program_prices", "program_parts", "guides", "program_guides", "guide_absences", "departure_slots", "closures", "slot_refusals", "customers", "requests", "departures", "departure_parts", "departure_guides",
  "departure_notes", "resellers", "waitlist", "bookings", "booking_lines", "booking_people", "booking_codes", "arrivals", "payments", "refunds", "reseller_statements", "statement_lines", "broadcasts", "messages",
];
/** `earlier`: with the month before the sample's two weeks. */
export function sampleRows(earlier = false): Sample {
  const s = new Sample();
  for (const part of [companyRows, moneyRows, guestRows, officeRows, guideRows, calloffRows, ...(earlier ? [earlierRows] : [])]) part(s);
  countHeads(s);
  for (const ref of s.tables.keys()) if (!ORDER.includes(ref)) throw new Error(`"${ref}" has no place in the order of the sample`);
  return s;
}
/** A supplier was asked for as many as are booked, unless a story says otherwise; who said yes said it to that number. */
function countHeads(s: Sample): void {
  const heads = new Map<string, number>();
  for (const { row } of s.tables.get("bookings") ?? []) if (row["departure_id"] instanceof Link && row["state"] === "booked") heads.set(row["departure_id"].to, (heads.get(row["departure_id"].to) ?? 0) + Number(row["seats"]));
  for (const { row } of s.tables.get("departure_parts") ?? []) {
    if (row["state"] === "to_ask") continue;
    row["people"] ??= heads.get((row["departure_id"] as Link).to) ?? 0;
    if (row["state"] === "confirmed") Object.assign(row, { yes_people: row["people"], yes_supplier_id: row["supplier_id"], yes_at: row["answered_at"] });
  }
}
/**
 * What only the company in memory has, for looking at it: a link to a supplier's page that stays the same, and the guides'
 * codes in Earnings. A company that adds the file has its own of both.
 */
export const SUPPLIER_LINK = "ASKEDFRSAMPLE234";
const IN_MEMORY: Record<string, Row> = { [`part:${tour("fjord", "2027-06-13", "11:00").to}:rolls`]: { link_token: SUPPLIER_LINK }, ...Object.fromEntries(["jule", "tarek", "birte", "sven"].map((who) => [`guide:${who}`, { payee_code: who.toUpperCase() }])) };
const columnOf = (ref: string, column: string) => {
  const found = TABLES.find((t) => t.ref === ref)?.columns.find((c) => c.ref === column);
  if (found === undefined) throw new Error(`${ref} has no column "${column}"`);
  return found;
};

/** Where a day of the sample falls: on itself, or moved to when somebody looks (the website's demo). */
export type DayMove = (day: string) => string;
const monthsFrom = (day: string): number => Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - (Number(TODAY.slice(0, 4)) * 12 + Number(TODAY.slice(5, 7)));
/** A moment counted in months, seen from another day: the same day of that month, or its last, and never one to come. */
function inMonth(moment: string, today: string): string {
  const at = Number(today.slice(0, 4)) * 12 + Number(today.slice(5, 7)) - 1 + monthsFrom(moment);
  const first = `${String(Math.floor(at / 12))}-${String((at % 12) + 1).padStart(2, "0")}-01`;
  const last = addDays(`${addDays(first, 31).slice(0, 7)}-01`, -1);
  const day = [`${first.slice(0, 8)}${moment.slice(8, 10)}`, last].sort()[0]!;
  const now = `${today}${CLOCK.slice(10)}`;
  return [`${day}${moment.slice(10)}`, moment.length > 10 ? now : today].sort()[0]!;
}
/** The rows as a screen reads them: keys as text, moments as instants, a typed text in one language, each day where `on` puts it. */
export function memoryRows(locale = "en-US", on: DayMove = (day) => day, { asFile = false, earlier = false } = {}): Rows {
  const s = sampleRows(earlier);
  const ids = new Map([...s.tables].flatMap(([, list]) => list.map((r, i) => [r.label, String(i + 1)] as const)));
  const wall = (moment: string, months: boolean) => (months ? inMonth(moment, on(TODAY)) : `${on(moment.slice(0, 10))}${moment.slice(10)}`);
  const instant = (moment: string, months = false) => ((w) => instantIn(w.slice(0, 10), w.slice(11, 16), SAMPLE_ZONE))(wall(moment, months));
  const out: Rows = new Map();
  for (const ref of ORDER) {
    const list = s.tables.get(ref) ?? [];
    out.set(ref, list.map(({ label, row }): Row => {
      const made: Row = { id: ids.get(label), created_at: instant(CLOCK) };
      for (const c of TABLES.find((t) => t.ref === ref)!.columns) if (c.role === undefined) made[c.ref] = fillsGap(c) ? undefined : c.default === "now" ? made["created_at"] : (c.default ?? null);
      for (const [key, v] of Object.entries(row)) {
        const c = columnOf(ref, key);
        if (v === undefined || v === null) made[key] = null;
        else if (v instanceof Link) {
          const id = ids.get(v.to);
          if (id === undefined) throw new Error(`${ref}.${key} points at "${v.to}", which is not in the sample`);
          made[key] = id;
        } else if (v instanceof Person) made[key] = v.key;
        else if (v instanceof Said) made[key] = c.type === "json" ? { ...v.texts } : v.in(locale);
        else made[key] = c.type === "timestamptz" ? instant(String(v), s.inMonths.has(row)) : c.type === "date" ? wall(String(v), s.inMonths.has(row)) : v;
      }
      return asFile ? made : Object.assign(made, IN_MEMORY[label]);
    }));
  }
  return out;
}
/** What the file alone brings: without the link and the codes that only the company in memory has. */
export const fileWorld = (): World => new World(memoryRows(undefined, undefined, { asFile: true }), { now: SAMPLE_MOMENT, zone: SAMPLE_ZONE });
export const sampleWorld = (now = SAMPLE_MOMENT, locale = "en-US"): World => {
  const rows = memoryRows(locale);
  drawInto(rows);
  return new World(rows, { now, zone: SAMPLE_ZONE });
};

export interface SampleBundle {
  format: typeof SAMPLE_FORMAT;
  app: "tours";
  weekAnchor: "fri";
  assets: Record<string, never>;
  tables: { ref: string; rows: Record<string, unknown>[] }[];
}
const labelled = (label: string): string => label.normalize("NFD").replace(/[^A-Za-z0-9:._-]/g, "-");
export function buildSample(): SampleBundle {
  const s = sampleRows();
  const named = new Set([...s.tables.values()].flatMap((list) => list.flatMap(({ row }) => Object.values(row).flatMap((v) => (v instanceof Link ? [v.to] : [])))));
  const tables = ORDER.filter((ref) => s.tables.has(ref)).map((ref) => ({
    ref,
    rows: s.tables.get(ref)!.map(({ label, row }) => {
      const out: Record<string, unknown> = named.has(label) ? { "@label": labelled(label) } : {};
      // A company that has said who it is keeps its own words.
      if (ref === "settings") out["@onlyIfEmpty"] = true;
      for (const [key, v] of Object.entries(row)) {
        const c = columnOf(ref, key);
        if (v === undefined || v === null || (v === c.default && c.type !== "bool")) continue;
        if (v instanceof Link) out[key] = { "@ref": labelled(v.to) };
        else if (v instanceof Person) out[key] = { "@person": v.key };
        else if (v instanceof Said) out[key] = c.type === "json" ? { ...v.texts } : { "@t": { ...v.texts } };
        else if ((c.type === "timestamptz" || c.type === "date") && s.inMonths.has(row)) out[key] = { "@month": monthsFrom(String(v)), "@dom": Number(String(v).slice(8, 10)), ...(c.type === "date" ? {} : { "@time": String(v).slice(11, 16) }) };
        else if (c.type === "timestamptz") out[key] = { "@day": daysTo(String(v).slice(0, 10)), "@week": true, "@time": String(v).slice(11, 16) };
        else if (c.type === "date") out[key] = { "@day": daysTo(String(v)), "@week": true };
        else out[key] = v;
      }
      return out;
    }),
  }));
  return { format: SAMPLE_FORMAT, app: "tours", weekAnchor: "fri", assets: {}, tables };
}
