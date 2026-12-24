/** The list of what needs somebody, each with the hour it must be done by: the hour alone decides the order. */
import { groupBy, idOf, num, str, yes, type Row } from "../../data/rows.ts";
import { instantIn } from "../../i18n/format.ts";
import { nameOfTour, type Waiting } from "../../staff/ports/office.ts";
import type { StaffPort } from "../../staff/port.ts";
import { dayPart, firstName, isOn, nameOf, troublesOf, type Trouble } from "./plan.ts";

export type Need =
  | { kind: "few"; at: number; tour: Row }
  | { kind: "free"; at: number; tour: Row; places: number; first: Row; more: number }
  | { kind: "choosing"; at: number; tour: Row; open: number; of: number }
  | { kind: "guide"; at: number; tour: Row; trouble: Trouble }
  | { kind: "silent" | "declined"; at: number; part: Row; tour: Row | null; supplier: string; phone: string | null }
  | { kind: "request"; at: number; request: Row }
  | { kind: "notMade"; at: number; refusal: Row; title: string };
/** A supplier has three days to answer; after them somebody asks again, or calls. */
const SILENT = 3 * 86_400_000;
const at = (v: unknown): number => Date.parse(String(v));

export function needsOf(port: StaffPort, w: Waiting, suppliers: readonly Row[]): Need[] {
  const { plan } = w;
  const now = port.now();
  const zone = port.zone();
  const dayOf = (moment: string) => new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(moment));
  const me = port.me();
  const out: Need[] = [];
  if (me.can("departures", "update")) for (const tour of w.few) out.push({ kind: "few", at: at(tour["decide_at"]), tour });

  const tours = new Map([...w.offTours, ...plan.tours].map((t) => [String(t["id"]), t]));
  for (const [id, waiting] of groupBy(w.waitlist, "departure_id")) {
    const tour = tours.get(id);
    if (tour === undefined || !isOn(tour) || at(tour["sales_close_at"] ?? tour["starts_at"]) <= now) continue;
    const left = (num(tour["places"]) ?? 0) - (num(tour["booked"]) ?? 0);
    // The first whose whole party finds room; the others are behind them.
    const fits = waiting.filter((x) => (num(x["seats"]) ?? 1) <= left);
    if (fits.length > 0) out.push({ kind: "free", at: at(tour["sales_close_at"] ?? tour["starts_at"]), tour, places: left, first: fits[0]!, more: fits.length - 1 });
  }
  for (const [id, open] of groupBy(w.choosing, "departure_id")) {
    const tour = tours.get(id);
    const until = open.flatMap((b) => (str(b["choose_until"]) === null ? [] : [at(b["choose_until"])]));
    if (tour !== undefined) out.push({ kind: "choosing", at: until.length === 0 ? now : Math.min(...until), tour, open: open.length, of: w.asked.get(id) ?? open.length });
  }
  const mayPlan = me.can("departures", "update") && me.can("guides", "read");
  if (mayPlan)
    for (const tour of plan.tours) {
      if (at(tour["ends_at"]) <= now) continue;
      const trouble = troublesOf(tour, plan, dayOf, true).find((x) => x.kind !== "few");
      if (trouble !== undefined) out.push({ kind: "guide", at: at(tour["starts_at"]), tour, trouble });
    }
  for (const part of w.parts) {
    const no = part["state"] === "declined";
    if (!no && !(str(part["asked_at"]) !== null && now - Math.max(at(part["asked_at"]), str(part["new_number_at"]) === null ? 0 : at(part["new_number_at"])) >= SILENT)) continue;
    const supplier = suppliers.find((s) => idOf(s["id"]) === idOf(part["supplier_id"]));
    out.push({ kind: no ? "declined" : "silent", at: at(part["starts_at"]), part, tour: tours.get(String(part["departure_id"])) ?? null, supplier: str(part["supplier_name"]) ?? str(supplier?.["name"]) ?? "", phone: str(supplier?.["phone"]) });
  }
  for (const request of w.requests) out.push({ kind: "request", at: at(instantIn(dayPart(request["wish_on"]), "00:00", zone)), request });
  if (me.can("slot_refusals", "update")) for (const refusal of plan.refusals) if (!yes(refusal["seen"])) out.push({ kind: "notMade", at: at(instantIn(dayPart(refusal["slot_on"]), "00:00", zone)), refusal, title: str(refusal["detail"]) ?? "" });
  return out.sort((a, b) => a.at - b.at);
}
export const guideName = (w: Waiting, guide: unknown): string => firstName(nameOf(w.plan.guides, guide));
export const titleOf = (tour: Row | null): string => (tour === null ? "" : nameOfTour(tour));
