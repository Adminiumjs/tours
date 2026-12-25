/**
 * Too few guests, a storm, another time: what is decided about a tour, what it will do before anybody presses, who was told,
 * and what the guests of one called off chose. Each tour is one save of its own, so a line that breaks leaves none half off;
 * whatever follows a save is read from the rows again and goes on from there, whoever began it.
 */
import { shownOf } from "../../data/hints.ts";
import { addDays, instantIn } from "../../i18n/format.ts";
import { byId, groupBy, idOf, num, str, yes, type Row } from "../../data/rows.ts";
import { refusalOf, type Condition, type RowsQuery, type StaffPort } from "../port.ts";
import { guestOnFile, noteRefund } from "./money.ts";
import { askAgain, linkAgain, moveBooking, RUNNING, toursBetween } from "./office.ts";
import type { Pending } from "../../manifest/pending.ts";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const eq = (column: string, value: unknown): Condition => ({ column, op: "eq", value });
const among = (column: string, value: readonly unknown[]): Condition => ({ column, op: "in", value });
const readable = (port: StaffPort, table: string, query?: RowsQuery): Promise<Row[]> => (port.me().can(table, "read") ? port.rows(table, query) : Promise.resolve([]));
const under = (port: StaffPort, table: string, column: string, ids: readonly string[], more: Condition[] = [], order?: string): Promise<Row[]> =>
  ids.length === 0 ? Promise.resolve([]) : readable(port, table, { where: [among(column, ids), ...more], ...(order === undefined ? {} : { order }) });
const idsOf = (rows: readonly Row[], column = "id"): string[] => [...new Set(rows.flatMap((r) => idOf(r[column]) ?? []))];
const stateOf = (row: Row): string => String(row["state"]);
const at = (v: unknown): number => Date.parse(String(v));
const iso = (moment: number): string => new Date(moment).toISOString();
const paidOf = (b: Row): number => (num(b["paid"]) ?? 0) - (num(b["refunded"]) ?? 0);
const sum = (rows: readonly Row[], of: (r: Row) => number): number => Math.round(rows.reduce((n, r) => n + of(r), 0) * 100) / 100;

export type Cause = "too_few" | "weather" | "guide" | "supplier" | "other";
export const CAUSES: readonly Cause[] = ["weather", "too_few", "guide", "supplier", "other"];
/** Tours that wait for a decision, the next one first. */
export const toDecide = (port: StaffPort): Promise<Row[]> => port.rows("departures", { where: [eq("state", "to_decide")], order: "starts_at.asc" });
/** It goes ahead, however few there are. */
export const goAhead = (port: StaffPort, departure: string): Promise<Row> => port.update("departures", departure, { state: "going" });
/** Called off: every guest is asked for their choice by Adminium itself, within minutes. */
export const callOff = (port: StaffPort, departure: string, cause: Cause, text: string | null, seen?: Row): Promise<Row> =>
  port.update("departures", departure, { state: "called_off", off_cause: cause, off_text: text, called_off_at: iso(port.now()) }, undefined, seen);
/** A wrong one taken back, while nobody is on the tour. */
export const takeBackCallOff = (port: StaffPort, departure: string): Promise<Row> => port.update("departures", departure, { state: "planned" }, { state: "called_off" });

export interface Answers {
  /** How many parties wait to be asked, still have to choose, took another day, a voucher, or their money back. */
  asked: number;
  toChoose: number;
  moved: number;
  voucher: number;
  moneyBack: number;
  /** What still goes back to them. */
  owed: number;
}
export async function answersOf(port: StaffPort, departure: string): Promise<Answers> {
  const [here, moved] = await Promise.all([port.rows("bookings", { where: [eq("departure_id", departure)] }), port.rows("bookings", { where: [eq("moving_from_id", departure)] })]);
  const count = (...states: string[]) => here.filter((b) => states.includes(stateOf(b))).length;
  return {
    asked: count("booked"),
    toChoose: count("to_choose", "moving"),
    moved: moved.filter((b) => String(b["departure_id"]) !== departure && b["state"] === "booked").length,
    voucher: count("voucher_wanted", "voucher"),
    moneyBack: count("money_back"),
    owed: sum(here, (b) => num(b["give_back"]) ?? 0),
  };
}

