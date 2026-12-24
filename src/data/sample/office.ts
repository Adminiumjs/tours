/** The office's rows: a fjord trip with six of eight, a supplier who has been silent for four days, a school's request. */
import { tour } from "./company.ts";
import { link, type Sample } from "./maker.ts";
import { guest, party } from "./parties.ts";

export function officeRows(s: Sample): void {
  // Six of eight, to be decided by eleven o'clock.
  s.change(tour("fjord", "2027-06-13", "11:00").to, { state: "to_decide" });
  const on = { program: "fjord", day: "2027-06-13", starts: "11:00" } as const;
  party(s, { ...on, name: "Henning Brandt", prices: { adult: 2 }, at: "2027-06-02 19:12" }, "booking:brandt");
  party(s, { ...on, name: "Chiara Rossi", prices: { adult: 2, child: 1 }, at: "2027-06-05 08:40", language: "en-US" }, "booking:rossi");
  party(s, { ...on, name: "Uwe Kahl", prices: { adult: 1 }, at: "2027-06-09 21:03" }, "booking:kahl");
  // Asked on Monday, no answer since.
  s.change(`part:${tour("fjord", "2027-06-13", "11:00").to}:rolls`, { state: "asked", people: 6, asked_at: "2027-06-07 09:30", answered_at: null });
  s.add("requests", { program_id: link("program:harbour"), customer_id: guest(s, "Marta Steen"), buyer_name: "Marta Steen", email: "marta.steen@example.com", phone: "0431 5550 311", language: "de-DE", people: 24, wish_on: "2027-06-22", note: "A class of ten-year-olds. Tuesday morning would be best.", state: "new", created_at: "2027-06-10 15:20" }, "request:school");
}
