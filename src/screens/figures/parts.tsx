/** What profit and reports share: the month above them, a short name for it, and a sheet that hands the rows out as a file. */
import { useEffect, useState, type ReactNode } from "react";

import "./figures.css";

import { Failed, useSaving } from "../../components/saving.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Btn, Icon } from "../../components/ui.tsx";
import { useI18n } from "../../i18n/index.tsx";
import { addDays, monthText } from "../../i18n/format.ts";
import { useFormat } from "../../i18n/useFormat.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { monthOf, monthSpan, todayOf, type Span } from "../../staff/ports/figures.ts";
import { Pills } from "../office/parts.tsx";
import { exportOf, EXPORTS, type ExportOf } from "./exports.ts";
import { handOut } from "./sheet.ts";

/** Months from the newest to the oldest: `ahead` of them still to come, and two years back. */
const monthsFrom = (now: string, ahead: number): string[] => {
  const [y, m] = [Number(now.slice(0, 4)), Number(now.slice(5, 7)) - 1 + ahead];
  return Array.from({ length: 25 + ahead }, (_, i) => new Date(Date.UTC(y, m - i, 1)).toISOString().slice(0, 7));
};
export function MonthPick({ port, value, onPick, ahead = 0 }: { port: StaffPort; value: string; onPick: (month: string) => void; ahead?: number }) {
  const { t, locale } = useI18n();
  const list = monthsFrom(todayOf(port), ahead);
  return (
    <label className="btn pill f-month">
      <Icon name="calendar-days" />
      <span className="vh">{t("fig.month")}</span>
      <select value={value} onChange={(e) => onPick(e.target.value)}>
        {(list.includes(value) ? list : [value, ...list]).map((m) => <option key={m} value={m}>{monthText(locale, `${m}-01`)}</option>)}
      </select>
    </label>
  );
}
/** "June": the month's name alone, where the year is plain. */
export function useMonthName(): (day: string) => string {
  const { locale } = useI18n();
  const name = new Intl.DateTimeFormat(locale, { month: "long", timeZone: "UTC" });
  return (day) => name.format(new Date(`${day.slice(0, 7)}-15T12:00:00Z`));
}
/** "1 to 10 June"; the whole month by its name. */
export function useSpanText(): (span: Span) => string {
  const { t } = useI18n();
  const month = useMonthName();
  return ({ from, to }) => (to === monthSpan(monthOf(from)).to ? month(from) : from === to ? t("fig.oneDay", { a: Number(to.slice(8)), month: month(from) }) : t("fig.span", { a: Number(from.slice(8)), b: Number(to.slice(8)), month: month(from) }));
}

/** A file being made; and while Adminium lets this page wait for its turn, for how long. */
function Busy({ port }: { port: StaffPort }) {
  const { t } = useI18n();
  const [until, setUntil] = useState<number | null>(null);
  useEffect(() => {
    const look = window.setInterval(() => setUntil(port.waitsUntil()), 500);
    return () => window.clearInterval(look);
  }, [port]);
  // Read out once, not every second.
  return <><p aria-hidden={until !== null}>{until === null ? t("fig.busy") : t("fig.waits", { n: Math.max(1, Math.ceil((until - Date.now()) / 1000)) })}</p><p className="vh" role="status">{until === null ? null : t("fig.waitsShort")}</p></>;
}

/** Rows as a file for a spreadsheet, for a month or its year. */
export function Export({ port, month, onClose }: { port: StaffPort; month: string; onClose: () => void }) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const [what, setWhat] = useState<ExportOf>("tours");
  const [all, setAll] = useState<"month" | "year">("month");
  const [made, setMade] = useState<{ name: string; rows: number } | null>(null);
  const year = month.slice(0, 4);
  const make = () => void saving.run(async () => {
    setMade(null);
    const span: Span = all === "month" ? monthSpan(month) : { from: `${year}-01-01`, to: `${year}-12-31` };
    const file = await exportOf(port, what, span, { t, day: f.dayOf, time: f.time });
    const name = `${t(`fig.file.${what}`)} ${all === "month" ? month : year}.xlsx`;
    handOut(file.bytes, name);
    setMade({ name, rows: file.rows });
  });
  return (
    <Sheet title={t("fig.export")} onClose={onClose} foot={<Btn kind="main" icon="download" busy={saving.busy} onClick={make}>{t("fig.exportDo")}</Btn>}>
      <div className="col">
        <Pills label={t("fig.exportWhat")} list={EXPORTS.map((x) => ({ value: x, label: t(`fig.exports.${x}`) }))} value={what} onPick={(x) => { setWhat(x); setMade(null); }} />
        <p className="mut">{t(`fig.exportsSub.${what}`)}</p>
        <Pills label={t("fig.exportWhen")} list={[{ value: "month", label: monthText(locale, `${month}-01`) }, { value: "year", label: t("fig.year", { y: year }) }]} value={all} onPick={(x) => { setAll(x); setMade(null); }} />
        <p className="mut">{t("fig.exportNote")}</p>
        <Failed saving={saving} onRetry={make} />
        {saving.busy ? <Busy port={port} /> : null}
        <p role="status">{made === null ? null : t("fig.exported", { name: made.name, n: made.rows })}</p>
      </div>
    </Sheet>
  );
}
export const Line = ({ children, className }: { children: ReactNode; className?: string }) => <p className={className ?? "mut"}>{children}</p>;
export { addDays };
