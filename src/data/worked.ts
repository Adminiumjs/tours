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

type Works = (row: Row) => Cell;
type Judges = (row: Row) => boolean;
/** Each rule is read once: a page that saves works out every row of the company, several times over. */
const works = new WeakMap<object, Works>();
const judges = new WeakMap<object, Judges>();
const kept = <F>(cache: WeakMap<object, F>, rule: object, read: () => F): F => {
  const known = cache.get(rule);
  if (known !== undefined) return known;
  const made = read();
  cache.set(rule, made);
  return made;
};
function readExpr(expr: Expr): Works {
  if (typeof expr === "number") return () => expr;
  if (typeof expr === "string") return (row) => (row[expr] ?? null) as Cell;
  return kept(works, expr, () => {
    const [op, raw] = Object.entries(expr)[0] as [string, unknown];
    const args = (Array.isArray(raw) ? raw : [raw]) as Expr[];
    const all = (f: (ns: number[]) => number | null): Works => {
      const each = args.map(readExpr);
      return (row) => {
        const ns: number[] = [];
        let none = false;
        for (const work of each) {
          const v = work(row);
          if (v === null) none = true;
          else ns.push(Number(v));
        }
        return none ? null : f(ns);
      };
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
        const [of, places] = [readExpr(args[0]!), 10 ** ((args[1] as number | undefined) ?? 0)];
        return (row) => {
          const n = of(row);
          return n === null ? null : Math.round((Number(n) + Number.EPSILON) * places) / places;
        };
      }
      case "coalesce": {
        const [first, second] = [readExpr(args[0]!), readExpr(args[1]!)];
        return (row) => first(row) ?? second(row);
      }
      case "if": {
        const [test, then, other] = [readCondition(args[0] as Record<string, unknown>), readExpr(args[1]!), readExpr(args[2]!)];
        return (row) => (test(row) ? then(row) : other(row));
      }
      case "hoursBetween": {
        const [a, b] = raw as [string, string];
        return (row) => {
          const [from, to] = [row[a], row[b]];
          return typeof from !== "string" || typeof to !== "string" ? null : near((Date.parse(to) - Date.parse(from)) / 3_600_000);
        };
      }
      case "join": return (row) => joined(raw as readonly string[], row);
      // Said once a row comes to it: a part of a rule no row here reaches may stay unread.
      default: return () => { throw new Error(`the sample does not work out "${op}"`); };
    }
  });
}
function readCondition(condition: Record<string, unknown>): Judges {
  return kept(judges, condition, () => {
    const [op, raw] = Object.entries(condition)[0] as [string, never];
    const compare = (f: (a: number, b: number) => boolean): Judges => {
      const [first, second] = (raw as Expr[]).map(readExpr) as [Works, Works];
      return (row) => {
        const [a, b] = [first(row), second(row)];
        return a === null || b === null ? false : f(Number(a), Number(b));
      };
    };
    const each = () => (raw as Record<string, unknown>[]).map(readCondition);
    switch (op) {
      case "eq": return (row) => same(row[raw[0]], raw[1]);
      // An empty value is not "something else": Adminium answers no to both.
      case "neq": return (row) => row[raw[0]] != null && !same(row[raw[0]], raw[1]);
      case "gt": return compare((a, b) => a > b);
      case "gte": return compare((a, b) => a >= b);
      case "lt": return compare((a, b) => a < b);
      case "lte": return compare((a, b) => a <= b);
      // Two columns that hold the same, an empty one being like no other.
      case "same": return (row) => row[raw[0]] != null && String(row[raw[0]]) === String(row[raw[1]] ?? "");
      case "isNull": return (row) => (row[raw] ?? null) === null;
      case "and": { const all = each(); return (row) => all.every((judge) => judge(row)); }
      case "or": { const some = each(); return (row) => some.some((judge) => judge(row)); }
      default: return () => { throw new Error(`the sample does not judge "${op}"`); };
    }
  });
}
export const value = (expr: Expr, row: Row): Cell => readExpr(expr)(row);
export const holds = (condition: Record<string, unknown>, row: Row): boolean => readCondition(condition)(row);

/** A moment and a number, each as a number to sort by. */
const placeOf = (v: unknown): number => (typeof v === "string" && /^\d{4}-/.test(v) ? Date.parse(v) : Number(v ?? 0));
interface Rollup { from: string; via: string; sum?: string; count?: true; latest?: { of: string; by: string }; unlessSet?: string; where?: { column: string; eq: Cell }; balance?: { column: string; of: string } }

/** The columns nobody types, in the order a table names them. */
const workedOut = (table: Table): Column[] => kept(worked, table, () => table.columns.filter((c) => c.rules?.["formula"] !== undefined || c.rules?.["rollup"] !== undefined || c.rules?.["copy"] !== undefined));
const worked = new WeakMap<object, Column[]>();

/** A copy that only fills what a save left out: once it holds something, or was emptied by hand, it stays. */
export const fillsGap = (c: Column): boolean => c.rules?.["copy"] !== undefined && (c.rules["copy"] as { mode?: string }).mode === undefined;