// ── before the press: who is on it, and what will happen ──
/** Whoever takes a place on a tour that is on. `kept` is nobody: places for booking sites. */
const ON_IT = ["booked", "moving", "resold", "held", "offered", "awaiting_transfer"];
export interface Helper { id: string; name: string; phone: string | null; /** A mail goes to the address they sign in with. */ mail: boolean }
export interface OffTour {
  tour: Row;
  /** Every party that holds a place, one that is paying at this moment and one somebody sold for us too. */
  parties: Row[];
  /** What was ordered for it and is told now. */
  parts: Row[];
  guides: Helper[];
  /** On the list for a place. */
  waiting: Row[];
}
export interface Around { tours: OffTour[]; suppliers: Row[]; resellers: Row[]; programs: Row[] }
export async function aroundTours(port: StaffPort, tours: readonly Row[]): Promise<Around> {
  const ids = idsOf(tours);
  const [parties, parts, beside, waiting, guides, suppliers, resellers, programs] = await Promise.all([
    under(port, "bookings", "departure_id", ids, [], "id.asc"), under(port, "departure_parts", "departure_id", ids), under(port, "departure_guides", "departure_id", ids), under(port, "waitlist", "departure_id", ids, [among("state", ["waiting", "offered"])], "id.asc"),
    readable(port, "guides"), readable(port, "suppliers"), readable(port, "resellers"), readable(port, "programs", { order: "name.asc" }),
  ]);
  const mine = (rows: readonly Row[], tour: Row) => rows.filter((r) => idOf(r["departure_id"]) === idOf(tour["id"]));
  const person = (id: string | null): Helper[] => {
    const g = id === null ? undefined : guides.find((x) => idOf(x["id"]) === id);
    return g === undefined ? [] : [{ id: id!, name: str(g["name"]) ?? "", phone: str(g["phone"]), mail: str(g["user_id"]) !== null }];
  };
  return {
    suppliers, resellers, programs,
    tours: tours.map((tour) => ({
      tour,
      parties: mine(parties, tour),
      parts: mine(parts, tour),
      guides: [...person(idOf(tour["guide_id"])), ...mine(beside, tour).filter((h) => ["planned", "asked", "accepted"].includes(stateOf(h))).flatMap((h) => person(idOf(h["guide_id"])))],
      waiting: mine(waiting, tour),
    })),
  };
}
/** The tours of a day and the next that still lie ahead or were called off, or the one tour of an address. */
export async function readOff(port: StaffPort, which: { day: string } | { tours: readonly string[] }): Promise<Around> {
  const rows = "day" in which ? await toursBetween(port, which.day, addDays(which.day, 1)) : await port.rows("departures", { where: [among("id", which.tours)], order: "starts_at.asc" });
  const now = port.now();
  return aroundTours(port, "day" in which ? rows.filter((t) => (RUNNING.includes(stateOf(t)) && at(t["starts_at"]) > now) || (stateOf(t) === "called_off" && at(t["ends_at"]) > now)) : rows);
}
export const partiesOn = (o: Pick<OffTour, "parties">, ...states: string[]): Row[] => o.parties.filter((b) => (states.length === 0 ? ON_IT : states).includes(stateOf(b)));
export const guestsOn = (parties: readonly Row[]): number => parties.reduce((n, b) => n + (num(b["seats"]) ?? 0), 0);

export interface Foreseen {
  /** Parties that choose, and what could go back to them. */
  choose: number;
  sum: number;
  /** Places held while somebody pays: when the payment goes through, they choose too. */
  paying: number;
  /** An offer or a transfer that has not come: the places end, and they are told. */
  unpaid: number;
  /** Whoever sold them holds the money and tells them. */
  resellers: { name: string; parties: number; sum: number; mail: boolean }[];
  suppliers: { name: string; phone: string | null; mail: boolean }[];
  guides: Helper[];
  /** Nobody can write to them: the office calls. */
  unreachable: Row[];
  waiting: number;
  /** Until when they choose. */
  until: string;
}
/** What calling these tours off now does, in numbers: read from the rows as they stand, so it is said again after each reading. */
export function foresee({ tours, suppliers, resellers }: Pick<Around, "tours" | "suppliers" | "resellers">, { now, hours, texts }: { now: number; hours: number; texts: boolean }): Foreseen {
  const all = (...states: string[]) => tours.flatMap((o) => partiesOn(o, ...states));
  const choosing = all("booked", "moving");
  const sold = [...groupBy(all("resold"), "reseller_id")].map(([id, list]) => {
    const them = resellers.find((r) => idOf(r["id"]) === id);
    return { name: str(them?.["name"]) ?? str(list[0]!["reseller_code"]) ?? "", parties: list.length, sum: sum(list, (b) => num(b["total"]) ?? 0), mail: str(them?.["email"]) !== null || str(list[0]!["reseller_email"]) !== null };
  });
  const asked = tours.flatMap((o) => o.parts.filter((p) => ["asked", "confirmed"].includes(stateOf(p)) && p["source"] === "supplier"));
  const orders = new Map(asked.map((p) => [idOf(p["supplier_id"]) ?? str(p["supplier_name"]) ?? "", p]));
  return {
    choose: choosing.length,
    sum: sum(choosing, paidOf),
    paying: all("held").filter((b) => str(b["held_until"]) === null || at(b["held_until"]) > now).length,
    unpaid: all("offered", "awaiting_transfer").length,
    resellers: sold,
    suppliers: [...orders].map(([id, p]) => {
      const them = suppliers.find((s) => idOf(s["id"]) === id);
      return { name: str(them?.["name"]) ?? str(p["supplier_name"]) ?? "", phone: str(them?.["phone"]), mail: str(p["supplier_email"]) !== null };
    }),
    guides: [...new Map(tours.flatMap((o) => o.guides).map((g) => [g.id, g])).values()],
    unreachable: choosing.filter((b) => str(b["email"]) === null && !(texts && str(b["phone"]) !== null)),
    waiting: tours.reduce((n, o) => n + o.waiting.filter((w) => stateOf(w) === "waiting").length, 0),
    until: iso(now + hours * HOUR),
  };
}
/** "Too few" is refused where the least number is reached: which of these tours have enough. */
export const enoughOn = (tours: readonly Row[]): Row[] => tours.filter((t) => num(t["enough"]) === 1 && (num(t["booked"]) ?? 0) > 0);

