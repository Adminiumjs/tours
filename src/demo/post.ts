/**
 * What the made-up company would write. The producers are the manifest's own, so whoever Adminium tells of something has a
 * message here too, and the pages that say who was told say it; nothing is sent. What comes days later, a reminder or a
 * question after the tour, is not written.
 *
 * Demo build only.
 */
import { byId, idOf, str, yes, type Row } from "../data/rows.ts";
import type { Rows } from "../data/worked.ts";
import { TEAM } from "../data/sample/team.ts";
import { OUTBOX, PRODUCERS } from "../manifest/outbox.ts";
import { TABLES } from "../manifest/tables.ts";

interface Where { column: string; eq?: unknown; in?: unknown[]; isNull?: boolean }
interface Through { table: string; from: string; to: string; where?: Where[] }
interface Heard { table: string; column?: string; to?: unknown; columns?: string[]; where?: Where | Where[] }
interface Producer {
  kind: string;
  link: string;
  gate?: { setting?: { column: string }; feature?: string };
  onCreate?: Heard;
  onChange?: Heard;
  before?: unknown;
  due?: unknown;
  repeat?: true;
  repeatBy?: string;
  /** Everybody on a tour. */
  each?: { from: string; through: Through[] };
  /** Somebody who works there. */
  staff?: { from: string; through?: Through[]; user: { table: string; column: string } };
  recipient?: { column: string };
}
/** Whatever is written at once; the rest waits for a day of its own, or for an add-on the company has not got. */
const ALL = (PRODUCERS as unknown as Producer[]).filter((p) => p.before === undefined && p.due === undefined && p.gate?.feature === undefined);
const LINKS: readonly string[] = [...new Set([...Object.values(OUTBOX.links), OUTBOX.recipient.via])];
const listOf = <T,>(v: T | readonly T[] | undefined): readonly T[] => (v === undefined ? [] : Array.isArray(v) ? (v as readonly T[]) : [v as T]);
const same = (a: unknown, b: unknown): boolean => (typeof b === "boolean" ? yes(a) === b : typeof b === "number" ? Number(a ?? 0) === b : a === b);
const fits = (row: Row, w: Where): boolean => (w.isNull !== undefined ? (idOf(row[w.column]) === null) === w.isNull : w.in !== undefined ? w.in.some((v) => same(row[w.column], v)) : same(row[w.column], w.eq));
const targetOf = (table: string, column: string): string | undefined => TABLES.find((t) => t.ref === table)?.columns.find((c) => c.ref === column)?.references;
/** The tables whose rows somebody is told about. */
export const HEARD: ReadonlySet<string> = new Set(ALL.flatMap((p) => [p.onCreate?.table, p.onChange?.table].filter((t): t is string => t !== undefined)));

