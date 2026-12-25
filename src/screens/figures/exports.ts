/** The rows behind the figures, as files: tours, bookings, and what was paid. No file names a guest. */
import { num, str, type Row } from "../../data/rows.ts";
import type { T } from "../../i18n/index.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { add, addSpans, bookingsIn, paidIn, readTours, type Span, type TourFigure } from "../../staff/ports/figures.ts";
import type { MessageKey } from "../../i18n/en.ts";
import { digitsOf } from "../../i18n/format.ts";
import { sheetFile, type Cell } from "./sheet.ts";

export const EXPORTS = ["tours", "bookings", "payments"] as const;
export type ExportOf = (typeof EXPORTS)[number];
export interface Wording {
  t: T;
  /** The company's own day and time of a moment. */
  day: (at: string) => string;
  time: (at: string) => string;
}
const money = (v: unknown): Cell => ({ money: num(v) ?? 0 });
/** A word of the app for a value of the database; the value itself where there is none. */
const KNOWN = {
  way: ["own_page", "desk", "reseller", "site", "request"],
  method: ["online", "bank", "till", "voucher"],
} as const;
const wordOf = (t: T, group: keyof typeof KNOWN, v: unknown): string => ((KNOWN[group] as readonly string[]).includes(String(v)) ? t(`fig.${group}.${String(v)}` as MessageKey) : (str(v) ?? ""));

export function toursFile(list: readonly TourFigure[], { t, day, time }: Wording, digits: number) {
  const rows = [...list].sort((a, b) => String(a.tour["starts_at"]).localeCompare(String(b.tour["starts_at"]))).map((f): Cell[] => {
    const at = String(f.tour["starts_at"]);
    const parts = add(f.parts.map((p) => p.amount ?? 0));
    return [
      { day: day(at) }, time(at), str(f.tour["title"]), t(`departures.${String(f.tour["state"])}` as MessageKey), f.kind === "off" ? 0 : num(f.tour["places"]), f.guests, f.kind === "planned" ? null : num(f.tour["came"]),
      money(f.sales), money(f.commissions), money(parts), money(f.pay), money(f.helpers), f.left === null ? null : money(f.left), money(f.unpaid + f.atReseller),
      [f.unknown === null ? null : t(`fig.unknown.${f.unknown}`), f.unpriced > 0 && f.unknown === null ? t("fig.unpriced", { n: f.unpriced }) : null].filter((x) => x !== null).join(" "),
    ];
  });
  const heads = (["day", "time", "tour", "state", "places", "guests", "came", "sales", "commissions", "parts", "guide", "helpers", "left", "open", "remark"] as const).map((k) => t(`fig.col.${k}`));
  return { rows: rows.length, bytes: sheetFile({ name: t("fig.exports.tours"), heads, rows, digits }) };
}
export function bookingsFile(list: readonly Row[], { t, day, time }: Wording, digits: number) {
  const rows = [...list].sort((a, b) => String(a["starts_at"]).localeCompare(String(b["starts_at"])) || String(a["ref"]).localeCompare(String(b["ref"]))).map((b): Cell[] => {
    const at = String(b["starts_at"]);
    return [
      str(b["ref"]), { day: day(at) }, time(at), str(b["tour"]), t(`bookings.${String(b["state"])}` as MessageKey), wordOf(t, "way", b["way"]), str(b["reseller_ref"]), num(b["seats"]) ?? 0,
      money(b["total"]), money(b["earned"]), money(b["commission"]), money(b["paid"]), money(b["refunded"]), money(b["due"]), money(b["give_back"]), num(b["tax_rate"]),
    ];
  });
  const heads = (["ref", "day", "time", "tour", "state", "way", "theirRef", "seats", "price", "earned", "commission", "paid", "refunded", "due", "giveBack", "taxRate"] as const).map((k) => t(`fig.col.${k}`));
  return { rows: rows.length, bytes: sheetFile({ name: t("fig.exports.bookings"), heads, rows, digits }) };
}
export function paymentsFile({ payments, refunds }: { payments: readonly Row[]; refunds: readonly Row[] }, { t, day, time }: Wording, digits: number) {
  const lines = [
    ...payments.map((p) => ({ at: String(p["paid_at"]), what: t("fig.cameIn"), row: p, amount: num(p["amount"]) ?? 0, note: str(p["till_receipt"]) })),
    ...refunds.map((r) => ({ at: String(r["created_at"]), what: t("fig.wentBack"), row: r, amount: -(num(r["amount"]) ?? 0), note: ["asked", "pending", "not-sent"].includes(String(r["refund_state"])) ? t(`fig.refund.${String(r["refund_state"])}` as MessageKey) : null })),
  ].sort((a, b) => a.at.localeCompare(b.at));
  const rows = lines.map((l): Cell[] => [{ day: day(l.at) }, time(l.at), str(l.row["booking_ref"]), l.what, wordOf(t, "method", l.row["method"]), money(l.amount), l.note]);
  const heads = (["day", "time", "ref", "what", "method", "amount", "remark"] as const).map((k) => t(`fig.col.${k}`));
  return { rows: rows.length, bytes: sheetFile({ name: t("fig.exports.payments"), heads, rows, digits }) };
}
export async function exportOf(port: StaffPort, what: ExportOf, span: Span, words: Wording): Promise<{ bytes: Uint8Array<ArrayBuffer>; rows: number }> {
  const digits = digitsOf(port.currency());
  if (what === "bookings") return bookingsFile(await addSpans(span, (s) => bookingsIn(port, s)), words, digits);
  if (what === "payments") {
    const parts = await addSpans(span, async (s) => [await paidIn(port, s)]);
    return paymentsFile({ payments: parts.flatMap((p) => p.payments), refunds: parts.flatMap((p) => p.refunds) }, words, digits);
  }
  return toursFile(await addSpans(span, async (s) => (await readTours(port, s)).shown), words, digits);
}
