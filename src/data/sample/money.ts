/** The rows of the desk and of the money beside the tours: resellers and what they sold, private tours asked for, and money that goes back. */
import { priceLabel, PROGRAMS, tour, type ProgramKey } from "./company.ts";
import { later, link, type Made, type Sample } from "./maker.ts";
import { guest, party } from "./parties.ts";
import { LINES, PRICES, type Said } from "./words.ts";

const SELLERS = {
  hafenblick: { code: "HAFEN", collects: "us", percent: 12, email: "hafenblick@example.com", way: "reseller" },
  office: { code: "KIEL", collects: "us", percent: 15, email: "tourist.office@example.com", way: "reseller" },
  info: { code: "FOERDE", collects: "them", percent: 15, email: "foerde.info@example.com", way: "reseller" },
  nord: { code: "TAGNORD", collects: "them", percent: 20, email: "tagestouren.nord@example.com", way: "site" },
} as const;
type Seller = keyof typeof SELLERS;

function resellers(s: Sample): void {
  const add = (key: Seller, name: string, kind: string) => {
    const { code, collects, percent, email } = SELLERS[key];
    s.add("resellers", { name, kind, email, language: "de-DE", code, collects, terms: "percent", percent }, `reseller:${key}`);
  };
  add("hafenblick", "Hotel Hafenblick", "hotel");
  add("office", "Tourist office Kiel", "tourist_office");
  add("info", "Förde-Info", "tourist_office");
  add("nord", "Tagestouren Nord", "site");
}
/** One booking that came through a reseller; whoever took the money says whether it is paid here. */
function sold(s: Sample, seller: Seller, program: ProgramKey, day: string, starts: string, name: string, adult: number, child = 0, more: Made = {}): string {
  const r = SELLERS[seller];
  const label = `sold:${seller}:${day}:${name}`;
  party(s, {
    program, day, starts, name, prices: { adult, child }, at: later(`${day} ${starts}`, -3 * 1440 - 95), way: r.way, state: r.collects === "them" ? "resold" : "booked", ...(r.collects === "them" ? { paid: null } : {}), ...(more["state"] === undefined ? { came: adult + child } : {}),
    more: { reseller_id: link(`reseller:${seller}`), reseller_code: r.code, collects: r.collects, share_percent: r.percent, reseller_email: r.email, ...(r.collects === "them" ? { reseller_ref: `F-${String(4100 + (s.tables.get("bookings")?.length ?? 0) * 7)}` } : {}), ...more },
  }, label);
  return label;
}
/** The last day of May had one harbour walk more, and its resellers are settled by the month. */
const LAST_OF_MAY = ["2027-05-31", "16:00"] as const;
function lastOfMay(s: Sample): void {
  const [walk, starts] = [PROGRAMS.harbour, LAST_OF_MAY.join(" ")];
  s.add("departures", {
    program_id: link("program:harbour"), title: walk.name, starts_at: starts, ends_at: later(starts, walk.minutes), language: walk.language, meeting_point_id: link(`point:${walk.point}`), guide_id: link("guide:tarek"), usual_guide_id: link("guide:tarek"), places: walk.places, minimum: null, kept_back: 0,
    state: "settled", created_at: "2027-05-10 11:20", settled_at: later(starts, 120 + 1440),
  }, tour("harbour", ...LAST_OF_MAY).to);
  const on = (seller: Seller, name: string, adult: number, child = 0, more: Made = {}) => sold(s, seller, "harbour", ...LAST_OF_MAY, name, adult, child, more);
  on("hafenblick", "Edda Vogt", 2);
  on("hafenblick", "Kurt Ahlers", 2, 1);
  on("hafenblick", "Ida Brink", 3);
  on("office", "Lars Winkler", 1);
  const may = [
    [on("info", "Rosa Klein", 2), 38],
    [on("info", "Emil Hansen", 2, 2), 56],
    // It was sold, and on the statement; then we cancelled it, and they gave the guest the money back.
    [on("info", "Vera Lohse", 4, 0, { state: "cancelled_by_us", cancelled_by: "office", cancelled_at: "2027-06-04 10:20", cancelled_text: LINES.guideIll }), 76],
  ] as const;
  const ours = (sum: number) => Math.round(sum * 85) / 100;
  s.add("reseller_statements", { reseller_id: link("reseller:info"), month: "2027-05-01", number: 1, email: SELLERS.info.email, reseller_name: "Förde-Info", language: "de-DE", collects: "them", total_sent: may.reduce((sum, [, x]) => sum + ours(x), 0), state: "sent", sent_at: "2027-06-02 09:14", created_at: "2027-06-02 09:12" }, "statement:info:may");
  for (const [booking, sum] of may) s.add("statement_lines", { statement_id: link("statement:info:may"), booking_id: link(booking), kind: "sale", amount: ours(sum), created_at: "2027-06-02 09:12" });
}
function months(s: Sample): void {
  s.countedInMonths(() => lastOfMay(s));
  sold(s, "hafenblick", "fjord", "2027-06-03", "11:00", "Hanne Ried", 2);
  sold(s, "hafenblick", "fjord", "2027-06-05", "11:00", "Otto Fleming", 2, 1);
  sold(s, "hafenblick", "cheese", "2027-06-04", "18:00", "Lene Marx", 2);
  sold(s, "office", "harbour", "2027-06-07", "10:00", "Bruno Seidel", 2);
  sold(s, "info", "fjord", "2027-06-06", "11:00", "Asta Behn", 2);
  sold(s, "info", "harbour", "2027-06-08", "14:00", "Theo Paulsen", 1, 1);
  sold(s, "nord", "fjord", "2027-06-05", "11:00", "Clara Moll", 4);
  sold(s, "nord", "harbour", "2027-06-02", "10:00", "Finn Jacobs", 2);
}
/** Half kept and paid at the till; sent back and refused by the bank; and one on its way. */
function goesBack(s: Sample): void {
  const left = (at: string): Made => ({ cancelled_by: "guest", cancelled_at: at });
  party(s, { program: "fjord", day: "2027-06-06", starts: "11:00", name: "Greta Holm", prices: { adult: 2, child: 1 }, at: "2027-06-02 16:20", way: "desk", method: "till", state: "cancelled_part", more: left("2027-06-05 18:40") }, "money:holm");
  party(s, { program: "harbour", day: "2027-06-09", starts: "10:00", name: "Nele Brandt", prices: { adult: 2 }, at: "2027-05-29 20:02", state: "cancelled", more: left("2027-06-07 08:11") }, "money:brandt");
  s.add("refunds", { payment_id: link("paid:money:brandt"), booking_id: link("money:brandt"), amount: 38, method: "online", refund_state: "not-sent", reason: "account is closed", created_at: "2027-06-07 08:12" });
  party(s, { program: "harbour", day: "2027-06-12", starts: "14:00", name: "Per Lund", prices: { adult: 2, child: 1 }, at: "2027-06-03 11:47", state: "cancelled", more: left("2027-06-10 19:30") }, "money:lund");
  s.add("refunds", { payment_id: link("paid:money:lund"), booking_id: link("money:lund"), amount: 47, method: "online", refund_state: "pending", created_at: "2027-06-10 19:31" });
}
interface Asked { key: string; name: string; program: ProgramKey; people: number; wish: string; at: string; state: string; note?: Said; answer?: Said }
function requests(s: Sample): void {
  const ask = ({ key, name, program, people, wish, at, state, note, answer }: Asked) =>
    s.add("requests", { program_id: link(`program:${program}`), customer_id: guest(s, name), buyer_name: name, email: String(s.of(`guest:${name}`)["email"]), language: "de-DE", people, wish_on: wish, note: note ?? null, answer_text: answer ?? null, tour: PROGRAMS[program].name, state, created_at: at }, `request:${key}`);
  /** The private tour and the booking that is its offer, at the usual price for each. */
  const offer = (key: string, program: ProgramKey, at: string, starts: string, guide: string, state: string, more: Made) => {
    const [p, r] = [PROGRAMS[program], s.of(`request:${key}`)];
    const [name, people] = [String(r["buyer_name"]), Number(r["people"])];
    const begins = `${String(r["wish_on"])} ${starts}`;
    s.add("departures", { program_id: link(`program:${program}`), request_id: link(`request:${key}`), title: p.name, starts_at: begins, ends_at: later(begins, p.minutes), language: p.language, meeting_point_id: link(`point:${p.point}`), guide_id: link(`guide:${guide}`), vehicle_id: null, places: Math.max(p.places, people), minimum: p.minimum, kept_back: 0, state: "planned", created_at: at }, `private:${key}`);
    s.add("bookings", { customer_id: link(`guest:${name}`), request_id: link(`request:${key}`), program_id: link(`program:${program}`), departure_id: link(`private:${key}`), way: "request", state, buyer_name: name, email: String(r["email"]), language: "de-DE", seats: people, tour: p.name, created_at: at, ...more }, `offer:${key}`);
    const adult = p.prices.find((x) => x.adult)!;
    s.add("booking_lines", { booking_id: link(`offer:${key}`), customer_id: link(`guest:${name}`), program_id: link(`program:${program}`), price_id: link(priceLabel(program, adult.key)), label: PRICES[adult.key], price: adult.price, qty: people, seats_each: 1, is_adult: 1, tax_rate: 19, tax_way: "normal" });
  };
  ask({ key: "nord", name: "Nora Lichter", program: "cheese", people: 12, wish: "2027-06-16", at: "2027-06-08 11:05", state: "offered", note: LINES.outing });
  offer("nord", "cheese", "2027-06-10 16:40", "18:00", "jule", "offered", { offer_until: "2027-06-12 16:40" });
  ask({ key: "chor", name: "Anna Chorin", program: "harbour", people: 18, wish: "2027-06-23", at: "2027-06-04 10:20", state: "offered" });
  offer("chor", "harbour", "2027-06-07 09:02", "17:00", "jule", "awaiting_transfer", { transfer_ok: true, offer_until: "2027-06-09 09:02", pay_by: "2027-06-14 09:02", acknowledged: true, acknowledged_at: "2027-06-07 12:30" });
  ask({ key: "raabe", name: "Karin Raabe", program: "cheese", people: 9, wish: "2027-06-04", at: "2027-06-01 08:44", state: "declined", answer: LINES.notThen });
  ask({ key: "markt", name: "Jens Markwardt", program: "harbour", people: 14, wish: "2027-06-30", at: "2027-06-02 16:31", state: "lapsed" });
}
export function moneyRows(s: Sample): void {
  resellers(s);
  months(s);
  goesBack(s);
  requests(s);
}
