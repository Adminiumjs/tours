/**
 * What Adminium works out on a row (a copy, a formula, a total), worked out for the sample from the manifest's own rules, so
 * the made-up company adds up as a real one does. Only the parts of the rules this app uses are here; an unknown one throws.
 */
import type { Column, Table } from "../manifest/columns.ts";
import { rounded } from "../i18n/format.ts";
import { groupBy, type Row } from "./rows.ts";

export type Rows = Map<string, Row[]>;
type Expr = number | string | Record<string, unknown>;
type Cell = string | number | boolean | null;
const near = (n: number) => Math.round((n + Number.EPSILON) * 1e6) / 1e6;
const same = (a: unknown, b: unknown): boolean => (typeof a === "boolean" || typeof b === "boolean" ? Number(a ?? 0) === Number(b ?? 0) && a != null && b != null : (a ?? null) === (b ?? null));

/** Columns and the texts between them, as Adminium joins them: a text stays only where both its neighbours say something. */
export function joined(parts: readonly string[], row: Row): string | null {
  const column = parts.map((p) => /^[a-z][a-z0-9_]*$/.test(p));
  const says = parts.map((p, i) => !column[i] || String(row[p] ?? "").trim() !== "");
  const near = (from: number, step: 1 | -1): boolean => {
    let i = from + step;
    while (i >= 0 && i < parts.length && !column[i]) i += step;
    return i < 0 || i >= parts.length || says[i]!;
  };
  const out = parts.map((p, i) => (column[i] ? (says[i] ? String(row[p]).trim() : "") : near(i, -1) && near(i, 1) ? p : "")).join("").trim();
  return parts.some((_, i) => column[i] && says[i]) && out !== "" ? out : null;
}

export function value(expr: Expr, row: Row): Cell {
  if (typeof expr === "number") return expr;
  if (typeof expr === "string") return (row[expr] ?? null) as Cell;
  const [op, raw] = Object.entries(expr)[0] as [string, unknown];
  const args = (Array.isArray(raw) ? raw : [raw]) as Expr[];
  const all = (f: (ns: number[]) => number | null) => {
    const ns = args.map((a) => value(a, row)).map((v) => (v === null ? null : Number(v)));
    return ns.some((n) => n === null) ? null : f(ns as number[]);
  };
  switch (op) {
    case "add": return all((ns) => near(ns.reduce((a, b) => a + b, 0)));
    case "sub": return all(([a, b]) => near(a! - b!));
    case "mul": return all((ns) => near(ns.reduce((a, b) => a * b, 1)));
    case "div": return all(([a, b]) => (b === 0 ? null : a! / b!));
    case "min": return all((ns) => Math.min(...ns));
    case "max": return all((ns) => Math.max(...ns));
    case "ceil": return all(([a]) => Math.ceil(near(a!)));
    case "round": {
      const n = value(args[0]!, row);
      const places = 10 ** ((args[1] as number | undefined) ?? 0);
      return n === null ? null : Math.round((Number(n) + Number.EPSILON) * places) / places;
    }
    case "coalesce": return value(args[0]!, row) ?? value(args[1]!, row);
    case "if": return holds(args[0] as Record<string, unknown>, row) ? value(args[1]!, row) : value(args[2]!, row);
    case "hoursBetween": {
      const [from, to] = (raw as [string, string]).map((c) => row[c]);
      return typeof from !== "string" || typeof to !== "string" ? null : near((Date.parse(to) - Date.parse(from)) / 3_600_000);
    }
    // Texts and columns in a row; a part that is empty goes with the text before it.
    case "join": return joined(raw as readonly string[], row);
    default: throw new Error(`the sample does not work out "${op}"`);
  }
}
export function holds(condition: Record<string, unknown>, row: Row): boolean {
  const [op, raw] = Object.entries(condition)[0] as [string, never];
  const compare = (f: (a: number, b: number) => boolean) => {
    const [a, b] = (raw as Expr[]).map((e) => value(e, row));
    return a === null || b === null || a === undefined || b === undefined ? false : f(Number(a), Number(b));
  };
  switch (op) {
    case "eq": return same(row[raw[0]], raw[1]);
    // An empty value is not "something else": Adminium answers no to both.
    case "neq": return row[raw[0]] != null && !same(row[raw[0]], raw[1]);
    case "gt": return compare((a, b) => a > b);
    case "gte": return compare((a, b) => a >= b);
    case "lt": return compare((a, b) => a < b);
    case "lte": return compare((a, b) => a <= b);
    // Two columns that hold the same, an empty one being like no other.
    case "same": return row[raw[0]] != null && String(row[raw[0]]) === String(row[raw[1]] ?? "");
    case "isNull": return (row[raw] ?? null) === null;
    case "and": return (raw as Record<string, unknown>[]).every((c) => holds(c, row));
    case "or": return (raw as Record<string, unknown>[]).some((c) => holds(c, row));
    default: throw new Error(`the sample does not judge "${op}"`);
  }
}

