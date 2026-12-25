/** A month beside the one before it: tours, places, ways, called-off tours, how full, and how fast suppliers answer. On paper too. */
import { useState, type ReactNode } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { useKept } from "../../components/saving.tsx";
import { NotRead } from "../../components/States.tsx";
import { Btn, classes } from "../../components/ui.tsx";
import { useI18n } from "../../i18n/index.tsx";
import { addDays, monthText, weekdayMark, weekdayText } from "../../i18n/format.ts";
import { useFormat } from "../../i18n/useFormat.tsx";
import { Page } from "../../staff/Frame.tsx";
import { str } from "../../data/rows.ts";
import type { StaffPort } from "../../staff/port.ts";
import { byGuide, byProgram, CAUSES, comparedIn, ENOUGH, firstTour, monthBefore, monthOf, readReports, readSettings, todayOf, type Answer, type Compared, type Report, type Reports as Read } from "../../staff/ports/figures.ts";
import { goStaff, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { Amount } from "../office/parts.tsx";
import { useCoins } from "../../i18n/coins.ts";
import { Export, MonthPick, useMonthName, useSpanText } from "./parts.tsx";

const last = new WeakMap<StaffPort, string>();
/** A supplier who was asked is waited for this long before the page says so. */
const SILENT = 3;

export default function Reports({ port, rest }: ScreenProps) {
  const { t, locale } = useI18n();
  const version = useStaff((s) => s.version);
  const now = todayOf(port);
  // On the first of a month there is no full day of it yet: the page opens with the month that has just ended.
  // An address can name a month.
  const [month, setMonth] = useState(() => last.get(port) ?? (/^\d{4}-\d\d$/.test(rest ?? "") ? rest! : now.endsWith("-01") ? monthBefore(monthOf(now)) : monthOf(now)));
  const pick = (m: string) => {
    last.set(port, m);
    setMonth(m);
  };
  const [file, setFile] = useState(false);
  const at = comparedIn(month, now);
  const read = useKept(useAsync(async () => {
    if (at === null) return { month, read: null, first: null, company: null };
    const [all, first, settings] = await Promise.all([readReports(port, at), firstTour(port), readSettings(port)]);
    return { month, read: all, first, company: str(settings?.["name"]) };
  }, [port, version, month, now]));
  const got = read.status === "ready" && read.value.month === month ? read.value : null;
  const enough = got?.read != null && got.read.now.tours >= ENOUGH;
  return (
    <Page
      title={t("nav.reports")}
      className="f-page f-report"
      actions={<span className="f-acts"><MonthPick port={port} value={month} onPick={pick} /><Btn className="pill" icon="download" onClick={() => setFile(true)}>{t("fig.export")}</Btn><Btn className="pill" icon="printer" disabled={!enough} onClick={() => window.print()}>{t("fig.print")}</Btn></span>}
    >
      {file ? <Export port={port} month={month} onClose={() => setFile(false)} /> : null}
      {at === null ? <Early title={t("fig.firstDay")} sub={t("fig.firstDaySub")} act={<Btn onClick={() => pick(monthBefore(month))}>{monthText(locale, `${monthBefore(month)}-01`)}</Btn>} />
        : read.status === "error" ? <NotRead error={read.error} onRetry={read.reload} />
        : got?.read == null ? <Busy at={at} />
        : got.read.now.tours === 0 ? <None month={month} first={got.first} now={now} />
        : !enough ? <Early title={t("fig.early", { n: got.read.now.tours })} sub={t("fig.earlySub", { n: ENOUGH })} act={<Btn onClick={() => goStaff("profit")}>{t("fig.seeProfit")}</Btn>} />
        : <All port={port} read={got.read} company={got.company} first={got.first} />}
    </Page>
  );
}
const Early = ({ title, sub, act }: { title: string; sub: ReactNode; act?: ReactNode }) => <div className="f-none"><h2>{title}</h2><p>{sub}</p>{act}</div>;
function None({ month, first, now }: { month: string; first: string | null; now: string }) {
  const { t } = useI18n();
  const f = useFormat();
  const name = useMonthName();
  if (first !== null && first >= now) return <Early title={t("fig.noneRan")} sub={t("fig.firstAhead", { d: f.dayYear(first) })} />;
  return <Early title={t("fig.noToursIn", { month: name(month) })} sub={first === null ? t("fig.noTourYet") : t("fig.firstTour", { d: f.dayYear(first) })} />;
}
function useOpening(at: Compared): string {
  const { t } = useI18n();
  const name = useMonthName();
  const [a, b] = [name(at.span.from), name(at.before.from)];
  return at.soFar ? t("fig.soFar", { month: a, before: b }) : t("fig.beside", { month: a, before: b });
}
function Busy({ at }: { at: Compared }) {
  const { t } = useI18n();
  const opening = useOpening(at);
  return (
    <>
      <p className="f-17">{opening}</p>
      <p className="f-17" aria-live="polite">{t("fig.busy")}</p>
      <div className="f-grid" aria-busy="true">
        {(["fig.tours", "fig.places", "fig.byWay", "fig.offGuests"] as const).map((k) => <section key={k}><h2 className="f-h">{t(k)}</h2><div className="rule f-sk">{[0, 1, 2, 3].map((i) => <div key={i} className="sk" />)}</div></section>)}
      </div>
    </>
  );
}

type Cells = readonly [ReactNode, ReactNode, ReactNode];
function Two({ title, heads, rows, note, wide = false }: { title: string; heads: readonly [string, string]; rows: readonly (Cells | null)[]; note?: ReactNode; wide?: boolean }) {
  return (
    <section>
      <h2 className="f-h">{title}</h2>
      <table className={classes("tbl f-two-months", wide && "wide")}>
        <thead><tr><td />{heads.map((h, i) => <th key={i} scope="col" className="end">{h}</th>)}</tr></thead>
        <tbody>{rows.filter((r) => r !== null).map(([a, b, c], i) => <tr key={i}><th scope="row">{a}</th><td className="end">{b}</td><td className="end">{c}</td></tr>)}</tbody>
      </table>
      {note == null ? null : <p className="mut sm">{note}</p>}
    </section>
  );
}
function All({ port, read, company, first }: { port: StaffPort; read: Read; company: string | null; first: string | null }) {
  const { t, locale, run } = useI18n();
  const f = useFormat();
  const coins = useCoins(port);
  const month = useMonthName();
  const text = useSpanText();
  const opening = useOpening(read.at);
  const { now, before, at } = read;
  const heads = [text(at.span), text(at.before)] as const;
  const share = new Intl.NumberFormat(locale.startsWith("ar") ? `${locale}-u-nu-latn` : locale, { style: "percent", maximumFractionDigits: 0 });
  const pct = (r: Report) => (r.offered === 0 ? "–" : share.format(r.sold / r.offered));
  const sums = (r: Report, w: keyof Report["ways"]) => {
    const { sales, cost } = r.ways[w];
    return <><Amount>{coins.text(sales)}</Amount>{cost > 0 ? <span className="f-cost">{t("fig.cost", { m: coins.text(cost) })}</span> : null}</>;
  };
  const row = (label: ReactNode, pick: (r: Report) => ReactNode): Cells => [label, pick(now), pick(before)];
  const some = (label: ReactNode, pick: (r: Report) => number): Cells | null => (pick(now) + pick(before) > 0 ? row(label, pick) : null);
  return (
    <>
      <div className="f-paper"><h1>{at.soFar ? t("fig.soFarTitle", { month: month(at.span.from) }) : monthText(locale, at.span.from)}</h1><p>{company}<br />{t("fig.printed", { d: f.dayYear(todayOf(port)) })}</p></div>
      <p className="f-17 f-screen">{run(opening, first !== null && first > at.before.from && t("fig.firstTour", { d: f.dayYear(first) }))}</p>
      <div className="f-grid">
        <Two title={t("fig.tours")} heads={heads} rows={[row(t("fig.went"), (r) => r.went), ...CAUSES.map((c) => row(t(`fig.off.${c}`), (r) => r.off[c])), some(t("fig.nobody"), (r) => r.nobody)]} />
        <Two
          title={t("fig.places")} heads={heads}
          rows={[row(t("fig.offered"), (r) => r.offered), row(t("fig.sold"), (r) => r.sold), row(t("fig.came"), (r) => r.came), row(<b>{t("fig.howFull")}</b>, (r) => <b>{pct(r)}</b>)]}
          note={[t("fig.placesNote"), now.uncounted + before.uncounted > 0 ? t("fig.uncounted", { a: now.uncounted, b: before.uncounted }) : null].filter((x) => x !== null).join(" ")}
        />
        <Two
          title={t("fig.byWay")} heads={heads}
          rows={[row(t("fig.way.own_page"), (r) => sums(r, "own_page")), row(t("fig.way.desk"), (r) => sums(r, "desk")), row(t("fig.resellers"), (r) => sums(r, "reseller")), row(t("fig.sites"), (r) => sums(r, "site")), now.ways.request.sales + before.ways.request.sales > 0 ? row(t("fig.privateTours"), (r) => sums(r, "request")) : null, row(<b>{t("fig.together")}</b>, (r) => <b><Amount>{coins.text(r.sales)}</Amount></b>)]}
          note={t("fig.byWayNote")}
        />
        <Two title={t("fig.offGuests")} heads={heads} rows={[row(t("fig.tookDay"), (r) => r.chose.day), row(t("fig.tookVoucher"), (r) => r.chose.voucher), row(t("fig.tookMoney"), (r) => r.chose.money), row(t("fig.noAnswer"), (r) => r.chose.none), some(t("fig.ofResellers"), (r) => r.chose.reseller)]} />
      </div>
      <div className="f-grid f-wide">
        <Heat hours={now.hours} span={heads[0]} share={share} />
        <Suppliers port={port} read={read} heads={heads} />
      </div>
      <div className="f-grid">
        <Programs read={read} port={port} />
        {port.me().roles.includes("owner") ? <Guides read={read} port={port} /> : null}
      </div>
    </>
  );
}
function Heat({ hours, span, share }: { hours: Report["hours"]; span: string; share: Intl.NumberFormat }) {
  const { t, locale } = useI18n();
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => addDays("2027-06-07", i));
  return (
    <section>
      <h2 className="f-h">{t("fig.heat")}</h2>
      <div className="tbl-in rule" tabIndex={0} role="group" aria-label={t("fig.heat")}>
        <table className="f-heat">
          <thead><tr><td />{days.map((d) => <th key={d} scope="col"><span aria-hidden="true">{weekdayMark(locale, d)}</span><span className="vh">{weekdayText(locale, d, "long")}</span></th>)}</tr></thead>
          <tbody>
            {hours.map(({ hour, days: cells }) => (
              <tr key={hour}>
                <th scope="row" className="t">{hour}</th>
                {cells.map((c, i) => {
                  if (c === null || c.places === 0) return <td key={i} className="none">–</td>;
                  const p = Math.min(1, c.sold / c.places);
                  return <td key={i} className={p > 0.6 ? "full" : undefined} style={p > 0.6 ? undefined : { background: `color-mix(in srgb, var(--accent) ${String(Math.round(p * 70))}%, var(--surface))` }}>{share.format(c.sold / c.places)}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mut sm">{t("fig.heatNote", { span })}</p>
    </section>
  );
}
function Suppliers({ port, read, heads }: { port: StaffPort; read: Read; heads: readonly [string, string] }) {
  const { t } = useI18n();
  const { now, before } = read.answers;
  const names = new Map([...before, ...now].map(([id, a]) => [id, a.name]));
  if (names.size === 0) return null;
  const cell = (a: Answer | undefined, silent: boolean): ReactNode => {
    const days = silent && a?.silent != null ? Math.floor((port.now() - Date.parse(a.silent)) / 86_400_000) : 0;
    if (days >= SILENT) return <span className="wrn">{t("fig.silent", { n: days })}</span>;
    if (a?.hours == null) return a === undefined ? "–" : t("fig.noAnswerYet");
    return a.hours < 1 ? t("fig.underHour") : t("fig.hoursN", { n: Math.round(a.hours) });
  };
  return <Two title={t("fig.suppliers")} heads={heads} rows={[...names].sort(([, a], [, b]) => a.localeCompare(b)).map(([id, name]): Cells => [<bdi key={id}>{name}</bdi>, cell(now.get(id), true), cell(before.get(id), false)])} />;
}
function Programs({ read, port }: { read: Read; port: StaffPort }) {
  const { t } = useI18n();
  const coins = useCoins(port);
  const rows = byProgram(read.now.list);
  if (rows.length === 0) return null;
  const each = (sum: number, n: number) => (n === 0 ? "–" : <Amount>{coins.text(coins.round(sum / n))}</Amount>);
  return (
    <section className="f-full f-by">
      <h2 className="f-h">{t("fig.byTour")}</h2>
      <div className="tbl-in" tabIndex={0} role="group" aria-label={t("fig.byTour")}>
        <table className="tbl">
          <thead><tr><td />{(["tours", "guests", "sales", "costs", "left", "perGuest"] as const).map((k) => <th key={k} scope="col" className="end">{t(`fig.sum.${k}`)}</th>)}</tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}><th scope="row"><bdi>{r.name}</bdi>{r.unknown > 0 ? <span className="f-cost wrn">{t("fig.withoutCosts", { n: r.unknown })}</span> : null}</th><td className="end">{r.tours}</td><td className="end">{r.guests}</td><td className="end"><Amount>{coins.text(r.sales)}</Amount></td><td className="end"><Amount>{coins.text(r.costs)}</Amount></td><td className={r.left < 0 ? "end bad" : "end"}><Amount>{coins.text(r.left)}</Amount></td><td className="end">{each(r.left, r.guests)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mut sm">{t("fig.byTourNote")}</p>
    </section>
  );
}
function Guides({ read, port }: { read: Read; port: StaffPort }) {
  const { t, run } = useI18n();
  const coins = useCoins(port);
  const rows = byGuide(read.now.list, read.guides);
  if (rows.length === 0) return null;
  const helpers = read.now.list.reduce((s, x) => s + x.helpers, 0);
  return (
    <section className="f-full">
      <h2 className="f-h">{t("fig.guides")}</h2>
      <div className="tbl-in" tabIndex={0} role="group" aria-label={t("fig.guides")}>
        <table className="tbl">
          <thead><tr><td />{(["tours", "hours", "guests", "pay"] as const).map((k) => <th key={k} scope="col" className="end">{t(`fig.sum.${k}`)}</th>)}</tr></thead>
          <tbody>
            {rows.map((r) => <tr key={r.id}><th scope="row"><bdi>{r.name ?? t("fig.guide")}</bdi>{r.waits > 0 ? <span className="f-cost wrn">{t("fig.payWaits", { n: r.waits })}</span> : null}</th><td className="end">{r.tours}</td><td className="end">{t("fig.hoursN", { n: r.hours })}</td><td className="end">{r.guests}</td><td className="end"><Amount>{coins.text(r.pay)}</Amount></td></tr>)}
          </tbody>
        </table>
      </div>
      <p className="mut sm">{run(t("fig.guidesNote"), helpers > 0 && t("fig.helpersApart", { m: coins.text(helpers) }))}</p>
    </section>
  );
}
