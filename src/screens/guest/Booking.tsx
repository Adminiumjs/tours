/**
 * One booking, for whoever its link or their mail lets in: what it is and what can be done with it, each act with its price
 * or its last moment in the row. How it stands decides what the page is about: to be paid, on its way, booked, over.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";

import type { GuestProps } from "../../app/guestScreens.ts";
import { Sheet } from "../../components/Sheet.tsx";
import { Failed, useSaving } from "../../components/saving.tsx";
import { Past, StateChip, type Event } from "../../components/tour.tsx";
import { Btn, Chip, Icon, IconBtn, Say, SelectField, TextField } from "../../components/ui.tsx";
import { addressOf } from "../../data/address.ts";
import { countries } from "../../i18n/countries.ts";
import { at, calledOff, changedFrom, changeSelf, cutsIn, freeUntil, giveBack, givesVouchers, moveUntil, standingOf, stateOf, stepNow, wantsNames, type Standing } from "../../data/public/booking.ts";
import { framed, frameLink, outside } from "../../data/public/frame.ts";
import type { PublicPort } from "../../data/public/port.ts";
import { labelIn, readDeparture } from "../../data/public/tours.ts";
import { idOf, num, str, yes } from "../../data/rows.ts";
import { marksFor } from "../../i18n/format.ts";
import { Run, useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { goCustomer } from "../../state/customer.ts";
import { useStore } from "../../state/store.ts";
import { useAsync } from "../../state/useAsync.ts";
import { checkout, linkProps, toPay } from "./checkout.ts";
import { shownState } from "./Mine.tsx";
import { IntoCalendar, leastOf, type Own, OwnBooking, OwnSky, paidOf, PartHere, partPaid, seatsOf, Ticket, Transfer, useOnline } from "./ownBooking.tsx";
import { Act, Ask, CallUs, LinkBtn, Page, Picture, Sect, To, useNow } from "./parts.tsx";
import { GoodToKnow, Held, Money, PayButton } from "./pay.tsx";
import { anew, forget, goOwn, justMade, made, pick, picked, trip } from "./trip.ts";

export default function BookingPage({ port }: GuestProps) {
  const { t } = useI18n();
  return <OwnBooking port={port} title={t("guest.booking")} back={false} every={20_000}>{(own) => <Shown key={own.b.id} port={port} own={own} />}</OwnBooking>;
}
function Shown({ port, own }: { port: PublicPort; own: Own }) {
  const state = stateOf(own.b);
  // An offer has its own page: it is read before it is paid.
  useEffect(() => {
    if (state === "offered") goOwn("offer");
  }, [state]);
  if (["held", "lapsed", "let_go"].includes(state)) return <Paying port={port} own={own} />;
  if (state === "awaiting_transfer") return <Owed port={port} own={own} />;
  if (state === "offered") return null;
  if (["booked", "moving", "resold"].includes(state)) return calledOff(own.b.row) ? <Off port={port} own={own} /> : <Stands port={port} own={own} />;
  return <Ended port={port} own={own} />;
}
const backToList = () => (picked() === null ? undefined : { go: () => { pick(null); goCustomer("mine"); } });
function useBackToList(): { label: string; go: () => void } | undefined {
  const { t } = useI18n();
  const back = backToList();
  return back === undefined ? undefined : { label: t("g.back.mine"), ...back };
}

// ── held: to be paid, or on its way ──
const ASK_EVERY = 4_000;
/** Asks how the payment stands while somebody looks, and at once when they come back to this page. */
function useStanding(port: PublicPort, own: Own): { standing: Standing | null; again: () => void } {
  const [standing, set] = useState<Standing | null>(null);
  const now = useRef(own);
  now.current = own;
  const [n, setN] = useState(0);
  useEffect(() => {
    let live = true;
    const look = () => {
      if (document.visibilityState === "hidden") return;
      standingOf(port, now.current.b).then((s) => {
        if (!live) return;
        set(s);
        // Paid, or let go: the row says which, so it is read again.
        if (s === "confirming" || s === "gone" || (s === "over" && stateOf(now.current.b) === "held")) now.current.reload();
      }, () => undefined);
    };
    look();
    const id = setInterval(look, ASK_EVERY);
    document.addEventListener("visibilitychange", look);
    window.addEventListener("focus", look);
    return () => {
      live = false;
      clearInterval(id);
      document.removeEventListener("visibilitychange", look);
      window.removeEventListener("focus", look);
    };
  }, [port, n]);
  return { standing, again: () => setN((x) => x + 1) };
}
function Paying({ port, own }: { port: PublicPort; own: Own }) {
  const { t, rich, locale } = useI18n();
  const f = useFormat();
  const now = useNow(port, 1_000);
  const { standing, again } = useStanding(port, own);
  const { away, link, out } = useStore(checkout, (s) => s);
  const saving = useSaving();
  const { row, id, lines } = own.b;
  const until = at(own.b, "held_until");
  const due = num(row["due"]) ?? 0;
  const seats = seatsOf(own.b);
  const pay = () => void saving.run(() => toPay(port, { id, doors: own.b.doors }, due));
  /** Another party, or another name: these places are free again before others are asked for. */
  const other = () => void saving.run(async () => {
    await giveBack(port, own.b);
    const to = trip.get().departure;
    anew({ step: "party" });
    made(null);
    goCustomer(to === null ? "tours" : "book", to);
  });
  const url = link !== null && link.id === id ? link.url : null;
  if (partPaid(own.b)) return <PartPaid port={port} own={own} />;
  const gone = stateOf(own.b) !== "held" || standing === "over" || standing === "gone";
  // A payment that is on its way is waited for, even past the fifteen minutes: Adminium frees no place under it.
  if (!gone && standing === "confirming")
    return (
      <Page head={<OwnSky own={own} title={t("g.wait.pay")} bare chip={<Chip tone="info" icon="loader-circle">{t("g.wait.notYet")}</Chip>} />}>
        <p className="gp-strong">{t("g.wait.bank")}</p>
        <p>{t("g.wait.bankSub", { n: seats })}</p>
        <Btn wide icon="refresh-cw" onClick={() => { again(); own.reload(); }}>{t("g.wait.again")}</Btn>
      </Page>
    );
  if (gone || (until !== null && now >= until && standing !== "checking")) return <Over port={port} own={own} />;
  const off = calledOff(row);
  return (
    <Page
      top={off || until === null ? undefined : <Held n={seats} until={new Date(until).toISOString()} />}
      head={<OwnSky own={own} bare off={off} />}
      side={lines.length === 0 ? undefined : <Money lines={lines.map((l) => ({ label: `${String(num(l["qty"]) ?? 0)} × ${marksFor(locale).own(labelIn(l, locale))}`, amount: num(l["amount"]) ?? 0 }))} discount={num(row["discount"]) ?? 0} total={num(row["total"]) ?? 0} of={row} />}
      className="gp-who"
    >
      {off ? (
        <Say tone="danger" icon="ban" title={t("g.off.now")} act={<Btn kind="main" onClick={() => goCustomer("tours")}>{t("g.other.days")}</Btn>}>{t(givesVouchers(port) ? "g.off.nowSub" : "g.off.nowSubPlain")}</Say>
      ) : (
        <>
          {away ? <Say tone="warn" icon="triangle-alert" title={t("g.away")} act={<Btn icon="refresh-cw" busy={saving.busy} onClick={pay}>{t("common.tryAgain")}</Btn>}>{until === null ? null : rich("g.away.hold", { t: <bdi dir="ltr" className="t">{f.time(new Date(until).toISOString())}</bdi> })}</Say> : null}
          {!away && url === null && standing !== null ? <Say tone="info" icon="info" title={t(out || standing === "checking" ? "g.unpaid.back" : "g.unpaid")}>{t("g.unpaid.sub")}</Say> : null}
          <p>{rich("g.held.for", { name: <b><bdi>{str(row["buyer_name"])}</bdi></b> })}</p>
          <GoodToKnow port={port} cuts={cutsIn(own.b)} now={now} {...leastOf(row)} onSite={own.tour?.onSite ?? ""} served={own.tour?.served ?? ""} />
          <Failed saving={saving} onRetry={pay} />
          {url === null ? (
            <PayButton port={port} sum={due} busy={saving.busy} onPay={pay} />
          ) : (
            <div className="col gp-pay">
              <a className="btn p big w" {...linkProps(url)}><Icon name="external-link" size={22} /><span>{t("g.pay.go", { m: f.money(due) })}</span></a>
              <p className="sm">{t("g.pay.newTab")}</p>
            </div>
          )}
          <Btn kind="quiet" disabled={saving.busy} onClick={other}>{t("g.held.anew")}</Btn>
        </>
      )}
    </Page>
  );
}
/** The fifteen minutes are over: whether the places are still there is looked up, and held again with what was typed. */
function Over({ port, own }: { port: PublicPort; own: Own }) {
  const { t } = useI18n();
  const mine = trip.get().held === own.b.id ? trip.get() : null;
  const dep = useRef(idOf(own.b.row["departure_id"]) ?? mine?.departure ?? null).current;
  const seats = useRef(seatsOf(own.b)).current;
  const read = useAsync(async () => (dep === null || own.tour === null ? null : readDeparture(port, dep, [own.tour.id], { tour: own.tour.id })), [port, dep]);
  const d = read.status === "ready" ? read.value : null;
  const free = d !== null && d.state === "free" && (d.left === null || d.left >= seats);
  const days = () => { forget(); made(null); goCustomer(own.tour === null ? "tours" : "tour", own.tour?.slug ?? null); };
  const again = () => { made(null); anew({ step: "who" }); goCustomer("book", dep); };
  const off = calledOff(own.b.row);
  const more = <Btn onClick={days}>{t("g.other.days")}</Btn>;
  return (
    <Page className="gp-slim">
      <h1 className="gp-mid"><bdi>{own.title === "" ? t("guest.booking") : own.title}</bdi></h1>
      {off ? <Say tone="danger" icon="ban" title={t("g.off.now")} act={more}>{t(givesVouchers(port) ? "g.off.nowSub" : "g.off.nowSubPlain")}</Say>
        : read.status === "loading" ? <Say tone="warn" icon="clock" title={t("g.over")} />
        : free && mine !== null ? <Say tone="danger" icon="clock" title={t("g.over")} act={<Btn kind="main" icon="refresh-cw" onClick={again}>{t("g.over.again")}</Btn>}>{t("g.over.free", { n: seats })}</Say>
        : free ? <Say tone="danger" icon="clock" title={t("g.over")} act={more}>{t("g.over.nothing")}</Say>
        : <Say tone="danger" icon="clock" title={t("g.over.full")} act={more}>{t("g.over.nothing")}</Say>}
      <p>{t("g.over.late")}</p>
      <CallUs port={port} />
    </Page>
  );
}
/** Some of the money is here: the places stay, and the office gets in touch about the rest. */
function PartPaid({ port, own }: { port: PublicPort; own: Own }) {
  return (
    <Page back={useBackToList()} head={<OwnSky own={own} />}>
      <PartHere own={own} />
      <CallUs port={port} wide />
    </Page>
  );
}
function Owed({ port, own }: { port: PublicPort; own: Own }) {
  const { t } = useI18n();
  const back = useBackToList();
  if (partPaid(own.b)) return <Page back={back} head={<OwnSky own={own} />}><PartHere own={own} /><Transfer port={port} own={own} /><CallUs port={port} wide /></Page>;
  return (
    <Page back={back} head={<OwnSky own={own} title={t("g.owed")} bare chip={<StateChip of="bookings" state="awaiting_transfer" />} />}>
      <p>{t("g.owed.sub")}</p>
      <Transfer port={port} own={own} />
    </Page>
  );
}
function Off({ port, own }: { port: PublicPort; own: Own }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  return (
    <Page back={useBackToList()} head={<OwnSky own={own} title={t("g.off.title")} bare off chip={<StateChip of="departures" state="called_off" />} />}>
      <WhyOff own={own} />
      <p className="gp-strong">{rich(givesVouchers(port) ? "g.off.choose" : "g.off.choosePlain", { m: <b className="d">{f.money(paidOf(own.b))}</b> })}</p>
      <Btn kind="main" size="big" wide onClick={() => goOwn("choose")}>{t("g.off.do")}</Btn>
    </Page>
  );
}