/** A moment and a number, each as a number to sort by. */
const placeOf = (v: unknown): number => (typeof v === "string" && /^\d{4}-/.test(v) ? Date.parse(v) : Number(v ?? 0));
interface Rollup { from: string; via: string; sum?: string; count?: true; latest?: { of: string; by: string }; unlessSet?: string; where?: { column: string; eq: Cell }; balance?: { column: string; of: string } }

/** The columns nobody types, in the order a table names them. */
const workedOut = (table: Table): Column[] => table.columns.filter((c) => c.rules?.["formula"] !== undefined || c.rules?.["rollup"] !== undefined || c.rules?.["copy"] !== undefined);

/** A copy that only fills what a save left out: once it holds something, or was emptied by hand, it stays. */
export const fillsGap = (c: Column): boolean => c.rules?.["copy"] !== undefined && (c.rules["copy"] as { mode?: string }).mode === undefined;

/** Fill every worked-out column of every row, until nothing moves. Money is rounded to the `digits` of the currency. */
export function workOut(tables: readonly Table[], rows: Rows, digits = 2): void {
  const index = new Map([...rows].map(([ref, list]) => [ref, new Map(list.map((row) => [String(row["id"]), row]))]));
  const under = new Map<string, Map<string, Row[]>>();
  const childrenOf = (ref: string, via: string, key: string): readonly Row[] => {
    const at = `${ref}.${via}`;
    if (!under.has(at)) under.set(at, groupBy(rows.get(ref) ?? [], via));
    return under.get(at)!.get(key) ?? [];
  };
  for (let pass = 0; pass < 14; pass += 1) {
    let moved = false;
    for (const table of tables) {
      const columns = workedOut(table);
      if (columns.length === 0) continue;
      for (const row of rows.get(table.ref) ?? []) {
        for (const column of columns) {
          const rules = column.rules!;
          let next: unknown = row[column.ref] ?? null;
          if (fillsGap(column) && row[column.ref] !== undefined) continue;
          if (rules["copy"] !== undefined) {
            const { via, from } = rules["copy"] as { via: string; from: string };
            const to = table.columns.find((c) => c.ref === via)?.references;
            const parent = row[via] == null || to === undefined ? undefined : index.get(to)?.get(String(row[via]));
            if (parent !== undefined) next = parent[from] ?? null;
          } else if (rules["rollup"] !== undefined) {
            const rule = rules["rollup"] as Rollup;
            const mine = childrenOf(rule.from, rule.via, String(row["id"])).filter((child) => (rule.where === undefined || same(child[rule.where.column], rule.where.eq)) && (rule.unlessSet === undefined || (child[rule.unlessSet] ?? null) === null));
            if (rule.latest !== undefined) next = [...mine].sort((a, b) => placeOf(b[rule.latest!.by]) - placeOf(a[rule.latest!.by]))[0]?.[rule.latest.of] ?? null;
            else next = rule.count === true ? mine.length : near(mine.reduce((sum, child) => sum + Number(child[rule.sum!] ?? 0), 0));
          } else next = value(rules["formula"] as Expr, row);
          if (column.scale !== undefined && typeof next === "number") next = rounded(next, column.scale === "currency" ? digits : column.scale);
          const left = (rules["rollup"] as Rollup | undefined)?.balance;
          if (left !== undefined) row[left.column] = near(Number(row[left.of] ?? 0) - Number(next));
          if (row[column.ref] === undefined && next === null) row[column.ref] = null;
          if ((row[column.ref] ?? null) !== next) {
            row[column.ref] = next;
            moved = true;
            // A link that is itself a copy moves its row under another parent.
            if (column.type === "fk") for (const at of [...under.keys()]) if (at === `${table.ref}.${column.ref}`) under.delete(at);
          }
        }
      }
    }
    if (!moved) return;
  }
  throw new Error("the sample's worked-out columns never settle");
}
