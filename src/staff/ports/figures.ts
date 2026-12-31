/**
 * What a tour, a guide and a month brought and cost, and the company's first steps.
 *
 * A figure is worked out from the rows that stand beside it on the page, so that its lines always come to its sum. Money
 * follows the day of the tour in the company's own zone, whenever it was paid. What nobody knows yet (a price nobody
 * entered, a tour nobody has bought) is no nought: it stays out of the sums, and the page says so.
 */
import { idOf, num, str, yes, type Row } from "../../data/rows.ts";
import { addDays, dayIn, instantIn, tidy, timeIn } from "../../i18n/format.ts";
import { noWithdrawal } from "../../legal/withdrawal.ts";
import type { Condition, StaffPort } from "../port.ts";
import { emptied, isMadeUp } from "../../data/sample/made-up.ts";
import { handOver } from "./paper.ts";

export interface LeftOver {
  sales: number;
  commissions: number;
  parts: number;
  pay: number;
  profit: number;
}
/** As Adminium works it out on the tour itself; a screen adds nothing up. */
export const leftOver = (tour: Row): LeftOver => ({
  sales: num(tour["sales"]) ?? 0,
  commissions: num(tour["commissions"]) ?? 0,
  parts: num(tour["parts_cost"]) ?? 0,
  pay: (num(tour["pay"]) ?? 0) + (num(tour["helpers_pay"]) ?? 0),
  profit: num(tour["profit"]) ?? 0,
});

// ── reading many rows ──
const MOST = 1000;
/**
 * Some columns of many rows, a thousand at a time: a month of a large company is a handful of questions. The data route hands
 * out two hundred whole rows at once and would take ten times as long. The person's own rights hold here as there.
 */
export async function manyRows(port: StaffPort, table: string, columns: readonly string[], where: readonly Condition[]): Promise<Row[]> {
  if (where.some((w) => w.op === "in" && (w.value as unknown[]).length === 0)) return [];
  if (port.source === "sample") return port.rows(table, { where: [...where] });
  const at = await port.place(table);
  const out: Row[] = [];
  for (;;) {
    const last = out.at(-1)?.["id"];
    const after = last === undefined ? [] : [{ column: "id", op: "gt", value: Number.isFinite(Number(last)) ? Number(last) : last }];
    const { result } = await port.call<{ result: { rows: Row[] } }>("POST", "/api/v1/widget-data/query", {
      descriptor: { connectionId: at.connectionId, source: { name: at.table }, shape: "record-list", select: ["id", ...columns], filters: [...where, ...after], orderBy: [{ column: "id", dir: "asc" }], limit: MOST },
      // Adminium keeps an answer for half a minute, by what was asked: every look is a new one.
      params: { asked: `${String(port.now())}-${String(Math.random())}` },
    });
    out.push(...result.rows.map((row) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, typeof v === "number" && (k === "id" || k.endsWith("_id")) ? String(v) : v]))));
    if (result.rows.length < MOST) return out;
  }
}
/** Amounts added up without the crumbs of a computer's sums. */
export const add = (list: readonly number[]): number => tidy(list.reduce((s, n) => s + n, 0));
const n = (row: Row, column: string): number => num(row[column]) ?? 0;

// ── which days ──
/** Days, the first and the last of them in it. */
export interface Span {
  from: string;
  to: string;
}
export const monthOf = (day: string): string => day.slice(0, 7);
export const monthSpan = (month: string): Span => ({ from: `${month}-01`, to: addDays(`${addDays(`${month}-28`, 4).slice(0, 7)}-01`, -1) });
export const monthBefore = (month: string): string => monthOf(addDays(`${month}-01`, -1));
const today = (port: StaffPort): string => dayIn(new Date(port.now()).toISOString(), port.zone());
/** From midnight to midnight on the company's own clock, also where the clocks change in between. */
const within = (port: StaffPort, { from, to }: Span, column = "starts_at"): Condition[] => [
  { column, op: "gte", value: instantIn(from, "00:00", port.zone()) },
  { column, op: "lt", value: instantIn(addDays(to, 1), "00:00", port.zone()) },
];
export interface Compared {
  span: Span;
  /** The same days of the month before. */
  before: Span;
  /** The month still runs: only whole days that are over count, or a quiet morning would look like a bad month. */
  soFar: boolean;
}
export function comparedIn(month: string, now: string): Compared | null {
  const whole = monthSpan(month);
  const last = monthSpan(monthBefore(month));
  if (month > monthOf(now) || now === whole.from) return null;
  if (month < monthOf(now)) return { span: whole, before: last, soFar: false };
  const to = addDays(now, -1);
  const same = `${monthBefore(month)}${to.slice(7)}`;
  return { span: { from: whole.from, to }, before: { from: last.from, to: same > last.to ? last.to : same }, soFar: true };
}

