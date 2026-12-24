/**
 * What the plan says about a tour: who stands in its way, who could lead it, and what a weekly departure would make. Worked
 * out from the rows the screen holds; Adminium refuses on its own what may not be, and this only says so before.
 */
import { idOf, num, str, yes, type Row } from "../../data/rows.ts";
import { addDays, instantIn } from "../../i18n/format.ts";
import { hhmm, RUNNING, type Plan } from "../../staff/ports/office.ts";

const HOLDS = [...RUNNING, "done"];
const HELPING = ["planned", "asked", "accepted", "worked"];
const same = (a: unknown, b: unknown): boolean => idOf(a) !== null && idOf(a) === idOf(b);
const ms = (v: unknown): number => Date.parse(String(v));
export const meet = (a: Row, b: Row): boolean => ms(a["starts_at"]) < ms(b["ends_at"]) && ms(b["starts_at"]) < ms(a["ends_at"]);
/** A day as a database hands it out, without the hour some add. */
export const dayPart = (v: unknown): string => String(v ?? "").slice(0, 10);
export const isOn = (tour: Row): boolean => RUNNING.includes(String(tour["state"]));
export const nameOf = (rows: readonly Row[], id: unknown): string | null => str(rows.find((r) => same(r["id"], id))?.["name"]);
export const firstName = (name: string | null): string => (name ?? "").split(" ")[0]!;

export interface Clash {
  tour: Row;
  /** What the guide does on that one. */
  as: "leads" | "helps";
}
/** Another tour this guide is on at the same time. */
export function clashOf(guide: string, tour: Row, plan: Pick<Plan, "tours" | "helpers">): Clash | null {
  for (const other of plan.tours) {
    if (same(other["id"], tour["id"]) || !HOLDS.includes(String(other["state"])) || !meet(tour, other)) continue;
    if (same(other["guide_id"], guide)) return { tour: other, as: "leads" };
    if (plan.helpers.some((h) => same(h["departure_id"], other["id"]) && same(h["guide_id"], guide) && HELPING.includes(String(h["state"])))) return { tour: other, as: "helps" };
  }
  return null;
}
export const awayOn = (guide: string, day: string, absences: readonly Row[]): Row | null => absences.find((a) => same(a["guide_id"], guide) && dayPart(a["from_on"]) <= day && day <= dayPart(a["to_on"])) ?? null;

export type Trouble =
  | { kind: "noGuide" }
  | { kind: "declined"; guide: string }
  | { kind: "away"; guide: string; until: string }
  | { kind: "twice"; guide: string; other: Clash; helper: boolean }
  | { kind: "licence"; guide: string; until: string }
  | { kind: "few"; booked: number; minimum: number };
/** What is wrong with a tour that is still ahead, the worst first. Who reads no guides is told of nothing but the guests. */
export function troublesOf(tour: Row, plan: Plan, dayOf: (at: string) => string, knowsGuides: boolean): Trouble[] {
  if (!isOn(tour)) return [];
  const out: Trouble[] = [];
  const day = dayOf(String(tour["starts_at"]));
  const guide = idOf(tour["guide_id"]);
  if (guide === null) out.push({ kind: "noGuide" });
  else if (knowsGuides) {
    if (tour["lead_state"] === "declined") out.push({ kind: "declined", guide });
    const away = awayOn(guide, day, plan.absences);
    if (away !== null) out.push({ kind: "away", guide, until: dayPart(away["to_on"]) });
    const licence = dayPart(plan.guides.find((g) => same(g["id"], guide))?.["licence_until"]);
    if (licence !== "" && licence < day) out.push({ kind: "licence", guide, until: licence });
    const other = clashOf(guide, tour, plan);
    if (other !== null) out.push({ kind: "twice", guide, other, helper: false });
  }
  if (knowsGuides)
    for (const h of plan.helpers.filter((x) => same(x["departure_id"], tour["id"]) && HELPING.includes(String(x["state"])))) {
      const helper = String(h["guide_id"]);
      const away = awayOn(helper, day, plan.absences);
      if (away !== null) out.push({ kind: "away", guide: helper, until: dayPart(away["to_on"]) });
      const other = clashOf(helper, tour, plan);
      // Said once, on the tour they lead; two tours on which they only help say it both.
      if (other !== null && other.as === "helps") out.push({ kind: "twice", guide: helper, other, helper: true });
    }
  const [booked, minimum] = [num(tour["booked"]) ?? 0, num(tour["minimum"]) ?? 0];
  if (tour["state"] === "to_decide" && booked < minimum) out.push({ kind: "few", booked, minimum });
  return out;
}

