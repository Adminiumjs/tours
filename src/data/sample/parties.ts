/** One party as the sample writes it: the guest, the booking, its prices and what was paid, all saying the same. */
import { mailShown } from "../hints.ts";
import { ledBy, PROGRAMS, priceLabel, tour, type ProgramKey } from "./company.ts";
import { CLOCK, later, link, type Link, type Made, type Sample } from "./maker.ts";
import { PRICES, type Said } from "./words.ts";

export interface PartyMade {
  program: ProgramKey;
  day: string;
  starts: string;
  name: string;
  /** How many at each price of the program (`{ adult: 2, child: 1 }`). */
  prices: Record<string, number>;
  /** When it was booked, on the wall; two days before the tour where nothing is said. */
  at?: string;
  state?: string;
  way?: string;
  /** Paid in full, unless it says how much; null for nothing yet. */
  paid?: number | null;
  method?: "online" | "bank" | "till" | "voucher";
  /** How many of them came. */
  came?: number;
  language?: string;
  note?: Said;
  more?: Made;
}
const mailOf = (name: string) => `${name.normalize("NFD").replace(/[^A-Za-z ]/g, "").trim().toLowerCase().replaceAll(" ", ".")}@example.com`;
/** The guest of that name; the same one when they book again. */
export function guest(s: Sample, name: string, language = "de-DE"): Link {
  const label = `guest:${name}`;
  try {
    s.of(label);
    return link(label);
  } catch {
    return s.add("customers", { name, email: mailOf(name), language }, label);
  }
}
export function party(s: Sample, p: PartyMade, label?: string): Link {
  const { program, day, starts, name, prices, language = "de-DE", way = "own_page", state = "booked" } = p;
  const [who, at] = [guest(s, name, language), p.at ?? later(`${day} ${starts}`, -2 * 1440 - 35)];
  const lines = PROGRAMS[program].prices.filter((x) => (prices[x.key] ?? 0) > 0).map((x) => ({ x, qty: prices[x.key]! }));
  const total = lines.reduce((sum, { x, qty }) => sum + qty * x.price, 0);
  const seats = lines.reduce((sum, { qty }) => sum + qty, 0);
  const booking = s.add("bookings", {
    customer_id: who, program_id: link(`program:${program}`), departure_id: tour(program, day, starts), way, buyer_name: name, email: mailOf(name), mail_shown: mailShown(mailOf(name)), language, note: p.note ?? null, seats, acknowledged: true, acknowledged_at: at, created_at: at, state, tour: PROGRAMS[program].name, ...p.more,
  }, label);
  for (const { x, qty } of lines) s.add("booking_lines", { booking_id: booking, customer_id: who, program_id: link(`program:${program}`), price_id: link(priceLabel(program, x.key)), label: PRICES[x.key], price: x.price, qty, seats_each: 1, is_adult: x.adult ? 1 : 0, tax_rate: 19, tax_way: "normal" });
  const paid = p.paid === undefined ? total : p.paid;
  if (paid !== null && paid > 0) s.add("payments", { booking_id: booking, customer_id: who, amount: paid, method: p.method ?? "online", till_receipt: p.method === "till" ? `K-${String(1000 + (s.tables.get("payments")?.length ?? 0))}` : null, paid_at: later(at, 3), created_at: later(at, 3) }, label === undefined ? undefined : `paid:${label}`);
  if (p.came !== undefined && p.came > 0) s.add("arrivals", { booking_id: booking, customer_id: who, departure_id: tour(program, day, starts), people: p.came, made_by: ledBy(program, day, starts), came_at: [later(`${day} ${starts}`, -8), CLOCK].sort()[0]!, created_at: [later(`${day} ${starts}`, -8), CLOCK].sort()[0]! });
  return booking;
}
