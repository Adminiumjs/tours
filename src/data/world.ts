/**
 * The made-up company in memory: the app's tables with their own rules, read from the manifest. It works out totals, stamps
 * and copies, holds the states and their times, counts places, keeps a guide off two tours at once, makes the weekly
 * departures and keeps each role to what it may read and write, so a screen on the sample meets the refusals it would meet
 * on a real Adminium. Mails, add-ons and payment services are not in it.
 */
import { SessionPortError } from "@adminiumjs/app-kit/staff";

import { addDays, dayIn, digitsOf, instantIn } from "../i18n/format.ts";
import { AUTOMATIONS } from "../manifest/automations.ts";
import type { Column, Table } from "../manifest/columns.ts";
import { ISSUES } from "../manifest/issues.ts";
import { ROLES } from "../manifest/roles.ts";
import { TABLES } from "../manifest/tables.ts";
import { byId, yes, type Row } from "./rows.ts";
import { fillsGap, workOut, type Rows } from "./worked.ts";

export type Action = "read" | "create" | "update" | "delete";
/** The rows a save writes below its row, by their table's short name. */
export type Children = Record<string, readonly (Row & { children?: Children })[]>;
export interface Who {
  id: string;
  name: string;
  /** The app's roles by their keys (`desk`); none for whoever owns the whole Adminium. */
  roles: readonly string[];
}
/** Adminium itself, and a guest whose page has checked what it may write. */
export const ADMINIUM: Who = { id: "", name: "Adminium", roles: [] };

interface Reach { reach: string; while?: { column: string; in: unknown[] } }
interface Limit {
  rows?: Partial<Record<Action, Reach>>;
  readable?: string[];
  creatable?: string[];
  writable?: string[];
  creatableValues?: Record<string, unknown[]>;
  writableValues?: Record<string, unknown[]>;
  writableFrom?: Record<string, unknown[]>;
}
interface Where { column: string; eq?: unknown; in?: unknown[]; isNull?: boolean; gt?: number; gte?: number; lt?: number; lte?: number }
/** A moment on the row: a column, others that stand in for it, and hours after it. */
interface Moment { column: string; or?: { column: string }[]; latest?: boolean; plus?: { hours: unknown } }
interface Move { to: string; roles?: string[]; undo?: true; clears?: string[]; requires?: { where?: Where[]; time?: { before?: Moment; after?: Moment }; setting?: { table: string; column: string; eq: unknown }[] } }
interface States {
  column: string;
  initial: string;
  starts?: string[];
  moves: Record<string, (string | Move)[]>;
  timed?: { from: string; to: string; at: Moment; set?: Row }[];
  effects?: { on: { to: string }; via: string; set: Row }[];
  lock?: { when: string[]; except?: string[] };
}
interface Trigger { kind: string; event?: string; table?: string; changedColumn?: string; when?: Test[]; forEach?: { table: string; where: Test[]; once: boolean } }
interface Test { left: { field: string }; op: string; right?: unknown }
interface Act { kind: string; table?: string; name?: string; values?: Row }
interface Rule { key: string; trigger: Trigger; graph: { nodes: { action?: Act }[] } }
interface HoursBefore { column: string; hoursBefore: { via?: string; table?: string; column: string }[]; neverEarlier?: true }
interface Carry { byHand: string; kept?: boolean; columns: { column: string; from: string }[] }

const HOUR = 3_600_000;
const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const RULES = AUTOMATIONS as unknown as readonly Rule[];
const table = (ref: string): Table => {
  const found = TABLES.find((t) => t.ref === ref);
  if (found === undefined) throw new Error(`the app has no table "${ref}"`);
  return found;
};
const statesOf = (t: Table): States | undefined => t.states as unknown as States | undefined;
/** The same rows with the same values, a list or an object held as it is. */
const unmoved = (a: readonly Row[], b: readonly Row[]): boolean =>
  a.length === b.length && a.every((row, i) => {
    const now = b[i]!;
    const [was, is] = [Object.keys(row), Object.keys(now)];
    return was.length === is.length && was.every((k) => row[k] === now[k] || (typeof row[k] === "object" && JSON.stringify(row[k]) === JSON.stringify(now[k])));
  });
const refuse = (status: number, code: string, message: string, details: Row = {}): never => {
  throw new SessionPortError(message, status, code, details);
};
const invalid = (column: string, code: string): never => refuse(422, "VALIDATION_FAILED", "Some values were refused.", { fields: { [column]: { code } } });
const empty = (v: unknown): boolean => v === null || v === undefined || v === "";
const alike = (a: unknown, b: unknown): boolean => (typeof a === "boolean" || typeof b === "boolean" ? !empty(a) && !empty(b) && yes(a === "true" ? true : a) === yes(b === "true" ? true : b) : String(a ?? "") === String(b ?? ""));
const meets = (row: Row, w: Where): boolean => {
  const v = row[w.column];
  if (w.isNull !== undefined) return empty(v) === w.isNull;
  if (w.in !== undefined) return w.in.some((x) => alike(x, v));
  if (w.eq !== undefined) return typeof w.eq === "number" ? Number(v ?? 0) === w.eq : alike(w.eq, v);
  const n = Number(v ?? Number.NaN);
  return (w.gte === undefined || n >= w.gte) && (w.lte === undefined || n <= w.lte) && (w.gt === undefined || n > w.gt) && (w.lt === undefined || n < w.lt);
};
const iso = (at: number): string => new Date(at).toISOString();

interface InStep { slots: Record<string, string>; time: Record<string, string>; carries: Carry[]; person: Record<string, string>; state: { column: string; open: string }; held: string[] }

export class World {
  readonly rows: Rows;
  readonly zone: string;
  /** The currency Adminium keeps; what is worked out from here on has its places. */
  currency = "EUR";
  private offset: number;
  private ticked: number;
  private readonly keys = new Map<string, string>();
  /** The rows each table had when it was last filled: an id is never given twice. */
  private readonly last = new Map<string, number>();

