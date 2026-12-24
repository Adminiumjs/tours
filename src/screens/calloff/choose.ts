/** What a guest may still do about a tour that is called off, worked out from their own booking; and the page's own words. */
import words from "../../../translations/calloff/choose/en-US.json" with { type: "json" };
import { at, calledOff, stateOf, type Booking } from "../../data/public/booking.ts";
import { readDepartures, readNext, type Departure, type Tour } from "../../data/public/tours.ts";
import type { PublicPort } from "../../data/public/port.ts";
import { num, str, yes, type Row } from "../../data/rows.ts";
import type { MessageKey } from "../../i18n/en.ts";
import { addEnglish, useI18n, type Params, type Rich, type T } from "../../i18n/index.tsx";

addEnglish(words);
export type ChooseKey = keyof typeof words;
type Own<F extends T | Rich> = (key: ChooseKey, params?: Parameters<F>[1]) => ReturnType<F>;
/** The shared words, and beside them this page's own. */
export function useWords(): { c: Own<T>; cr: Own<Rich> } {
  const { t, rich } = useI18n();
  return { c: (key, params?: Params) => t(key as string as MessageKey, params), cr: (key, params) => rich(key as string as MessageKey, params) };
}

export type Stand =
  /** They choose now. */
  | "open"
  /** Off, and Adminium asks them within minutes. */
  | "soon"
  /** They began to take another day: `half-day` holds one, `half-open` none. */
  | "half-day" | "half-open"
  | "voucher" | "money" | "passed" | "reseller" | "moved" | "not";
export function standOf({ row }: Pick<Booking, "row">, refunds: readonly Row[]): Stand {
  const off = calledOff(row);
  switch (stateOf({ row })) {
    case "to_choose": return "open";
    case "booked": return off ? "soon" : "not";
    case "moving": return off ? "half-open" : "half-day";
    case "voucher_wanted":
    case "voucher": return "voucher";
    case "resold": return off ? "reseller" : "not";
    case "money_back": {
      // Adminium answers for whoever did not: its refund is made after the last hour they had.
      const [until, first] = [at({ row }, "choose_until"), Math.min(...refunds.map((r) => Date.parse(String(r["created_at"]))))];
      return until !== null && Number.isFinite(first) && first >= until ? "passed" : "money";
    }
    default: return "not";
  }
}

export interface Back {
  /** So much goes back the way it was paid online, onto a voucher, and by hand. */
  online: number;
  voucher: number;
  hand: number;
}
export function backOf({ payments, refunds }: Pick<Booking, "payments" | "refunds">): Back {
  const out: Back = { online: 0, voucher: 0, hand: 0 };
  const way = (method: unknown): keyof Back => (method === "online" ? "online" : method === "voucher" ? "voucher" : "hand");
  for (const p of payments) if (!yes(p["voided"])) out[way(p["method"])] += num(p["amount"]) ?? 0;
  for (const r of refunds) if (r["refund_state"] !== "not-sent") out[way(r["method"])] = Math.max(0, out[way(r["method"])] - (num(r["amount"]) ?? 0));
  return out;
}

const WEEKS = 42;
/** The days ahead with room for all of them, in the language of their tour first; the same tour is never offered again. */
export async function daysFor(port: PublicPort, tour: Tour, b: Booking, seats: number, from: string): Promise<{ fit: Departure[]; full: Departure[]; other: string | null }> {
  const all = (await readDepartures(port, [tour.id], { from, days: WEEKS })).filter((d) => d.id !== str(b.row["departure_id"]) && Date.parse(d.starts) > port.now());
  const room = (d: Departure) => d.state === "free" && (d.left === null || d.left >= seats);
  const mine = all.filter((d) => d.language === b.row["tour_language"]);
  const other = all.find((d) => room(d) && d.language !== b.row["tour_language"])?.language ?? null;
  return { fit: [...mine, ...all.filter((d) => !mine.includes(d))].filter(room).sort((x, y) => Number(!mine.includes(x)) - Number(!mine.includes(y)) || Date.parse(x.starts) - Date.parse(y.starts)), full: mine.filter((d) => !room(d) && d.state !== "closed"), other };
}
/** Whether it still has room a moment before it is taken: saves the way there and back in most cases where somebody was faster. */
export async function stillFree(port: PublicPort, tour: string, departure: string, seats: number): Promise<boolean> {
  const d = (await readNext(port, tour, 100)).find((x) => x.id === departure);
  return d === undefined || (d.state === "free" && (d.left === null || d.left >= seats));
}
