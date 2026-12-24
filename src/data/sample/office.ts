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
  // The boat knows of six; for the Saturday after, the kitchen has said yes to six and eight are booked by now.
  s.change(`part:${tour("fjord", "2027-06-13", "11:00").to}:boat`, { people: 6 });
  s.change(`part:${tour("fjord", "2027-06-19", "11:00").to}:rolls`, { state: "confirmed", people: 6, asked_at: "2027-06-08 09:30", answered_at: "2027-06-08 14:20" });
  s.add("departure_notes", { departure_id: tour("fjord", "2027-06-13", "11:00"), text: "Janssen wants us on board at 10:45.", made_by: "Ole Brandt", created_at: "2027-06-08 14:05" });
  s.change(`part:${tour("fjord", "2027-06-19", "11:00").to}:boat`, { state: "confirmed", people: 6, asked_at: "2027-06-08 09:30", answered_at: "2027-06-08 10:05" });
  // Sven is asked before a tour is his, and has not said yes yet.
  s.change(tour("fjord", "2027-06-17", "11:00").to, { guide_id: link("guide:sven"), lead_state: "asked" });
  // Jule leads the walk at ten and was put down as a helper on the fjord at eleven.
  s.add("departure_guides", { departure_id: tour("fjord", "2027-06-19", "11:00"), guide_id: link("guide:jule"), role: "helper", state: "planned" });
  // A week off for Tarek, not handed over yet.
  s.add("guide_absences", { guide_id: link("guide:tarek"), from_on: "2027-06-26", to_on: "2027-07-02", reason: "holiday" });
  s.add("requests", { program_id: link("program:harbour"), customer_id: guest(s, "Marta Steen"), buyer_name: "Marta Steen", email: "marta.steen@example.com", phone: "0431 5550 311", language: "de-DE", people: 24, wish_on: "2027-06-22", note: "A class of ten-year-olds. Tuesday morning would be best.", state: "new", created_at: "2027-06-10 15:20" }, "request:school");
}