// ── the press ──
export type OffState = "waiting" | "working" | "off" | "theirs" | "on" | "refused";
export interface OffStep {
  id: string;
  state: OffState;
  /** Why it is still on, or refused. */
  error: unknown;
  /** Since when it is off. */
  since: string | null;
}
/**
 * One tour. Somebody else may be quicker, or the clock may have moved it on since the page was read: then it is looked at
 * again, never pressed a second time over the other's words.
 */
async function offOne(port: StaffPort, id: string, cause: Cause, text: string | null): Promise<OffStep> {
  let mine: string | null = null;
  for (let tries = 0; ; tries += 1) {
    const now = await port.row("departures", id);
    if (now === null) return { id, state: "refused", error: Object.assign(new Error("gone"), { status: 404, code: "NOT_FOUND" }), since: null };
    const since = str(now["called_off_at"]);
    // A save whose answer was lost is this one all the same.
    if (stateOf(now) === "called_off") return { id, state: mine !== null && since !== null && Math.abs(at(since) - at(mine)) < 5 * MINUTE && str(now["off_text"]) === text ? "off" : "theirs", error: null, since };
    const again = await toldBefore(port, id);
    mine = iso(port.now());
    try {
      const done = await callOff(port, id, cause, text, { state: now["state"] });
      for (const booking of again) await linkAgain(port, booking).catch(() => undefined);
      return { id, state: "off", error: null, since: str(done["called_off_at"]) ?? mine };
    } catch (error) {
      const why = refusalOf(error);
      if (tries < 2 && (why === null || why.code === "ROW_CHANGED" || why.code.startsWith("STATE_"))) {
        const seen = await port.row("departures", id).catch(() => null);
        if (seen === null) throw error;
        if (stateOf(seen) !== stateOf(now)) continue;
      }
      if (why === null) throw error;
      return { id, state: "refused", error, since: null };
    }
  }
}
/**
 * Parties somebody has written to about a call-off before, of this tour or of the one they moved from. Adminium writes that
 * mail once for a booking, so they get the way to their booking once more, where the page asks them.
 */
async function toldBefore(port: StaffPort, departure: string): Promise<string[]> {
  const parties = await port.rows("bookings", { where: [eq("departure_id", departure), among("state", ["booked", "moving"])] });
  // Only whoever came here from another tour, or was put back on this one, can have had it.
  const moved = idsOf(parties.filter((b) => idOf(b["moving_from_id"]) !== null));
  return moved.length === 0 ? [] : idsOf(await under(port, "messages", "booking_id", moved, [eq("kind", "called_off")]), "booking_id");
}
/** One after the other, each told as it is done. When the line breaks the rest stay on, and the same call goes on with them. */
export async function callOffAll(port: StaffPort, ids: readonly string[], cause: Cause, text: string | null, onStep: (steps: readonly OffStep[]) => void, before: readonly OffStep[] = []): Promise<OffStep[]> {
  const steps = ids.map((id): OffStep => before.find((s) => s.id === id && (s.state === "off" || s.state === "theirs")) ?? { id, state: "waiting", error: null, since: null });
  for (const [i, step] of steps.entries()) {
    if (step.state !== "waiting") continue;
    steps[i] = { ...step, state: "working" };
    onStep([...steps]);
    try {
      steps[i] = await offOne(port, step.id, cause, text);
    } catch (error) {
      for (let k = i; k < steps.length; k += 1) if (steps[k]!.state === "waiting" || k === i) steps[k] = { ...steps[k]!, state: "on", error: k === i ? error : null };
      onStep([...steps]);
      return steps;
    }
    onStep([...steps]);
  }
  return steps;
}

