/** One tour as a sum: what came in, what each part, the guide and a reseller take, and what is left. */
import { useState, type ReactNode } from "react";

import { hrefOf } from "../../app/address.ts";
import { Sheet } from "../../components/Sheet.tsx";
import { Failed, useSaving } from "../../components/saving.tsx";
import { Btn, Chip, Go, Say, TextField } from "../../components/ui.tsx";
import { idOf, num, str, type Row } from "../../data/rows.ts";
import { Comma, useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { add, addCost, KEPT, readMore, saveBill, saveHelpersPay, type PartCost, type TourFigure } from "../../staff/ports/figures.ts";
import { changed, goStaff, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { Amount } from "../office/parts.tsx";
import type { Coins } from "../../i18n/coins.ts";

interface LineOf {
  key: string;
  name: ReactNode;
  amount: number | null;
  sub: ReactNode;
  act?: ReactNode;
}
type Asking = { kind: "bill"; part: Row } | { kind: "helpers" } | { kind: "cost" };

export function TourBox({ port, figure: x, coins }: { port: StaffPort; figure: TourFigure; coins: Coins }) {
  const { t, rich, list, run } = useI18n();
  const f = useFormat();
  const version = useStaff((s) => s.version);
  const read = useAsync(() => readMore(port, x), [port, x, version]);
  const more = read.status === "ready" ? read.value : null;
  const [asking, setAsking] = useState<Asking | null>(null);
  const me = port.me();
  const [off, planned, empty] = [x.kind === "off", x.kind === "planned", x.kind === "empty"];
  // It did not run: what suppliers bill all the same.
  const anyway = off || empty;
  const at = String(x.tour["starts_at"]);
  const money = (amount: number) => <Amount>{coins.text(amount)}</Amount>;
  const cancelled = x.bookings.filter((b) => KEPT.includes(String(b["state"])) && (num(b["earned"]) ?? 0) > 0);
  const kept = add(cancelled.map((b) => num(b["earned"]) ?? 0));
  const maySetCosts = me.can("departure_parts", "create");

  const partLine = ({ part, amount, heads, owed }: PartCost, i: number): LineOf => {
    const state = String(part["state"]);
    const agreed = num(part["confirmed_cost"]);
    const each = agreed === null ? (part["cost_basis"] === "person" ? num(part["cost"]) : null) : part["confirmed_basis"] === "person" ? agreed : null;
    const group = agreed === null && part["cost_basis"] === "group" ? num(part["cost"]) : null;
    const who = part["source"] === "ours" ? null : str(part["supplier_name"]);
    const facts = [
      who === null ? null : <bdi key="who">{who}</bdi>,
      !owed ? t(who === null ? "fig.notMade" : "fig.neverAsked") : amount === null ? t("fig.noPrice") : each !== null ? <span key="n">{heads} × {money(each)}</span> : group !== null ? <span key="g">{Math.ceil(heads / (num(part["group_of"]) ?? 1))} × {money(group)}</span> : null,
      anyway && owed && agreed !== null && amount !== 0 ? t("fig.billedAnyway") : anyway && owed && amount !== 0 ? t("fig.askedCounts") : null,
    ].filter((v) => v !== null);
    const waits = planned && idOf(part["supplier_id"]) !== null && ["to_ask", "asked", "declined"].includes(state) ? t(state === "declined" ? "fig.saidNo" : "fig.notConfirmed", { who: who ?? "" }) : null;
    return {
      key: `part-${String(part["id"] ?? i)}`, name: <bdi>{str(part["title"])}</bdi>, amount: amount === null ? null : -amount,
      sub: <>{facts.map((v, j) => <span key={j}>{j === 0 ? null : <Comma />}{v}</span>)}{waits === null ? null : <>{facts.length === 0 ? null : <br />}<span className="wrn">{waits}</span></>}</>,
      act: anyway && owed && idOf(part["id"]) !== null && idOf(part["supplier_id"]) !== null && me.can("departure_parts", "update") ? <Btn kind="quiet" className="f-small" onClick={() => setAsking({ kind: "bill", part })}>{t("fig.bill")}</Btn> : undefined,
    };
  };
  const [byTour, byHour, byGuest] = [num(x.tour["pay_tour"]) ?? 0, num(x.tour["pay_hour"]) ?? 0, num(x.tour["pay_guest"]) ?? 0];
  const counted = planned ? Math.max(x.guests, num(x.tour["came"]) ?? 0) : (num(x.tour["came"]) ?? 0);
  const rates = [byTour > 0 ? money(byTour) : null, byHour > 0 ? rich("fig.hoursAt", { n: num(x.tour["hours"]) ?? 0, m: money(byHour) }) : null, byGuest > 0 && !off ? <>{counted} × {money(byGuest)}</> : null].filter((v) => v !== null);
  const others = more?.helpers.flatMap((h) => (h.name === null ? [] : [h.name])) ?? [];
  const lines: LineOf[] = [
    { key: "sales", name: t("fig.sales"), amount: add([x.sales, -kept]), sub: off && x.mayGoBack > 0 ? rich("fig.allMayGoBack", { m: money(x.mayGoBack) }) : t("fig.guestsN", { n: x.guests }) },
    ...(cancelled.length === 0 ? [] : [{
      key: "kept", name: t("fig.kept", { n: cancelled.length }), amount: kept,
      sub: more === null || more.kept.length === 0 || more.kept.length > 3 ? t("fig.keptMany", { n: cancelled.length }) : <>{more.kept.map((b) => <span key={String(b["id"])} className="f-row">{rich("fig.keptFrom", { who: <bdi>{str(b["buyer_name"]) ?? str(b["ref"])}</bdi>, n: num(b["seats"]) ?? 0 })}</span>)}</>,
    }]),
    ...x.parts.map(partLine),
    ...(empty || (x.pay === 0 && more?.guide == null) ? [] : [{ key: "guide", name: t("fig.guide"), amount: -x.pay, sub: <>{more?.guide == null ? t("fig.noGuide") : <bdi>{more.guide.split(" ")[0]}</bdi>}{rates.map((r, i) => <span key={i}>{i === 0 ? <Comma /> : " + "}{r}</span>)}{off && x.pay > 0 ? <><Comma />{t("fig.paidAnyway")}</> : null}</> }]),
    ...(empty || (x.helpers === 0 && others.length === 0) ? [] : [{
      key: "helpers", name: t("fig.helpers"), amount: x.helpers === 0 ? null : -x.helpers, sub: <bdi>{others.length === 0 ? null : list(others)}</bdi>,
      act: me.can("departures", "update") ? <Btn kind="quiet" className="f-small" onClick={() => setAsking({ kind: "helpers" })}>{t(x.helpers === 0 ? "fig.helpersEnter" : "common.change")}</Btn> : undefined,
    }]),
    ...(more === null ? (x.commissions === 0 ? [] : [{ key: "resellers", name: t("fig.resellers"), amount: -x.commissions, sub: null }]) : more.resellers.map((r) => ({ key: r.id, name: <bdi>{r.name ?? t("fig.reseller")}</bdi>, amount: -r.amount, sub: r.percent === null ? null : rich("fig.shareOf", { p: r.percent, m: money(r.of) }) }))),
  ];
  // The sum of the lines above it, and so the same as in the list.
  const known = add(lines.map((l) => l.amount ?? 0));
  const [least, sold] = [num(x.tour["minimum"]) ?? 0, x.guests];
  const notes: ReactNode[] = [
    x.unpriced > 0 && x.unknown === null ? <span className="wrn">{t("fig.unpriced", { n: x.unpriced })}</span> : null,
    planned && least > 0 && sold < least && str(x.tour["decide_at"]) !== null && x.tour["state"] !== "going" ? t("fig.toDecide", { n: sold, of: least, when: f.when(String(x.tour["decide_at"])) }) : null,
    planned && x.unknown === "unsold" ? t("fig.unsoldOne") : null,
    planned && cancelled.length > 0 && sold < (num(x.tour["places"]) ?? 0) ? t("fig.freeAgain") : null,
    x.unpaid > 0 ? rich("fig.unpaidOne", { m: money(x.unpaid) }) : null,
    x.atReseller > 0 ? rich("fig.atReseller", { m: money(x.atReseller) }) : null,
    x.kind === "real" && x.guests > 0 && counted === 0 ? t(byGuest > 0 ? "fig.nobodyCountedPay" : "fig.nobodyCounted") : null,
    x.kind === "real" && x.tour["state"] !== "settled" ? t("fig.notFinal") : null,
    num(x.tour["pay_waits"]) === 1 ? t("fig.payWaitsOne") : null,
  ].filter((v) => v !== null);
  return (
    <section className="f-box" aria-label={f.said(str(x.tour["title"]), f.when(at))}>
      <div className="row f-top">
        <div className="grow">
          <h2><bdi>{str(x.tour["title"])}</bdi></h2>
          <p><b>{f.day(at)}</b><Comma /><span className="t">{f.time(at)}</span></p>
        </div>
        {off ? <Chip tone="danger" icon="ban">{t("departures.called_off")}</Chip> : planned ? <Chip icon="clock">{t("fig.kind.planned")}</Chip> : x.kind === "empty" ? <Chip icon="moon">{t("departures.not_run")}</Chip> : <Chip tone="pos" icon="check">{t("fig.kind.real")}</Chip>}
      </div>
      {read.status === "error" ? <p className="wrn">{t("fig.noNames")}</p> : null}
      <dl>
        {lines.map((l) => (
          <div key={l.key} className="f-line">
            <dt><b>{l.name}</b><span className="mut">{l.sub}</span>{l.act}</dt>
            <dd>{l.amount === null ? <span className="mut">{t("fig.noAmount")}</span> : money(l.amount)}</dd>
          </div>
        ))}
        <div className="f-line f-sum">
          <dt>{t(off ? "fig.costAnyway" : x.unknown !== "costs" ? "fig.left" : known === x.sales ? "fig.salesOnly" : "fig.beforeCosts")}</dt>
          <dd className={known < 0 ? "bad" : undefined}>{money(known)}</dd>
        </div>
      </dl>
      {x.unknown === "costs" ? (
        <Say tone="warn" icon="circle-help" act={maySetCosts ? <Btn onClick={() => setAsking({ kind: "cost" })}>{t("fig.enterCosts")}</Btn> : undefined}>{run(t("fig.noCosts"), !maySetCosts && t("fig.officeEnters"))}</Say>
      ) : null}
      {notes.map((n, i) => <p key={i}>{n}</p>)}
      <p><Go href={hrefOf("departure", x.id)} onGo={() => goStaff("departure", x.id)}>{t("fig.openTour")}</Go></p>
      {asking === null ? null : <AskAmount port={port} figure={x} asking={asking} coins={coins} onClose={() => setAsking(null)} />}
    </section>
  );
}
/** One amount: what somebody billed, what the other guides get, what a tour cost. */
function AskAmount({ port, figure, asking, coins, onClose }: { port: StaffPort; figure: TourFigure; asking: Asking; coins: Coins; onClose: () => void }) {
  const { t } = useI18n();
  const saving = useSaving();
  const now = asking.kind === "bill" ? num(asking.part["confirmed_cost"]) : asking.kind === "helpers" && figure.helpers > 0 ? figure.helpers : null;
  const [text, setText] = useState(now === null ? "" : coins.typed(now));
  const [name, setName] = useState("");
  const [tried, setTried] = useState(false);
  const amount = coins.read(text);
  const title = asking.kind === "bill" ? t("fig.billAsk", { who: str(asking.part["supplier_name"]) ?? "" }) : t(asking.kind === "helpers" ? "fig.helpersAsk" : "fig.costAsk");
  const save = async () => {
    setTried(true);
    if (amount === null || amount > 100_000) return;
    const done = await saving.run(async () => {
      if (asking.kind === "bill") await saveBill(port, String(asking.part["id"]), amount);
      else if (asking.kind === "helpers") await saveHelpersPay(port, figure.id, amount);
      else await addCost(port, figure.id, name.trim() === "" ? t("fig.costName") : name.trim(), amount);
    });
    if (!done) return;
    changed();
    onClose();
  };
  return (
    <Sheet title={title} onClose={onClose} foot={<Btn kind="main" busy={saving.busy} onClick={() => void save()}>{t("common.save")}</Btn>}>
      <form className="col" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        {asking.kind === "cost" ? <TextField label={t("fig.costWhat")} placeholder={t("fig.costName")} maxLength={160} value={name} onChange={(e) => setName(e.target.value)} /> : null}
        <TextField label={t("fig.amountIn", { sign: coins.sign })} hint={t(asking.kind === "bill" ? "fig.billHint" : asking.kind === "helpers" ? "fig.helpersHint" : "fig.costHint")} mono inputMode="decimal" autoComplete="off" value={text} error={tried && (amount === null || amount > 100_000) ? t("fig.badAmount") : undefined} onChange={(e) => setText(e.target.value)} />
        {asking.kind === "cost" ? <p><Go href={hrefOf("costs", String(figure.tour["program_id"]))} onGo={() => goStaff("costs", String(figure.tour["program_id"]))}>{t("fig.costAll")}</Go></p> : null}
        <Failed saving={saving} />
      </form>
    </Sheet>
  );
}