/** Who reads a table's rows: rows that copy from one (by the link they hold), and rows that add theirs up. */
interface Read { copies: { ref: string; via: string }[]; sums: { ref: string; via: string }[] }
const readers = new WeakMap<readonly Table[], Map<string, Read>>();
const readersOf = (tables: readonly Table[]): Map<string, Read> =>
  kept(readers as WeakMap<object, Map<string, Read>>, tables, () => {
    const out = new Map(tables.map((t): [string, Read] => [t.ref, { copies: [], sums: [] }]));
    for (const table of tables)
      for (const { rules } of workedOut(table)) {
        const [copy, sum] = [rules!["copy"] as { via: string } | undefined, rules!["rollup"] as Rollup | undefined];
        const from = copy === undefined ? undefined : table.columns.find((c) => c.ref === copy.via)?.references;
        if (from !== undefined && !out.get(from)!.copies.some((r) => r.ref === table.ref && r.via === copy!.via)) out.get(from)!.copies.push({ ref: table.ref, via: copy!.via });
        if (sum !== undefined && !out.get(sum.from)!.sums.some((r) => r.ref === table.ref && r.via === sum.via)) out.get(sum.from)!.sums.push({ ref: table.ref, via: sum.via });
      }
    return out;
  });

/** Fill every worked-out column of every row, until nothing moves. Money is rounded to the `digits` of the currency. */
export function workOut(tables: readonly Table[], rows: Rows, digits = 2): void {
  const index = new Map([...rows].map(([ref, list]) => [ref, new Map(list.map((row) => [String(row["id"]), row]))]));
  const under = new Map<string, Map<string, Row[]>>();
  const childrenOf = (ref: string, via: string, key: string): readonly Row[] => {
    const at = `${ref}.${via}`;
    if (!under.has(at)) under.set(at, groupBy(rows.get(ref) ?? [], via));
    return under.get(at)!.get(key) ?? [];
  };
  const reading = readersOf(tables);
  // Every row once; after that only those that read one that moved.
  let next = new Map<string, Set<Row>>();
  const again = (ref: string, row: Row | undefined): void => {
    if (row === undefined) return;
    if (!next.has(ref)) next.set(ref, new Set());
    next.get(ref)!.add(row);
  };
  for (let pass = 0; pass < 14; pass += 1) {
    const now = next;
    next = new Map();
    for (const table of tables) {
      const columns = workedOut(table);
      if (columns.length === 0) continue;
      const { copies, sums } = reading.get(table.ref)!;
      for (const row of pass === 0 ? (rows.get(table.ref) ?? []) : (now.get(table.ref) ?? [])) {
        let moved = false;
        const parents = sums.map(({ via }) => row[via]);
        for (const column of columns) {
          const rules = column.rules!;
          let v: unknown = row[column.ref] ?? null;
          if (fillsGap(column) && row[column.ref] !== undefined) continue;
          if (rules["copy"] !== undefined) {
            const { via, from } = rules["copy"] as { via: string; from: string };
            const to = table.columns.find((c) => c.ref === via)?.references;
            const parent = row[via] == null || to === undefined ? undefined : index.get(to)?.get(String(row[via]));
            if (parent !== undefined) v = parent[from] ?? null;
          } else if (rules["rollup"] !== undefined) {
            const rule = rules["rollup"] as Rollup;
            const mine = childrenOf(rule.from, rule.via, String(row["id"])).filter((child) => (rule.where === undefined || same(child[rule.where.column], rule.where.eq)) && (rule.unlessSet === undefined || (child[rule.unlessSet] ?? null) === null));
            if (rule.latest !== undefined) v = [...mine].sort((a, b) => placeOf(b[rule.latest!.by]) - placeOf(a[rule.latest!.by]))[0]?.[rule.latest.of] ?? null;
            else v = rule.count === true ? mine.length : near(mine.reduce((sum, child) => sum + Number(child[rule.sum!] ?? 0), 0));
          } else v = value(rules["formula"] as Expr, row);
          if (column.scale !== undefined && typeof v === "number") v = rounded(v, column.scale === "currency" ? digits : column.scale);
          const left = (rules["rollup"] as Rollup | undefined)?.balance;
          if (left !== undefined) row[left.column] = near(Number(row[left.of] ?? 0) - Number(v));
          if (row[column.ref] === undefined && v === null) row[column.ref] = null;
          if ((row[column.ref] ?? null) !== v) {
            row[column.ref] = v;
            moved = true;
            // A link that is itself a copy moves its row under another parent.
            if (column.type === "fk") under.delete(`${table.ref}.${column.ref}`);
          }
        }
        if (!moved) continue;
        again(table.ref, row);
        for (const { ref, via } of copies) for (const child of childrenOf(ref, via, String(row["id"]))) again(ref, child);
        sums.forEach(({ ref, via }, i) => {
          for (const id of new Set([parents[i], row[via]])) if (id != null) again(ref, index.get(ref)?.get(String(id)));
        });
      }
    }
    if (next.size === 0) return;
  }
  throw new Error("the sample's worked-out columns never settle");
}
