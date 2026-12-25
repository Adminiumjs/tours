/**
 * Two weeks of days with what is free on each. The day that is picked opens its times right under its own week, so nobody
 * looks for them. Later days are read when somebody goes there.
 */
import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";

import { NotRead } from "../../components/States.tsx";
import { Time } from "../../components/tour.tsx";
import { Btn, classes, Icon, IconBtn } from "../../components/ui.tsx";
import { byDay, readDepartures, wordOf, type DayWord, type Departure } from "../../data/public/tours.ts";
import type { PublicPort } from "../../data/public/port.ts";
import { addDays, weekdayMark } from "../../i18n/format.ts";
import { Run, useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { useAsync } from "../../state/useAsync.ts";
import { useLanguageName } from "./parts.tsx";

export const SPAN = 14;
/** How far ahead somebody may look: a company plans a year at most. */
const FAR = 26;

const useDayWord = () => {
  const { t } = useI18n();
  return (w: DayWord): string => ("n" in w ? t("days.left", { n: w.n }) : w.is === "none" ? t("days.none") : w.is === "closed" ? t("days.closed") : w.is === "full" ? t("days.full") : w.is === "free" ? t("days.free") : t("g.days.own"));
};
/** What stands beside a time: there is room for more words than under a day. */
export const useTimeWord = () => {
  const { t } = useI18n();
  return (d: Departure): string => (d.state === "full" ? t("days.full") : d.state === "closed" ? t("g.days.hasClosed") : d.left !== null ? t("days.left", { n: d.left }) : t("days.places"));
};
export function TimeRow({ d, picked, onPick, small = false }: { d: Departure; picked: boolean; onPick: (d: Departure) => void; small?: boolean }) {
  const f = useFormat();
  const word = useTimeWord();
  const language = useLanguageName();
  const dead = d.state !== "free" || small;
  return (
    <button type="button" className="time" aria-pressed={picked} aria-disabled={dead || undefined} onClick={() => (dead ? undefined : onPick(d))}>
      <Time>{f.time(d.starts)}</Time>
      <span>{language(d.language)}</span>
      <span className={classes("left", d.left !== null && "few")}>{word(d)}<Icon name={picked ? "check" : dead ? "minus" : "chevron-right"} size={20} className={dead ? "vh" : undefined} /></span>
    </button>
  );
}
/** "11–24 Jun", in the page's language. */
const spanText = (locale: string, from: string, days: number): string => {
  const part = new Intl.DateTimeFormat(locale.startsWith("ar") ? "ar-u-nu-latn-ca-gregory" : locale === "en-US" ? "en-GB" : locale, { day: "numeric", month: "short", timeZone: "UTC" });
  // Over New Year a year would stand beside both days, and there is no room for it.
  const to = addDays(from, days - 1);
  if (from.slice(0, 4) !== to.slice(0, 4)) return [from, to].map((d) => part.format(new Date(`${d}T12:00:00Z`))).join(" – ");
  return part.formatRange(new Date(`${from}T12:00:00Z`), new Date(`${to}T12:00:00Z`)).replace(/(\d)[\s\u2009]*–[\s\u2009]*(?=\d)/, "$1–");
};

export interface CalendarProps {
  port: PublicPort;
  /** The tours it shows: one, or all of them for a day on the first page. */
  tours: readonly string[];
  title: ReactNode;
  day: string | null;
  onDay: (day: string | null, on: Departure[]) => void;
  /** Without times it only picks a day. */
  times?: { picked: string | null; onPick: (d: Departure) => void };
  /** So many must fit, and the day they have now. */
  party?: number;
  own?: string | null;
  /** What stands under the times, of the day that is open. */
  under?: (on: Departure[]) => ReactNode;
  asList?: boolean;
  /** A day with nothing may be picked too: what is near it is shown then. */
  anyDay?: boolean;
  /** Where to begin: today, unless the first day with room is later. */
  from?: string;
  /** Said under two weeks with nothing. */
  none?: (go: (day: string) => void) => ReactNode;
}
export function Calendar({ port, tours, title, day, onDay, times, party = 1, own = null, under, asList = false, anyDay = false, from, none }: CalendarProps) {
  const { t, locale, rich } = useI18n();
  const f = useFormat();
  const word = useDayWord();
  const timeWord = useTimeWord();
  const language = useLanguageName();
  const today = f.dayOf(new Date(port.now()).toISOString());
  const [start, setStart] = useState(from ?? today);
  const [list, setList] = useState(false);
  const cells = useRef<HTMLDivElement>(null);
  const read = useAsync(async () => ({ start, all: byDay(await readDepartures(port, tours, { from: start, days: SPAN }), port.zone()) }), [port, tours.join(), start]);
  const go = (to: string) => {
    onDay(null, []);
    setStart(to);
  };
  const days = Array.from({ length: SPAN }, (_, i) => addDays(start, i));
  const ready = read.status === "ready" && read.value.start === start ? read.value.all : null;
  const words = new Map(days.map((d) => [d, wordOf(ready?.get(d) ?? [], { party, own })]));
  const open = day === null || ready === null ? [] : (ready.get(day) ?? []);
  /** The arrows go from day to day, as in any calendar; Tab goes on to what follows. */
  const keys = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7 }[e.key];
    if (step === undefined || cells.current === null) return;
    const all = [...cells.current.querySelectorAll<HTMLElement>(".cell")];
    const now = all.indexOf(document.activeElement as HTMLElement);
    if (now < 0) return;
    e.preventDefault();
    const turned = getComputedStyle(cells.current).direction === "rtl" && Math.abs(step) === 1;
    all[now + (turned ? -step : step)]?.focus();
  };
  /** One stop for Tab, whatever the number of days: the day that is picked, else the first that can be. */
  const at = day ?? days.find((d) => anyDay || !["none", "closed", "small", "own"].includes(words.get(d)!.is)) ?? days[0]!;
  const cell = (d: string) => {
    const w = words.get(d)!;
    const dead = !anyDay && ["none", "closed", "small", "own"].includes(w.is);
    return (
      <button key={d} type="button" className="cell" tabIndex={d === at ? 0 : -1} aria-pressed={day === d} aria-disabled={dead || undefined} aria-label={f.told(f.day(d), word(w))} onClick={() => (dead ? undefined : onDay(day === d ? null : d, ready?.get(d) ?? []))}>
        <span className="t">{Number(d.slice(8))}</span>
        <span className={classes("w", ["none", "closed", "small", "own"].includes(w.is) && "none", w.is === "full" && "full", w.is === "left" && "few")}>{word(w)}</span>
      </button>
    );
  };
  const opened = (week: number) =>
    day === null || ready === null || Math.floor(days.indexOf(day) / 7) !== week ? null : (
      <div className="gp-open" aria-live="polite">
        {times === undefined || open.every((d) => d.state === "full") ? null : (
          <div className="times" role="group" aria-label={t("days.times")}>
            {open.filter((d) => d.id !== own).map((d) => <TimeRow key={d.id} d={d} picked={times.picked === d.id} onPick={times.onPick} small={d.left !== null && d.left < party} />)}
          </div>
        )}
        {under?.(open)}
      </div>
    );
  const nothing = ready !== null && days.every((d) => ["none", "closed", "own"].includes(words.get(d)!.is));
  return (
    <section className="gp-cal" aria-label={typeof title === "string" ? title : undefined}>
      <div className="gp-h2">
        <h2>{title}</h2>
        <IconBtn icon="chevron-left" quiet label={t("g.days.earlier")} disabled={start <= today} onClick={() => go(addDays(start, -SPAN) < today ? today : addDays(start, -SPAN))} />
        <b className="d" aria-live="polite">{spanText(locale, start, SPAN)}</b>
        <IconBtn icon="chevron-right" quiet label={t("g.days.later")} disabled={start >= addDays(today, (FAR - 1) * SPAN)} onClick={() => go(addDays(start, SPAN))} />
        {asList ? <IconBtn icon={list ? "calendar-days" : "list-checks"} quiet label={t(list ? "g.days.asCalendar" : "g.days.asList")} aria-pressed={list} onClick={() => setList(!list)} /> : null}
      </div>
      {read.status === "error" ? (
        <NotRead error={read.error} onRetry={read.reload} />
      ) : list && ready !== null ? (
        <ul className="rule gp-list">
          {[...ready.values()].flat().filter((d) => d.state !== "closed").map((d) => (
            <li key={d.id}>
              <button type="button" className="bare" aria-pressed={times?.picked === d.id} aria-disabled={d.state !== "free" || undefined} onClick={() => (d.state === "free" ? (onDay(f.dayOf(d.starts), ready.get(f.dayOf(d.starts)) ?? []), times?.onPick(d)) : undefined)}>
                <b className="d">{f.day(d.starts)}</b>
                <Time>{f.time(d.starts)}</Time>
                <span>{language(d.language)}</span>
                <span className={classes("w", d.state === "full" && "full", d.left !== null && "few")}>{timeWord(d)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div ref={cells} role="group" aria-label={t("days.pick")} aria-busy={ready === null} onKeyDown={keys}>
          <div className="days" aria-hidden="true">{days.slice(0, 7).map((d) => <span key={d}>{weekdayMark(locale, d)}</span>)}</div>
          {ready === null ? (
            <Waiting />
          ) : (
            [0, 1].map((week) => (
              <div key={week}>
                <div className="days cells">{days.slice(week * 7, week * 7 + 7).map(cell)}</div>
                {opened(week)}
              </div>
            ))
          )}
        </div>
      )}
      {nothing ? (none?.(go) ?? <p className="gp-none"><Run>{rich("g.days.nothing")}<Btn icon="chevron-right" onClick={() => go(addDays(start, SPAN))}>{t("g.days.further")}</Btn></Run></p>) : null}
    </section>
  );
}
function Waiting() {
  const { t } = useI18n();
  return (
    <div className="gp-wait" role="status">
      <span className="mut">{t("g.days.looking")}</span>
      <span className="sk" />
      <span className="sk" />
    </div>
  );
}