  constructor(rows: Rows, at: { now: number; zone: string }) {
    this.rows = new Map(TABLES.map((t) => [t.ref, rows.get(t.ref) ?? []]));
    this.zone = at.zone;
    this.offset = at.now - Date.now();
    this.ticked = at.now;
    this.found();
    this.settle();
    // What a row is given when it is made, where the sample does not say it: its codes, and the hours before it starts.
    for (const t of TABLES)
      for (const row of this.rows.get(t.ref)!) {
        this.givenOut(t, row, null);
        const said = { ...row };
        this.times(t, row);
        for (const [c, v] of Object.entries(said)) if (!empty(v)) row[c] = v;
      }
    this.settle();
  }
  now(): number {
    return Date.now() + this.offset;
  }
  /** The clock on another moment: whatever Adminium does by itself until then is done. */
  setNow(at: number): void {
    this.offset = at - Date.now();
    this.tick();
  }

  /** Rows of a sample no real Adminium would hold: a value out of its list or range, one missing, a pair that may be there once. */
  refused(): string[] {
    return TABLES.flatMap((t) => this.rows.get(t.ref)!.flatMap((row) => {
      try {
        this.complete(t, row);
        return [];
      } catch (error) {
        return [`${t.ref} ${String(row["id"])}: ${JSON.stringify((error as { details?: unknown }).details)}`];
      }
    }));
  }

  // ── who may do what ──
  private held(who: Who, ref: string, action: Action) {
    return ROLES.filter((r) => who.roles.includes(r.key) && r.permissions.includes(`table:@${ref}:${action}`));
  }
  private limits(who: Who, ref: string, action: Action): (Limit | undefined)[] {
    return this.held(who, ref, action).map((r) => (r.limits as Record<string, Limit> | undefined)?.[ref]);
  }
  can(who: Who, ref: string, action: Action): boolean {
    return who.roles.length === 0 || this.held(who, ref, action).length > 0;
  }
  private need(who: Who, ref: string, action: Action): void {
    if (!this.can(who, ref, action)) refuse(403, "FORBIDDEN", "Your role may not do this.", { table: ref, action });
  }
  /** What this person's roles leave of a table's columns, or null for all of them. Two roles add up. */
  private limited(who: Who, ref: string, action: Action, what: "readable" | "creatable" | "writable"): Set<string> | null {
    if (who.roles.length === 0) return null;
    const lists = this.limits(who, ref, action).map((l) => l?.[what]);
    return lists.some((l) => l === undefined) ? null : new Set(lists.flatMap((l) => l!));
  }
  private values(who: Who, ref: string, action: Action, what: "creatableValues" | "writableValues" | "writableFrom"): Record<string, unknown[]> {
    const each = this.limits(who, ref, action).map((l) => l?.[what] ?? {});
    const columns = Object.keys(each[0] ?? {}).filter((c) => each.every((v) => v[c] !== undefined));
    return Object.fromEntries(columns.map((c) => [c, [...new Set(each.flatMap((v) => v[c]!))]]));
  }
  /** Whether a row is within reach: every row, or those that are this person's while a column says so. */
  private reaches(who: Who, ref: string, action: Action, row: Row): boolean {
    if (who.roles.length === 0) return true;
    return this.limits(who, ref, action).some((l) => {
      const reach = l?.rows?.[action];
      return reach?.reach !== "own" || ((reach.while === undefined || reach.while.in.some((v) => alike(v, row[reach.while!.column]))) && this.isOwn(who, ref, row));
    });
  }
  /** Whose a row is: who a column of it names, somebody named beside it, or whoever the row it hangs off belongs to. */
  private isOwn(who: Who, ref: string, row: Row): boolean {
    const t = table(ref);
    const above = (via: string): Row | undefined => (empty(row[via]) ? undefined : this.find(t.columns.find((c) => c.ref === via)!.references!, row[via]));
    return ((t.belongs ?? []) as { column?: string; person?: string; via?: string; through?: { table: string; link: string; user: string; while?: { column: string; in: unknown[] } } }[]).some((way) => {
      if (way.through !== undefined) {
        const { table: beside, link, user, while: still } = way.through;
        return this.rows.get(beside)!.some((r) => alike(r[link], row["id"]) && String(r[user] ?? "") === who.id && (still === undefined || still.in.includes(r[still.column])));
      }
      if (way.via !== undefined) {
        const parent = above(way.via);
        return parent !== undefined && this.isOwn(who, t.columns.find((c) => c.ref === way.via)!.references!, parent);
      }
      return String((way.person === undefined ? row[way.column!] : above(way.column!)?.[way.person]) ?? "") === who.id;
    });
  }

  read(who: Who, ref: string): Row[] {
    if (this.now() - this.ticked > 60_000) this.tick();
    this.need(who, ref, "read");
    const kept = this.limited(who, ref, "read", "readable");
    return (this.rows.get(ref) ?? []).filter((row) => this.reaches(who, ref, "read", row)).map((row) => (kept === null ? { ...row } : Object.fromEntries(Object.entries(row).filter(([k]) => k === "id" || kept.has(k)))));
  }

