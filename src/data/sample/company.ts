/**
 * What every part of the sample stands on: the company with its meeting points, boats, suppliers, three programs, four
 * guides, the weekly timetable and five weeks of tours, two behind the clock and three ahead. A part adds its own rows to
 * these and changes the few tours its stories are about; a tour is `tour("harbour", "2027-06-12", "10:00")`.
 */
import { addDays } from "../../i18n/format.ts";
import { CLOCK, later, link, person, TODAY, type Link, type Sample } from "./maker.ts";
import { TEAM } from "./team.ts";

export type ProgramKey = "harbour" | "fjord" | "cheese";
export interface Price { key: string; label: string; de: string; price: number; adult: boolean; from?: number; to?: number }
interface Program { name: string; slug: string; kind: string; minutes: number; places: number; minimum: number | null; point: string; adultOnly?: number; keptBack: number; prices: Price[]; short: string; long: string; de: [title: string, short: string]; cost: { key: string; title: string; kind: string; supplier: string | null; basis: string; cost: number }[]; week: Record<string, string[]>; guides: string[]; vehicle: string | null; language: string }
const every = (times: string[]) => Object.fromEntries(["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((d) => [d, times]));
export const PROGRAMS: Record<ProgramKey, Program> = {
  harbour: {
    name: "Harbour walk", slug: "harbour-walk", kind: "walk", minutes: 120, places: 20, minimum: null, point: "clock", keptBack: 0, week: every(["10:00", "14:00"]), guides: ["jule", "tarek"], vehicle: null, language: "de-DE",
    short: "Two hours along the water, from the old locks to the fish market.", long: "We walk slowly and stop often: at the old locks, the shipyards and the fish market. Flat all the way, with a bench at every stop.",
    de: ["Hafenrundgang", "Zwei Stunden am Wasser, von den alten Schleusen bis zum Fischmarkt."],
    prices: [{ key: "adult", label: "Adult", de: "Erwachsene", price: 19, adult: true }, { key: "child", label: "Child 6 to 14", de: "Kind 6 bis 14", price: 9, adult: false, from: 6, to: 14 }, { key: "small", label: "Under 6, on the arm", de: "Unter 6, auf dem Arm", price: 0, adult: false, to: 5 }],
    cost: [],
  },
  fjord: {
    name: "Fjord trip with fish rolls", slug: "fjord-trip", kind: "boat", minutes: 180, places: 45, minimum: 8, point: "pier", keptBack: 4, week: { thu: ["11:00"], sat: ["11:00"], sun: ["11:00"] }, guides: ["birte", "sven"], vehicle: "janssen", language: "de-DE",
    short: "Three hours out to the lighthouse and back, with a fish roll on deck.", long: "The boat takes us past the submarine memorial to the lighthouse. On the way back there is a fish roll for everybody, or cheese for those who ask.",
    de: ["Fördefahrt mit Fischbrötchen", "Drei Stunden zum Leuchtturm und zurück, mit Fischbrötchen an Deck."],
    prices: [{ key: "adult", label: "Adult", de: "Erwachsene", price: 49, adult: true }, { key: "child", label: "Child 6 to 14", de: "Kind 6 bis 14", price: 29, adult: false, from: 6, to: 14 }],
    cost: [{ key: "boat", title: "Boat with skipper", kind: "transport", supplier: "janssen", basis: "tour", cost: 450 }, { key: "rolls", title: "Fish rolls", kind: "food", supplier: "holm", basis: "person", cost: 5.2 }],
  },
  cheese: {
    name: "Cheese and cider evening", slug: "cheese-and-cider", kind: "tasting", minutes: 150, places: 14, minimum: 6, point: "cellar", adultOnly: 18, keptBack: 0, week: { fri: ["18:00"] }, guides: ["jule"], vehicle: null, language: "de-DE",
    short: "Six cheeses from the coast and four ciders, in a cellar by the harbour.", long: "We taste our way along the coast. Tell us when you book what you do not eat.",
    de: ["Käse und Cidre am Abend", "Sechs Käse von der Küste und vier Cidres, in einem Keller am Hafen."],
    prices: [{ key: "adult", label: "Adult", de: "Erwachsene", price: 39, adult: true }],
    cost: [{ key: "cheese", title: "Cheese and cider", kind: "food", supplier: "kaesekeller", basis: "person", cost: 14.5 }],
  },
};
const POINTS = {
  clock: ["Seegarten, at the clock", "Seegartenweg", ["Right beside the tall clock, on the water side.", "Direkt neben der hohen Uhr, auf der Wasserseite."]],
  pier: ["Seegarten pier 2", "Seegartenweg", ["The second pier. Look for the blue flag.", "Die zweite Brücke. Achte auf die blaue Fahne."]],
  cellar: ["The cheese cellar", "Fischmarkt 9", ["Down the steps, the green door.", "Die Stufen hinunter, die grüne Tür."]],
} as const;
export const priceLabel = (program: ProgramKey, key: string): string => `price:${program}:${key}`;
export const tour = (program: ProgramKey, day: string, starts: string): Link => link(`tour:${program}:${day}:${starts}`);
/** The two weeks behind the clock and the three ahead, Monday to Sunday. */
export const FIRST_DAY = "2027-05-31";
export const LAST_DAY = "2027-07-04";
const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
export const weekdayOf = (day: string): string => WEEKDAYS[new Date(`${day}T12:00:00Z`).getUTCDay()]!;

export function companyRows(s: Sample): void {
  s.add("settings", {
    name: "Lotsenweg Touren", street: "Seegartenweg 4", city: "24103 Kiel", country: "DE", no_withdrawal: "1", currency: "EUR", email: "hallo@lotsenweg.example.com", phone: "0431 5550 140", tax_id: "DE999999999", weeks_ahead: 3,
    transfer_holder: "Lotsenweg Touren", transfer_iban: "DE00 0000 0000 0000 0000 00", transfer_bic: "SAMPLEDEXXX", review_ask_on: true, refund_limit: 100,
  }, "settings");
  for (const [key, [name, street, how]] of Object.entries(POINTS)) s.add("meeting_points", { name, street, postcode: "24103", town: "Kiel", how_to_find: { "en-US": how[0], "de-DE": how[1] } }, `point:${key}`);
  s.add("suppliers", { name: "Fördeschiff Janssen", kind: "transport", contact_name: "Enno Janssen", email: "janssen@example.com", phone: "0431 5550 210", language: "de-DE" }, "supplier:janssen");
  s.add("suppliers", { name: "Räucherei Holm", kind: "food", contact_name: "Silke Holm", email: "holm@example.com", phone: "0431 5550 220", language: "de-DE" }, "supplier:holm");
  s.add("suppliers", { name: "Käsekeller am Markt", kind: "food", contact_name: "Pelle Lund", email: "kaesekeller@example.com", phone: "0431 5550 230", language: "de-DE" }, "supplier:kaesekeller");
  s.add("vehicles", { name: "MS Janssen", kind: "boat", places: 45, note: "Hired with its skipper." }, "vehicle:janssen");

  const pay: Record<string, Record<string, string | boolean | null>> = {
    jule: { pay_tour: "60.00", phone: "0431 5550 151" }, tarek: { pay_hour: "24.00", phone: "0431 5550 152" }, birte: { pay_tour: "90.00", phone: "0431 5550 153", licence_no: "SK 2210", licence_by: "City of Kiel", licence_until: "2027-06-28" }, sven: { pay_guest: "3.50", phone: "0431 5550 154", freelance: true, asks: true },
  };
  for (const g of TEAM.filter((p) => p.key in pay)) s.add("guides", { name: g.name, user_id: person(g.key), email: g.email, languages: g.key === "tarek" ? ["de-DE", "en-US", "ar-EG"] : ["de-DE", "en-US"], ...pay[g.key] }, `guide:${g.key}`);

  for (const [key, p] of Object.entries(PROGRAMS) as [ProgramKey, Program][]) {
    s.add("programs", {
      name: p.name, slug: p.slug, kind: p.kind, minutes: p.minutes, places: p.places, minimum: p.minimum, languages: ["de-DE", "en-US"], meeting_point_id: link(`point:${p.point}`), age_from: p.adultOnly ?? null, part_hours: 6, kept_back: p.keptBack,
      tax_rate: 19, state: "on_sale", ...(key === "cheese" ? { names_wanted: true } : {}),
    }, `program:${key}`);
    s.add("program_texts", { program_id: link(`program:${key}`), language: "en-US", title: p.name, short: p.short, long: p.long }, `text:${key}:en-US`);
    s.add("program_texts", { program_id: link(`program:${key}`), language: "de-DE", title: p.de[0], short: p.de[1] }, `text:${key}:de-DE`);
    p.prices.forEach((x, i) => s.add("program_prices", { program_id: link(`program:${key}`), label: x.label, label_texts: { "de-DE": x.de }, age_from: x.from ?? null, age_to: x.to ?? null, price: x.price, is_adult: x.adult ? 1 : 0, position: i }, priceLabel(key, x.key)));
    p.cost.forEach((c, i) => s.add("program_parts", { program_id: link(`program:${key}`), position: i, kind: c.kind, title: c.title, source: "supplier", supplier_id: link(`supplier:${c.supplier}`), cost_basis: c.basis, cost: c.cost, needs_confirming: true }));
    for (const g of p.guides) s.add("program_guides", { program_id: link(`program:${key}`), guide_id: link(`guide:${g}`) });
    for (const [weekday, times] of Object.entries(p.week)) for (const starts of times) s.add("departure_slots", { program_id: link(`program:${key}`), weekday, starts, minutes: p.minutes, places: p.places, language: p.language, guide_id: link(`guide:${guideOf(p, weekday, starts)}`), vehicle_id: p.vehicle === null ? null : link(`vehicle:${p.vehicle}`), from_on: FIRST_DAY }, `slot:${key}:${weekday}:${starts}`);
  }
  for (let day = FIRST_DAY; day <= LAST_DAY; day = addDays(day, 1))
    for (const [key, p] of Object.entries(PROGRAMS) as [ProgramKey, Program][])
      for (const starts of p.week[weekdayOf(day)] ?? []) {
        const at = `${day} ${starts}`;
        const ends = later(at, p.minutes);
        const guide = link(`guide:${guideOf(p, weekdayOf(day), starts)}`);
        const state = ends > CLOCK ? (day === TODAY ? "going" : "planned") : day >= addDays(TODAY, -1) ? "done" : "settled";
        const label = `tour:${key}:${day}:${starts}`;
        const past = (moment: string) => (moment <= CLOCK ? moment : null);
        s.add("departures", {
          slot_id: link(`slot:${key}:${weekdayOf(day)}:${starts}`), slot_on: day, program_id: link(`program:${key}`), title: p.name, starts_at: at, ends_at: ends, language: p.language, meeting_point_id: link(`point:${p.point}`), guide_id: guide, usual_guide_id: guide,
          vehicle_id: p.vehicle === null ? null : link(`vehicle:${p.vehicle}`), places: p.places, minimum: p.minimum, kept_back: 0, state,
          // Made three weeks ahead, in the night; decided two days before, where there is something to decide; closed a day after.
          created_at: later(`${day} 02:00`, -21 * 1440), going_at: state === "planned" ? null : later(at, -2 * 1440), going_by: state === "planned" || p.minimum === null ? null : "Ole Brandt", settled_at: state === "settled" ? later(ends, 1440) : null,
        }, label);
        p.cost.forEach((c, i) => s.add("departure_parts", { departure_id: link(label), position: i, kind: c.kind, title: c.title, source: "supplier", supplier_id: link(`supplier:${c.supplier}`), cost_basis: c.basis, cost: c.cost, needs_confirming: true, state: past(later(at, -6 * 1440)) !== null ? "confirmed" : past(later(at, -7 * 1440)) !== null ? "asked" : "to_ask", asked_at: past(later(at, -7 * 1440)), answered_at: past(later(at, -6 * 1440)) }, `part:${label}:${c.key}`));
      }
}
const guideOf = (p: Program, weekday: string, starts: string): string => p.guides[(WEEKDAYS.indexOf(weekday) + (starts >= "12:00" ? 1 : 0)) % p.guides.length]!;
