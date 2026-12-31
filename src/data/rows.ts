/** A row as the screens hold one, from a live Adminium or from the sample, and the few ways a value is read out of it. */
export type Row = Record<string, unknown>;

export const str = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v : typeof v === "number" ? String(v) : null);
export const num = (v: unknown): number | null => (typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
/** A currency as Adminium reads it where somebody typed it: " gbp" is GBP. What is none is left as it stands. */
export const codeOf = (v: unknown): string | null => str(v)?.trim().toUpperCase() ?? null;
/** A yes: MySQL and SQLite say 1. */
export const yes = (v: unknown): boolean => v === true || v === 1 || v === "1";
export const idOf = (v: unknown): string | null => (v === null || v === undefined || v === "" ? null : String(v));
/** The rows by their ids. */
export const byId = (rows: readonly Row[]): Map<string, Row> => new Map(rows.map((r) => [String(r["id"]), r]));
/** The rows in groups, by a link or any other value of theirs. */
export function groupBy(rows: readonly Row[], column: string): Map<string, Row[]> {
  const out = new Map<string, Row[]>();
  for (const row of rows) {
    const key = idOf(row[column]);
    if (key !== null) out.set(key, [...(out.get(key) ?? []), row]);
  }
  return out;
}
/** A text the company typed in more than one language, in the page's one: `{ "en-US": …, "de-DE": … }`, or plain text. */
export function wordsIn(v: unknown, locale: string): string {
  let words: unknown = v;
  if (typeof v === "string" && v.trimStart().startsWith("{")) {
    try {
      words = JSON.parse(v);
    } catch {
      return v;
    }
  }
  if (typeof words !== "object" || words === null) return str(v) ?? "";
  const all = words as Record<string, string>;
  const base = locale.split("-")[0]!;
  return all[locale] ?? Object.entries(all).find(([tag]) => tag.split("-")[0] === base)?.[1] ?? all["en-US"] ?? Object.values(all)[0] ?? "";
}
