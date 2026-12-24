/**
 * What the screens share of a tour: its line from start to end, the days it can be had on, a party, a sum, what a cancel
 * costs, a guest who is here. Each is drawn once, from what it is told; none reads or saves anything.
 */
import type { ReactNode } from "react";

import type { MessageKey } from "../i18n/en.ts";
import { useI18n } from "../i18n/index.tsx";
import { useFormat } from "../i18n/useFormat.tsx";
import { weekdayText } from "../i18n/format.ts";
import type { IconName } from "./icons.ts";
import { Chip, classes, Icon, type Tone } from "./ui.tsx";

/** A time, a day or an amount: one piece that never breaks, and never turns round in Arabic. */
export const Time = ({ children }: { children: ReactNode }) => <bdi dir="ltr" className="t">{children}</bdi>;
export const Day = ({ children }: { children: ReactNode }) => <bdi className="d">{children}</bdi>;
export const Amount = ({ children }: { children: ReactNode }) => <bdi dir="ltr" className="m">{children}</bdi>;

// ── the line of a tour ──
/** The longest line on a page fills the row; the others are as long as they last beside it, never under two thirds. */
export const widthOf = (hours: number, longest: number): string => `${String(Math.round(Math.max(0.55, Math.min(1, hours / Math.max(longest, 0.1))) * 100))}%`;
export function Line({ from, to, where, off = false, width = "100%" }: { from: string; to: string; where?: ReactNode; off?: boolean; width?: string }) {
  const { t } = useI18n();
  const f = useFormat();
  const time = (at: string) => <span className={off ? "off-time" : undefined}><Time>{f.time(at)}</Time></span>;
  return (
    <div className="line" style={{ width }}>
      <p className="vh">{t(off ? "tour.lineOff" : "tour.line", { from: f.time(from), to: f.time(to) })}</p>
      <div className="track" aria-hidden="true">
        {time(from)}
        <span className="stop" />
        <span className="bar-of"><i />{off ? <><b /><i /></> : null}</span>
        <span className="stop last" />
        {time(to)}
      </div>
      {where === undefined ? null : <div className="where">{where}</div>}
    </div>
  );
}
/** The same, upright: where it starts, and where it ends. */
export function Upright({ from, to, start, end }: { from: string; to: string; start: ReactNode; end: ReactNode }) {
  const f = useFormat();
  return (
    <div className="upright">
      <span><Time>{f.time(from)}</Time></span>
      <span className="rail" aria-hidden="true"><span className="stop" /><i /></span>
      <span className="at"><b>{start}</b></span>
      <span><Time>{f.time(to)}</Time></span>
      <span className="rail" aria-hidden="true"><span className="stop last" /></span>
      <span>{end}</span>
    </div>
  );
}

// ── how a thing stands ──
type Look = readonly [Tone, IconName];
const STATE_LOOKS = {
  departures: { planned: ["n", "calendar-days"], to_decide: ["warn", "circle-help"], going: ["pos", "circle-check"], done: ["n", "flag"], settled: ["n", "lock"], called_off: ["danger", "ban"] },
  bookings: {
    held: ["info", "hourglass"], offered: ["info", "mail"], awaiting_transfer: ["warn", "clock"], booked: ["pos", "circle-check"], moving: ["info", "calendar-clock"], resold: ["pos", "handshake"], kept: ["n", "lock"], to_choose: ["warn", "circle-help"],
    voucher_wanted: ["info", "tag"], voucher: ["n", "tag"], money_back: ["n", "undo-2"], cancelled: ["n", "circle-x"], cancelled_part: ["n", "circle-x"], cancelled_late: ["n", "circle-x"], cancelled_by_us: ["n", "circle-x"], lapsed: ["n", "clock-alert"], let_go: ["n", "undo-2"],
  },
  parts: { not_needed: ["n", "check"], to_ask: ["warn", "mail"], asked: ["info", "hourglass"], confirmed: ["pos", "circle-check"], declined: ["danger", "circle-x"], cancelled: ["n", "ban"] },
  requests: { new: ["warn", "message-square"], offered: ["info", "mail"], booked: ["pos", "circle-check"], declined: ["n", "circle-x"], lapsed: ["n", "clock-alert"] },
  lead: { planned: ["n", "user-check"], asked: ["info", "hourglass"], accepted: ["pos", "circle-check"], declined: ["danger", "circle-x"], worked: ["n", "flag"] },
} as const satisfies Record<string, Record<string, Look>>;
export type StateOf = keyof typeof STATE_LOOKS;
export const STATE_CHIPS = STATE_LOOKS as unknown as Record<StateOf, Record<string, Look>>;
/** An icon and a word; never a colour alone. */
export function StateChip({ of, state }: { of: StateOf; state: string }) {
  const { t } = useI18n();
  const [tone, icon] = STATE_CHIPS[of][state] ?? (["n", "circle-help"] as const);
  return <Chip tone={tone} icon={icon}>{t(`${of}.${state}` as MessageKey)}</Chip>;
}

