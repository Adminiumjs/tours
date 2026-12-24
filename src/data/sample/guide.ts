/** The guides' rows: the harbour walk that starts in twenty minutes, with a party of four of whom three are here. */
import type { Sample } from "./maker.ts";
import { party } from "./parties.ts";

export function guideRows(s: Sample): void {
  const on = { program: "harbour", day: "2027-06-11", starts: "10:00" } as const;
  party(s, { ...on, name: "Luca Marino", prices: { adult: 3, child: 1 }, at: "2027-06-08 12:01", came: 3 }, "booking:marino");
  party(s, { ...on, name: "Rima Khatib", prices: { adult: 2, child: 1 }, at: "2027-06-09 17:45", came: 3 }, "booking:khatib");
  party(s, { ...on, name: "Dora Lindqvist", prices: { adult: 2 }, at: "2027-06-10 20:10", note: "One of us walks with a stick.", language: "en-US" }, "booking:lindqvist");
  party(s, { ...on, name: "Jan Petersen", prices: { adult: 1 }, at: "2027-06-11 08:55", way: "desk", method: "till" }, "booking:petersen");
}