/** A long time month by month, three at once: Adminium answers so many questions a minute, and hands out so many rows at once. */
export async function addSpans<V>({ from, to }: Span, read: (span: Span) => Promise<V[]>): Promise<V[]> {
  const months: Span[] = [];
  for (let at = from; at <= to; at = addDays(monthSpan(monthOf(at)).to, 1)) months.push({ from: at, to: monthSpan(monthOf(at)).to < to ? monthSpan(monthOf(at)).to : to });
  const out: V[][] = [];
  for (let i = 0; i < months.length; i += 3) out.push(...(await Promise.all(months.slice(i, i + 3).map(read))));
  return out.flat();
}

// ── one tour ──
const TOUR = ["title", "program_id", "guide_id", "slot_id", "request_id", "starts_at", "ends_at", "state", "off_cause", "decide_at", "places", "minimum", "booked", "came", "enough", "private", "sales", "commissions", "parts_cost", "pay_tour", "pay_hour", "pay_guest", "hours", "pay", "helpers_pay", "profit", "pay_waits", "settled_at"];
const PART = ["departure_id", "title", "kind", "source", "supplier_id", "supplier_name", "cost_basis", "group_of", "cost", "confirmed_cost", "confirmed_basis", "people", "heads", "cost_now", "state", "asked_at", "answered_at"];
const BOOKING = ["departure_id", "ref", "state", "way", "seats", "came", "total", "earned", "paid", "refunded", "due", "give_back", "voucher_amount", "commission", "share_percent", "reseller_id", "collects", "to_settle", "starts_at"];
/** Whoever is on the tour and paid, or will. */
export const ON_BOARD = ["booked", "moving", "resold"];
/** A place somebody holds without having bought it yet. */
const WAITING = ["held", "offered", "awaiting_transfer"];
/** Gone, and part of the price may have stayed. */
export const KEPT = ["cancelled_part", "cancelled_late", "cancelled_by_us"];
const CHOOSING = ["to_choose", "voucher_wanted", "voucher", "money_back"];

