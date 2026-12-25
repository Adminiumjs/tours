/**
 * What the figures need that no other part writes: a month of tours before the two weeks of the sample. A company's own file
 * goes without, as it is only looked at for a day or two; the website's demo is opened on any day of a month, and a month
 * that has just begun says little.
 */
import { addDays } from "../../i18n/format.ts";
import { FIRST_DAY, toursOf } from "./company.ts";
import { ordinary } from "./guest.ts";
import type { Sample } from "./maker.ts";

/** A Monday, as every first day of a plan. On the first Friday of a month the whole month before lies behind it. */
const EARLIER = "2027-05-03";
export function earlierRows(s: Sample): void {
  for (let day = EARLIER; day < FIRST_DAY; day = addDays(day, 1)) toursOf(s, day);
  ordinary(s, EARLIER, addDays(FIRST_DAY, -1));
  for (const { row } of s.tables.get("departure_slots")!) row["from_on"] = EARLIER;
}