export type Fit = "now" | "free" | "away" | "leads" | "helps" | "may-not" | "licence" | "declined";
export interface Option {
  guide: Row;
  fit: Fit;
  /** The tour in the way, for `leads` and `helps`. */
  other: Row | null;
  /** They speak the tour's language; null when nobody said what they speak. */
  speaks: boolean | null;
  /** They could change places: they lead the other tour, and its guide-to-be is free then. */
  swap: boolean;
}
export const languagesOf = (row: Row | undefined): string[] => {
  let v = row?.["languages"];
  if (typeof v === "string") {
    try {
      v = JSON.parse(v);
    } catch {
      return [];
    }
  }
  return Array.isArray(v) ? v.map(String) : [];
};
export const mayLead = (guide: unknown, program: unknown, leads: readonly Row[]): boolean => {
  const named = leads.filter((l) => same(l["program_id"], program));
  return named.length === 0 || named.some((l) => same(l["guide_id"], guide));
};
/** Every guide for one tour, with the reason: who is free first, whoever cannot last. */
export function optionsFor(tour: Row, plan: Plan, dayOf: (at: string) => string): Option[] {
  const day = dayOf(String(tour["starts_at"]));
  const mine = idOf(tour["guide_id"]);
  const base = String(tour["language"] ?? "").split("-")[0];
  const fitOf = (guide: string): [Fit, Row | null] => {
    if (mine === guide) return tour["lead_state"] === "declined" ? ["declined", null] : ["now", null];
    if (!mayLead(guide, tour["program_id"], plan.leads)) return ["may-not", null];
    const until = dayPart(plan.guides.find((g) => same(g["id"], guide))?.["licence_until"]);
    if (until !== "" && until < day) return ["licence", null];
    if (awayOn(guide, day, plan.absences) !== null) return ["away", null];
    const clash = clashOf(guide, tour, plan);
    return clash === null ? ["free", null] : [clash.as, clash.tour];
  };
  const swaps = (other: Row): boolean => {
    if (mine === null || !isOn(other) || awayOn(mine, dayOf(String(other["starts_at"])), plan.absences) !== null || !mayLead(mine, other["program_id"], plan.leads)) return false;
    // Without the tour each gives away, both have to be free for the one they take.
    const without = (id: unknown): Pick<Plan, "tours" | "helpers"> => ({ tours: plan.tours.filter((t) => !same(t["id"], id)), helpers: plan.helpers });
    return clashOf(mine, other, without(tour["id"])) === null && clashOf(String(other["guide_id"]), tour, without(other["id"])) === null;
  };
  const order: Fit[] = ["free", "now", "helps", "leads", "away", "licence", "declined", "may-not"];
  return plan.guides
    .filter((g) => yes(g["active"]) || same(g["id"], mine))
    .map((guide): Option => {
      const [fit, other] = fitOf(String(guide["id"]));
      const speaks = languagesOf(guide);
      return { guide, fit, other, speaks: speaks.length === 0 || base === "" ? null : speaks.some((l) => l.split("-")[0] === base), swap: fit === "leads" && other !== null && swaps(other) };
    })
    .sort((a, b) => order.indexOf(a.fit) - order.indexOf(b.fit) || Number(b.speaks !== false) - Number(a.speaks !== false));
}
/** Whether the boat is on another tour then. */
export const boatClash = (tour: Row, plan: Pick<Plan, "tours">): Row | null =>
  idOf(tour["vehicle_id"]) === null ? null : (plan.tours.find((t) => !same(t["id"], tour["id"]) && same(t["vehicle_id"], tour["vehicle_id"]) && HOLDS.includes(String(t["state"])) && meet(t, tour)) ?? null);

