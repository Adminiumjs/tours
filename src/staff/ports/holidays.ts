/** Public holidays of the Holiday Calendars add-on, to close on. Each becomes a closed day of its own, so that one can be opened again. */
import { str, yes, type Row } from "../../data/rows.ts";
import type { StaffPort } from "../port.ts";

const CALENDAR = "holiday-calendars";
export const hasCalendar = (port: StaffPort): boolean => port.addOns().includes(CALENDAR);
export interface Holiday {
  id: string;
  day: string;
  name: string;
}
/** The days the whole country keeps. */
export const WHOLE = "";
const dayPart = (v: unknown): string => String(v ?? "").slice(0, 10);
/**
 * The coming days of a country, by area. An area lists every day it keeps, those of the whole country too; some countries
 * have areas only. The whole country stands first.
 */
export async function holidaysAhead(port: StaffPort, country: string, from: string): Promise<Map<string, Holiday[]>> {
  const rows = await port.rows(`${CALENDAR}/holidays`, { where: [{ column: "country", op: "eq", value: country.toUpperCase() }, { column: "day", op: "gte", value: from }], order: "day.asc" });
  const areas = new Map<string, Holiday[]>();
  for (const row of [...rows].sort((a, b) => (str(a["region"]) ?? WHOLE).localeCompare(str(b["region"]) ?? WHOLE))) {
    const area = str(row["region"]) ?? WHOLE;
    const days = areas.get(area) ?? [];
    areas.set(area, days);
    // Two holidays on one day close it once.
    if (!days.some((d) => d.day === dayPart(row["day"]))) days.push({ id: String(row["id"]), day: dayPart(row["day"]), name: str(row["name"]) ?? "" });
  }
  return areas;
}
export const closedOn = (closures: readonly Row[], day: string): boolean => closures.some((c) => yes(c["active"]) && dayPart(c["from_on"]) <= day && day <= dayPart(c["to_on"]));
/** Closes on these days and says how many were not closed yet: read again first, since somebody else may have been quicker. */
export async function closeOn(port: StaffPort, days: readonly Holiday[]): Promise<number> {
  const first = days.map((d) => d.day).sort()[0];
  if (first === undefined) return 0;
  const there = await port.rows("closures", { where: [{ column: "to_on", op: "gte", value: first }] });
  const open = days.filter((d) => !closedOn(there, d.day));
  for (const d of open) await port.save("closures", { from_on: d.day, to_on: d.day, reason: d.name.slice(0, 120), holiday_id: Number(d.id), active: true });
  return open.length;
}