// ── after it: who was told ──
export type Told = "told" | "waiting" | "missed";
export interface ToldParty { booking: Row; how: Told; /** Whoever sold it tells them. */ by: "us" | "reseller" }
export interface ToldOthers { key: string; name: string; phone: string | null; how: Told; as: "supplier" | "guide" }
export interface OffNews { tour: Row; parties: ToldParty[]; others: ToldOthers[]; waiting: Row[] }
const REACHED = ["sent"];
const COMING = ["queued", "held"];
function howOf(messages: readonly Row[], open: boolean): Told {
  if (messages.some((m) => REACHED.includes(stateOf(m)))) return "told";
  if (messages.some((m) => COMING.includes(stateOf(m)))) return "waiting";
  return open && messages.length === 0 ? "waiting" : "missed";
}
/** After this long somebody nobody has written to yet is taken for left out. */
const PATIENCE = 15 * MINUTE;
export async function newsOf(port: StaffPort, tours: readonly string[]): Promise<OffNews[]> {
  const around = await readOff(port, { tours });
  const ids = idsOf(around.tours.map((o) => o.tour));
  const bookings = around.tours.flatMap((o) => o.parties);
  const [byBooking, byPart, byTour] = await Promise.all([
    under(port, "messages", "booking_id", idsOf(bookings), [among("kind", ["called_off", "called_off_text", "link_again", "reseller_off", "lapsed"])]),
    under(port, "messages", "departure_part_id", idsOf(around.tours.flatMap((o) => o.parts)), [eq("kind", "part_off")]),
    under(port, "messages", "departure_id", ids, [eq("kind", "guide_off")]),
  ]);
  return around.tours.map((o): OffNews => {
    const off = at(o.tour["called_off_at"]);
    const young = port.now() - off < PATIENCE;
    // What was written about an earlier call-off says nothing of this one.
    const since = (rows: readonly Row[]) => rows.filter((m) => at(m["created_at"]) >= off - MINUTE);
    const of = (rows: readonly Row[], column: string, id: unknown) => since(rows.filter((m) => idOf(m[column]) === idOf(id)));
    const ours = o.parties.filter((b) => ["booked", "moving", "to_choose", "voucher_wanted", "voucher", "money_back"].includes(stateOf(b)));
    const ended = o.parties.filter((b) => stateOf(b) === "lapsed" && str(b["offer_until"]) !== null && of(byBooking, "booking_id", b["id"]).some((m) => m["kind"] === "lapsed"));
    const sold = o.parties.filter((b) => stateOf(b) === "resold");
    const guides = since(byTour.filter((m) => idOf(m["departure_id"]) === idOf(o.tour["id"])));
    return {
      tour: o.tour,
      waiting: o.waiting,
      parties: [
        ...[...ours, ...ended].map((booking): ToldParty => ({ booking, by: "us", how: howOf(of(byBooking, "booking_id", booking["id"]).filter((m) => m["kind"] !== "reseller_off"), young) })),
        ...sold.map((booking): ToldParty => ({ booking, by: "reseller", how: str(booking["reseller_email"]) === null ? "missed" : howOf(of(byBooking, "booking_id", booking["id"]).filter((m) => m["kind"] === "reseller_off"), young) })),
      ],
      others: [
        ...o.parts.filter((p) => str(p["asked_at"]) !== null && ["asked", "confirmed", "cancelled"].includes(stateOf(p))).map((p): ToldOthers => {
          const them = around.suppliers.find((s) => idOf(s["id"]) === idOf(p["supplier_id"]));
          return { key: `part/${String(p["id"])}`, as: "supplier", name: str(p["supplier_name"]) ?? str(them?.["name"]) ?? "", phone: str(them?.["phone"]), how: str(p["supplier_email"]) === null ? "missed" : howOf(of(byPart, "departure_part_id", p["id"]), young) };
        }),
        // Which mail is whose stands on no row: with as many as there are guides, each has one.
        ...o.guides.map((g): ToldOthers => ({ key: `guide/${g.id}`, as: "guide", name: g.name, phone: g.phone, how: !g.mail ? "missed" : guides.length >= o.guides.filter((x) => x.mail).length ? howOf(guides, false) : young ? "waiting" : "missed" })),
      ],
    };
  });
}

// ── what they are owed ──
export interface Owed { booking: Row; amount: number; /** Adminium asked the payment service, and it said no. */ stuck: boolean; /** On its way back the way it came: nobody sends anything. */ byItself: boolean }
/** Part of a payment goes back by itself too. The type turns to `true`, and asks for it here, once `part-refund` is no longer pending. */
const PARTS_GO_BACK: "part-refund" extends Pending["id"] ? false : true = false;
/** Paid online by somebody who had a choice, and nothing of it gone back yet: Adminium sends that back whole by itself. The rest is sent by hand. */
const goesByItself = (booking: Row, payment: Row, refunds: readonly Row[]): boolean => stateOf(booking) === "money_back" && payment["method"] === "online" && !yes(payment["voided"]) && (PARTS_GO_BACK || !refunds.some((r) => idOf(r["payment_id"]) === idOf(payment["id"])));
const partsOwed = (booking: Row, payments: readonly Row[], refunds: readonly Row[]): { alone: number; hand: number } => {
  const owed = num(booking["give_back"]) ?? 0;
  const alone = Math.min(owed, sum(payments.filter((p) => idOf(p["booking_id"]) === idOf(booking["id"]) && goesByItself(booking, p, refunds)), (p) => num(p["amount"]) ?? 0));
  return { alone, hand: Math.round((owed - alone) * 100) / 100 };
};
/** What is still owed: money that came by transfer or over the till, what a payment service refused to take back, and what is on its way by itself. */
export async function owedOf(port: StaffPort, departure: string): Promise<Owed[]> {
  const parties = await port.rows("bookings", { where: [eq("departure_id", departure), among("state", ["money_back", "lapsed", "cancelled_by_us"])], order: "buyer_name.asc" });
  const ids = idsOf(parties);
  const [payments, refunds] = await Promise.all([under(port, "payments", "booking_id", ids), under(port, "refunds", "booking_id", ids)]);
  return parties.flatMap((booking): Owed[] => {
    const stuck = sum(refunds.filter((r) => r["refund_state"] === "not-sent" && idOf(r["booking_id"]) === idOf(booking["id"])), (r) => num(r["amount"]) ?? 0);
    const { alone, hand } = partsOwed(booking, payments, refunds);
    return [
      ...(hand > 0 ? [{ booking, amount: hand, stuck: false, byItself: false }] : []),
      ...(alone > 0 ? [{ booking, amount: alone, stuck: false, byItself: true }] : []),
      ...(stuck > 0 ? [{ booking, amount: stuck, stuck: true, byItself: false }] : []),
    ];
  });
}
/**
 * Notes that the money was sent, against the payments it came by, and only as much as is owed at this moment. Somebody else
 * may have done it since the page was read: then nothing is written, and the answer is null.
 */