export interface PartCost {
  part: Row;
  /** Null when nobody entered a price. */
  amount: number | null;
  /** How many it is counted for. */
  heads: number;
  /** False on a tour that did not run, for what nobody had been asked for: nobody bills that. */
  owed: boolean;
}
/** `empty`: nobody was on it, so it did not run. It cost what a supplier had said yes to, and nothing else. */
export type Kind = "real" | "planned" | "off" | "empty";
export interface TourFigure {
  id: string;
  tour: Row;
  kind: Kind;
  guests: number;
  sales: number;
  commissions: number;
  parts: PartCost[];
  /** The guide's, counted with who came; before the tour with who is booked. */
  pay: number;
  helpers: number;
  /** What is left; null while that cannot be said. */
  left: number | null;
  /** `costs`: nobody entered any. `unsold`: a tour ahead that nobody has bought yet. */
  unknown: "costs" | "unsold" | null;
  /** Parts nobody gave a price: what is left is that much less. */
  unpriced: number;
  /** Of the sales, not paid by a guest; not handed over by a reseller. */
  unpaid: number;
  atReseller: number;
  /** Of a tour called off: what guests may still take back. */
  mayGoBack: number;
  bookings: Row[];
}
const ASKED = ["asked", "confirmed"];
/** What a part costs, as the app works it out on the part itself; one that nobody was asked for counts with today's guests. */
export function costOfPart(part: Row, booked: number, ran: boolean): PartCost {
  const [cost, agreed] = [num(part["cost"]), num(part["confirmed_cost"])];
  const heads = ["not_needed", "to_ask"].includes(String(part["state"])) ? booked : n(part, "people");
  const asked = ASKED.includes(String(part["state"])) || str(part["asked_at"]) !== null || agreed !== null;
  if (!ran && !asked) return { part, amount: 0, heads: 0, owed: false };
  const by = (amount: number, basis: unknown): number => (basis === "person" ? amount * heads : basis === "group" ? amount * Math.ceil(heads / (num(part["group_of"]) ?? 1)) : amount);
  const amount = agreed !== null ? by(agreed, part["confirmed_basis"] === "person" ? "person" : "all") : cost === null ? null : by(cost, part["cost_basis"]);
  return { part, amount: amount === null ? null : add([amount]), heads, owed: true };
}
/** A supplier said yes or sent a bill: owed, though nobody came. The part counts the same way (`cost_now`). */
const billed = (part: Row): boolean => part["state"] === "confirmed" || num(part["confirmed_cost"]) !== null;
export function figureOf(tour: Row, parts: readonly Row[], bookings: readonly Row[], planned: readonly Row[], now: number): TourFigure {
  const over = ["done", "settled"].includes(String(tour["state"])) || Date.parse(String(tour["ends_at"])) <= now;
  // Adminium ends an empty tour as not run within minutes of its start; until then it is one here already.
  const nobody = tour["state"] !== "settled" && over && n(tour, "booked") <= 0 && n(tour, "came") <= 0;
  const kind: Kind = tour["state"] === "called_off" ? "off" : tour["state"] === "not_run" || nobody ? "empty" : over ? "real" : "planned";
  const guests = kind === "off" ? 0 : n(tour, "booked");
  const ran = kind === "planned" || (kind === "real" && guests > 0);
  // The parts of a weekly tour are copied onto it days before it runs: until then its program says what it will need.
  const list = kind === "empty" ? parts.filter(billed).map((p) => costOfPart(p, 0, false)) : (parts.length === 0 && kind === "planned" ? planned.map((p): Row => ({ ...p, state: "to_ask" })) : parts).map((p) => costOfPart(p, guests, ran));
  const [sales, commissions, helpers] = [n(tour, "sales"), n(tour, "commissions"), kind === "empty" ? 0 : n(tour, "helpers_pay")];
  const pay = kind === "planned" ? add([n(tour, "pay_tour"), n(tour, "pay_hour") * n(tour, "hours"), n(tour, "pay_guest") * Math.max(guests, n(tour, "came"))]) : kind === "empty" ? 0 : n(tour, "pay");
  const costs = list.filter((p) => p.amount !== null);
  const nothing = pay === 0 && helpers === 0 && costs.length === 0;
  const unknown = kind === "planned" && sales === 0 ? "unsold" : ran && (nothing || (parts.length === 0 && planned.length > 0 && kind === "real")) ? "costs" : null;
  const sum = (rows: readonly Row[], column: string) => add(rows.map((b) => Math.max(0, n(b, column))));
  return {
    id: String(tour["id"]), tour, kind, guests, sales, commissions, parts: list, pay, helpers, unknown, bookings: [...bookings],
    left: unknown === null ? add([sales, -commissions, -pay, -helpers, ...costs.map((p) => -p.amount!)]) : null,
    unpriced: list.length - costs.length,
    unpaid: kind === "off" ? 0 : sum(bookings.filter((b) => b["state"] === "booked" || b["state"] === "moving"), "due"),
    atReseller: sum(bookings.filter((b) => b["collects"] === "them"), "to_settle"),
    mayGoBack: add(bookings.map((b) => (b["state"] === "to_choose" ? n(b, "voucher_amount") : n(b, "give_back")))),
  };
}

