/** What the desk has typed so far, and what may be sold with it. Kept while somebody looks at another page; gone with the tab. */
import { tidy } from "../../i18n/format.ts";
import { idOf, num, str, type Row } from "../../data/rows.ts";
import { createStore } from "../../state/store.ts";
import { newSale, type DeskParty, type Room, type Sale } from "../../staff/ports/money.ts";

export type How = "link" | "till" | "reseller";
export interface Typed {
  day: string | null;
  tour: string | null;
  /** How many at each price, by its id. */
  counts: Record<string, number>;
  name: string;
  contact: string;
  /** Null: as the guest on file, or the tour, says. */
  language: string | null;
  note: string | null;
  how: How;
  receipt: string;
  /** Who has the money, for `reseller`; who sent them, for the other two. */
  reseller: string;
  sentBy: string;
  ref: string;
  /** Lower the places kept back by those sold to a booking site. */
  lower: boolean;
}
export const EMPTY: Typed = { day: null, tour: null, counts: {}, name: "", contact: "", language: null, note: null, how: "link", receipt: "", reseller: "", sentBy: "", ref: "", lower: true };
/** What became of the last one, said above the empty form. */
export type Done = { what: "sent"; to: string; until: string; booking: string } | { what: "ranOut"; name: string; seats: number } | { what: "booked" | "late"; name: string; seats: number; booking: string; keptFailed: boolean };
export const desk = createStore<{ typed: Typed; sale: Sale; done: Done | null }>({ typed: EMPTY, sale: newSale(), done: null });
export const write = (patch: Partial<Typed>): void => desk.set((s) => ({ typed: { ...s.typed, ...patch }, done: null }));
/** The next party: the same day and tour, nobody on it yet. */
export const next = (done: Done | null): void => desk.set((s) => ({ typed: { ...EMPTY, day: s.typed.day, tour: s.typed.tour }, sale: newSale(), done }));
/** A link that ran out, filled in again as it was: sent once more it is a new offer. */
export const again = (booking: Row, lines: readonly Row[], day: string | null): void =>
  desk.set(() => ({
    sale: newSale(),
    done: { what: "ranOut", name: str(booking["buyer_name"]) ?? "", seats: num(booking["seats"]) ?? 0 },
    typed: { ...EMPTY, day, tour: idOf(booking["departure_id"]), counts: Object.fromEntries(lines.flatMap((l) => (idOf(l["price_id"]) === null ? [] : [[String(l["price_id"]), num(l["qty"]) ?? 0]]))), name: str(booking["buyer_name"]) ?? "", contact: str(booking["email"]) ?? str(booking["phone"]) ?? "", language: str(booking["language"]), note: str(booking["note"]), sentBy: idOf(booking["reseller_id"]) ?? "" },
  }));
export const isTyped = (t: Typed): boolean => t.name.trim() !== "" || t.contact.trim() !== "" || Object.values(t.counts).some((n) => n > 0);

/** An address, a phone number, or neither. */
export function contactOf(text: string): { email: string | null; phone: string | null; wrong: boolean } {
  const t = text.trim();
  if (t === "") return { email: null, phone: null, wrong: false };
  if (t.includes("@")) return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(t) ? { email: t.toLowerCase(), phone: null, wrong: false } : { email: null, phone: null, wrong: true };
  return /^[+\d][\d\s()/.-]*$/.test(t) && t.replace(/\D/g, "").length >= 5 ? { email: null, phone: t, wrong: false } : { email: null, phone: null, wrong: true };
}

/** `open`: every way to pay. `closed`: booking on the page is over, the till still sells. `late`: the tour has begun or is over. */
export const saleTime = (tour: Row, now: number): "open" | "closed" | "late" =>
  now >= Date.parse(String(tour["starts_at"])) ? "late" : now >= Date.parse(String(tour["sales_close_at"] ?? tour["starts_at"])) - 60_000 ? "closed" : "open";