  // ── a save ──
  /** A weekly departure or a closed day moves the tours to come: seen by the next look, as Adminium does it right after the save. */
  private plans(ref: string): void {
    if (ref === "departure_slots" || ref === "closures") this.ticked = 0;
  }
  save(who: Who, ref: string, values: Row, children: Children = {}, clientKey?: string): Row {
    if (clientKey !== undefined && !table(ref).columns.some((c) => c.rules?.["retryKey"] === true)) throw new Error("This table keeps no retry key.");
    if (clientKey !== undefined && this.keys.has(`${ref}/${clientKey}`)) return { ...this.one(ref, this.keys.get(`${ref}/${clientKey}`)!) };
    return this.whole((before) => {
      const row = this.insert(who, ref, values, children);
      this.after(before);
      this.plans(ref);
      if (clientKey !== undefined) this.keys.set(`${ref}/${clientKey}`, String(row["id"]));
      return { ...row };
    });
  }
  /** What a save would write, and nothing kept of it. */
  dryRun(who: Who, ref: string, values: Row, children: Children = {}): { row: Row; children: Record<string, Row[]> } {
    const kept = this.copy();
    try {
      const row = this.insert(who, ref, values, children);
      this.settle();
      const below = Object.fromEntries(Object.keys(children).map((child) => [child, this.rows.get(child)!.filter((r) => alike(r[this.linkOf(child, ref)], row["id"])).map((r) => ({ ...r }))]));
      return { row: { ...row }, children: below };
    } finally {
      this.back(kept);
    }
  }
  /** `seen` is what the screen showed of the row: moved on since, the change is refused. */
  update(who: Who, ref: string, id: string, patch: Row, from?: Row, seen?: Row): Row {
    this.need(who, ref, "update");
    return this.whole((kept) => {
      const row = this.one(ref, id);
      if (!this.reaches(who, ref, "update", row)) refuse(404, "NOT_FOUND", "There is no such row.", { table: ref, id });
      this.mayWrite(who, ref, "update", patch, row);
      for (const [column, was] of Object.entries(seen ?? {})) if (String(row[column] ?? "") !== String(was ?? "")) refuse(409, "ROW_CHANGED", "The row changed while you were changing it; look again.", { column });
      this.change(who, table(ref), row, patch, from);
      this.agreed(table(ref), row);
      this.after(kept);
      this.plans(ref);
      return { ...row };
    });
  }
  remove(who: Who, ref: string, id: string): void {
    this.need(who, ref, "delete");
    const row = this.one(ref, id);
    if (!this.reaches(who, ref, "delete", row)) refuse(404, "NOT_FOUND", "There is no such row.", { table: ref, id });
    const states = statesOf(table(ref));
    if (states?.lock?.when.includes(String(row[states.column])) === true) refuse(409, "RECORD_LOCKED", `This ${ref} row is ${String(row[states.column])}, so it cannot be deleted.`);
    if (TABLES.some((t) => t.columns.some((c) => c.references === ref && this.rows.get(t.ref)!.some((r) => alike(r[c.ref], id))))) refuse(409, "CONFLICT", "Other rows need this one.", { table: ref, id });
    this.rows.set(ref, this.rows.get(ref)!.filter((r) => r !== row));
    this.settle();
  }

  /** All of a save, or none of it. */
  private whole<T>(run: (kept: Rows) => T): T {
    const kept = this.copy();
    try {
      return run(kept);
    } catch (error) {
      this.back(kept);
      throw error;
    }
  }
  private copy(): Rows {
    return new Map([...this.rows].map(([ref, list]) => [ref, list.map((r) => ({ ...r }))]));
  }
  private back(kept: Rows): void {
    for (const [ref, list] of kept) this.rows.set(ref, list);
  }
  private settle(): void {
    workOut(TABLES, this.rows, digitsOf(this.currency));
  }
  private find(ref: string, id: unknown): Row | undefined {
    return this.rows.get(ref)?.find((r) => String(r["id"]) === String(id));
  }
  private one(ref: string, id: string): Row {
    return this.find(ref, id) ?? refuse(404, "NOT_FOUND", "There is no such row.", { table: ref, id });
  }
  private linkOf(child: string, parent: string): string {
    return table(child).columns.find((c) => c.references === parent && c.rules?.["copy"] === undefined)?.ref ?? refuse(422, "VALIDATION_FAILED", `This table has no relation called "${child}".`);
  }
  private mayWrite(who: Who, ref: string, action: "create" | "update", values: Row, before?: Row): void {
    const create = action === "create";
    const allowed = this.limited(who, ref, action, create ? "creatable" : "writable");
    const only = this.values(who, ref, action, create ? "creatableValues" : "writableValues");
    const starts = create ? {} : this.values(who, ref, action, "writableFrom");
    for (const [column, v] of Object.entries(values)) {
      if (!table(ref).columns.some((c) => c.ref === column)) refuse(422, "UNKNOWN_IDENTIFIER", `Unknown column "${column}" on ${ref}.`, { table: ref, column });
      if (allowed !== null && !allowed.has(column) && !(create && empty(v))) refuse(403, "COLUMN_FORBIDDEN", `Your role may not write ${column}.`, { table: ref, column });
      if (only[column] !== undefined && !empty(v) && !only[column].some((x) => alike(x, v))) refuse(403, "COLUMN_FORBIDDEN", `Your role may not write ${column} so.`, { table: ref, column });
      if (starts[column]?.some((x) => alike(x, before?.[column])) === false) refuse(403, "COLUMN_FORBIDDEN", `Your role may not change ${column} from here.`, { table: ref, column });
    }
  }