export async function sentBack(port: StaffPort, booking: string, seen: number, reason: string): Promise<number | null> {
  const fresh = await port.row("bookings", booking);
  if (fresh === null) return null;
  const [payments, refunds] = await Promise.all([port.rows("payments", { where: [eq("booking_id", booking)], order: "id.asc" }), port.rows("refunds", { where: [eq("booking_id", booking)] })]);
  const owed = partsOwed(fresh, payments, refunds).hand;
  if (owed <= 0 || Math.abs(owed - seen) > 0.004) return null;
  const back = groupBy(refunds, "payment_id");
  let left = Math.round(owed * 100);
  // By transfer or over the till first: what came online goes back the way it came.
  for (const p of payments.filter((x) => !yes(x["voided"]) && !goesByItself(fresh, x, refunds)).sort((a, b) => Number(a["method"] === "online") - Number(b["method"] === "online"))) {
    const open = Math.min(left, Math.round(((num(p["amount"]) ?? 0) - sum(back.get(String(p["id"])) ?? [], (r) => num(r["amount"]) ?? 0)) * 100));
    if (open <= 0) continue;
    await noteRefund(port, String(p["id"]), (open / 100).toFixed(2), reason);
    left -= open;
  }
  return owed;
}
/** May this person send so much back alone? The owner and whoever keeps the books always may. */
export function mayGiveBack(port: StaffPort, company: Row, amount: number): boolean {
  const { roles, can } = port.me();
  const limit = num(company["refund_limit"]);
  return can("refunds", "create") && (roles.length === 0 || roles.includes("owner") || roles.includes("money") || limit === null || amount <= limit);
}
/** The way to their page once more, to everybody who has not chosen; whoever had it within the hour is left alone. */
export async function remindOpen(port: StaffPort, departure: string): Promise<number> {
  const open = await port.rows("bookings", { where: [eq("departure_id", departure), eq("state", "to_choose")] });
  let sent = 0;
  for (const b of open) {
    if (str(b["email"]) === null || (str(b["link_again_at"]) !== null && port.now() - at(b["link_again_at"]) < HOUR)) continue;
    await linkAgain(port, String(b["id"]));
    sent += 1;
  }
  return sent;
}

// ── a call-off by mistake ──
export interface BackOn {
  /** Nobody was asked yet: with guests still booked, Adminium puts it back only once they were. */
  ready: boolean;
  /** Parties that did not choose yet: they are put back on the tour. */
  stay: Row[];
  /** They chose, and it stays so. */
  gone: Row[];
  parts: Row[];
}
export function backOn(o: OffTour, now: number): BackOn {
  return {
    ready: stateOf(o.tour) === "called_off" && at(o.tour["starts_at"]) > now && partiesOn(o).length === 0,
    stay: partiesOn(o, "to_choose"),
    gone: partiesOn(o, "voucher_wanted", "voucher", "money_back"),
    parts: o.parts.filter((p) => stateOf(p) === "cancelled" && str(p["asked_at"]) !== null),
  };
}
/** Parties of a tour that is on again which still stand as if it were not: a putting back that stopped half way. */
export const leftBehind = (o: OffTour): Row[] => (RUNNING.includes(stateOf(o.tour)) ? partiesOn(o, "to_choose") : []);
export interface PutBack { back: number; /** No place any more, or they have chosen a moment ago. */ left: Row[]; asked: number }
/**
 * On again: the tour first, then each party that had not chosen, then whoever brings a part of it. It goes on where it
 * stopped, for each step looks at the row it is about to change.
 */
export async function putBackOn(port: StaffPort, departure: string): Promise<PutBack> {
  const [o] = (await readOff(port, { tours: [departure] })).tours;
  if (o === undefined) throw Object.assign(new Error("gone"), { status: 404, code: "NOT_FOUND" });
  if (stateOf(o.tour) === "called_off") await takeBackCallOff(port, departure);
  const left: Row[] = [];
  let back = 0;
  for (const b of partiesOn(o, "to_choose")) {
    try {
      await port.update("bookings", String(b["id"]), { state: "moving" }, undefined, { state: "to_choose" });
      await port.update("bookings", String(b["id"]), { state: "booked" });
      back += 1;
    } catch (error) {
      if (refusalOf(error) === null) throw error;
      left.push(b);
    }
  }
  const booked = num((await port.row("departures", departure))?.["booked"]) ?? 0;
  let asked = 0;
  for (const p of o.parts.filter((x) => stateOf(x) === "cancelled" && str(x["asked_at"]) !== null)) {
    await port.update("departure_parts", String(p["id"]), { state: "to_ask" }, undefined, { state: "cancelled" });
    await askAgain(port, { ...p, state: "to_ask" }, booked);
    asked += 1;
  }
  return { back, left, asked };
}