export interface Tours {
  /** The tours that say something: with guests, private, called off with somebody booked, or with a bill to pay. */
  shown: TourFigure[];
  /** Tours nobody booked. */
  empty: TourFigure[];
  /** Whoever was on one of these and is on another day now. */
  moved: Row[];
}
export async function readTours(port: StaffPort, span: Span): Promise<Tours> {
  const when = within(port, span);
  const [tours, parts, bookings, plan] = await Promise.all([
    manyRows(port, "departures", TOUR, when), manyRows(port, "departure_parts", PART, when), manyRows(port, "bookings", BOOKING, [...when, { column: "state", op: "in", value: [...ON_BOARD, ...WAITING, ...KEPT, ...CHOOSING, "cancelled"] }]),
    manyRows(port, "program_parts", ["program_id", "title", "kind", "source", "supplier_id", "cost_basis", "group_of", "cost"], []),
  ]);
  const under = (rows: readonly Row[], column: string) => {
    const out = new Map<string, Row[]>();
    for (const r of rows) {
      const key = String(r[column]);
      const list = out.get(key);
      if (list === undefined) out.set(key, [r]);
      else list.push(r);
    }
    return out;
  };
  const [p, b, q] = [under(parts, "departure_id"), under(bookings, "departure_id"), under(plan, "program_id")];
  const off = tours.filter((t) => t["state"] === "called_off").map((t) => String(t["id"]));
  const moved: Row[] = [];
  for (let i = 0; i < off.length; i += 200) moved.push(...(await manyRows(port, "bookings", ["moving_from_id", "departure_id", "state", "seats", "new_day"], [{ column: "moving_from_id", op: "in", value: off.slice(i, i + 200) }, { column: "new_day", op: "eq", value: 1 }])));
  const left = new Set(moved.map((m) => String(m["moving_from_id"])));
  const all = tours.map((t) => figureOf(t, p.get(String(t["id"])) ?? [], b.get(String(t["id"])) ?? [], q.get(String(t["program_id"])) ?? [], port.now()));
  const says = (f: TourFigure): boolean =>
    f.guests > 0 || f.sales !== 0 || (f.kind !== "empty" && idOf(f.tour["request_id"]) !== null) || (f.kind !== "planned" && f.parts.some((x) => x.owed && x.amount !== 0)) || (f.kind === "off" && (left.has(f.id) || f.bookings.some((x) => x["state"] !== "cancelled")));
  return { shown: all.filter(says), empty: all.filter((f) => !says(f)), moved };
}
export interface Total {
  sum: number;
  tours: number;
  /** Left out, for their costs are not entered; and what those sold for. */
  unknown: number;
  unknownSales: number;
}
/** What is left of the tours that ran (or were called off), or of those ahead. */
export function totalOf(list: readonly TourFigure[], ahead: boolean): Total {
  const mine = list.filter((f) => (f.kind === "planned") === ahead);
  const [known, not] = [mine.filter((f) => f.left !== null), mine.filter((f) => f.unknown === "costs")];
  return { sum: add(known.map((f) => f.left!)), tours: known.length, unknown: not.length, unknownSales: add(not.map((f) => f.sales)) };
}

/** What stands beside the figures of one tour in words: names, and who else led it. */
export interface TourMore {
  /** Cancelled, and part of the price stayed. */
  kept: Row[];
  resellers: { id: string; name: string | null; percent: number | null; of: number; amount: number }[];
  guide: string | null;
  helpers: { name: string | null; state: string }[];
}
export async function readMore(port: StaffPort, f: TourFigure): Promise<TourMore> {
  const mine: Condition = { column: "departure_id", op: "eq", value: f.id };
  const sold = f.bookings.filter((b) => idOf(b["reseller_id"]) !== null && n(b, "commission") !== 0);
  const [kept, resellers, guides, helpers] = await Promise.all([
    port.rows("bookings", { where: [mine, { column: "state", op: "in", value: KEPT }], order: "id.asc" }),
    sold.length === 0 ? [] : port.rows("resellers", { where: [{ column: "id", op: "in", value: [...new Set(sold.map((b) => b["reseller_id"]))] }] }),
    port.rows("guides"),
    port.rows("departure_guides", { where: [mine] }),
  ]);
  const name = (id: unknown): string | null => str(guides.find((g) => idOf(g["id"]) === idOf(id))?.["name"]);
  const by = new Map<string, Row[]>();
  // A share that was changed counts for the bookings after it: those stand on a line of their own.
  for (const b of sold) by.set(`${String(b["reseller_id"])}/${String(num(b["share_percent"]))}`, [...(by.get(`${String(b["reseller_id"])}/${String(num(b["share_percent"]))}`) ?? []), b]);
  return {
    kept: kept.filter((b) => n(b, "earned") > 0),
    resellers: [...by].map(([key, list]) => ({ id: key, name: str(resellers.find((r) => idOf(r["id"]) === idOf(list[0]!["reseller_id"]))?.["name"]), percent: num(list[0]!["share_percent"]), of: add(list.map((b) => n(b, "earned"))), amount: add(list.map((b) => n(b, "commission"))) })),
    guide: name(f.tour["guide_id"]),
    helpers: helpers.filter((h) => h["state"] !== "declined").map((h) => ({ name: name(h["guide_id"]), state: String(h["state"]) })),
  };
}
/** What further guides get for this tour, all of them together. */
export const saveHelpersPay = (port: StaffPort, tour: string, amount: number): Promise<Row> => port.update("departures", tour, { helpers_pay: amount });
/** What a supplier billed for a tour that did not run; nothing is an answer too. */
export const saveBill = (port: StaffPort, part: string, amount: number): Promise<Row> => port.update("departure_parts", part, { confirmed_cost: amount, confirmed_basis: "all" });
/** One sum for a tour nobody entered costs for. */
export const addCost = (port: StaffPort, tour: string, title: string, amount: number): Promise<Row> => port.save("departure_parts", { departure_id: tour, title, kind: "other", source: "ours", cost_basis: "tour", cost: amount });
/** One tour alone, for its own address. */
export async function readTourFigure(port: StaffPort, id: string): Promise<TourFigure | null> {
  const tour = await port.row("departures", id);
  if (tour === null) return null;
  const mine: Condition = { column: "departure_id", op: "eq", value: id };
  const [parts, bookings, plan] = await Promise.all([port.rows("departure_parts", { where: [mine] }), manyRows(port, "bookings", BOOKING, [mine]), port.rows("program_parts", { where: [{ column: "program_id", op: "eq", value: tour["program_id"] }] })]);
  return figureOf(tour, parts, bookings, plan, port.now());
}