  private insert(who: Who, ref: string, values: Row, children: Children = {}, system = false, above?: string): Row {
    if (!system) {
      this.need(who, ref, "create");
      this.mayWrite(who, ref, "create", values);
    }
    const t = table(ref);
    const list = this.rows.get(ref)!;
    const id = Math.max(this.last.get(ref) ?? 0, ...list.map((r) => Number(r["id"]))) + 1;
    this.last.set(ref, id);
    const row: Row = { id: String(id), created_at: iso(this.now()) };
    for (const c of t.columns) if (c.role === undefined && c.ref !== "id" && c.ref !== "created_at") row[c.ref] = fillsGap(c) ? values[c.ref] : (values[c.ref] ?? this.start(c));
    list.push(row);
    this.givenOut(t, row, null);
    this.settle();
    this.stamp(who, t, row, null);
    this.times(t, row);
    for (const [child, below] of Object.entries(children)) {
      const via = this.linkOf(child, ref);
      for (const { children: more, ...one } of below) this.insert(who, child, { ...one, [via]: row["id"] }, more ?? {}, system, via);
    }
    if (t.fromTemplate !== undefined && !empty(row[t.fromTemplate.column])) {
      const { column, tasks, children: child, copy } = t.fromTemplate;
      const [from, via] = [this.linkOf(tasks, t.columns.find((c) => c.ref === column)!.references!), this.linkOf(child, ref)];
      for (const one of this.rows.get(tasks)!.filter((r) => alike(r[from], row[column]))) this.insert(ADMINIUM, child, { ...Object.fromEntries(copy.map((c) => [c, one[c]])), [via]: row["id"] }, {}, true);
    }
    this.settle();
    const states = statesOf(t);
    if (states !== undefined && !system) {
      const state = String(row[states.column]);
      if (state !== states.initial && !(states.starts ?? []).includes(state)) refuse(409, "STATE_MOVE_REFUSED", `A ${ref} row does not start as ${state}.`, { column: states.column, to: state });
    }
    this.guarded(t, null, row);
    if (!system) this.agreed(t, row);
    this.links(t, row, null, above);
    this.complete(t, row);
    this.takes(who, t, row, null);
    return row;
  }
  /** One row changed, by a person, by the clock or by another row, under the same rules. */
  private change(who: Who, t: Table, row: Row, patch: Row, from?: Row, timed = false): void {
    const before = { ...row };
    const states = statesOf(t);
    const move = states === undefined ? null : this.move(who, t.ref, states, before, patch, from, timed);
    Object.assign(row, patch, Object.fromEntries((move?.clears ?? []).map((c) => [c, null])));
    // Another row linked: what is copied from it is taken again, unless the save says it itself.
    for (const c of t.columns) {
      const via = (c.rules?.["copy"] as { via: string } | undefined)?.via;
      if (via !== undefined && fillsGap(c) && !(c.ref in patch) && !empty(row[via]) && !alike(row[via], before[via])) row[c.ref] = undefined;
    }
    this.givenOut(t, row, before);
    this.settle();
    this.stamp(who, t, row, before);
    if (move?.undo === true) this.unstamp(t, row, String(before[states!.column]));
    this.times(t, row, before);
    this.settle();
    this.guarded(t, before, row);
    if (states !== undefined && move !== null) {
      // Asked of the row as it will stand, with its sums worked out again.
      for (const w of move.requires?.where ?? []) if (!meets(row, w)) refuse(409, "STATE_MOVE_REFUSED", `A ${t.ref} row goes from ${String(before[states.column])} to ${move.to} only when ${w.column} allows it.`, { column: states.column, from: before[states.column], to: move.to, requires: w.column });
      for (const effect of (states.effects ?? []).filter((e) => e.on.to === move.to && !empty(row[e.via]))) {
        const beside = table(t.columns.find((c) => c.ref === effect.via)!.references!);
        const theirs = this.one(beside.ref, String(row[effect.via]));
        const [column] = Object.keys(effect.set) as [string];
        if (statesOf(beside)?.moves[String(theirs[column])]?.some((m) => (typeof m === "string" ? m : m.to) === effect.set[column]) === true) this.change(ADMINIUM, beside, theirs, effect.set);
      }
    }
    if (!timed) this.links(t, row, before);
    this.complete(t, row);
    this.takes(who, t, row, before);
  }
  /** Whether this person may take this step at all, and the step; null when the state stays. */
  private move(who: Who, ref: string, states: States, before: Row, patch: Row, from: Row | undefined, timed: boolean): Move | null {
    const now = String(before[states.column]);
    if (states.lock?.when.includes(now) === true && !timed) for (const column of Object.keys(patch)) if (column !== states.column && !(states.lock.except ?? []).includes(column)) refuse(409, "RECORD_LOCKED", `A ${ref} row is no longer changed once it is ${now}.`, { column });
    const to = patch[states.column];
    if (to === undefined || to === now) return null;
    const details = { column: states.column, from: now, to };
    const move = (states.moves[now] ?? []).map((m): Move => (typeof m === "string" ? { to: m } : m)).find((m) => m.to === to);
    // The clock is no person of a role, and what a move asks of the row holds for it too.
    if (timed) return { ...move, to: String(to) };
    if (move === undefined) return refuse(409, "STATE_MOVE_REFUSED", `A ${ref} row does not go from ${now} to ${String(to)}.`, details);
    if (move.roles !== undefined && who.roles.length > 0 && !move.roles.some((r) => who.roles.includes(r))) refuse(409, "STATE_MOVE_REFUSED", "Only some roles may make this move.", { ...details, roles: move.roles });
    if (move.undo === true && from?.[states.column] !== now) refuse(409, "STATE_MOVE_REFUSED", "Taking a step back says what it takes back.", details);
    const { before: until, after } = move.requires?.time ?? {};
    const [end, start] = [until === undefined ? null : this.moment(until, before), after === undefined ? null : this.moment(after, before)];
    if ((until !== undefined && (end === null || this.now() >= end)) || (start !== null && this.now() < start)) refuse(409, "STATE_MOVE_REFUSED", `The time for ${move.to} is over, or not yet come.`, { ...details, reason: "time" });
    for (const wanted of move.requires?.setting ?? []) if (!alike(this.setting(wanted), wanted.eq)) refuse(409, "STATE_MOVE_REFUSED", `${move.to} is switched off in the settings.`, { ...details, reason: "setting" });
    return move;
  }
  private setting(v: unknown): unknown {
    return typeof v === "object" && v !== null && "table" in v ? this.rows.get("settings")![0]?.[(v as unknown as { column: string }).column] : v;
  }
  private moment({ column, or = [], latest, plus }: Moment, row: Row): number | null {
    const all = [column, ...or.map((o) => o.column)].flatMap((c) => (empty(row[c]) ? [] : [Date.parse(String(row[c]))]));
    if (all.length === 0) return null;
    return (latest === true ? Math.max(...all) : all[0]!) + Number(this.setting(plus?.hours) ?? 0) * HOUR;
  }