// ── one message to everybody on a tour ──
/** Whom Adminium writes to with it: the guests on file of a booking that stands. */
export const HEARD = ["offered", "awaiting_transfer", "booked", "moving"];
const SAME_PRESS = 10 * MINUTE;
export interface Broadcast { kind: "message" | "change"; subject: string; body: string; byText: boolean }
/**
 * Whoever a message to the whole tour would miss: it goes to the guests on file, so each party is put there first. One that
 * Adminium will not tie to its guest any more, one without an address, and one a reseller sold are named, to be called.
 */
async function reachAll(port: StaffPort, departure: string, byText: boolean): Promise<{ missed: Row[]; reached: number }> {
  const parties = (await port.rows("bookings", { where: [eq("departure_id", departure), among("state", [...HEARD, "resold"])] }));
  const missed: Row[] = [];
  for (const b of parties) {
    const there = str(b["email"]) !== null || (byText && str(b["phone"]) !== null);
    let known = idOf(b["customer_id"]) !== null;
    if (there && !known && stateOf(b) !== "resold" && port.me().can("customers", "create"))
      try {
        await port.update("bookings", String(b["id"]), { customer_id: (await guestOnFile(port, b))["id"] });
        known = true;
      } catch (error) {
        if (refusalOf(error) === null) throw error;
      }
    if (!there || !known || stateOf(b) === "resold") missed.push(b);
  }
  return { missed, reached: parties.length - missed.length };
}
/** Goes out once: the same words sent a moment ago, by a press whose answer was lost or by somebody else, are that message. */
export async function tellAll(port: StaffPort, departure: string, { kind, subject, body, byText }: Broadcast): Promise<{ row: Row; again: boolean; missed: Row[]; reached: number }> {
  const who = await reachAll(port, departure, byText);
  const said = await port.rows("broadcasts", { where: [eq("departure_id", departure), eq("kind", kind)] });
  const same = said.find((b) => b["body"] === body && b["subject"] === subject && port.now() - at(b["created_at"]) < SAME_PRESS);
  return { ...who, ...(same !== undefined ? { row: same, again: true } : { row: await port.save("broadcasts", { departure_id: departure, kind, subject, body, by_text: byText }), again: false }) };
}

// ── another time, or another place ──
export interface NewPlan { starts: string; point: string | null; big: boolean; /** What the guests read on their page. */ words: string }
export const FREE_FOR = 72;
/** After a big change they may leave free of charge for three days, at most until it starts. */
export const freeUntil = (starts: string, now: number): string => iso(Math.min(at(starts), now + FREE_FOR * HOUR));
export const endsWith = (tour: Row, starts: string): string => iso(at(starts) + at(tour["ends_at"]) - at(tour["starts_at"]));
/** The tour alone. Refused (`ROW_CHANGED`) when somebody else changed it since the page was read. */
export function changeTour(port: StaffPort, tour: Row, { starts, point, big, words }: NewPlan): Promise<Row> {
  const now = port.now();
  return port.update(
    "departures", String(tour["id"]),
    {
      starts_at: starts, ends_at: endsWith(tour, starts), time_by_hand: true, ...(point === idOf(tour["meeting_point_id"]) ? {} : { meeting_point_id: point }),
      was_starts_at: tour["starts_at"], was_point_id: tour["meeting_point_id"] ?? null, changed_at: iso(now), change_text: words,
      // A small change takes nobody's way out that is open since an earlier one.
      ...(big ? { free_again_until: freeUntil(starts, now) } : {}),
    },
    undefined, { starts_at: tour["starts_at"], meeting_point_id: tour["meeting_point_id"] ?? null },
  );
}
/** A changed tour whose guests nobody has written to: the page was closed, or the line broke, between the two. Whoever booked since knows the new time. */
export const untold = (tour: Row, broadcasts: readonly Row[], parties: readonly Row[]): boolean => parties.some((b) => at(b["created_at"]) < at(tour["changed_at"])) && RUNNING.includes(stateOf(tour)) && str(tour["changed_at"]) !== null && !broadcasts.some((b) => b["kind"] === "change" && at(b["created_at"]) >= at(tour["changed_at"]) - MINUTE);
/** Suppliers of a tour that has another time or place, asked once more. One already asked since the change is left alone. */
export async function askAfterChange(port: StaffPort, departure: string): Promise<number> {
  const tour = await port.row("departures", departure);
  const parts = await port.rows("departure_parts", { where: [eq("departure_id", departure), eq("source", "supplier"), among("state", ["asked", "confirmed"])] });
  let asked = 0;
  for (const p of parts) {
    if (Math.max(at(p["asked_at"]) || 0, at(p["new_number_at"]) || 0) >= at(tour?.["changed_at"])) continue;
    await askAgain(port, p, num(tour?.["booked"]) ?? 0);
    asked += 1;
  }
  return asked;
}