/** One tour in a list: when, what, how it stands. `now` is the one that is next, on the sky. */
export function DepRow({ starts, title, children, chip, now = false }: { starts: string; title: ReactNode; children?: ReactNode; chip?: ReactNode; now?: boolean }) {
  const f = useFormat();
  return (
    <div className={classes("dep", now && "sky")}>
      <Time>{f.time(starts)}</Time>
      <span className="what"><b>{title}</b>{children === undefined ? null : <><br />{children}</>}</span>
      <span>{chip}</span>
    </div>
  );
}
/** The head of a page about one tour. */
export const SkyHead = ({ title, day, children, level = 2 }: { title: ReactNode; day: string; children?: ReactNode; level?: 1 | 2 }) => {
  const f = useFormat();
  const H = level === 1 ? "h1" : "h2";
  return (
    <div className="sky head-sky">
      <H>{title}</H>
      <p className="on"><Day>{f.day(day)}</Day></p>
      {children}
    </div>
  );
};

// ── which day ──
export interface DayFree {
  day: string;
  /** Tours that day, and whether one has room; `left` is said only when few are. */
  state: "none" | "free" | "full";
  left: number | null;
}
export function Days({ days, picked, onPick }: { days: readonly DayFree[]; picked: string | null; onPick: (day: string) => void }) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const word = (d: DayFree) => (d.state === "none" ? t("days.none") : d.state === "full" ? t("days.full") : d.left !== null ? t("days.left", { n: d.left }) : t("days.free"));
  return (
    <div role="group" aria-label={t("days.pick")}>
      <div className="days" aria-hidden="true">{days.slice(0, 7).map((d) => <span key={d.day}>{weekdayText(locale, d.day)}</span>)}</div>
      <div className="days cells">
        {days.map((d) => (
          <button key={d.day} type="button" className="cell" aria-pressed={picked === d.day} aria-disabled={d.state === "none" || undefined} aria-label={`${f.day(d.day)}: ${word(d)}`} onClick={() => (d.state === "none" ? undefined : onPick(d.day))}>
            <span className="t">{Number(d.day.slice(8))}</span>
            <span className={classes("w", d.state === "none" && "none", d.state === "full" && "full", d.state === "free" && d.left !== null && "few")}>{word(d)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
export interface TimeFree { id: string; starts: string; language: string; state: "free" | "full" | "closed"; left: number | null }
export function Times({ times, picked, onPick }: { times: readonly TimeFree[]; picked: string | null; onPick: (id: string) => void }) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const names = new Intl.DisplayNames([locale], { type: "language", languageDisplay: "standard" });
  return (
    <div className="times" role="group" aria-label={t("days.times")}>
      {times.map((x) => (
        <button key={x.id} type="button" className="time" aria-pressed={picked === x.id} aria-disabled={x.state !== "free" || undefined} onClick={() => (x.state === "free" ? onPick(x.id) : undefined)}>
          <Time>{f.time(x.starts)}</Time>
          <span>{names.of(x.language.split("-")[0]!)}</span>
          <span className="left">
            {x.state === "full" ? t("days.full") : x.state === "closed" ? t("days.closed") : x.left !== null ? t("days.left", { n: x.left }) : t("days.places")}
            {picked === x.id ? <Icon name="check" size={20} /> : null}
          </span>
        </button>
      ))}
    </div>
  );
}

// ── a party and its sum ──
export function PartyCount({ label, price, value, onChange, max = 99 }: { label: string; price: number; value: number; onChange: (n: number) => void; max?: number }) {
  const { t } = useI18n();
  const f = useFormat();
  return (
    <div className="count" role="group" aria-label={label}>
      <span><b>{label}</b><br /><Day>{f.money(price)}</Day></span>
      <span className="row">
        <button type="button" className="btn sq pill" aria-label={t("party.fewer", { what: label })} disabled={value <= 0} onClick={() => onChange(value - 1)}><Icon name="minus" size={20} /></button>
        <output className="t many" aria-live="polite">{value}</output>
        <button type="button" className="btn sq pill" aria-label={t("party.more", { what: label })} disabled={value >= max} onClick={() => onChange(value + 1)}><Icon name="plus" size={20} /></button>
      </span>
    </div>
  );
}
export interface SumRow { label: ReactNode; amount: number }
/** Figures come from Adminium; nothing is added up here. */
export function Sum({ rows, total, totalLabel, note }: { rows: readonly SumRow[]; total: number; totalLabel?: ReactNode; note?: ReactNode }) {
  const { t } = useI18n();
  const f = useFormat();
  return (
    <dl className="sum">
      {rows.map((r, i) => [<dt key={`${String(i)}t`}>{r.label}</dt>, <dd key={`${String(i)}d`}><Amount>{f.money(r.amount)}</Amount></dd>])}
      <dt className="all">{totalLabel ?? t("party.total")}</dt>
      <dd className="all"><Amount>{f.money(total)}</Amount></dd>
      {note === undefined ? null : <dd className="note mut sm">{note}</dd>}
    </dl>
  );
}
/** Good to know before paying: what each thing means, in a line or two. */
export const Know = ({ label, rows }: { label: string; rows: readonly { title: string; children: ReactNode }[] }) => (
  <section aria-label={label}>
    <dl className="know">
      {rows.map((r) => <div key={r.title}><dt>{r.title}</dt><dd>{r.children}</dd></div>)}
    </dl>
  </section>
);

// ── three ways, none of them larger ──
export interface Way { id: string; icon: IconName; title: ReactNode; sub: ReactNode; more: ReactNode }
export const Ways = ({ ways, open, onOpen }: { ways: readonly Way[]; open: string | null; onOpen: (id: string | null) => void }) => (
  <div className="ways">
    {ways.map((w) => (
      <div key={w.id} className="way">
        <button type="button" className="bare" aria-expanded={open === w.id} onClick={() => onOpen(open === w.id ? null : w.id)}>
          <Icon name={w.icon} size={26} />
          <span><b>{w.title}</b>{w.sub}</span>
          <Icon name={open === w.id ? "chevron-up" : "chevron-down"} size={22} />
        </button>
        {open === w.id ? <div className="more">{w.more}</div> : null}
      </div>
    ))}
  </div>
);

// ── who is here ──
export function GuestRow({ name, seats, here, note, onOpen, onHere }: { name: string; seats: number; here: number; note?: ReactNode; onOpen: () => void; onHere: () => void }) {
  const { t } = useI18n();
  const some = here > 0 && here < seats;
  return (
    <li className="guest">
      <button type="button" className="bare who" onClick={onOpen}>
        <b><bdi>{name}</bdi> · {seats}</b>
        {some ? <span className="some wrn">{t("guests.some", { n: here, of: seats })}</span> : null}
        {note === undefined ? null : <span className="some">{note}</span>}
      </button>
      <button type="button" className={classes("here", here >= seats && "all")} aria-pressed={here > 0} aria-label={here > 0 ? t("guests.takeBack", { name }) : t("guests.allHere", { name })} onClick={onHere}>
        {here >= seats ? <Icon name="check" size={32} /> : here > 0 ? <span className="t">{here}</span> : null}
      </button>
    </li>
  );
}
export const PartRow = ({ title, whose, chip, cost }: { title: ReactNode; whose: ReactNode; chip: ReactNode; cost: number | null }) => {
  const f = useFormat();
  return (
    <div className="part">
      <span><b>{title}</b><br />{whose}</span>
      <span>{chip}</span>
      <span className="cost">{cost === null ? null : <Amount>{f.money(cost)}</Amount>}</span>
    </div>
  );
};
export interface Event { what: ReactNode; at: string; who: ReactNode }
export function Past({ events }: { events: readonly Event[] }) {
  const f = useFormat();
  return (
    <ol className="past">
      {events.map((e, i) => <li key={i}><b>{e.what}</b><br /><span className="sm"><Day>{f.when(e.at)}</Day> · {e.who}</span></li>)}
    </ol>
  );
}
