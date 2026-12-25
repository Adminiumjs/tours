/** The rows of what was called off: a fjord trip of yesterday, given up for the wind, and what its guests chose. */
import { tour } from "./company.ts";
import { link, type Link, type Made, type Sample } from "./maker.ts";
import { party } from "./parties.ts";

export function calloffRows(s: Sample): void {
  s.change(tour("fjord", "2027-06-10", "11:00").to, { state: "called_off", off_cause: "weather", off_text: "Too much wind for the boat.", called_off_at: "2027-06-10 07:40", off_by: "Ole Brandt" });
  const on = { program: "fjord", day: "2027-06-10", starts: "11:00" } as const;
  const more = { choose_until: "2027-06-13 07:40", called_off_at: "2027-06-10 07:40", off_cause: "weather", off_text: "Too much wind for the boat." };
  party(s, { ...on, name: "Ines Falk", prices: { adult: 2 }, at: "2027-06-01 10:10", state: "to_choose", more }, "booking:falk");
  party(s, { ...on, name: "Tom Becker", prices: { adult: 2, child: 1 }, at: "2027-06-03 18:22", state: "to_choose", more }, "booking:becker");
  party(s, { ...on, name: "Sara Nowak", prices: { adult: 4 }, at: "2027-06-04 09:05", state: "to_choose", more }, "booking:nowak");
  party(s, { ...on, name: "Greta Jessen", prices: { adult: 2 }, at: "2027-06-06 14:48", state: "voucher", more: { ...more, voucher_at: "2027-06-10 08:20" } }, "booking:jessen");
  // Whom it was told: the guests, both suppliers and the guide, each once.
  const trip = tour("fjord", "2027-06-10", "11:00");
  const told = (kind: string, who: Made, sent_at = "2027-06-10 07:41") => s.add("messages", { kind, state: "sent", departure_id: trip, language: "de-DE", created_at: "2027-06-10 07:40", sent_at, ...who });
  for (const [key, name] of [["falk", "Ines Falk"], ["becker", "Tom Becker"], ["nowak", "Sara Nowak"], ["jessen", "Greta Jessen"]] as const) told("called_off", { booking_id: link(`booking:${key}`), customer_id: link(`guest:${name}`), to_address: String(s.of(`guest:${name}`)["email"]) });
  for (const key of ["boat", "rolls"]) {
    const part = s.change(`part:${trip.to}:${key}`, { state: "cancelled", people: 11 });
    told("part_off", { departure_part_id: part, to_address: String(s.of((s.of(part.to)["supplier_id"] as Link).to)["email"]) }, "2027-06-10 07:42");
  }
  told("guide_off", { to_address: String(s.of((s.of(trip.to)["guide_id"] as Link).to)["email"]) }, "2027-06-10 07:42");
}