// ── the list for a place ──
export interface Listed { tour: Row; entries: Row[]; prices: Row[]; /** The offers made from it. */ offers: Row[]; free: number }
export async function readLists(port: StaffPort, departure: string | null): Promise<Listed[]> {
  const entries = await port.rows("waitlist", { where: [departure === null ? among("state", ["waiting", "offered", "missed"]) : eq("departure_id", departure)], order: "id.asc" });
  const ids = departure === null ? idsOf(entries, "departure_id") : [departure];
  const tours = ids.length === 0 ? [] : await port.rows("departures", { where: [among("id", ids)], order: "starts_at.asc" });
  const ahead = departure === null ? tours.filter((x) => RUNNING.includes(stateOf(x)) && at(x["starts_at"]) > port.now()) : tours;
  const [prices, offers] = await Promise.all([under(port, "program_prices", "program_id", idsOf(ahead, "program_id"), [], "position.asc"), under(port, "bookings", "waitlist_id", idsOf(entries))]);
  return ahead.map((tour) => ({
    tour,
    entries: entries.filter((e) => idOf(e["departure_id"]) === idOf(tour["id"])),
    prices: prices.filter((p) => idOf(p["program_id"]) === idOf(tour["program_id"]) && yes(p["active"])),
    offers: offers.filter((b) => idOf(b["departure_id"]) === idOf(tour["id"])),
    free: Math.max(0, (num(tour["places"]) ?? 0) - (num(tour["booked"]) ?? 0)),
  }));
}
/** Whether there is a time left to offer it in, and until when it stands: shorter on the last day, and never past the hour booking closes. */
export function offerUntil(tour: Row, company: Row, now: number): string | null {
  const closes = at(tour["sales_close_at"] ?? tour["starts_at"]);
  if (closes <= now + 10 * MINUTE || !RUNNING.includes(stateOf(tour))) return null;
  const long = (num(company["offer_hours"]) ?? 48) * HOUR;
  return iso(Math.min(closes, now + (closes - now > 2 * long ? long : Math.min(long, Math.max((num(company["desk_offer_hours"]) ?? 2) * HOUR, (closes - now) / 2)))));
}
/** Made an offer once, and nothing of it is there: the press stopped between the list and the booking. */
export const halfOffered = (entry: Row, offers: readonly Row[]): boolean => stateOf(entry) === "offered" && !offers.some((b) => idOf(b["waitlist_id"]) === idOf(entry["id"]));
const free = async (port: StaffPort, entry: string): Promise<void> => {
  await port.update("waitlist", entry, { state: "missed" });
  await port.update("waitlist", entry, { state: "waiting" });
};
/**
 * The places held for somebody on the list, and the mail with the way to pay. The entry is taken first, so two people at two
 * desks never offer twice; when there is no room after all it waits again.
 */
export async function offerTo(port: StaffPort, tour: Row, entry: Row, prices: readonly { price: Row; qty: number }[], until: string): Promise<Row> {
  const id = String(entry["id"]);
  const made = async (): Promise<Row | undefined> => (await port.rows("bookings", { where: [eq("waitlist_id", id)], order: "id.desc", limit: 1 })).find((b) => ["offered", "awaiting_transfer", "booked"].includes(stateOf(b)));
  if (stateOf(entry) === "offered") {
    const there = await made();
    if (there !== undefined) return there;
  } else await port.update("waitlist", id, { state: "offered" }, undefined, { state: entry["state"] });
  const who = { email: str(entry["email"]), phone: null, buyer_name: str(entry["name"]), language: str(entry["language"]) ?? tour["language"] };
  const taken = prices.filter((p) => p.qty > 0);
  try {
    const guest = idOf(entry["customer_id"]) ?? String((await guestOnFile(port, who))["id"]);
    return await port.save(
      "bookings",
      { ...who, ...shownOf({ email: who.email }), customer_id: guest, waitlist_id: id, program_id: tour["program_id"], departure_id: tour["id"], way: "desk", state: "offered", offer_until: until, seats: taken.reduce((n, { price, qty }) => n + qty * (num(price["seats"]) ?? 1), 0) },
      { children: { booking_lines: taken.map(({ price, qty }) => ({ price_id: price["id"], qty })) } },
    );
  } catch (error) {
    // The line broke: the offer may be there all the same.
    if (refusalOf(error) !== null) await free(port, id);
    else {
      const there = await made().catch(() => undefined);
      if (there !== undefined) return there;
    }
    throw error;
  }
}
export const offList = (port: StaffPort, entry: Row): Promise<Row> => port.update("waitlist", String(entry["id"]), { state: "removed" }, undefined, { state: entry["state"] });
/** Missed their offer, and would like another one. */
export const waitAgain = (port: StaffPort, entry: Row): Promise<Row> => port.update("waitlist", String(entry["id"]), { state: "waiting" }, undefined, { state: "missed" });

/** Somebody on the phone who would come if a place gets free. */
export const putOnList = (port: StaffPort, tour: Row, who: { name: string; email: string; seats: number; language: string }): Promise<Row> =>
  port.save("waitlist", { departure_id: tour["id"], name: who.name.trim() === "" ? null : who.name.trim(), email: who.email.trim(), seats: who.seats, language: who.language });

