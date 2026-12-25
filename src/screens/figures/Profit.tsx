/** What each tour of a month left: its sales less what the suppliers, the guide and the resellers get of it. One tour is a sum read from top to bottom. */
import { useEffect, useMemo, useState } from "react";

import { hrefOf } from "../../app/address.ts";
import type { ScreenProps } from "../../app/staffScreens.ts";
import { useEvery, useKept } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Btn, Go, Say } from "../../components/ui.tsx";
import { idOf, num, str } from "../../data/rows.ts";
import { Comma, useI18n } from "../../i18n/index.tsx";
import { monthText } from "../../i18n/format.ts";
import { useFormat } from "../../i18n/useFormat.tsx";
import { Page } from "../../staff/Frame.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { add, monthBefore, monthOf, monthSpan, readTourFigure, readTours, todayOf, totalOf, type TourFigure, type Tours } from "../../staff/ports/figures.ts";
import { goStaff, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { useMedia } from "../../state/useMedia.ts";
import { Amount, Pills } from "../office/parts.tsx";
import { useCoins, type Coins } from "../../i18n/coins.ts";
import { Export, MonthPick } from "./parts.tsx";
import { TourBox } from "./TourBox.tsx";

/** What was looked at last, for whoever comes back from a tour or from the page beside this one. */
interface Kept {
  month?: string;
  order: "best" | "day";
  picked: string | null;
  all: boolean;
}
const last = new WeakMap<StaffPort, Kept>();
const FIRST = 12;
/** A month is a few hundred rows: it is read again when somebody comes back to it, and every five minutes. */
const AGAIN = 5 * 60_000;
const sorted = (list: readonly TourFigure[], order: Kept["order"]): TourFigure[] => {
  const byDay = [...list].sort((a, b) => String(a.tour["starts_at"]).localeCompare(String(b.tour["starts_at"])) || Number(a.id) - Number(b.id));
  return order === "day" ? byDay : byDay.sort((a, b) => (b.left ?? Number.NEGATIVE_INFINITY) - (a.left ?? Number.NEGATIVE_INFINITY));
};

export default function Profit(props: ScreenProps) {
  return props.rest === null ? <Month {...props} /> : <OneTour key={props.rest} {...props} />;
}

function Month({ port }: ScreenProps) {
  const { t } = useI18n();
  const coins = useCoins(port);
  const version = useStaff((s) => s.version);
  const narrow = useMedia("(max-width: 899px)");
  const [at, setAt] = useState<Kept>(() => last.get(port) ?? { order: "best", picked: null, all: false });
  const set = (patch: Partial<Kept>) => setAt((v) => ({ ...v, ...patch }));
  useEffect(() => void last.set(port, at), [port, at]);
  const now = monthOf(todayOf(port));
  const month = at.month ?? now;
  const read = useKept(useAsync(async () => ({ month, tours: await readTours(port, monthSpan(month)) }), [port, version, month]));
  useEvery(AGAIN, read.reload);
  const [file, setFile] = useState(false);
  const ready = read.status === "ready" && read.value.month === month ? read.value.tours : null;
  const list = useMemo(() => (ready === null ? [] : sorted(ready.shown, at.order)), [ready, at.order]);
  const open = list.find((f) => f.id === at.picked) ?? list[0];
  const shown = at.all ? list : list.slice(0, FIRST);
  return (
    <Page
      title={t("nav.profit")}
      className="f-page"
      actions={<span className="f-acts"><MonthPick port={port} value={month} ahead={3} onPick={(m) => set({ month: m, picked: null, all: false })} /><Btn className="pill" icon="download" onClick={() => setFile(true)}>{t("fig.export")}</Btn></span>}
    >
      {file ? <Export port={port} month={month} onClose={() => setFile(false)} /> : null}
      {read.status === "error" ? <NotRead error={read.error} onRetry={read.reload} /> : ready === null ? <Loading /> : list.length === 0 ? <Nothing month={month} now={now} tours={ready} onMonth={(m) => set({ month: m })} /> : (
        <>
          <Sums tours={ready} coins={coins} />
          <div className="f-two">
            <section>
              <Pills label={t("fig.order")} hidden list={[{ value: "best", label: t("fig.best") }, { value: "day", label: t("fig.byDay") }]} value={at.order} onPick={(order) => set({ order })} />
              <List list={shown} on={narrow ? null : (open?.id ?? null)} coins={coins} onPick={(id) => (narrow ? goStaff("profit", id) : set({ picked: id }))} />
              {shown.length < list.length ? <p className="f-all"><Btn kind="quiet" icon="chevron-down" onClick={() => set({ all: true })}>{t("fig.showAll", { n: list.length })}</Btn></p> : null}
            </section>
            {narrow || open === undefined ? null : <TourBox key={open.id} port={port} figure={open} coins={coins} />}
          </div>
        </>
      )}
    </Page>
  );
}
function Nothing({ month, now, tours, onMonth }: { month: string; now: string; tours: Tours; onMonth: (month: string) => void }) {
  const { t, locale } = useI18n();
  const name = monthText(locale, `${month}-01`);
  return (
    <div className="f-none">
      <h2>{tours.empty.length === 0 ? t("fig.noTours", { month: name }) : t("fig.noneBooked", { month: name, n: tours.empty.length })}</h2>
      <p>{t("fig.noneSub")}</p>
      <div className="row wrap">
        {month === now ? null : <Btn onClick={() => onMonth(now)}>{t("fig.thisMonth")}</Btn>}
        {month > now ? null : <Btn kind="quiet" onClick={() => onMonth(monthBefore(month))}>{t("fig.monthBefore")}</Btn>}
      </div>
    </div>
  );
}
/** What is left, of the tours that ran and of those ahead; and beneath, in words, all that these two sums do not know. */
function Sums({ tours, coins }: { tours: Tours; coins: Coins }) {
  const { t } = useI18n();
  const { shown, empty } = tours;
  const [real, ahead] = [totalOf(shown, false), totalOf(shown, true)];
  const sum = (pick: (f: TourFigure) => number, of: readonly TourFigure[]) => add(of.map(pick));
  const ran = shown.filter((f) => f.kind !== "planned");
  const off = ran.filter((f) => f.kind === "off");
  const unsold = shown.filter((f) => f.unknown === "unsold").length;
  const [unpaid, atResellers, back] = [sum((f) => f.unpaid, ran), sum((f) => f.atReseller, ran), sum((f) => f.mayGoBack, off)];
  const open = [
    real.unknown > 0 ? t("fig.leftOut", { n: real.unknown, m: coins.text(real.unknownSales) }) : null,
    ahead.unknown > 0 ? t("fig.leftOutAhead", { n: ahead.unknown, m: coins.text(ahead.unknownSales) }) : null,
    shown.some((f) => f.unpriced > 0 && f.unknown === null) ? t("fig.unpricedMany", { n: shown.filter((f) => f.unpriced > 0 && f.unknown === null).length }) : null,
    unsold > 0 ? t("fig.unsold", { n: unsold }) : null,
    unpaid > 0 ? t("fig.unpaid", { m: coins.text(unpaid) }) : null,
    atResellers > 0 ? t("fig.atResellers", { m: coins.text(atResellers) }) : null,
    back > 0 ? t("fig.mayGoBack", { m: coins.text(back) }) : null,
    ran.some((f) => f.tour["state"] !== "settled" && f.kind === "real") ? t("fig.notClosed", { n: ran.filter((f) => f.tour["state"] !== "settled" && f.kind === "real").length }) : null,
    ran.some((f) => num(f.tour["pay_waits"]) === 1) ? t("fig.payWaits", { n: ran.filter((f) => num(f.tour["pay_waits"]) === 1).length }) : null,
    empty.some((f) => f.kind !== "planned") ? t("fig.emptyTours", { n: empty.filter((f) => f.kind !== "planned").length }) : null,
    empty.some((f) => f.kind === "planned") ? t("fig.emptyAhead", { n: empty.filter((f) => f.kind === "planned").length }) : null,
  ].filter((x) => x !== null);
  const big = (sumOf: number, n: number, key: "fig.realTours" | "fig.plannedTours") => <p><span className={sumOf < 0 ? "f-big bad" : "f-big"}><Amount>{coins.text(sumOf)}</Amount></span><br />{t(key, { n })}</p>;
  return (
    <div className="f-head">
      <div className="f-sums">{ran.length === 0 ? null : big(real.sum, real.tours, "fig.realTours")}{ran.length === shown.length ? null : big(ahead.sum, ahead.tours, "fig.plannedTours")}</div>
      {open.length === 0 ? null : <details className="f-open"><summary>{t("fig.notSettled", { n: open.length })}</summary><ul>{open.map((x) => <li key={x}>{x}</li>)}</ul></details>}
    </div>
  );
}
function List({ list, on, coins, onPick }: { list: readonly TourFigure[]; on: string | null; coins: Coins; onPick: (id: string) => void }) {
  const { t } = useI18n();
  const f = useFormat();
  return (
    <table className="tbl f-tours">
      <thead><tr><th scope="col">{t("fig.day")}</th><th scope="col">{t("fig.tour")}</th><th scope="col" className="end f-many">{t("fig.guests")}</th><th scope="col" className="f-kind"><span className="vh">{t("fig.kindOf")}</span></th><th scope="col" className="end">{t("fig.left")}</th></tr></thead>
      <tbody>
        {list.map((x) => {
          const at = String(x.tour["starts_at"]);
          const kind = <span className={x.kind === "planned" ? "mut" : undefined}>{t(`fig.kind.${x.kind}`)}</span>;
          return (
            <tr key={x.id} className={x.id === on ? "on" : undefined}>
              <td><button type="button" className="bare f-pick" aria-pressed={on === null ? undefined : x.id === on} onClick={() => onPick(x.id)}><b>{f.day(at)}</b><Comma /><span className="t">{f.time(at)}</span><span className="vh"><Comma />{str(x.tour["title"])}</span></button></td>
              <td><bdi>{str(x.tour["title"])}</bdi>{idOf(x.tour["request_id"]) === null ? null : <><Comma />{t("fig.private")}</>}<span className="f-under">{kind}<Comma />{t("fig.guestsN", { n: x.guests })}</span></td>
              <td className="end f-many">{x.guests}</td>
              <td className="f-kind">{kind}</td>
              <td className="end">{x.left === null ? <span className="mut">{t(x.unknown === "unsold" ? "fig.notSold" : "fig.notKnown")}</span> : <span className={x.left < 0 ? "bad" : undefined}><Amount>{coins.text(x.left)}</Amount></span>}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** One tour under its own address: from its page, or from the list on a phone. */
function OneTour({ port, rest }: ScreenProps) {
  const { t } = useI18n();
  const coins = useCoins(port);
  const version = useStaff((s) => s.version);
  const read = useKept(useAsync(() => readTourFigure(port, rest!), [port, rest, version]));
  return (
    <Page title={t("nav.profit")} onBack={() => goStaff("profit")} className="f-page f-one">
      {read.status === "loading" ? <Loading /> : read.status === "error" ? <NotRead error={read.error} onRetry={read.reload} /> : read.value === null ? (
        <Say tone="info" icon="circle-help" title={t("fig.gone")} act={<Go className="btn" href={hrefOf("profit")} onGo={() => goStaff("profit")}>{t("nav.profit")}</Go>} />
      ) : <TourBox port={port} figure={read.value} coins={coins} />}
    </Page>
  );
}