export interface Party {
  prices: { price: Row; qty: number }[];
  seats: number;
  adults: number;
  total: number;
}
export function partyOf(prices: readonly Row[], counts: Record<string, number>): Party {
  const list = prices.map((price) => ({ price, qty: counts[String(price["id"])] ?? 0 })).filter((p) => p.qty > 0);
  const add = (of: (p: Row) => number) => list.reduce((sum, p) => sum + p.qty * of(p.price), 0);
  return { prices: list, seats: add((p) => num(p["seats"]) ?? 1), adults: add((p) => num(p["is_adult"]) ?? 0), total: tidy(add((p) => num(p["price"]) ?? 0)) };
}
/** To how many the kept places go down: as many as the party does not find free, or all of its places when a booking site sold them. */
export function keptAfter(room: Room, seats: number, site: boolean): number {
  const over = Math.max(0, seats - room.free);
  return Math.max(0, room.kept - (site ? Math.max(over, Math.min(seats, room.kept)) : over));
}

export type Problem = "tour" | "people" | "adult" | "room" | "contact" | "contactWrong" | "receipt" | "reseller" | "closed";
export interface Asked { typed: Typed; tour: Row | null; party: Party; room: Room; time: "open" | "closed" | "late"; texts: boolean }
/** What is still missing before it can be sent, in the order somebody fills it in. */
export function problemsOf({ typed: t, tour, party, room, time, texts }: Asked): Problem[] {
  if (tour === null) return ["tour"];
  const { email, phone, wrong } = contactOf(t.contact);
  const out: Problem[] = [];
  if (party.seats === 0) out.push("people");
  else if (party.adults === 0) out.push("adult");
  else if (party.seats > room.free + room.kept) out.push("room");
  if (t.how === "link" && time !== "open") out.push("closed");
  if (t.how !== "reseller" && time !== "late") {
    if (wrong) out.push("contactWrong");
    else if (t.how === "link" && email === null && (phone === null || !texts)) out.push("contact");
  }
  if (t.how === "till" && party.total > 0 && t.receipt.trim() === "") out.push("receipt");
  if (t.how === "reseller" && t.reseller === "") out.push("reseller");
  return out;
}
/** The booking as the form holds it. A tour that is over sends no mail, so it asks for no address and keeps none. */
export function deskParty({ typed: t, tour, party, time }: Asked, resellers: readonly Row[], language: string): DeskParty {
  const { email, phone } = t.how === "reseller" || time === "late" ? { email: null, phone: null } : contactOf(t.contact);
  const who = resellers.find((r) => String(r["id"]) === (t.how === "reseller" ? t.reseller : t.sentBy));
  return {
    tour: tour!, name: t.name.trim(), email, phone, language, prices: party.prices, note: str(t.note),
    ...(who === undefined ? {} : { reseller: { code: String(who["code"]), ref: t.how === "reseller" ? str(t.ref) : null, site: who["kind"] === "site" } }),
  };
}

export type Reading = { key: "free" | "then" | "from" | "now" | "needs"; keep: number; at: string | null };
/** What is said on the phone about cancelling, from the hours of this tour and the shares of its program, as it stands now. */
export function readingOf(tour: Row, program: Row, now: number): Reading[] {
  const [free, part] = [str(tour["free_until"]), str(tour["part_until"])];
  const [middle, late] = [num(program["part_keep"]) ?? 50, num(program["late_keep"]) ?? 100];
  const ahead = (x: string | null): x is string => x !== null && Date.parse(x) > now;
  const middleAhead = ahead(part) && (free === null || Date.parse(part) > Date.parse(free));
  const out: Reading[] = [];
  if (ahead(free)) {
    out.push({ key: "free", keep: 0, at: free });
    out.push({ key: "then", keep: middleAhead ? middle : late, at: null });
  } else out.push({ key: "now", keep: middleAhead ? middle : late, at: null });
  if (middleAhead) out.push({ key: "from", keep: late, at: part });
  if ((num(tour["minimum"]) ?? 0) > 1 && num(tour["enough"]) !== 1) out.push({ key: "needs", keep: num(tour["minimum"])!, at: null });
  return out;
}