// ── what a weekly departure would make ──
export const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export const weekdayOf = (day: string): string => WEEKDAYS[(new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7]!;
export interface PreviewDay {
  day: string;
  /** The reason nothing is made that day, or null. */
  closed: string | null;
  /** `away`: made, and the guide is not there. `guide-busy` and `boat-out`: not made, as they are on another tour. */
  times: { starts: string; state: "made" | "no-guide" | "away" | "guide-busy" | "boat-out"; guide: string | null }[];
}
export interface Preview {
  days: PreviewDay[];
  aWeek: number;
  /** All of them until the end, or so far ahead as Adminium makes them. */
  all: number;
  onClosed: number;
  closedDays: number;
  noGuide: number;
  away: number;
  /** Not made, for the guide or the boat is on another tour. */
  busy: number;
  boatOut: number;
  made: number;
  /** The last day that is made now. */
  last: string;
}
export interface PreviewAsk {
  weekdays: readonly string[];
  times: readonly { starts: string; guide: string | null }[];
  from: string;
  until: string | null;
  minutes: number;
  vehicle: string | null;
  today: string;
  weeksAhead: number;
  zone: string;
}
export function previewOf(ask: PreviewAsk, plan: Pick<Plan, "tours" | "helpers" | "absences" | "closures">): Preview {
  const start = ask.from < ask.today ? ask.today : ask.from;
  const reach = addDays(ask.today, ask.weeksAhead * 7);
  const last = ask.until !== null && ask.until < reach ? ask.until : reach;
  const days: PreviewDay[] = [];
  for (let day = start; day <= last && days.length < 400; day = addDays(day, 1)) {
    const closure = plan.closures.find((c) => dayPart(c["from_on"]) <= day && day <= dayPart(c["to_on"]));
    const runs = ask.weekdays.includes(weekdayOf(day)) ? ask.times : [];
    days.push({
      day,
      closed: closure === undefined ? null : (str(closure["reason"]) ?? ""),
      times: runs.map(({ starts, guide }) => {
        const from = instantIn(day, starts, ask.zone);
        const tour: Row = { id: null, starts_at: from, ends_at: new Date(Date.parse(from) + ask.minutes * 60_000).toISOString(), vehicle_id: ask.vehicle };
        const leads = guide !== null && clashOf(guide, tour, plan)?.as === "leads";
        return { starts, guide, state: boatClash(tour, plan) !== null ? "boat-out" : leads ? "guide-busy" : guide === null ? "no-guide" : awayOn(guide, day, plan.absences) !== null ? "away" : "made" };
      }),
    });
  }
  const open = days.filter((d) => d.closed === null).flatMap((d) => d.times);
  const shut = days.filter((d) => d.closed !== null && d.times.length > 0);
  const many = (state: PreviewDay["times"][number]["state"]) => open.filter((t) => t.state === state).length;
  return {
    days, last,
    aWeek: ask.weekdays.length * ask.times.length,
    all: days.reduce((n, d) => n + d.times.length, 0),
    onClosed: shut.reduce((n, d) => n + d.times.length, 0),
    closedDays: shut.length,
    noGuide: many("no-guide"), away: many("away"), busy: many("guide-busy"), boatOut: many("boat-out"),
    made: open.length - many("boat-out") - many("guide-busy"),
  };
}
export const minutesOf = (starts: string): number => Number(hhmm(starts).slice(0, 2)) * 60 + Number(hhmm(starts).slice(3, 5));
/** A time as somebody types it: `9`, `9.30`, `930`, `14:05`. Null when it is none. */
export function timeTyped(text: string): string | null {
  const m = /^\s*(\d{1,2})(?:\s*[:.h]?\s*(\d{2}))?\s*$/.exec(text);
  if (m === null) return null;
  const [h, min] = [Number(m[1]), Number(m[2] ?? "0")];
  return h > 23 || min > 59 ? null : `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}
/** An amount as somebody types it, with a point or a comma: `6,50` is `6.50`. Null when it is none. */
export function amountTyped(text: string): string | null {
  const t = text.trim().replace(/\s/g, "").replace(/,(?=\d{1,2}$)/, ".");
  return /^\d{1,6}(\.\d{1,2})?$/.test(t) ? Number(t).toFixed(2) : null;
}

/** A supplier has three days to answer; after them somebody asks again, or calls. */
const SILENT = 3 * 86_400_000;
export function isSilent(part: Row, now: number): boolean {
  const since = Math.max(...["asked_at", "new_number_at"].map((c) => Date.parse(String(part[c] ?? "")) || 0));
  return part["state"] === "asked" && since > 0 && now - since >= SILENT;
}