  // ── what Adminium fills in ──
  private start(c: Column): unknown {
    const from = (c.rules?.["default"] as { from?: { table: string; column: string } | "connection.currency" } | undefined)?.from;
    if (from === "connection.currency") return this.currency;
    if (from !== undefined) return this.rows.get(from.table)?.[0]?.[from.column] ?? null;
    return c.default === undefined || c.default === "now" ? null : c.default;
  }
  /** Codes, running numbers, and links found by a typed code. */
  private givenOut(t: Table, row: Row, before: Row | null): void {
    for (const c of t.columns) {
      const code = c.rules?.["code"] as { length: number; prefix?: string; renew?: { on: { column: string; values?: unknown[] } } } | undefined;
      if (code !== undefined) {
        const on = code.renew?.on;
        const renewed = on !== undefined && before !== null && !alike(before[on.column], row[on.column]) && (on.values === undefined || on.values.includes(row[on.column]));
        if (empty(row[c.ref]) || renewed) row[c.ref] = `${code.prefix ?? ""}${this.code(`${t.ref}.${c.ref}.${String(row["id"])}.${renewed ? String(before[c.ref]) : ""}`, code.length)}`;
      }
      const sequence = c.rules?.["sequence"] as { start?: number; startSetting?: unknown } | undefined;
      if (sequence !== undefined && before === null && empty(row[c.ref])) row[c.ref] = Math.max((sequence.start ?? Number(this.setting(sequence.startSetting) ?? 1)) - 1, ...this.rows.get(t.ref)!.filter((r) => r !== row).map((r) => Number(r[c.ref] ?? 0))) + 1;
      const format = c.rules?.["format"] as { from: string; prefixSetting?: unknown; pad: number } | undefined;
      if (format !== undefined && before === null) row[c.ref] = `${String(this.setting(format.prefixSetting) ?? "")}${String(row[format.from]).padStart(format.pad, "0")}`;
      const lookup = c.rules?.["lookup"] as { from: string; table: unknown; column: string; where?: Where[] } | undefined;
      if (lookup !== undefined && typeof lookup.table === "string" && !alike(before?.[lookup.from], row[lookup.from])) {
        const found = this.rows.get(lookup.table)!.find((r) => String(r[lookup.column]).toUpperCase() === String(row[lookup.from]).toUpperCase() && (lookup.where ?? []).every((w) => meets(r, w)));
        if (!empty(row[lookup.from]) && found === undefined) invalid(lookup.from, "not-found");
        row[c.ref] = found?.["id"] ?? null;
      }
    }
  }
  /** The same row has the same code each time the sample is opened; no two rows share one. */
  private code(of: string, length: number): string {
    const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    let n = 2_166_136_261;
    let out = "";
    for (let i = 0; out.length < length; i += 1) {
      for (const letter of `${of}${String(i)}`) n = Math.imul(n ^ letter.charCodeAt(0), 16_777_619) >>> 0;
      out += LETTERS[n % LETTERS.length]!;
    }
    return out;
  }
  private stamp(who: Who, t: Table, row: Row, before: Row | null): void {
    type On = "create" | { column?: string; values?: unknown[]; columns?: string[] };
    const changed = (column: string) => (before === null ? !empty(row[column]) : !alike(before[column], row[column]));
    const hits = (on: On): boolean => (on === "create" ? before === null : on.columns !== undefined ? before === null || on.columns.some(changed) : changed(on.column!) && (on.values === undefined || on.values.some((v) => alike(v, row[on.column!]))));
    for (const c of t.columns) {
      const rule = c.rules?.["stamp"] as { set: unknown; on: On | On[] } | undefined;
      if (rule !== undefined && [rule.on].flat().some(hits)) row[c.ref] = this.stamped(who, rule.set, row);
    }
  }
  /** A step taken back takes back what it stamped. */
  private unstamp(t: Table, row: Row, was: string): void {
    for (const c of t.columns) {
      const rule = c.rules?.["stamp"] as { clearOnBack?: true; on: { column?: string; values?: unknown[] } } | undefined;
      if (rule?.clearOnBack === true && rule.on.values?.includes(was) === true) row[c.ref] = null;
    }
  }
  private stamped(who: Who, set: unknown, row: Row): unknown {
    if (set === "now") return iso(this.now());
    if (set === "today") return dayIn(iso(this.now()), this.zone);
    if (set === "user-name") return who.name;
    if (set === "user-id") return who.id;
    const [kind, raw] = Object.entries(set as Record<string, Record<string, unknown>>)[0]!;
    if (kind === "copy") return row[raw as unknown as string] ?? null;
    if (kind === "addMinutes") return iso(this.now() + Number(this.setting(raw["minutes"]) ?? 0) * 60_000);
    if (kind !== "moment") throw new Error(`the sample does not stamp "${kind}"`);
    const from = row[raw["column"] as string];
    const [plus, minus] = [raw["plus"], raw["minus"]].map((x) => (x ?? {}) as { hours?: unknown; days?: unknown });
    const hours = (x: typeof plus) => Number(this.setting(x!.hours) ?? 0) + 24 * Number(this.setting(x!.days) ?? 0);
    return empty(from) ? null : iso(Date.parse(String(from)) + (hours(plus) - hours(minus)) * HOUR);
  }
  /** The hours before a dated row starts at which its sale closes, it is decided, a cancel stops being free. */
  private times(t: Table, row: Row, before: Row | null = null): void {
    const rules = (t.timetable as { rules?: HoursBefore[]; time?: { start: string } } | undefined)?.rules;
    const start = (t.timetable as { time?: { start: string } } | undefined)?.time?.start;
    if (rules === undefined || start === undefined || empty(row[start])) return;
    if (before !== null && alike(before[start], row[start]) && alike(before["program_id"], row["program_id"])) return;
    for (const { column, hoursBefore, neverEarlier } of rules) {
      const hours = hoursBefore.map((h) => (h.via === undefined ? this.rows.get(h.table!)![0] : this.find(t.columns.find((c) => c.ref === h.via)!.references!, row[h.via]))?.[h.column]).find((h) => !empty(h));
      const at = hours === undefined ? null : iso(Date.parse(String(row[start])) - Number(hours) * HOUR);
      row[column] = neverEarlier === true && before !== null && at !== null && !empty(row[column]) && String(row[column]) > at ? row[column] : at;
    }
  }