interface To { mail: string | null; language: unknown; customer?: string | null; booking?: string }
export class Post {
  private readonly rows: Rows;
  private readonly now: () => number;
  constructor(rows: Rows, now: () => number) {
    [this.rows, this.now] = [rows, now];
  }
  private find(ref: string | undefined, id: unknown): Row | undefined {
    return ref === undefined || idOf(id) === null ? undefined : this.rows.get(ref)?.find((r) => String(r["id"]) === idOf(id));
  }
  /** Something was saved: whoever is to hear of it is written to. `before` holds the rows as they stood. */
  hear(before: ReadonlyMap<string, readonly Row[]>): void {
    for (const p of ALL) {
      const on = p.onCreate ?? p.onChange!;
      const was = byId(before.get(on.table) ?? []);
      for (const row of this.rows.get(on.table) ?? []) {
        const old = was.get(String(row["id"]));
        if (p.onCreate !== undefined ? old !== undefined : old === undefined || !this.changed(on, old, row)) continue;
        this.write(p, on, row);
      }
    }
  }
  private changed(on: Heard, old: Row, row: Row): boolean {
    if (on.columns !== undefined) return on.columns.some((c) => (old[c] ?? null) !== (row[c] ?? null));
    const to = (r: Row) => listOf(on.to).some((v) => same(r[on.column!], v));
    return to(row) && !to(old);
  }
  private write(p: Producer, on: Heard, row: Row): void {
    const list = this.rows.get("messages")!;
    const switched = p.gate?.setting?.column;
    if (switched !== undefined && !yes(this.rows.get("settings")![0]?.[switched])) return;
    if (!listOf(on.where).every((w) => fits(row, w))) return;
    const key = p.repeatBy === undefined ? null : String(row[p.repeatBy] ?? "");
    if (p.repeat !== true && list.some((m) => m["kind"] === p.kind && idOf(m[p.link]) === String(row["id"]) && (key === null || m["repeat_key"] === key))) return;
    const now = new Date(this.now()).toISOString();
    for (const to of this.addressed(p, row)) {
      const message: Row = {
        ...Object.fromEntries(TABLES.find((t) => t.ref === "messages")!.columns.map((c) => [c.ref, c.default === undefined || c.default === "now" ? null : c.default])),
        ...this.linksOf(on.table, row), id: String(list.reduce((top, m) => Math.max(top, Number(m["id"])), 0) + 1), created_at: now, [p.link]: row["id"],
        ...(to.customer === undefined ? {} : { customer_id: to.customer }), ...(to.booking === undefined ? {} : { booking_id: to.booking }),
        kind: p.kind, to_address: to.mail, language: str(to.language) ?? "en-US", due_at: now, repeat_key: key, ...(to.mail === null ? { state: "skipped", skip_reason: "no-email" } : { state: "sent", sent_at: now }),
      };
      list.push(message);
    }
  }
  /** Whose it is: the guest of the row, everybody on the tour, somebody who works there, or the address the row names. */
  private addressed(p: Producer, row: Row): To[] {
    if (p.recipient !== undefined) return [{ mail: str(row[p.recipient.column]), language: row["language"] ?? row["supplier_language"] }];
    if (p.staff !== undefined) {
      const { from, through, user } = p.staff;
      return this.along(row, from, through).flatMap((id): To[] => {
        const who = TEAM.find((t) => t.key === this.find(user.table, id)?.[user.column]);
        return who === undefined ? [] : [{ mail: who.email, language: "de-DE", customer: null }];
      });
    }
    if (p.each !== undefined) {
      const [{ table, from, where = [] }] = p.each.through as [Through];
      return this.rows.get(table)!.filter((r) => idOf(r[from]) === idOf(row[p.each!.from]) && where.every((w) => fits(r, w))).map((b) => this.guestOf(b));
    }
    const booking = p.link === "booking_id" ? row : this.find("bookings", row["booking_id"]);
    return [this.guestOf(booking ?? row, booking === undefined ? row : undefined)];
  }
  private along(row: Row, from: string, through: Through[] = []): string[] {
    const first = through[0];
    if (first === undefined) return [idOf(row[from])].filter((id): id is string => id !== null);
    return this.rows.get(first.table)!.filter((r) => idOf(r[first.from]) === idOf(row[from]) && (first.where ?? []).every((w) => fits(r, w))).flatMap((r) => idOf(r[first.to]) ?? []);
  }
  private guestOf(booking: Row, about?: Row): To {
    const guest = this.find("customers", booking["customer_id"]);
    return { mail: str(guest?.["email"]) ?? str(booking["email"]), language: booking["language"] ?? guest?.["language"], customer: idOf(booking["customer_id"]), ...(about === undefined ? { booking: String(booking["id"]) } : {}) };
  }
  /** The links a message has to other rows are those its own row has. */
  private linksOf(table: string, row: Row): Row {
    return Object.fromEntries(LINKS.flatMap((column) => {
      const to = targetOf("messages", column);
      if (to === table) return [[column, row["id"]]];
      const [own] = (TABLES.find((t) => t.ref === table)?.columns ?? []).filter((c) => c.references === to && c.ref === column);
      return own === undefined || idOf(row[own.ref]) === null ? [] : [[column, row[own.ref]]];
    }));
  }
}