// ── what went out ──
export interface Post { message: Row; booking: Row | null; tour: Row | null; /** It never arrived, and nothing after it did. */ open: boolean }
export interface Sent { posts: Post[]; broadcasts: { row: Row; tour: Row | null }[] }
export async function readSent(port: StaffPort, { only, limit = 200 }: { only: "missed" | "all"; limit?: number }): Promise<Sent> {
  const [messages, broadcasts] = await Promise.all([
    port.rows("messages", { where: only === "missed" ? [eq("state", "failed"), { column: "created_at", op: "gte", value: iso(port.now() - 14 * 24 * HOUR) }] : [], order: "created_at.desc", limit }),
    readable(port, "broadcasts", { order: "id.desc", limit: 30 }),
  ]);
  // A message to a whole tour names the guest and the message, not the booking.
  const wide = byId(broadcasts);
  const tourOf = (m: Row) => idOf(m["departure_id"]) ?? idOf(wide.get(String(m["broadcast_id"]))?.["departure_id"]);
  const loose = messages.filter((m) => idOf(m["booking_id"]) === null && idOf(m["customer_id"]) !== null && tourOf(m) !== null);
  const failed = messages.filter((m) => m["state"] === "failed");
  const [own, byGuest, after] = await Promise.all([
    under(port, "bookings", "id", idsOf(messages, "booking_id")),
    loose.length === 0 ? [] : under(port, "bookings", "departure_id", [...new Set(loose.map((m) => tourOf(m)!))], [among("customer_id", idsOf(loose, "customer_id"))]),
    under(port, "messages", "booking_id", idsOf(failed, "booking_id"), [among("state", ["queued", "sent"])]),
  ]);
  const bookings = byId(own);
  const tours = byId(await under(port, "departures", "id", [...new Set([...messages.flatMap((m) => tourOf(m) ?? []), ...idsOf(own, "departure_id"), ...idsOf(broadcasts, "departure_id")])]));
  const posts = messages.map((message): Post => {
    const booking = bookings.get(String(message["booking_id"])) ?? byGuest.find((b) => idOf(b["customer_id"]) === idOf(message["customer_id"]) && idOf(b["departure_id"]) === tourOf(message)) ?? null;
    const reached = after.some((m) => idOf(m["booking_id"]) === idOf(message["booking_id"]) && at(m["created_at"]) >= at(message["created_at"]) - MINUTE);
    return { message, booking, tour: tours.get(String(tourOf(message) ?? idOf(booking?.["departure_id"]))) ?? null, open: message["state"] === "failed" && !reached };
  });
  return { posts: only === "missed" ? posts.filter((p) => p.open) : posts, broadcasts: broadcasts.map((row) => ({ row, tour: tours.get(String(row["departure_id"])) ?? null })) };
}
/** The tours somebody may write to everybody of: ahead or just over, with guests on them. */
export async function toursWithGuests(port: StaffPort, from: string): Promise<Row[]> {
  const rows = await port.rows("departures", { where: [{ column: "starts_at", op: "gte", value: instantIn(from, "00:00", port.zone()) }, among("state", RUNNING), { column: "booked", op: "gt", value: 0 }], order: "starts_at.asc", limit: 60 });
  return rows;
}
export { moveBooking };

// ── what waits for a decision ──
export interface FewGuests {
  tour: Row;
  parties: Row[];
  /** What it leaves when it runs, and whether that is before the guide's pay: not everybody may read what a guide gets. */
  left: number;
  before: boolean;
  /** What could go back when it does not. */
  back: number;
  /** Other days with room for everybody. */
  days: Row[];
}
export async function readFew(port: StaffPort, tours: readonly Row[]): Promise<FewGuests[]> {
  if (tours.length === 0) return [];
  const [{ tours: around }, ahead] = await Promise.all([
    aroundTours(port, tours),
    port.rows("departures", { where: [among("program_id", idsOf(tours, "program_id")), among("state", RUNNING), { column: "starts_at", op: "gt", value: iso(port.now()) }], order: "starts_at.asc", limit: 200 }),
  ]);
  return around.map((o): FewGuests => {
    const parties = partiesOn(o);
    const { tour } = o;
    const known = tour["profit"] !== undefined;
    return {
      tour, parties, before: !known,
      left: known ? (num(tour["profit"]) ?? 0) : (num(tour["sales"]) ?? 0) - (num(tour["commissions"]) ?? 0) - (num(tour["parts_cost"]) ?? 0),
      back: sum(partiesOn(o, "booked", "moving"), paidOf),
      days: parties.length === 0 ? [] : ahead.filter((d) => d["id"] !== tour["id"] && idOf(d["program_id"]) === idOf(tour["program_id"]) && num(d["private"]) !== 1 && d["language"] === tour["language"] && (num(d["booked"]) ?? 0) + guestsOn(parties) <= (num(d["places"]) ?? 0)).slice(0, 3),
    };
  });
}
/** The next tour that has a least number and has not reached it: when it is decided. */
export async function nextDecision(port: StaffPort): Promise<Row | null> {
  return (await port.rows("departures", { where: [eq("state", "planned"), eq("enough", 0), { column: "decide_at", op: "gt", value: iso(port.now()) }], order: "decide_at.asc", limit: 1 }))[0] ?? null;
}
/** Nobody is asked for this part any more. */
export async function withoutPart(port: StaffPort, part: Row): Promise<void> {
  const id = String(part["id"]);
  if (stateOf(part) === "declined") await port.update("departure_parts", id, { state: "to_ask" }, undefined, { state: "declined" });
  await port.update("departure_parts", id, { state: "not_needed" });
}
