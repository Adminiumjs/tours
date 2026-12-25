/** How the money goes with one of them, in a line; and a statement as a file for a spreadsheet. */
import { num, str, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import type { StatementLine } from "../../staff/ports/money.ts";
import { saleOfLine } from "../../staff/ports/money.ts";

export const percentText = (n: number, locale: string): string => new Intl.NumberFormat(locale.startsWith("ar") ? "ar-u-nu-latn" : locale, { maximumFractionDigits: 2 }).format(n);
export function useShare(): (reseller: Row, statement?: Row | null) => string {
  const { t, locale } = useI18n();
  return (r, s) => t((s?.["collects"] ?? r["collects"]) === "them" ? "res.shareThem" : "res.shareUs", { n: percentText(num(r["percent"]) ?? 0, locale) });
}
/** The one share all lines have, or null where they differ: a share that was changed counts for the bookings after it. */
export const oneShare = (lines: readonly StatementLine[]): number | null => {
  const shares = [...new Set(lines.map((l) => num(l.booking["share_percent"]) ?? 0))];
  return shares.length === 1 ? shares[0]! : null;
};
/** No name in it: our numbers only. A cell never begins like a formula. */
export function statementFile(heads: readonly string[], lines: readonly StatementLine[], day: (at: string) => string, digits: number): string {
  const cell = (v: string | number) => (typeof v === "number" ? v.toFixed(digits) : `"${v.replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`);
  const rows = lines.map((l) => [str(l.booking["starts_at"]) === null ? "" : day(String(l.booking["starts_at"])), str(l.booking["ref"]) ?? "", str(l.booking["reseller_ref"]) ?? "", str(l.booking["tour"]) ?? "", String(num(l.booking["seats"]) ?? 0), saleOfLine(l, digits), l.amount]);
  return `\uFEFF${[heads.map(cell), ...rows.map((r) => r.map(cell))].map((r) => r.join(";")).join("\r\n")}\r\n`;
}