  // ── what Adminium refuses ──
  private links(t: Table, row: Row, before: Row | null, above?: string): void {
    for (const c of t.columns) {
      if (c.references === undefined || empty(row[c.ref]) || alike(before?.[c.ref], row[c.ref])) continue;
      const named = this.find(c.references, row[c.ref]) ?? invalid(c.ref, "not-found");
      // The row it is saved with is judged as it was before the save: with none of its rows yet.
      if (c.ref === above) continue;
      if (!((c.rules?.["linkable"] as { where?: Where[] } | undefined)?.where ?? []).every((w) => meets(named, w))) invalid(c.ref, "not-allowed");
    }
  }
  /** What a row must hold: the columns that may not be empty, and those another value asks for. */
  private complete(t: Table, row: Row): void {
    const others = this.rows.get(t.ref)!.filter((r) => r !== row);
    for (const c of t.columns) {
      const when = c.rules?.["requiredWhen"] as { column: string; in: unknown[] } | undefined;
      if (when !== undefined && empty(row[c.ref]) && when.in.some((v) => alike(v, row[when.column]))) invalid(c.ref, "required");
      const worked = ["formula", "rollup", "copy", "stamp"].some((rule) => c.rules?.[rule] !== undefined);
      // PostgreSQL and MySQL take no yes for a number, whatever SQLite does.
      if (typeof row[c.ref] === "boolean" && ["int", "money", "decimal"].includes(c.type)) invalid(c.ref, "not-a-number");
      if (c.nullable !== true && c.role === undefined && empty(row[c.ref]) && !worked) invalid(c.ref, "required");
      const may = c.rules?.["validation"] as { min?: number; max?: number } | undefined;
      if (may !== undefined && !empty(row[c.ref]) && (Number(row[c.ref]) < (may.min ?? -Infinity) || Number(row[c.ref]) > (may.max ?? Infinity))) invalid(c.ref, "out-of-range");
      const after = c.rules?.["notBefore"] as { column: string } | undefined;
      if (after !== undefined && !empty(row[c.ref]) && !empty(row[after.column]) && (c.type === "int" ? Number(row[c.ref]) < Number(row[after.column]) : String(row[c.ref]) < String(row[after.column]))) invalid(c.ref, "out-of-range");
      const list = c.rules?.["enumLabels"] as { labels: Record<string, unknown> } | undefined;
      if (list !== undefined && !empty(row[c.ref]) && !Object.hasOwn(list.labels, String(row[c.ref]))) invalid(c.ref, "not-allowed");
      if (c.unique === true && !empty(row[c.ref]) && others.some((r) => alike(r[c.ref], row[c.ref]))) invalid(c.ref, "taken");
    }
    for (const set of t.unique ?? []) if (!set.some((c) => empty(row[c])) && others.some((r) => set.every((c) => alike(r[c], row[c])))) invalid(set.at(-1)!, "taken");
  }
  /** A column that changes only while another says so, before the change and as it leaves the row: a new day first, then the move back. */
  private guarded(t: Table, before: Row | null, row: Row): void {
    if (before === null) return;
    for (const c of t.columns) {
      const guards = c.rules?.["changes"] as { while: { column: string; in: unknown[] } }[] | undefined;
      if (guards === undefined || alike(before[c.ref], row[c.ref])) continue;
      for (const { while: w } of guards) if (![before, row].every((r) => w.in.some((v) => alike(v, r[w.column])))) refuse(403, "COLUMN_FORBIDDEN", `${c.ref} no longer changes.`, { table: t.ref, column: c.ref });
    }
  }
  /** What the public doors ask of a booking, and Adminium of everybody who saves one: a tour that is theirs, and still takes guests. */
  private agreed(t: Table, row: Row): void {
    if (t.ref === "bookings" && Number(row["wrong_tour"] ?? 0) !== 0) invalid("wrong_tour", "not-allowed");
  }
  /** The places and the time a row takes. */
  private takes(who: Who, t: Table, row: Row, before: Row | null): void {
    const capacity = t.capacity as { via: string; size: { column: string }; amount: string; window?: { closes: string }; countWhere: { column: string; values: string[] }; reserved?: { states: string[] } } | undefined;
    if (capacity !== undefined && !empty(row[capacity.via])) {
      const { via, size, amount, countWhere, reserved } = capacity;
      // Places kept back are taken for a guest, and still there for whoever sells at the desk.
      const back = (r: Row) => (reserved?.states ?? []).includes(String(r[countWhere.column]));
      const mayUse = who.id !== "" && !back(row);
      const counts = (r: Row | null) => r !== null && countWhere.values.includes(String(r[countWhere.column])) && !(mayUse && back(r));
      const more = counts(row) && (!counts(before) || !alike(before![via], row[via]) || Number(row[amount]) > Number(before![amount]));
      const pool = this.one(t.columns.find((c) => c.ref === via)!.references!, String(row[via]));
      const taken = this.rows.get(t.ref)!.filter((r) => alike(r[via], row[via]) && counts(r)).reduce((sum, r) => sum + Number(r[amount] ?? 0), 0);
      if (more && taken > Number(pool[size.column])) refuse(409, "CAPACITY_FULL", "There is no more room.", { pool: String(pool["id"]) });
    }
    const occupies = t.occupies as { resource: string | string[]; start: string; end: string; countWhere: { column: string; values: string[] } } | undefined;
    if (occupies === undefined) return;
    const { start, end, countWhere } = occupies;
    const on = (r: Row) => countWhere.values.includes(String(r[countWhere.column]));
    if (!on(row)) return;
    for (const resource of [occupies.resource].flat())
      if (!empty(row[resource]) && this.rows.get(t.ref)!.some((r) => r !== row && on(r) && alike(r[resource], row[resource]) && String(r[start]) < String(row[end]) && String(row[start]) < String(r[end]))) refuse(409, "BOOKING_TAKEN", "Somebody or something is on another tour then.", { column: resource });
  }