// ── a month beside the one before ──
/** From so many tours on a share says something. */
export const ENOUGH = 20;
export const WAYS = ["own_page", "desk", "reseller", "site", "request"] as const;
export const CAUSES = ["weather", "too_few", "other"] as const;
export interface Report {
  tours: number;
  went: number;
  /** Ran by the plan, and nobody had booked. */
  nobody: number;
  off: Record<(typeof CAUSES)[number], number>;
  /** Tours anybody could book: a private one has no free places. */
  offered: number;
  sold: number;
  came: number;
  /** Tours that ran and nobody was counted in on: "came" says too little by them. */
  uncounted: number;
  sales: number;
  ways: Record<(typeof WAYS)[number], { sales: number; cost: number }>;
  /** Guests of the tours called off, in people. */
  chose: { day: number; voucher: number; money: number; none: number; reseller: number };
  hours: { hour: string; days: ({ sold: number; places: number } | null)[] }[];
  list: TourFigure[];
}
const weekday = (day: string): number => (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;
export function reportOf({ shown, empty, moved }: Tours, zone: string): Report {
  const [ran, off] = [shown.filter((f) => f.kind === "real" && f.guests > 0), shown.filter((f) => f.kind === "off")];
  const none = [...empty, ...shown].filter((f) => f.kind === "empty" || (f.kind === "real" && f.guests === 0));
  const open = [...ran, ...none].filter((f) => idOf(f.tour["request_id"]) === null);
  const people = (rows: readonly Row[], ...states: string[]) => add(rows.filter((b) => states.includes(String(b["state"]))).map((b) => n(b, "seats")));
  const theirs = off.flatMap((f) => f.bookings);
  const bookings = [...ran, ...off, ...none].flatMap((f) => f.bookings);
  const cells = new Map<string, ({ sold: number; places: number } | null)[]>();
  for (const f of open) {
    const [hour, day] = [`${timeIn(String(f.tour["starts_at"]), zone).slice(0, 2)}:00`, weekday(dayIn(String(f.tour["starts_at"]), zone))];
    const row = cells.get(hour) ?? Array.from({ length: 7 }, () => null);
    row[day] = { sold: (row[day]?.sold ?? 0) + f.guests, places: (row[day]?.places ?? 0) + n(f.tour, "places") };
    cells.set(hour, row);
  }
  const cause = (c: string) => off.filter((f) => (c === "other" ? !["weather", "too_few"].includes(String(f.tour["off_cause"])) : f.tour["off_cause"] === c)).length;
  const way = (w: string) => bookings.filter((b) => b["way"] === w);
  return {
    tours: shown.length + empty.filter((f) => f.kind !== "planned" && f.kind !== "off").length, went: ran.length, nobody: open.filter((f) => f.guests === 0).length,
    off: { weather: cause("weather"), too_few: cause("too_few"), other: cause("other") },
    offered: add(open.map((f) => n(f.tour, "places"))), sold: add(open.map((f) => f.guests)), came: add(open.map((f) => n(f.tour, "came"))), uncounted: open.filter((f) => f.guests > 0 && n(f.tour, "came") === 0).length,
    sales: add(bookings.map((b) => n(b, "earned"))),
    ways: Object.fromEntries(WAYS.map((w) => [w, { sales: add(way(w).map((b) => n(b, "earned"))), cost: add(way(w).map((b) => n(b, "commission"))) }])) as Report["ways"],
    chose: { day: add(moved.map((b) => n(b, "seats"))), voucher: people(theirs, "voucher_wanted", "voucher"), money: people(theirs, "money_back"), none: people(theirs, "to_choose"), reseller: people(theirs, "resold") },
    hours: [...cells].sort(([a], [b]) => a.localeCompare(b)).map(([hour, days]) => ({ hour, days })),
    list: shown.filter((f) => f.kind !== "planned"),
  };
}
export interface Answer {
  name: string;
  /** Hours until they said yes or no, on average; null when nobody answered. */
  hours: number | null;
  /** Asked, and without a word since then. */
  silent: string | null;
}
/** How long suppliers took over what they were asked in these days. */
export async function readAnswers(port: StaffPort, span: Span): Promise<Map<string, Answer>> {
  const rows = await manyRows(port, "departure_parts", ["supplier_id", "supplier_name", "state", "asked_at", "answered_at"], [...within(port, span, "asked_at"), { column: "supplier_id", op: "not_null" }]);
  const out = new Map<string, Answer>();
  for (const id of new Set(rows.map((r) => String(r["supplier_id"])))) {
    const mine = rows.filter((r) => String(r["supplier_id"]) === id);
    const took = mine.map((r) => Date.parse(String(r["answered_at"])) - Date.parse(String(r["asked_at"]))).filter((ms) => ms >= 0);
    const waits = mine.filter((r) => r["state"] === "asked").map((r) => String(r["asked_at"])).sort();
    out.set(id, { name: str(mine.at(-1)!["supplier_name"]) ?? "", hours: took.length === 0 ? null : took.reduce((s, ms) => s + ms, 0) / took.length / 3_600_000, silent: waits[0] ?? null });
  }
  return out;
}
export interface Reports {
  at: Compared;
  now: Report;
  before: Report;
  answers: { now: Map<string, Answer>; before: Map<string, Answer> };
  guides: readonly Row[];
}
export async function readReports(port: StaffPort, at: Compared): Promise<Reports> {
  const [now, before, a, b, guides] = await Promise.all([readTours(port, at.span), readTours(port, at.before), readAnswers(port, at.span), readAnswers(port, at.before), port.rows("guides", { order: "name.asc" })]);
  return { at, now: reportOf(now, port.zone()), before: reportOf(before, port.zone()), answers: { now: a, before: b }, guides };
}
/** The day of the first tour there is; null when there is none. */
export async function firstTour(port: StaffPort): Promise<string | null> {
  const [first] = await port.rows("departures", { order: "starts_at.asc", limit: 1 });
  return first === undefined ? null : dayIn(String(first["starts_at"]), port.zone());
}
export interface ProgramSum { id: string; name: string; tours: number; guests: number; sales: number; costs: number; left: number; unknown: number }
/** The tours by what they are. Where costs are missing, only the sales count, and the number of such tours is said. */
export function byProgram(list: readonly TourFigure[]): ProgramSum[] {
  const out = new Map<string, ProgramSum>();
  for (const f of list) {
    const key = String(f.tour["program_id"]);
    const row = out.get(key) ?? { id: key, name: str(f.tour["title"]) ?? "", tours: 0, guests: 0, sales: 0, costs: 0, left: 0, unknown: 0 };
    out.set(key, { ...row, tours: row.tours + 1, guests: row.guests + f.guests, sales: add([row.sales, f.sales]), costs: add([row.costs, f.left === null ? 0 : f.sales - f.left]), left: add([row.left, f.left ?? 0]), unknown: row.unknown + (f.left === null ? 1 : 0) });
  }
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name));
}
export interface GuideSum { id: string; name: string | null; tours: number; hours: number; guests: number; pay: number; waits: number }
/** What each guide led, in the order of their names: nobody is ranked. */
export function byGuide(list: readonly TourFigure[], guides: readonly Row[]): GuideSum[] {
  const out = new Map<string, GuideSum>();
  for (const f of list) {
    const id = idOf(f.tour["guide_id"]);
    if (id === null || f.kind === "empty" || (f.kind === "off" && f.pay === 0)) continue;
    const row = out.get(id) ?? { id, name: str(guides.find((g) => idOf(g["id"]) === id)?.["name"]), tours: 0, hours: 0, guests: 0, pay: 0, waits: 0 };
    const led = f.kind === "real";
    out.set(id, { ...row, tours: row.tours + (led ? 1 : 0), hours: add([row.hours, led ? n(f.tour, "hours") : 0]), guests: row.guests + (led ? n(f.tour, "came") : 0), pay: add([row.pay, f.pay]), waits: row.waits + (yes(f.tour["pay_waits"]) ? 1 : 0) });
  }
  return [...out.values()].sort((a, b) => (a.name ?? "").localeCompare(b.name ?? ""));
}

