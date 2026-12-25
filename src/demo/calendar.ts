/**
 * When the demo plays. The made-up company lives on a Friday at 09:40, and that Friday is the next one, today's included: so
 * whatever is to come there is still to come for whoever looks, and each day keeps its weekday.
 *
 * Nobody leads tours between Christmas and the new year: then it is the Friday after.
 *
 * Demo build only.
 */
import { addDays, dayIn, instantIn } from "../i18n/format.ts";

const weekday = (day: string): number => new Date(`${day}T12:00:00Z`).getUTCDay();
const REST = ["12-24", "12-25", "12-26", "12-31", "01-01"];
/** From the day before the Friday to the Sunday after it, where the stories are. */
const quiet = (friday: string): boolean => [-1, 0, 1, 2].every((n) => !REST.includes(addDays(friday, n).slice(5)));

export function fridayFor(today: string): string {
  let day = addDays(today, (5 - weekday(today) + 7) % 7);
  while (!quiet(day)) day = addDays(day, 7);
  return day;
}
/** Today, where the company is or where the visitor is, whichever is further on: no day of the demo is over for either. */
export function dayNow(zone: string, now = Date.now(), here = Intl.DateTimeFormat().resolvedOptions().timeZone): string {
  const moment = new Date(now).toISOString();
  return [dayIn(moment, zone), dayIn(moment, here)].sort()[1]!;
}
/** Puts a day of the sample, written for one Friday, where it falls for another. */
export function moveTo(from: string, to: string): (day: string) => string {
  const by = Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
  return (day) => addDays(day, by);
}
export const momentOn = (day: string, time: string, zone: string): number => Date.parse(instantIn(day, time, zone));
