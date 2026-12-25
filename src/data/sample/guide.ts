/** The guides' rows: the harbour walk that starts in twenty minutes, with a party of four of whom three are here. */
import { tour } from "./company.ts";
import { link, type Sample } from "./maker.ts";
import { party } from "./parties.ts";
import { LINES } from "./words.ts";

export function guideRows(s: Sample): void {
  const on = { program: "harbour", day: "2027-06-11", starts: "10:00" } as const;
  party(s, { ...on, name: "Luca Marino", prices: { adult: 3, child: 1 }, at: "2027-06-08 12:01", came: 3 }, "booking:marino");
  party(s, { ...on, name: "Rima Khatib", prices: { adult: 2, child: 1 }, at: "2027-06-09 17:45", came: 3 }, "booking:khatib");
  party(s, { ...on, name: "Dora Lindqvist", prices: { adult: 2 }, at: "2027-06-10 20:10", note: LINES.stick, language: "en-US" }, "booking:lindqvist");
  party(s, { ...on, name: "Jan Petersen", prices: { adult: 1 }, at: "2027-06-11 08:55", way: "desk", method: "till" }, "booking:petersen");
  // In the afternoon: a family with a baby, and something the guide has to know.
  party(s, { ...on, starts: "14:00", name: "Mia Sommer", prices: { adult: 2, small: 1 }, at: "2027-06-09 19:20", note: LINES.pram }, "booking:sommer");
  // On Sunday week there are two of them.
  s.add("departure_guides", { departure_id: tour("fjord", "2027-06-20", "11:00"), guide_id: link("guide:sven"), role: "helper", state: "accepted" });
}