  // ── what happens by itself ──
  /** After a save: the rows made from rows, and the rules that listen to what has just changed. */
  private after(kept: Rows): void {
    this.settle();
    this.found();
    for (let round = 0; round < 6; round += 1) {
      const seen = this.copy();
      this.issue();
      for (const { trigger, graph } of RULES) {
        const steps = this.saves(graph);
        if (steps.length === 0 || trigger.kind !== "record") continue;
        const before = byId(kept.get(trigger.table!)!);
        for (const row of [...this.rows.get(trigger.table!)!]) {
          const was = before.get(String(row["id"]));
          const heard = trigger.event === "created" ? was === undefined : was !== undefined && !alike(was[trigger.changedColumn!], row[trigger.changedColumn!]);
          if (heard && (trigger.when ?? []).every((test) => this.passes(test, row))) this.tryTo(() => this.act(steps, trigger.table!, row));
        }
      }
      this.settle();
      if (TABLES.every((t) => unmoved(seen.get(t.ref)!, this.rows.get(t.ref)!))) return;
      kept = seen;
    }
  }
  /** What a rule saves; what it tells people is not in the sample. */
  private saves(graph: Rule["graph"]): Act[] {
    return graph.nodes.flatMap(({ action }) => (action !== undefined && ["record.update", "record.create"].includes(action.kind) ? [action] : []));
  }
  /** The steps of a rule, one after the other: the row itself changed, or another one made that later steps name. */
  private act(steps: readonly Act[], ref: string, row: Row): void {
    const made = new Map<string, Row>();
    for (const { kind, table: into, name, values = {} } of steps) {
      const next = this.filled(values, row, made);
      if (kind === "record.update") this.change(ADMINIUM, table(ref), row, next);
      else made.set(name ?? "", this.insert(ADMINIUM, into!, next, {}, true));
    }
    this.found();
  }
  /** Links Adminium finds by what two rows both hold, for the rows that have none yet. */
  private found(): void {
    for (const t of TABLES)
      for (const c of t.columns) {
        const by = c.rules?.["linkBy"] as { table: string; on: { column: string; equals: string }[] } | undefined;
        if (by === undefined) continue;
        const key = (r: Row, columns: readonly string[]) => (columns.some((x) => empty(r[x])) ? null : columns.map((x) => String(r[x]).toLowerCase()).join("|"));
        const there = new Map(this.rows.get(by.table)!.map((r) => [key(r, by.on.map((x) => x.column)), r["id"]]));
        there.delete(null);
        for (const row of this.rows.get(t.ref)!) row[c.ref] = there.get(key(row, by.on.map((x) => x.equals))) ?? null;
      }
  }
  private issue(): void {
    for (const { when, make, link, per, values } of ISSUES as readonly { when: { table: string; column: string; to: unknown[] }; make: string; link?: string; per?: string[]; values: Record<string, { from: string }> }[])
      for (const row of [...this.rows.get(when.table)!]) {
        if (!when.to.some((v) => alike(v, row[when.column]))) continue;
        const next: Row = { ...Object.fromEntries(Object.entries(values).map(([c, v]) => [c, row[v.from]])), ...(link === undefined ? {} : { [link]: row["id"] }) };
        const same = per ?? [link!, "way"];
        if (!this.rows.get(make)!.some((r) => same.every((c) => alike(r[c], next[c])))) this.insert(ADMINIUM, make, next, {}, true);
      }
    this.found();
  }
  private passes({ left, op, right }: Test, row: Row): boolean {
    const v = row[left.field];
    if (op === "is_empty" || op === "not_empty") return empty(v) === (op === "is_empty");
    if (op === "is") return alike(v, right) || (typeof v !== "string" && (right === "true" || right === "false") && !empty(v) && yes(v) === (right === "true"));
    const { amount, unit } = right as { amount: number; unit: string };
    const span = amount * ({ minutes: 60_000, hours: HOUR, days: 24 * HOUR }[unit] ?? 0);
    const ago = this.now() - Date.parse(String(v));
    return !empty(v) && (op === "within_last" ? ago >= 0 && ago <= span : op === "within_next" ? ago <= 0 && -ago <= span : ago > span);
  }
  private filled(values: Row, row: Row, made: ReadonlyMap<string, Row> = new Map()): Row {
    const fill = (v: unknown): unknown => (typeof v === "object" && v !== null && "now" in v ? iso(this.now()) : typeof v === "string" ? v.replace(/\{\{record\.(\w+)[^}]*\}\}/g, (_, c: string) => String(row[c] ?? "")).replace(/\{\{steps\.(\w+)\.(\w+)\}\}/g, (_, step: string, c: string) => String(made.get(step)?.[c] ?? "")) || null : v);
    return Object.fromEntries(Object.entries(values).map(([c, v]) => [c, fill(v)]));
  }
  /** One row that cannot move holds nobody else up. */
  private tryTo(run: () => void): boolean {
    const kept = this.copy();
    try {
      run();
      return true;
    } catch (error) {
      if (!(error instanceof SessionPortError)) throw error;
      // The rows stay the very same objects, so a list being walked is still the world's.
      for (const [ref, list] of kept) {
        const now = this.rows.get(ref)!;
        now.length = list.length;
        list.forEach((r, i) => (now[i] === undefined ? (now[i] = r) : Object.assign(now[i], r)));
      }
      return false;
    }
  }
  /** Everything whose moment has passed: states, the rules that look round, and the weekly departures. */
  tick(): void {
    this.ticked = this.now();
    this.fillWeeks();
    for (let round = 0; round < 8; round += 1) {
      const kept = this.copy();
      let moved = false;
      for (const t of TABLES) {
        const states = statesOf(t);
        for (const { from, to, at, set } of states?.timed ?? [])
          for (const row of [...this.rows.get(t.ref)!]) {
            const when = row[states!.column] === from ? this.moment(at, row) : null;
            if (when !== null && when <= this.now()) moved = this.tryTo(() => this.change(ADMINIUM, t, row, { ...set, [states!.column]: to }, undefined, true)) || moved;
          }
      }
      for (const { trigger, graph } of RULES) {
        const values = this.saves(graph)[0]?.values ?? null;
        const each = trigger.forEach;
        if (values === null || each === undefined) continue;
        for (const row of [...this.rows.get(each.table)!]) {
          if (!each.where.every((test) => this.passes(test, row))) continue;
          const next = this.filled(values, row);
          if (each.once && Object.keys(next).every((c) => !empty(row[c]))) continue;
          moved = this.tryTo(() => this.change(ADMINIUM, table(each.table), row, next)) || moved;
        }
      }
      this.after(kept);
      if (!moved) return;
    }
  }
  /** A weekly one that changed takes its tours along from that day on: those with guests keep their day, and what was set by hand stays. */
  private inStep(t: Table, { slots, time, carries, person, state, held }: InStep): void {
    for (const row of [...this.rows.get(t.ref)!]) {
      if (empty(row[slots["link"]!]) || row[state.column] !== state.open || Date.parse(String(row[time["start"]!])) <= this.now()) continue;
      const slot = this.rows.get(slots["table"]!)!.find((s) => alike(s["id"], row[slots["link"]!]));
      if (slot === undefined) continue;
      const stands = String(row[slots["day"]!]).slice(0, 10);
      if (!empty(slot[slots["since"]!]) && stands < String(slot[slots["since"]!]).slice(0, 10)) continue;
      const booked = held.some((c) => Number(row[c] ?? 0) > 0);
      const day = booked ? stands : addDays(stands, (DAYS.indexOf(String(slot[slots["weekday"]!])) + 6) % 7 - ((new Date(`${stands}T12:00:00Z`).getUTCDay() + 6) % 7));
      const runs = yes(slot[slots["active"]!]) && String(slot[slots["from"]!] ?? "") <= day && (empty(slot[slots["until"]!]) || day <= String(slot[slots["until"]!]));
      if (!runs) {
        if (!booked) this.dropped(t.ref, row);
        continue;
      }
      const next: Row = {};
      const start = instantIn(day, String(slot[slots["starts"]!]).slice(0, 5), this.zone);
      if (!yes(row[time["byHand"]!]) && Date.parse(start) > this.now()) Object.assign(next, { [slots["day"]!]: day, [time["start"]!]: start, [time["end"]!]: iso(Date.parse(start) + Number(slot[slots["minutes"]!]) * 60_000) });
      for (const group of carries) if (!yes(row[group.byHand]) && !(group.kept === true && booked)) for (const { column, from } of group.columns) next[column] = slot[from] ?? null;
      const theirs = slot[person["from"]!] ?? null;
      next[person["usual"]!] = theirs;
      if (alike(row[person["column"]!] ?? null, row[person["usual"]!] ?? null)) next[person["column"]!] = theirs;
      const moved = Object.fromEntries(Object.entries(next).filter(([c, v]) => (c.endsWith("_at") ? Date.parse(String(v)) !== Date.parse(String(row[c])) : String(v ?? "") !== String(row[c] ?? ""))));
      if (Object.keys(moved).length > 0) this.tryTo(() => this.change(ADMINIUM, t, row, moved, undefined, true));
    }
  }
  /** A tour nobody is on, taken away with what hangs off it. */
  private dropped(ref: string, row: Row): void {
    for (const t of TABLES) for (const c of t.columns) if (c.references === ref) for (const below of [...this.rows.get(t.ref)!]) if (alike(below[c.ref], row["id"])) {
      if (c.nullable === true) below[c.ref] = null;
      else this.dropped(t.ref, below);
    }
    const list = this.rows.get(ref)!;
    list.splice(list.indexOf(row), 1);
  }
  /** The dated rows of each weekly one, as many weeks ahead as the settings say. */
  private fillWeeks(): void {
    const today = dayIn(iso(this.now()), this.zone);
    for (const t of TABLES.filter((x) => x.timetable !== undefined)) {
      const { slots, time, carries, person, ahead, state } = t.timetable as unknown as { slots: Record<string, string>; time: Record<string, string>; carries: Carry[]; person: Record<string, string>; ahead: { table: string; column: string }; state: { column: string; open: string } };
      this.inStep(t, t.timetable as unknown as InStep);
      const weeks = Number(this.rows.get(ahead.table)![0]?.[ahead.column] ?? 0);
      const shut = (day: string) => this.rows.get("closures")!.some((c) => yes(c["active"]) && String(c["from_on"]) <= day && day <= String(c["to_on"]));
      const made = new Set(this.rows.get(t.ref)!.map((r) => `${String(r[slots["link"]!])}/${String(r[slots["day"]!])}`));
      for (const slot of this.rows.get(slots["table"]!)!.filter((s) => yes(s[slots["active"]!]))) {
        for (let n = 0; n < weeks * 7; n += 1) {
          const day = addDays(today, n);
          const outside = String(slot[slots["from"]!] ?? "") > day || (!empty(slot[slots["until"]!]) && String(slot[slots["until"]!]) < day);
          if (DAYS[new Date(`${day}T12:00:00Z`).getUTCDay()] !== slot[slots["weekday"]!] || outside || shut(day) || made.has(`${String(slot["id"])}/${day}`)) continue;
          const starts = instantIn(day, String(slot[slots["starts"]!]).slice(0, 5), this.zone);
          if (Date.parse(starts) <= this.now()) continue;
          const row: Row = {
            [slots["link"]!]: slot["id"], [slots["day"]!]: day, [time["start"]!]: starts, [time["end"]!]: iso(Date.parse(starts) + Number(slot[slots["minutes"]!]) * 60_000), [state.column]: state.open,
            ...Object.fromEntries(carries.flatMap((c) => c.columns.map(({ column, from }) => [column, slot[from]]))),
          };
          const led = { [person["column"]!]: slot[person["from"]!], [person["usual"]!]: slot[person["from"]!] };
          // The guide or the boat is on another tour then: the departure is made without them.
          if (!this.tryTo(() => void this.insert(ADMINIUM, t.ref, { ...row, ...led }, {}, true))) this.tryTo(() => void this.insert(ADMINIUM, t.ref, { ...row, [person["usual"]!]: slot[person["from"]!], vehicle_id: null }, {}, true));
        }
      }
    }
  }
}