// ── what goes into a file ──
/** Every booking whose tour ran in these days, or was to: with our number, and no name. */
export const bookingsIn = (port: StaffPort, span: Span): Promise<Row[]> =>
  manyRows(port, "bookings", [...BOOKING, "tour", "tax_rate", "tax_way", "reseller_ref", "settled"], [...within(port, span), { column: "state", op: "in", value: [...ON_BOARD, ...WAITING, ...KEPT, ...CHOOSING, "cancelled"] }]);
/** What came in and what went back in these days, by the day it did. */
export async function paidIn(port: StaffPort, span: Span): Promise<{ payments: Row[]; refunds: Row[] }> {
  const [payments, refunds] = await Promise.all([
    manyRows(port, "payments", ["booking_ref", "amount", "method", "paid_at", "till_receipt", "voided"], within(port, span, "paid_at")),
    manyRows(port, "refunds", ["booking_ref", "amount", "method", "refund_state", "created_at"], within(port, span, "created_at")),
  ]);
  return { payments: payments.filter((p) => !yes(p["voided"])), refunds };
}

// ── the company, and its first steps ──
/** The company's one row of settings, or null on the first day. */
export const readSettings = async (port: StaffPort): Promise<Row | null> => (await port.rows("settings", { limit: 1 }))[0] ?? null;
/** Saved, with what hangs on it: the law's sentence goes with the country, and the add-ons that print the company's name are told. */
export async function saveSettings(port: StaffPort, typed: Row): Promise<Row> {
  const now = await readSettings(port);
  // Whoever types their own company over the made-up one does not keep its account or its tax number.
  const theirs = now !== null && !isMadeUp({ ...now, ...typed }) ? { ...emptied(now), name: now["name"] } : {};
  // Guests pay in the currency of this row. Every price is typed under Adminium's own, so the company's first row takes that one.
  const first = now === null || (isMadeUp(now) && !isMadeUp({ ...now, ...typed })) ? { currency: port.currency() } : {};
  const patch = { ...theirs, ...first, ...typed, ...("country" in typed ? { no_withdrawal: noWithdrawal(str(typed["country"])) ? "1" : null } : {}) };
  return handOver(port, now === null ? await port.save("settings", patch) : await port.update("settings", String(now["id"]), patch));
}

/** The first steps, in the order they are done; each says whether it is. */
export const STEPS = ["company", "meeting-point", "program", "on-sale", "guide", "departure"] as const;
export type Step = (typeof STEPS)[number];
export async function stepsDone(port: StaffPort): Promise<Record<Step, boolean>> {
  const one = async (table: string, where: Parameters<StaffPort["rows"]>[1] = {}) => (await port.rows(table, { ...where, limit: 1 })).length > 0;
  const [settings, point, program, sale, guide, departure] = await Promise.all([
    readSettings(port), one("meeting_points"), one("programs"), one("programs", { where: [{ column: "state", op: "eq", value: "on_sale" }] }), one("guides", { where: [{ column: "user_id", op: "not_null" }] }), one("departures"),
  ]);
  return { company: str(settings?.["name"]) !== null && str(settings?.["street"]) !== null, "meeting-point": point, program, "on-sale": sale, guide, departure };
}

export { today as todayOf };