// ── booked ──
function Stands({ port, own }: { port: PublicPort; own: Own }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const now = useNow(port);
  const fresh = justMade();
  const [first, setFirst] = useState(framed() || fresh?.id === own.b.id);
  const [scan, setScan] = useState(false);
  const [open, setOpen] = useState<"name" | "invoice" | null>(null);
  const [kept, setKept] = useState(false);
  const { row } = own.b;
  const code = str(row["code"]);
  // It is booked: the party that was put together is done with.
  useEffect(() => {
    // In a frame it stands on the page it was made on, for as long as nobody goes on.
    if (framed()) frameLink()?.done();
    else if (trip.get().held === own.b.id) forget();
    checkout.set({ away: false, link: null, out: false });
  }, [own.b.id]);
  const back = useBackToList();
  if (scan && code !== null) return <Scan own={own} code={code} onClose={() => setScan(false)} />;
  const over = Date.parse(own.ends) < now;
  const invoice = open === "invoice" ? <Invoice port={port} own={own} onClose={() => setOpen(null)} /> : null;
  if (first) return <><Fresh port={port} own={own} mail={str(row["mail_shown"]) ?? fresh?.mail ?? ""} code={code} onSee={() => { made(null); setFirst(false); window.scrollTo?.(0, 0); }} onInvoice={() => setOpen("invoice")} />{invoice}</>;
  if (changedFrom(own.b, now) !== null && !kept && stateOf(own.b) === "booked") return <Changed port={port} own={own} onKeep={() => setKept(true)} />;
  const booked = shownState(row, now);
  return (
    <Page back={back} head={<OwnSky own={own} chip={<StateChip of={booked.of} state={booked.state} />} />} side={<History own={own} />}>
      <Away />
      {(num(row["give_back"]) ?? 0) > 0 ? <Say tone="info" icon="undo-2" title={rich("g.end.comes", { m: <span className="d">{f.money(num(row["give_back"]) ?? 0)}</span> })}>{t("g.end.comesSub")}</Say> : null}
      {over ? <p>{t("g.after.over")}</p> : null}
      {stateOf(own.b) === "moving" ? <Say tone="info" icon="calendar-clock" title={t("g.move.unfinished")} act={<Btn onClick={() => goOwn("move")}>{t("g.move.goOn")}</Btn>} /> : null}
      {over || code === null ? null : (
        <button type="button" className="bare gp-showcode" onClick={() => setScan(true)}>
          <Ticket code={code} size={56} label={t("g.code.label")} />
          <span className="grow"><b>{t("g.code.show")}</b><br /><bdi dir="ltr" className="t">{str(row["ref"])}</bdi></span>
          <Icon name="chevron-right" size={20} />
        </button>
      )}
      {over ? null : <Acts port={port} own={own} now={now} onName={() => setOpen("name")} />}
      {over || own.tour === null ? null : <p><Run>{t("g.more")}<To view="tour" rest={own.tour.slug}>{t("g.more.second")}</To></Run></p>}
      {over ? null : <Meet own={own} port={port} />}
      {wantsNames(row) && !over ? <Names port={port} own={own} /> : null}
      {stateOf(own.b) === "booked" ? <InvoiceRow onOpen={() => setOpen("invoice")} /> : null}
      {open === "name" ? <Rename port={port} own={own} onClose={() => setOpen(null)} /> : null}
      {invoice}
    </Page>
  );
}
function Away(): ReactNode {
  const { t } = useI18n();
  return useOnline() ? null : <Say tone="info" icon="wifi-off" title={t("state.offline")}>{t("g.code.kept")}</Say>;
}
const InvoiceRow = ({ onOpen }: { onOpen: () => void }) => {
  const { t } = useI18n();
  return <button type="button" className="bare gp-invoice" onClick={onOpen}><Icon name="receipt-text" size={21} /><span className="grow">{t("g.invoice")}</span><Icon name="chevron-right" size={20} /></button>;
};
/** Where to be and what to bring. */
function Meet({ own, port }: { own: Own; port: PublicPort }) {
  const { t } = useI18n();
  return (
    <section className="gp-meetbox">
      {own.point?.photo == null ? null : <Picture src={own.point.photo} />}
      <div className="col">
        {own.point === null || own.point.how === "" ? null : <p><bdi>{own.point.how}</bdi></p>}
        {own.tour === null || own.tour.bring === "" ? null : <p><Run><b>{t("g.bring")}</b><bdi>{own.tour.bring}</bdi></Run></p>}
      </div>
      <div className="gp-two">
        {own.point?.map == null ? null : <LinkBtn href={own.point.map} icon="map-pin" wide out>{t("g.way")}</LinkBtn>}
        <IntoCalendar own={own} port={port} />
      </div>
    </section>
  );
}
function Fresh({ port, own, mail, code, onSee, onInvoice }: { port: PublicPort; own: Own; mail: string; code: string | null; onSee: () => void; onInvoice: () => void }) {
  const { t, rich } = useI18n();
  const ref = str(own.b.row["ref"]) ?? "";
  return (
    <Page
      head={<OwnSky own={own} title={t("g.done")} bare chip={<StateChip of="bookings" state="booked" />} />}
      side={
        <>
          {mail === "" ? null : <p className="gp-mail"><Icon name="mail-check" size={22} /><span className="grow">{rich("g.done.mail", { a: <bdi dir="ltr" className="d">{mail}</bdi> })}</span></p>}
          <InvoiceRow onOpen={onInvoice} />
          {framed() ? <><p><a className="gp-link" {...outside("mine")}>{t("g.done.see")}</a></p><Btn wide onClick={() => { forget(); made(null); goCustomer("tours"); }}>{t("g.back.seeAll")}</Btn></> : <p><button type="button" className="bare gp-link" onClick={onSee}>{t("g.done.see")}</button></p>}
        </>
      }
    >
      <Away />
      {code === null ? null : <div className="gp-ticket"><Ticket code={code} size={224} label={t("g.code.label")} /><bdi dir="ltr" className="t">{ref}</bdi><span>{t("g.code.guide")}</span></div>}
      {wantsNames(own.b.row) ? <Names port={port} own={own} /> : null}
      <Meet own={own} port={port} />
    </Page>
  );
}
/** What the company wrote when it called the tour off, before anything is asked of anybody. */
function WhyOff({ own }: { own: Own }) {
  const words = str(own.b.row["off_text"]);
  return words === null ? null : <p style={{ whiteSpace: "pre-line" }}><bdi>{words}</bdi></p>;
}
/** For the pier: the code as large as the screen, and nothing else. */
function Scan({ own, code, onClose }: { own: Own; code: string; onClose: () => void }) {
  const { t, comma } = useI18n();
  const f = useFormat();
  return (
    <Page className="gp-slim gp-scan">
      <div className="row"><h1 className="grow"><bdi>{own.title}</bdi></h1><IconBtn icon="x" quiet label={t("common.close")} onClick={onClose} /></div>
      <p><b className="d">{f.when(own.starts)}{comma}{t("g.people", { n: seatsOf(own.b) })}</b></p>
      <Away />
      <div className="gp-ticket big"><Ticket code={code} size={326} label={t("g.code.label")} /><bdi dir="ltr" className="t">{str(own.b.row["ref"])}</bdi><span>{t("g.code.guide")}</span></div>
      <p>{t("g.code.bright")}</p>
    </Page>
  );
}
function Acts({ port, own, now, onName }: { port: PublicPort; own: Own; now: number; onName: () => void }) {
  const { t, rich, comma } = useI18n();
  const f = useFormat();
  const day = (at: number) => <span className="d">{f.when(new Date(at).toISOString())}</span>;
  if (stateOf(own.b) === "resold") return <Ask port={port} tone="info" title={t("g.resold")}>{t("g.resold.sub")}</Ask>;
  const until = moveUntil(own.b);
  const free = freeUntil(own.b);
  const late = until === null || now >= until;
  const step = stepNow(own.b, now, f.digits);
  return (
    <ul className="rule rows gp-acts">
      <Act icon="calendar-days" title={t("g.act.move")} dead={late} onGo={() => goOwn("move")}>{late ? (until === null ? t("g.act.moveNever") : rich("g.act.moveLate", { a: day(until) })) : until > (free ?? 0) ? rich("g.act.moveLonger", { a: day(until) }) : rich("g.act.moveFree", { a: day(until) })}</Act>
      <Act icon="undo-2" title={t("guest.cancel")} dead={step === null} onGo={() => goOwn("cancel")}>{step === null ? t("g.act.cancelLate") : step.kept === 0 ? t("g.act.cancelAll", { m: f.money(step.back) }) : t("g.act.cancelPart", { a: f.money(step.back), b: f.money(step.kept) })}</Act>
      <Act icon="pencil" title={t("g.act.name")} onGo={onName}><bdi>{str(own.b.row["buyer_name"])}</bdi>{str(own.b.row["phone_shown"]) === null ? null : <>{comma}<bdi dir="ltr" className="d">{str(own.b.row["phone_shown"])}</bdi></>}</Act>
    </ul>
  );
}
function History({ own }: { own: Own }) {
  const { t } = useI18n();
  const f = useFormat();
  const { b } = own;
  const events: Event[] = [
    ...b.payments.filter((p) => !yes(p["voided"]) && str(p["paid_at"]) !== null).map((p) => ({ what: t("g.past.paid", { m: f.money(num(p["amount"]) ?? 0) }), at: String(p["paid_at"]), who: p["method"] === "online" ? t("g.past.you") : null })),
    ...b.refunds.filter((r) => str(r["created_at"]) !== null).map((r) => ({ what: t(r["refund_state"] === "not-sent" ? "g.past.refundLater" : "g.past.refund", { m: f.money(num(r["amount"]) ?? 0) }), at: String(r["created_at"]), who: t("g.past.us") })),
    ...(str(b.row["cancelled_at"]) === null ? [] : [{ what: t("bookings.cancelled"), at: String(b.row["cancelled_at"]), who: t(stateOf(b) === "cancelled_by_us" ? "g.past.us" : "g.past.you") }]),
  ].sort((x, y) => y.at.localeCompare(x.at));
  return events.length === 0 ? null : <Sect title={t("g.past")}><Past events={events} /></Sect>;
}
/** The office moved the tour in a way that counts: it is free to leave again until it starts, and a guest who says nothing stays. */
function Changed({ port, own, onKeep }: { port: PublicPort; own: Own; onKeep: () => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const now = useNow(port);
  const step = stepNow(own.b, now, f.digits);
  const until = at(own.b, "free_again_until")!;
  const was = changedFrom(own.b, now);
  const places = useAsync(() => (was === null || was.point === null ? Promise.resolve(null) : port.row("places", was.point)), [port, was?.point]);
  const before = places.status === "ready" ? str(places.value?.["name"]) : null;
  const sameDay = was === null || was.starts === null || f.day(was.starts) === f.day(own.starts);
  const spot = (starts: string, where: string | null) => {
    const time = <b className="d">{sameDay ? f.time(starts) : f.when(starts)}</b>;
    return where === null ? time : rich("g.changed.at", { t: time, p: <b><bdi>{where}</bdi></b> });
  };
  const moved = was !== null && (was.starts !== null || before !== null);
  return (
    <Page back={useBackToList()} head={<OwnSky own={own} title={t("g.changed")} />}>
      {moved ? (
        <dl className="gp-facts rule">
          <div><dt>{t("g.changed.before")}</dt><dd>{spot(was.starts ?? own.starts, before ?? (was.point === null ? (own.point?.name ?? null) : null))}</dd></div>
          <div><dt>{t("g.changed.now")}</dt><dd>{spot(own.starts, own.point?.name ?? null)}</dd></div>
        </dl>
      ) : null}
      {was === null || was.words === "" ? null : <p><bdi>{was.words}</bdi></p>}
      <h2>{t("g.changed.ask")}</h2>
      <div className="col gp-gap">
        <Btn wide icon="check" onClick={onKeep}>{t("g.changed.yes")}</Btn>
        <Btn wide icon="calendar-days" onClick={() => goOwn("move")}>{t("g.act.move")}</Btn>
        {step === null ? null : <Btn wide icon="undo-2" onClick={() => goOwn("cancel")}>{t("g.changed.cancel", { m: f.money(step.back) })}</Btn>}
      </div>
      <p><Run>{rich(until === at(own.b, "starts_at") ? "g.changed.until" : "g.changed.untilOnly", { a: <b className="d">{f.when(new Date(until).toISOString())}</b> })}{t("g.changed.silent")}</Run></p>
    </Page>
  );
}
function Rename({ port, own, onClose }: { port: PublicPort; own: Own; onClose: () => void }) {
  const { t, rich } = useI18n();
  const saving = useSaving();
  const [name, setName] = useState(str(own.b.row["buyer_name"]) ?? "");
  const [phone, setPhone] = useState("");
  const shown = str(own.b.row["phone_shown"]);
  const [bad, setBad] = useState<string | undefined>();
  const go = () => {
    if (name.trim() === "") return setBad(t("g.who.nameMissing"));
    if (/\d/.test(name)) return setBad(t("g.who.noDigits"));
    void saving.run(async () => {
      await changeSelf(port, own.b, { name, phone });
      own.reload();
      onClose();
    });
  };
  return (
    <Sheet title={t("g.act.name")} onClose={onClose} foot={<Btn kind="main" busy={saving.busy} onClick={go}>{t("common.save")}</Btn>}>
      <TextField label={t("g.who.name")} hint={t("g.act.nameSub")} autoComplete="name" value={name} onChange={(e) => { setName(e.target.value); setBad(undefined); }} error={bad} />
      <TextField label={t(shown === null ? "g.who.phone" : "g.act.newPhone")} hint={shown === null ? t("g.who.phoneSub") : rich("g.act.phoneNow", { p: <bdi dir="ltr" className="d">{shown}</bdi> })} type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
      <Failed saving={saving} onRetry={go} />
    </Sheet>
  );
}
/** To whom the invoice goes. The office writes it: this only says for whom. */
function Invoice({ port, own, onClose }: { port: PublicPort; own: Own; onClose: () => void }) {
  const { t, locale } = useI18n();
  const saving = useSaving();
  const { row } = own.b;
  const [v, set] = useState({ company: str(row["company"]) ?? "", ...addressOf(row), country: str(row["country"])?.toUpperCase() ?? "", tax_id: str(row["tax_id"]) ?? "", their_ref: str(row["their_ref"]) ?? "" });
  const [done, setDone] = useState(false);
  const LABELS = { company: "g.invoice.company", street: "g.invoice.street", postcode: "g.invoice.postcode", town: "g.invoice.town", tax_id: "g.invoice.tax", their_ref: "g.invoice.ref" } as const;
  const field = (c: keyof typeof LABELS, complete: string, max: number, hint?: string) => <TextField label={t(LABELS[c])} hint={hint} autoComplete={complete} maxLength={max} value={v[c]} onChange={(e) => set({ ...v, [c]: e.target.value })} />;
  const go = () => void saving.run(async () => {
    await port.change(own.b.doors.booking, own.b.id, { ...Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x.trim() === "" ? null : x.trim()])), address: null });
    own.reload();
    setDone(true);
  });
  if (done) return <Sheet title={t("g.invoice.done")} onClose={onClose} foot={<Btn kind="main" onClick={onClose}>{t("common.close")}</Btn>}><p>{t("g.invoice.doneSub")}</p></Sheet>;
  return (
    <Sheet title={t("g.invoice.title")} onClose={onClose} foot={<Btn kind="main" busy={saving.busy} disabled={v.company.trim() === "" && v.street.trim() === ""} onClick={go}>{t("g.invoice.save")}</Btn>}>
      {field("company", "organization", 160, t("g.invoice.companySub"))}
      {field("street", "street-address", 160)}
      <div className="gp-two">{field("postcode", "postal-code", 20)}{field("town", "address-level2", 120)}</div>
      <SelectField label={t("g.invoice.country")} autoComplete="country" value={v.country} options={countries(locale, v.country, t("g.invoice.pick"))} onChange={(e) => set({ ...v, country: e.target.value })} />
      {field("tax_id", "off", 40)}
      {field("their_ref", "off", 100, t("g.invoice.refSub"))}
      <Failed saving={saving} onRetry={go} />
    </Sheet>
  );
}
/** A tour that needs to know who is on board: a line for each person, saved when somebody leaves it. */
export function Names({ port, own }: { port: PublicPort; own: Own }) {
  const { t } = useI18n();
  const saving = useSaving();
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [all, setAll] = useState(false);
  const rows = [...own.b.names].sort((a, b) => Number(a["id"]) - Number(b["id"]));
  if (rows.length === 0) return null;
  const shown = all ? rows : rows.slice(0, 2);
  const value = (id: string, now: unknown) => typed[id] ?? str(now) ?? "";
  const dirty = Object.entries(typed).filter(([id, v]) => v.trim() !== (str(rows.find((r) => String(r["id"]) === id)?.["name"]) ?? ""));
  const bad = (v: string) => /\d/.test(v);
  const go = () => {
    if (dirty.some(([, v]) => bad(v))) return;
    void saving.run(async () => {
      for (const [id, v] of dirty) await port.change(own.b.doors.names, id, { name: v.trim() === "" ? null : v.trim() });
      setTyped({});
      own.reload();
    });
  };
  return (
    <Sect title={t("g.party.who")}>
      <form className="col gp-names" noValidate onSubmit={(e) => { e.preventDefault(); go(); }}>
        {shown.map((r, i) => <TextField key={String(r["id"])} label={t(yes(r["child"]) ? "g.names.child" : "g.names.one", { n: i + 1 })} autoComplete="off" value={value(String(r["id"]), r["name"])} onChange={(e) => setTyped({ ...typed, [String(r["id"])]: e.target.value })} error={bad(value(String(r["id"]), r["name"])) ? t("g.who.noDigits") : undefined} />)}
        {rows.length > shown.length ? <Btn wide icon="plus" onClick={() => setAll(true)}>{t("g.names.more", { n: rows.length - shown.length })}</Btn> : null}
        <Failed saving={saving} onRetry={go} />
        {dirty.length > 0 ? <Btn kind="main" wide type="submit" busy={saving.busy}>{t("g.names.save")}</Btn> : null}
        <p className="sm">{t("g.names.why")}</p>
      </form>
    </Sect>
  );
}

