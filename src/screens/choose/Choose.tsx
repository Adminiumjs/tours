/**
 * The tour is called off: another day, a voucher, or the money back, each as large as the others, with the sum in it. Nothing
 * is chosen for anybody; without an answer the money goes back by itself, and the page says when. Whoever opens it later
 * reads what they chose.
 */
import { useState, type ReactNode } from "react";

import "./choose.css";

import type { GuestProps } from "../../app/guestScreens.ts";
import { Failed, useSaving } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Line, StateChip, Time, Ways, type Way } from "../../components/tour.tsx";
import { Btn, classes, Icon, Say } from "../../components/ui.tsx";
import { at, finishMove, givesVouchers, startMove, takeDay } from "../../data/public/booking.ts";
import { isRefusal, isShut, type PublicPort } from "../../data/public/port.ts";
import type { Departure } from "../../data/public/tours.ts";
import { num, str } from "../../data/rows.ts";
import { addDays, tidy } from "../../i18n/format.ts";
import { Comma, useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { goCustomer } from "../../state/customer.ts";
import { useAsync } from "../../state/useAsync.ts";
import { IntoCalendar, OwnBooking, paidOf, seatsOf, type Own } from "../guest/ownBooking.tsx";
import { CallUs, Facts, Page, useLanguageName } from "../guest/parts.tsx";
import { goOwn } from "../guest/trip.ts";
import { backOf, daysFor, standOf, stillFree } from "./choose.ts";

export default function Choose({ port }: GuestProps) {
  const { t } = useI18n();
  return <OwnBooking port={port} title={t("guest.choose")} every={15_000}>{(own) => <Chosen key={own.b.id} port={port} own={own} />}</OwnBooking>;
}

function Head({ own, said, who }: { own: Own; said?: boolean; who?: ReactNode }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const { row } = own.b;
  const words = str(row["off_text"]);
  return (
    <section className="sky gp-sky">
      <div className="gp-chip"><StateChip of="departures" state="called_off" /></div>
      <h1>{rich("c.title", { tour: <bdi>{own.title}</bdi>, day: <span className="d">{f.day(own.starts)}</span> })}</h1>
      {words === null ? null : <p className="on" dir="auto" style={{ whiteSpace: "pre-line" }}>{words}</p>}
      <Line off from={own.starts} to={own.ends} />
      <div className="gp-more"><p>{who ?? t("c.paid", { n: seatsOf(own.b), sum: f.money(said === true ? (num(row["paid"]) ?? 0) : paidOf(own.b)) })}</p></div>
    </section>
  );
}

const FEW = 5;
/** The days with room, the next ones first. Nothing is held by looking: only the press takes the places. */
function OtherDays({ port, own, onTaken }: { port: PublicPort; own: Own; onTaken: (to: Departure) => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const language = useLanguageName();
  const saving = useSaving();
  const { b } = own;
  const seats = seatsOf(b);
  const from = f.dayOf(new Date(port.now()).toISOString());
  const [spans, setSpans] = useState(1);
  const read = useAsync(async () => {
    const all = await Promise.all(Array.from({ length: spans }, (_, i) => daysFor(port, own.tour!, b, seats, addDays(from, i * 42))));
    return { fit: all.flatMap((x) => x.fit), full: all.flatMap((x) => x.full), other: all.map((x) => x.other).find((x) => x !== null) ?? null };
  }, [port, own.tour, b.id, spans, from]);
  const [many, setMany] = useState(FEW);
  const [to, setTo] = useState<Departure | null>(null);
  const [filled, setFilled] = useState<string | null>(null);
  if (read.status === "loading") return <Loading />;
  if (read.status === "error") return <NotRead error={read.error} onRetry={read.reload} />;
  const { fit, full, other } = read.value;
  const day = (d: Departure) => <><span className="d">{f.day(d.starts)}</span><Comma /><Time>{f.time(d.starts)}</Time></>;
  const gone = (d: Departure) => {
    setFilled(f.day(d.starts));
    setTo(null);
    read.reload();
  };
  const take = (d: Departure) => void saving.run(async () => {
    if (!(await stillFree(port, d.tour, d.id, seats))) return gone(d);
    try {
      await startMove(port, b);
      if ((await takeDay(port, b, d.id)) === "full") {
        // Their old day was called off, so there is nothing to go back to: the move stays open, and another day is a press away.
        gone(d);
        return own.reload();
      }
      await finishMove(port, b);
    } catch (error) {
      own.reload();
      throw error;
    }
    onTaken(d);
    own.reload();
  });
  const shown = [...fit.slice(0, many)];
  const last = shown.at(-1);
  // A full day between them is shown as such, so nobody wonders where it went.
  const list = [...shown, ...full.filter((d) => many === FEW ? last === undefined || d.starts < last.starts : true).slice(0, 2)].sort((x, y) => x.starts.localeCompare(y.starts));
  return (
    <div className="c-stack">
      {filled === null ? null : <Say tone="danger" icon="circle-x" title={t("c.filled", { day: filled, n: seats })}>{t("c.filledSub")}</Say>}
      <Failed saving={saving} onRetry={to === null ? undefined : () => take(to)}>{isRefusal(saving.error) && saving.error.status === 429 ? undefined : isRefusal(saving.error) ? t("c.quicker") : undefined}</Failed>
      {fit.length === 0 ? <p>{t("c.dayNone", { n: seats })}</p> : (
        <div className="c-days">
          {(to === null ? list : [to]).map((d) => {
            const dead = !fit.some((x) => x.id === d.id);
            const on = to?.id === d.id;
            return (
              <button key={d.id} type="button" className={classes("c-day", on && "on")} aria-pressed={on} aria-disabled={dead || undefined} onClick={() => (dead ? undefined : (setTo(on ? null : d), setFilled(null)))}>
                <span>{day(d)}{d.language === b.row["tour_language"] ? null : <><Comma />{t("c.in", { language: language(d.language) })}</>}{d.decideAt === null || Date.parse(d.decideAt) <= port.now() ? null : <><br /><span className="sm">{t("c.decide", { when: f.when(d.decideAt) })}</span></>}</span>
                <span className={classes("sm", dead && "full", !dead && d.left !== null && "few")}>{dead ? t("days.full") : d.left !== null ? t("days.left", { n: d.left }) : t("days.places")}</span>
                {dead ? <span /> : <Icon name={on ? "check" : "chevron-right"} size={20} />}
              </button>
            );
          })}
        </div>
      )}
      {to === null ? (
        many < fit.length ? <Btn wide icon="calendar-days" onClick={() => setMany(many + 10)}>{other === null || fit.slice(0, many).some((d) => d.language === other) ? t("c.more") : t("c.moreAlso", { language: language(other) })}</Btn>
          : spans < 6 && fit.length > 0 ? <Btn wide icon="calendar-days" onClick={() => { setSpans(spans + 1); setMany(many + 10); }}>{t("c.later")}</Btn> : null
      ) : (
        <>
          <p>{rich("c.picked")}</p>
          <Btn kind="main" size="big" wide busy={saving.busy} onClick={() => take(to)}>{t("c.take")}</Btn>
          <Btn wide disabled={saving.busy} onClick={() => setTo(null)}>{t("c.look")}</Btn>
        </>
      )}
    </div>
  );
}

/** What was chosen, or what became of it. */
function Said({ port, own, stand }: { port: PublicPort; own: Own; stand: "voucher" | "money" | "passed" }) {
  const { t } = useI18n();
  const f = useFormat();
  const { row } = own.b;
  const until = str(row["choose_until"]);
  const back = backOf({ payments: own.b.payments, refunds: [] });
  const owed = num(row["give_back"]) ?? 0;
  const sum = f.money(stand === "voucher" ? (num(row["voucher_amount"]) ?? paidOf(own.b)) : (num(row["paid"]) ?? 0));
  const sent = own.b.refunds.map((r) => str(r["created_at"])).filter((x) => x !== null).sort().at(-1) ?? null;
  const facts = <Facts rows={[[t("c.sum"), <b key="s" className="d">{sum}</b>], sent === null || owed > 0 ? null : [t("c.sent"), <span key="a" className="d">{f.when(sent)}</span>]]} />;
  const see = <Btn wide onClick={() => goCustomer(own.tour === null ? "tours" : "tour", own.tour?.slug ?? null)}>{t("c.days")}</Btn>;
  return (
    <Page head={<Head own={own} said />}>
      {stand === "voucher" ? <Say tone="pos" icon="circle-check" title={t("c.already")}>{t("c.alreadyVoucher", { sum })}</Say>
        : stand === "money" ? <Say tone="pos" icon="circle-check" title={t("c.onWay")}>{back.hand > 0 && owed > 0 ? t("c.onWayHand", { sum: f.money(owed) }) : t("c.onWaySub", { sum })}</Say>
        : <Say tone="info" icon="clock" title={t("c.passed")}>{t(owed > 0 ? "c.passedSub" : "c.passedDone", { when: until === null ? "" : f.when(until), sum })}</Say>}
      {stand === "voucher" ? <p>{t("c.voucherMail")}</p> : facts}
      {stand === "passed" ? <><p>{t("c.welcome")}</p>{see}</> : null}
      <p className="gp-strong2">{t("c.wrong")}</p>
      <CallUs port={port} wide />
    </Page>
  );
}

function Chosen({ port, own }: { port: PublicPort; own: Own }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const { b } = own;
  const { row } = b;
  const [open, setOpen] = useState<string | null>(null);
  const [shut, setShut] = useState(false);
  const [taken, setTaken] = useState<Departure | null>(null);
  // The day they had: the booking itself soon says the new one.
  const [was] = useState({ starts: own.starts });
  const stand = standOf(b, b.refunds);
  const seats = seatsOf(b);
  const seeOwn = <Btn wide onClick={() => goOwn("booking")}>{t("c.see")}</Btn>;

  if (taken !== null)
    return (
      <Page className="gp-slim">
        <Say tone="pos" icon="circle-check" title={t("c.moved", { when: f.when(taken.starts) })}>{t("c.movedSub")}</Say>
        <h1 className="gp-mid"><bdi>{own.title}</bdi></h1>
        <Line from={taken.starts} to={taken.ends} where={own.point?.name} />
        <Facts rows={[[t("c.before"), <s key="b" className="d">{f.when(was.starts)}</s>], [t("c.now"), <b key="n" className="d">{f.when(taken.starts)}</b>]]} />
        <IntoCalendar port={port} own={{ ...own, starts: taken.starts, ends: taken.ends }} />
        {seeOwn}
      </Page>
    );
  if (stand === "voucher" || stand === "money" || stand === "passed") return <Said port={port} own={own} stand={stand} />;
  if (stand === "reseller")
    return <Page head={<Head own={own} />}><Say tone="info" icon="landmark">{t("c.reseller")}</Say><CallUs port={port} wide /></Page>;
  if (stand === "soon") return <Page head={<Head own={own} />}><Say tone="info" icon="hourglass" title={t("c.soon")}>{t(givesVouchers(port) ? "c.soonSub" : "c.soonSubPlain")}</Say><CallUs port={port} wide /></Page>;
  if (stand === "not") return <Page className="gp-slim"><h1 className="gp-mid">{t("c.not")}</h1><p>{t("c.notSub")}</p>{seeOwn}</Page>;

  const act = (work: () => Promise<unknown>) => void saving.run(async () => {
    try {
      await work();
    } finally {
      own.reload();
    }
  });
  const failed = <Failed saving={saving} onRetry={undefined}>{isRefusal(saving.error) && saving.error.status !== 429 ? t("c.quicker") : undefined}</Failed>;
  if (stand === "half-day")
    return (
      <Page className="gp-slim">
        <h1 className="gp-mid"><bdi>{own.title}</bdi></h1>
        <Say tone="info" icon="info" title={t("c.half")}>{t("c.halfDay", { day: f.when(own.starts) })}</Say>
        <Line from={own.starts} to={own.ends} where={own.point?.name} />
        {failed}
        <Btn kind="main" size="big" wide busy={saving.busy} onClick={() => act(async () => { await finishMove(port, b); setTaken({ ...EMPTY_DAY, id: String(row["departure_id"]), starts: own.starts, ends: own.ends }); })}>{t("c.take")}</Btn>
        {own.tour === null ? null : <OtherDays port={port} own={own} onTaken={setTaken} />}
      </Page>
    );
  if (stand === "half-open")
    return (
      <Page head={<Head own={own} />} className="c-choose">
        <Say tone="info" icon="info" title={t("c.half")}>{t("c.halfOpen")}</Say>
        {own.tour === null ? null : <OtherDays port={port} own={own} onTaken={setTaken} />}
        {failed}
        <Btn wide busy={saving.busy} onClick={() => act(() => finishMove(port, b))}>{t(givesVouchers(port) ? "c.threeWays" : "c.twoWays")}</Btn>
        <p className="sm">{t(givesVouchers(port) ? "c.threeWaysSub" : "c.twoWaysSub")}</p>
      </Page>
    );

  const back = backOf(b);
  const paid = Math.max(0, paidOf(b));
  const until = at(b, "choose_until");
  const sum = f.money(paid);
  const whole = (n: number) => tidy(n) >= tidy(paid);
  const how = whole(back.voucher) && paid > 0 ? t("c.money.allVoucher") : back.voucher > 0 ? t("c.money.voucher", { voucher: f.money(back.voucher), rest: f.money(back.online + back.hand) }) : whole(back.online) ? t("c.money.online") : back.online > 0 ? t("c.money.mixed", { card: f.money(back.online), rest: f.money(back.hand) }) : t("c.money.hand");
  const stillOpen = num(b.row["due"]) ?? 0;
  const vouchers = !shut && givesVouchers(port) && paid > 0;
  const wantVoucher = () => act(async () => {
    try {
      await port.change(b.doors.voucher, b.id, { state: "voucher_wanted" });
    } catch (error) {
      // Whatever makes vouchers was switched off since the page was opened: the other ways stay.
      if (isShut(error)) return setShut(true);
      throw error;
    }
  });
  const ways: Way[] = [
    ...(own.tour === null ? [] : [{ id: "day", icon: "calendar-days" as const, title: t("c.day"), sub: stillOpen > 0 ? t("c.dayOpen", { sum: f.money(stillOpen) }) : t("c.daySub", { n: seats }), more: <OtherDays port={port} own={own} onTaken={setTaken} /> }]),
    ...(vouchers ? [{ id: "voucher", icon: "gift" as const, title: t("c.voucher", { sum }), sub: t("c.voucherSub"), more: <div className="c-stack"><p>{t("c.voucherSure")}</p>{failed}<Btn kind="main" size="big" wide busy={saving.busy} onClick={wantVoucher}>{t("c.voucherDo")}</Btn></div> }] : []),
    { id: "money", icon: "undo-2" as const, title: t("c.money", { sum }), sub: how, more: <div className="c-stack"><p>{t("c.moneySure")}</p>{failed}<Btn kind="main" size="big" wide busy={saving.busy} onClick={() => act(() => port.change(b.doors.booking, b.id, { state: "money_back" }))}>{t("c.moneyDo")}</Btn></div> },
  ];
  return (
    <Page head={<Head own={own} />} className={classes("c-choose", `n${String(ways.length)}`)}>
      <h2 className="gp-mid">{t("c.what")}</h2>
      {shut ? <Say tone="warn" icon="info" title={t("c.noVoucher")}>{t("c.noVoucherSub")}</Say> : null}
      <Ways ways={ways} open={open} onOpen={(id) => { saving.clear(); setOpen(id); }} />
      {until === null ? null : <p><b>{rich("c.noAnswer", { when: <span className="d">{f.when(new Date(until).toISOString())}</span> })}</b></p>}
    </Page>
  );
}
const EMPTY_DAY: Departure = { id: "", tour: "", starts: "", ends: "", language: "", point: null, minimum: null, decideAt: null, closesAt: null, state: "free", left: null };
