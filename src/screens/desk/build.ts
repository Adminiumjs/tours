/** What an offer for a private tour is made of, worked out before anything is saved: the days, who is free, the groups, the price. */
import { idOf, num, str, type Row } from "../../data/rows.ts";
import { addDays, instantIn } from "../../i18n/format.ts";
import { hhmm, type Plan } from "../../staff/ports/office.ts";
import { lengthOf, type Group, type RequestPage } from "../../staff/ports/money.ts";
import { boatClash, dayPart, optionsFor, type Option } from "../office/plan.ts";

/** Their wish, their second wish, and the days after it: three to choose from, and one more picked by hand. Never one that is over. */
export function daysOf(request: Row, today: string, picked: string | null): string[] {
  const wishes = [dayPart(request["wish_on"]), dayPart(request["wish_on_2"])].filter((d) => d !== "" && d >= today);
  const first = wishes[0] ?? addDays(today, 1);
  const days = new Set(wishes);
  for (let d = first; days.size < 3; d = addDays(d, 1)) days.add(d);
  if (picked !== null) days.add(picked);
  return [...days].sort();
}
export interface TypedGroup { starts: string; people: string; guide: string }
/** The start the program usually has, or ten o'clock. */
export const usualStart = (slots: readonly Row[]): string => slots.map((s) => hhmm(s["starts"])).filter((x) => /^\d\d:\d\d$/.test(x)).sort()[0] ?? "10:00";
export const plusMinutes = (starts: string, more: number): string => {
  const m = (Number(starts.slice(0, 2)) * 60 + Number(starts.slice(3, 5)) + more) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};
/** One group, or two of the same size that start half an hour apart. */
export function split(people: number, groups: 1 | 2, starts: string): { starts: string; people: number }[] {
  return groups === 1 ? [{ starts, people }] : [{ starts, people: Math.ceil(people / 2) }, { starts: plusMinutes(starts, 30), people: Math.floor(people / 2) }];
}
/** The tour a group would be on, as the plan would hold it. */
function tourOf(page: RequestPage, day: string, starts: string, minutes: number, language: string, vehicle: string | null, zone: string): Row {
  const from = instantIn(day, starts, zone);
  return { id: page.tour?.["id"] ?? null, program_id: page.request["program_id"], starts_at: from, ends_at: new Date(Date.parse(from) + minutes * 60_000).toISOString(), language, vehicle_id: vehicle, guide_id: null, state: "planned" };
}
/** Everybody who may lead this program, with the reason why not where they cannot. The tour made for an offer before is not in its own way. */
export function guidesFor(page: RequestPage, plan: Plan, day: string, starts: string, minutes: number, language: string, zone: string, dayOf: (at: string) => string): Option[] {
  const own = page.tour?.["id"] ?? null;
  const others = { ...plan, helpers: plan.helpers.filter((h) => idOf(h["departure_id"]) !== own) };
  return optionsFor(tourOf(page, day, starts, minutes, language, null, zone), others, dayOf).filter((o) => o.fit !== "may-not");
}
export const boatOut = (page: RequestPage, plan: Plan, day: string, groups: readonly Group[], vehicle: string | null, zone: string): Row | null =>
  vehicle === null || page.program === null ? null : boatClash(tourOf(page, day, [...groups].map((g) => g.starts).sort()[0]!, lengthOf(groups, page.program), "", vehicle, zone), plan);
/** What so many people would pay as single guests: nobody has said yet who of them is a child. */
export const usualPrice = (prices: readonly Row[], people: number): number => {
  const adult = prices.find((p) => (num(p["is_adult"]) ?? 0) > 0 && (num(p["seats"]) ?? 1) === 1) ?? prices[0];
  return adult === undefined ? 0 : Math.round((num(adult["price"]) ?? 0) * people * 100) / 100;
};
/** Never past the end of booking for that tour, and never in the past. */
export function capped(moment: number, day: string, starts: string, closeHours: number, zone: string): string {
  return new Date(Math.min(moment, Date.parse(instantIn(day, starts, zone)) - closeHours * 3_600_000)).toISOString();
}
/** The boat or bus it has every week; without a week of its own, the only one there is of that kind. */
export function usualBoat(slots: readonly Row[], kind: string, vehicles: readonly Row[]): string | null {
  const ours = vehicles.filter((v) => v["kind"] === kind && v["active"] !== false && v["active"] !== 0);
  return slots.map((s) => idOf(s["vehicle_id"])).find((v) => v !== null) ?? (ours.length === 1 ? idOf(ours[0]!["id"]) : null);
}
export const placesWord = (program: Row | null): number => num(program?.["places"]) ?? 0;
export const wordOf = (row: Row, column: string): string => str(row[column]) ?? "";
