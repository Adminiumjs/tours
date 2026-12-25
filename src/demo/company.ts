/**
 * The demo's one company: the made-up one in memory, on the next Friday, with what it writes to people and what Adminium does
 * by itself within the minute. The office, the desk, the guide and the guests all look at the same rows, so what one does the
 * others see.
 *
 * Its rules are the sample's, and those are the manifest's. Nothing here decides who may do what.
 *
 * Demo build only.
 */
import { idOf, num, yes, type Row } from "../data/rows.ts";
import { memoryRows, SAMPLE_ZONE, SUPPLIER_LINK } from "../data/sample/index.ts";
import { CLOCK } from "../data/sample/maker.ts";
import * as WORDS from "../data/sample/words.ts";
import { ADMINIUM, World, type Children, type Who } from "../data/world.ts";
import { addDays, dayIn } from "../i18n/format.ts";
import { goesByItself } from "../staff/ports/owed.ts";
import { dayNow, fridayFor, momentOn, moveTo } from "./calendar.ts";
import { HEARD, Post } from "./post.ts";

const [WRITTEN_FOR, AT] = [CLOCK.slice(0, 10), CLOCK.slice(11)];
const STANDS_AFTER = 15 * 60_000;
/** Every text the company wrote itself, in all its languages. */
const TEXTS = [WORDS.TOURS, WORDS.PRICES, WORDS.PARTS, WORDS.PLACES, WORDS.PAGES, WORDS.LINES].flatMap((part) => Object.values(part as Record<string, WORDS.Said | Record<string, WORDS.Said>>).flatMap((x) => (x instanceof WORDS.Said ? [x] : Object.values(x))));

export class DemoCompany extends World {
  /** The Friday it plays on, and the moment it opened. */
  readonly day: string;
  readonly opened: number | undefined;
  /** The link a supplier was sent, still to be answered. */
  readonly supplierLink = SUPPLIER_LINK;
  private locale: string;
  private readonly post: Post;
  /** Told after every save, whoever made it. */
  onSaved: () => void = () => undefined;

  constructor(locale: string, today = dayNow(SAMPLE_ZONE)) {
    const day = fridayFor(today);
    const start = momentOn(day, AT, SAMPLE_ZONE);
    super(memoryRows(locale, moveTo(WRITTEN_FOR, day), { earlier: true }), { now: start, zone: SAMPLE_ZONE });
    [this.day, this.opened, this.locale] = [day, start, locale];
    // A row put together column by column is slow to read and to copy; read back from its text it is not.
    for (const list of this.rows.values()) list.splice(0, list.length, ...(JSON.parse(JSON.stringify(list)) as Row[]));
    // Who came was counted by who led them: the office reads it beside each party.
    const leads = new Map(this.rows.get("departures")!.map((d) => [String(d["id"]), idOf(d["guide_id"])]));
    const names = new Map(this.rows.get("guides")!.map((g) => [String(g["id"]), String(g["name"])]));
    for (const a of this.rows.get("arrivals")!) a["made_by"] ??= names.get(String(leads.get(String(idOf(a["departure_id"]))))) ?? null;
    this.post = new Post(this.rows, () => this.now());
  }
  /** The clock runs, and stands still before the first tour of the day leaves: a page left open overnight is where it was. */
  override now(): number {
    return this.opened === undefined ? super.now() : Math.min(super.now(), this.opened + STANDS_AFTER);
  }

  // ── a save, what follows it, and who hears of it ──
  private heard<T>(run: () => T): T {
    const before = new Map([...HEARD].map((ref) => [ref, (this.rows.get(ref) ?? []).map((r) => ({ ...r }))]));
    const states = this.states();
    const out = run();
    if (this.states() !== states) this.follow();
    this.post.hear(before);
    this.onSaved();
    return out;
  }
  private states = (): string => ["departures", "bookings"].map((ref) => this.rows.get(ref)!.map((r) => String(r["state"])).join()).join("/");
  /** What Adminium does within a minute or five: a guest of a tour called off is asked, and what came online goes back. */
  private follow(): void {
    this.tick();
    for (const booking of this.rows.get("bookings")!) {
      const mine = (r: Row) => idOf(r["booking_id"]) === String(booking["id"]);
      const refunds = this.rows.get("refunds")!.filter(mine);
      for (const payment of this.rows.get("payments")!.filter(mine))
        if (goesByItself(booking, payment, refunds) && !refunds.some((r) => idOf(r["payment_id"]) === String(payment["id"])))
          super.save(ADMINIUM, "refunds", { payment_id: payment["id"], booking_id: booking["id"], amount: payment["amount"], method: "online", refund_state: "pending" });
    }
  }
  override save(who: Who, ref: string, values: Row, children: Children = {}, clientKey?: string): Row {
    return this.heard(() => super.save(who, ref, values, children, clientKey));
  }
  override update(who: Who, ref: string, id: string, patch: Row, from?: Row, seen?: Row): Row {
    return this.heard(() => super.update(who, ref, id, patch, from, seen));
  }
  override remove(who: Who, ref: string, id: string): void {
    this.heard(() => super.remove(who, ref, id));
  }

  /** What the company wrote itself is there in every language; what a visitor typed stays as it is. */
  speak(locale: string): void {
    if (locale === this.locale) return;
    const other = new Map(TEXTS.map((x) => [x.in(this.locale), x.in(locale)]));
    for (const list of this.rows.values()) for (const row of list) for (const [column, v] of Object.entries(row)) if (typeof v === "string") row[column] = other.get(v) ?? v;
    this.locale = locale;
  }

  // ── what the stories point at ──
  seek(ref: string, fits: (row: Row) => boolean, what: string): Row {
    const row = this.rows.get(ref)!.find(fits);
    if (row === undefined) throw new Error(`the demo's company has no ${what}`);
    return row;
  }
  /** A tour by the word in its address and how many days it is from the Friday. */
  tour(slug: string, days: number, starts?: string): Row {
    const program = String(this.seek("programs", (p) => p["slug"] === slug, slug)["id"]);
    const day = addDays(this.day, days);
    const at = starts === undefined ? null : new Date(momentOn(day, starts, this.zone)).toISOString();
    return this.seek("departures", (d) => idOf(d["program_id"]) === program && dayIn(String(d["starts_at"]), this.zone) === day && (at === null || String(d["starts_at"]) === at), `${slug} on ${day}`);
  }
  /** Somebody's booking; the one on a tour, where they have several. */
  bookingOf(name: string, tour?: Row): Row {
    return this.seek("bookings", (b) => b["buyer_name"] === name && (tour === undefined || idOf(b["departure_id"]) === String(tour["id"]) || idOf(b["moving_from_id"]) === String(tour["id"])), `booking of ${name}`);
  }
  isOn = (tour: Row): boolean => ["planned", "going", "to_decide"].includes(String(tour["state"]));
  paidFor = (booking: Row): number => this.rows.get("payments")!.filter((p) => idOf(p["booking_id"]) === String(booking["id"]) && !yes(p["voided"])).reduce((n, p) => n + (num(p["amount"]) ?? 0), 0);
}