// ── no booking any more ──
function Ended({ port, own }: { port: PublicPort; own: Own }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const { b } = own;
  const state = stateOf(b);
  const back = num(b.row["give_back"]) ?? 0;
  const sent = b.refunds.filter((r) => r["refund_state"] !== "not-sent").reduce((n, r) => n + (num(r["amount"]) ?? 0), 0);
  const stuck = b.refunds.some((r) => r["refund_state"] === "not-sent");
  const kept = num(b.row["kept_total"]) ?? 0;
  const when = str(b.row["cancelled_at"]);
  const off = calledOff(b.row);
  let main: ReactNode;
  if (state === "to_choose") main = <><p className="gp-strong">{rich(givesVouchers(port) ? "g.off.choose" : "g.off.choosePlain", { m: <b className="d">{f.money(paidOf(b))}</b> })}</p><Btn kind="main" size="big" wide onClick={() => goOwn("choose")}>{t("g.off.do")}</Btn></>;
  else if (state === "voucher_wanted" || state === "voucher") main = <Say tone="info" icon="tag" title={t(state === "voucher" ? "g.end.voucher" : "g.end.voucherSoon")}>{t("g.end.voucherSub")}</Say>;
  else
    main = (
      <>
        {when === null ? null : <p>{rich(state === "cancelled_by_us" ? "g.end.byUs" : "g.end.byYou", { a: <span className="d">{f.when(when)}</span> })}</p>}
        {str(b.row["cancelled_text"]) === null ? null : <p><bdi>{str(b.row["cancelled_text"])}</bdi></p>}
        {stuck ? <Say tone="warn" icon="landmark" title={t("g.end.stuck")}>{t("g.end.stuckSub")}</Say>
          : sent > 0 ? <Say tone="info" icon="undo-2" title={rich("g.end.onWay", { m: <span className="d">{f.money(sent)}</span> })}>{t("g.end.onWaySub")}</Say>
          : back > 0 ? <Say tone="info" icon="undo-2" title={rich("g.end.comes", { m: <span className="d">{f.money(back)}</span> })}>{t("g.end.comesSub")}</Say> : null}
        {kept > 0 ? <p>{t("g.cancel.kept", { m: f.money(kept) })}</p> : null}
      </>
    );
  return (
    <Page back={useBackToList()} head={off ? <OwnSky own={own} title={t("g.off.title")} bare off chip={<StateChip of="departures" state="called_off" />} /> : <OwnSky own={own} over chip={<StateChip of="bookings" state={state} />} />} side={<History own={own} />}>
      {off ? <WhyOff own={own} /> : null}
      {main}
      <To view="tours" className="btn w">{t("g.back.seeAll")}</To>
      <CallUs port={port} wide />
    </Page>
  );
}
