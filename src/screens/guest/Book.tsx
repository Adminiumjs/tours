/**
 * Booking a departure: who comes, then who books, on one address. Prices and room are asked of Adminium for the party as it
 * stands; the places are held at the press that goes on to pay, and from then on the booking's own page has it.
 */
import { useEffect, useRef, useState } from "react";

import type { GuestProps } from "../../app/guestScreens.ts";
import { Failed, useEvery, useKept, useSaving } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { PartyCount, Time } from "../../components/tour.tsx";
import { Btn, Icon, Say, TextField, Tick } from "../../components/ui.tsx";
import { BY_LINK, cutsOf, exact, faultOf, faultsOf, hold, peopleOf, placesOf, priceOf, type Order, type PartyFault, type WhoFault } from "../../data/public/booking.ts";
import { framed } from "../../data/public/frame.ts";
import { isOtherPrice, isRefusal, isSoldOut, type PublicPort } from "../../data/public/port.ts";
import { labelIn, readDeparture, readShelf, type Departure, type Tour } from "../../data/public/tours.ts";
import { mailShown } from "../../data/hints.ts";
import { num, type Row } from "../../data/rows.ts";
import { marksFor } from "../../i18n/format.ts";
import { Run, useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { goCustomer } from "../../state/customer.ts";
import { useAsync } from "../../state/useAsync.ts";
import BookingPage from "./Booking.tsx";
import { toPay } from "./checkout.ts";
import { Ask, CallUs, companyName, Page, Sky, To, useNow } from "./parts.tsx";
import { Acknowledge, amount, GoodToKnow, Money, PayButton, vatFree } from "./pay.tsx";
import { TellMe } from "./Tour.tsx";
import { anew, begin, goOwn, made, pick, trip, useTrip } from "./trip.ts";
import { ackText } from "./words.ts";

export default function Book({ port, rest }: GuestProps) {
  const held = useTrip((s) => (s.held !== null && s.departure === rest ? s.held : null));
  // In a frame the booking that was made is paid and shown right here: its own page is never framed.
  return framed() && held !== null ? <BookingPage port={port} rest={null} /> : <Party port={port} rest={rest} />;
}
function Party({ port, rest }: GuestProps) {
  const { t, locale } = useI18n();
  const read = useKept(
    useAsync(async () => {
      const [shelf, online, legal] = await Promise.all([readShelf(port, locale), port.canPay(), port.legal().catch(() => null)]);
      const known = trip.get();
      const d = rest === null ? null : await readDeparture(port, rest, shelf.tours.map((x) => x.id), known.departure === rest && known.tour !== null ? { tour: known.tour } : undefined);
      return { d, tour: shelf.tours.find((x) => x.id === d?.tour) ?? null, was: shelf.tours.find((x) => x.id === known.tour) ?? null, places: shelf.places, online, terms: legal?.version ?? null };
    }, [port, locale, rest]),
  );
  useEvery(45_000, read.reload);
  // Come back to a party whose places are held already: that booking has its own page, with the clock and the way to pay.
  useEffect(() => {
    if (!framed() && trip.get().held !== null && trip.get().departure === rest) goOwn("booking");
  }, [rest]);
  const back = { label: t("g.back.day"), go: () => goCustomer(read.status === "ready" && read.value.tour !== null ? "tour" : "tours", read.status === "ready" ? (read.value.tour?.slug ?? null) : null) };
  if (read.status === "loading") return <Page back={back}><h1>{t("guest.book")}</h1><Loading /></Page>;
  if (read.status === "error") return <Page back={back}><h1>{t("guest.book")}</h1><NotRead error={read.error} onRetry={read.reload} /></Page>;
  const { d, tour, was, places, online, terms } = read.value;
  if (d === null || tour === null)
    return (
      <Page back={back}>
        <h1>{t("g.book.gone")}</h1>
        <div className="empty"><p>{t("g.book.goneSub")}</p>{was === null ? <To view="tours" className="btn p">{t("g.back.seeAll")}</To> : <To view="tour" rest={was.slug} className="btn p">{t("g.other.days")}</To>}</div>
      </Page>
    );
  return <Steps key={d.id} port={port} d={d} tour={tour} where={places.get(d.point ?? "")?.name ?? tour.point?.name ?? ""} online={online} terms={terms === null ? null : String(terms)} again={read.reload} />;
}

interface StepProps { port: PublicPort; d: Departure; tour: Tour; where: string; online: boolean; terms: string | null; again: () => void }
/** The price of a party, asked when somebody has stopped pressing for a moment; the last one stays until the next is there. */
function usePrice(port: PublicPort, order: Order, empty: boolean) {
  const asked = JSON.stringify([order.party, order.codes, order.departure.id, order.language]);
  const [slow, setSlow] = useState(asked);
  useEffect(() => {
    const id = setTimeout(() => setSlow(asked), 250);
    return () => clearTimeout(id);
  }, [asked]);
  const read = useAsync(async () => (empty ? null : { asked: slow, quote: await priceOf(port, order) }), [port, slow, empty]);
  const now = read.status === "ready" ? read.value : null;
  return { quote: now?.quote ?? null, fresh: !empty && now !== null && now.asked === asked, error: read.status === "error" ? read.error : null, reload: read.reload };
}
const linesOf = (rows: readonly Row[], locale: string) => rows.map((r) => ({ label: `${String(num(r["qty"]) ?? 0)} × ${marksFor(locale).own(labelIn(r, locale))}`, amount: amount(r["amount"]) }));

function Steps(props: StepProps) {
  const { port, d, tour, where, online, terms, again } = props;
  const { t, locale, rich } = useI18n();
  const f = useFormat();
  const now = useNow(port);
  const { step, party, who, codes, seen } = useTrip((s) => s);
  const main = useRef<HTMLDivElement>(null);
  const [pressed, setPressed] = useState(false);
  const [tell, setTell] = useState(false);
  // The booking was refused for want of places; what is said to be free may lag behind that for a moment.
  const [faster, setFaster] = useState(false);
  const [price, setPrice] = useState<{ was: number; now: number } | null>(null);
  const saving = useSaving();
  useEffect(() => {
    begin(d.id, d.tour);
    if (trip.get().seen === null) trip.set({ seen: { starts: d.starts, point: where } });
    // Whoever came back to a second step without a party begins with the first.
    if (trip.get().step === "who" && placesOf(tour.prices, trip.get().party) === 0) trip.set({ step: "party" });
  }, [d, tour, where]);
  const seats = placesOf(tour.prices, party);
  const order: Order = { departure: d, prices: tour.prices, party, codes, language: locale, names: false };
  const cost = usePrice(port, order, seats === 0);
  const closed = d.state === "closed" || (d.closesAt !== null && Date.parse(d.closesAt) <= now);
  const full = d.state === "full" || (cost.quote !== null && cost.fresh && !cost.quote.room);
  const fault = faultOf(tour.prices, party, { max: tour.maxParty, left: d.left });
  const changed = seen !== null && (seen.starts !== d.starts || seen.point !== where);
  // A code that is not taken goes out again, and the page says so; the price stands without it.
  const [codeBad, setCodeBad] = useState<string | null>(null);
  useEffect(() => {
    if (cost.error !== null && isRefusal(cost.error) && cost.error.status < 500 && cost.error.status !== 429 && codes.length > 0) {
      setCodeBad(codes.at(-1)!);
      trip.set({ codes: codes.slice(0, -1) });
    }
  }, [cost.error, codes]);
  const total = cost.quote === null ? null : amount(cost.quote.row["total"]);
  const rows = linesOf(cost.quote?.children["booking_lines"] ?? [], locale);
  const discount = amount(cost.quote?.row["discount"]);
  const note = vatFree(port) ? t("g.sum.noVat") : undefined;
  const sum = total === null || seats === 0 ? null : <div aria-busy={!cost.fresh || undefined} className="gp-sum"><Money lines={rows} discount={discount} total={total} of={tour} note={note} /></div>;
  const others = () => goCustomer("tour", tour.slug);
  const go = (to: "party" | "who") => {
    trip.set({ step: to });
    setPressed(false);
    window.scrollTo?.(0, 0);
    // The heading of the step, so a reader hears that the page is another one.
    setTimeout(() => main.current?.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true }), 0);
  };
  const back = step === "who" ? { label: t("g.back.party"), go: () => go("party") } : { label: t("g.back.day"), go: others };
  const head = <Sky title={tour.name} day={d.starts} from={d.starts} to={d.ends} where={where} />;
  const problems = pressed ? faultsOf(who, { acknowledged: ackText(port, locale) !== "" }) : [];

  if (!online || closed || (full && seats === 0))
    return (
      <Page head={head} back={{ label: t("g.back.day"), go: others }}>
        {closed ? (
          <Ask port={port} icon="clock" title={t("g.trip.closed", { t: f.time(d.starts) })}>{d.closesAt === null ? null : t("g.trip.closedSub", { t: f.time(d.closesAt) })}</Ask>
        ) : full ? (
          <Say tone="danger" icon="circle-x" title={t("g.book.full")} act={<><Btn kind="main" onClick={others}>{t("g.other.days")}</Btn><Btn icon="bell" onClick={() => setTell(true)}>{t("g.trip.tell")}</Btn></>}>{t("g.book.fullSub")}</Say>
        ) : (
          <Ask port={port} title={t("g.book.offline")}>{t("g.book.offlineSub")}</Ask>
        )}
        <Btn onClick={others}>{t("g.other.days")}</Btn>
        {tell ? <TellMe port={port} d={d} tour={tour} onClose={() => setTell(false)} /> : null}
      </Page>
    );

  if (step === "party") {
    const bad: PartyFault | null = seats === 0 && peopleOf(tour.prices, party) === 0 ? "empty" : fault;
    const stop = seats >= Math.min(tour.maxParty, d.left ?? Infinity);
    const count = (id: string, n: number) => {
      trip.set({ party: { ...party, [id]: Math.max(0, n) } });
      setPrice(null);
      setFaster(false);
    };
    const ready = bad === null && !full;
    return (
      <Page
        head={head} side={sum} back={back} className="gp-party"
        foot={
          <>
            <div className="grow">
              <b className="gp-total" aria-busy={(seats > 0 && !cost.fresh) || undefined}>{seats === 0 || total === null ? "–" : f.money(total)}</b>
              <br /><span className="sm">{t("g.party.places", { n: seats })}</span>
            </div>
            <Btn kind="main" disabled={!ready} onClick={() => go("who")}>{t("g.party.go")}</Btn>
          </>
        }
      >
        <div ref={main} className="gp-stack">
          {changed ? <Say tone="warn" icon="info" title={t("g.party.changed")} act={<Btn onClick={() => trip.set({ seen: { starts: d.starts, point: where } })}>{t("g.party.seen")}</Btn>}>{rich("g.party.changedSub", { a: <Time>{f.time(d.starts)}</Time>, p: <b>{where}</b>, b: <Time>{f.time(seen.starts)}</Time> })}</Say> : null}
          {full || faster || bad === "left" ? <Say tone="danger" icon="circle-x" title={bad === "left" ? t("g.party.gone", { n: d.left ?? 0 }) : full && !faster ? t("g.party.goneAll") : t("g.party.faster", { n: seats })} act={<Btn onClick={others}>{t("g.other.days")}</Btn>}>{t("g.party.goneSub")}</Say> : null}
          {bad === "alone" ? <Say tone="danger" icon="circle-x" title={t("g.party.alone")}>{t("g.party.aloneSub")}</Say> : null}
          <section>
            <h2 tabIndex={-1}>{t("g.party.who")}</h2>
            <div className="rule gp-counts">{tour.prices.map((p) => <PartyCount key={p.id} label={p.label} price={p.price} value={party[p.id] ?? 0} max={stop ? (party[p.id] ?? 0) : p.seats === 0 ? Math.max(seats, 0) : (party[p.id] ?? 0) + Math.floor((Math.min(tour.maxParty, d.left ?? Infinity) - seats) / p.seats)} onChange={(n) => count(p.id, n)} />)}</div>
          </section>
          {stop && bad !== "left" && !full ? (
            d.left !== null && d.left < tour.maxParty ? <Say tone="warn" icon="info" title={t("g.party.left", { n: d.left })} /> : <Say tone="info" icon="info" title={t("g.party.max", { n: tour.maxParty })} act={tour.privateOk ? <To view="request" rest={tour.slug} className="btn">{t("g.party.private")}</To> : <CallUs port={port} />}>{t("g.party.maxSub")}</Say>
          ) : null}
          {sum === null ? null : <div className="gp-phone">{sum}</div>}
          {cost.error !== null && codes.length === 0 ? <NotRead error={cost.error} onRetry={cost.reload} /> : null}
          <p className="mut">{t("g.party.hold")}</p>
          <Btn kind="main" size="big" wide className="gp-desk" disabled={!ready} onClick={() => go("who")}>{t("g.party.goN", { n: seats })}</Btn>
        </div>
      </Page>
    );
  }

  const press = () => {
    setPressed(true);
    setPrice(null);
    const wrong = faultsOf(who, { acknowledged: ackText(port, locale) !== "" });
    if (wrong.length > 0) {
      setTimeout(() => main.current?.querySelector<HTMLElement>("[aria-invalid], .bad-tick input")?.focus(), 0);
      return;
    }
    if (total === null || !cost.fresh) return;
    void saving.run(async () => {
      let row: Row;
      try {
        row = await hold(port, { ...order, names: tour.names }, who, { expect: exact(total, port.currency()), key: trip.get().key, terms });
      } catch (error) {
        if (isOtherPrice(error)) {
          const fresh = await priceOf(port, order);
          setPrice({ was: total, now: amount(fresh.row["total"]) });
          anew();
          cost.reload();
          again();
          return;
        }
        if (isSoldOut(error)) {
          // Somebody was faster: what is typed stays, and the first step says how many are left.
          setFaster(true);
          anew({ step: "party" });
          again();
          cost.reload();
          return;
        }
        // Refused for good: another press is another try. A line that broke keeps the key, so nobody is booked twice.
        if (isRefusal(error) && error.status < 500) anew();
        throw error;
      }
      const id = String(row["id"]);
      pick(null);
      made({ id, mail: mailShown(who.email) ?? "" });
      trip.set({ held: id });
      await toPay(port, { id, doors: BY_LINK }, amount(row["due"]));
    });
  };
  const type = (patch: Partial<typeof who>) => trip.set({ who: { ...who, ...patch } });
  const wrong = (w: WhoFault) => problems.includes(w);
  const often = isRefusal(saving.error) && saving.error.status === 429;
  return (
    <Page head={head} back={back} side={<div className="gp-sums">{sum}<Codes bad={codeBad} onType={() => setCodeBad(null)} /></div>} className="gp-who">
      <div ref={main} className="gp-stack">
        {price === null ? null : <Say tone="warn" icon="info" title={t("g.price.changed")}>{rich("g.price.changedSub", { a: <span className="d">{f.money(price.was)}</span>, b: <b className="d">{f.money(price.now)}</b> })}</Say>}
        <form className="gp-form" noValidate onSubmit={(e) => { e.preventDefault(); press(); }}>
          <h2 tabIndex={-1}>{t("g.who.title")}</h2>
          <TextField label={t("g.who.name")} autoComplete="name" required value={who.name} onChange={(e) => type({ name: e.target.value })} error={wrong("name") ? t("g.who.nameMissing") : wrong("digits") ? t("g.who.noDigits") : undefined} />
          <TextField label={t("g.who.mail")} hint={t("g.who.mailSub")} type="email" inputMode="email" autoComplete="email" required value={who.email} onChange={(e) => type({ email: e.target.value })} error={wrong("email") ? t("g.who.mailMissing") : undefined} />
          <TextField label={t("g.who.phone")} hint={t("g.who.phoneSub")} type="tel" autoComplete="tel" value={who.phone} onChange={(e) => type({ phone: e.target.value })} />
          <button type="submit" className="vh" tabIndex={-1} aria-hidden="true" />
        </form>
        <GoodToKnow port={port} cuts={cutsOf(d, tour)} now={now} minimum={d.minimum} decideAt={d.decideAt} onSite={tour.onSite} served={tour.served} />
        <Acknowledge port={port} on={who.acknowledged} onChange={(on) => type({ acknowledged: on })} wrong={wrong("acknowledged")} />
        <Tick on={who.news} onChange={(on) => type({ news: on })} label={t("g.news", { venue: companyName(port) })} sub={t("g.newsSub")} />
        {full ? <Say tone="danger" icon="circle-x" title={t("g.party.goneAll")} act={<Btn onClick={() => go("party")}>{t("g.back.party")}</Btn>}>{t("g.party.goneSub")}</Say> : null}
        {cost.error !== null && codes.length === 0 ? <NotRead error={cost.error} onRetry={cost.reload} /> : null}
        <Failed saving={saving} onRetry={press}>{often ? t("g.book.often") : undefined}</Failed>
        <PayButton port={port} sum={total ?? 0} busy={saving.busy} disabled={full || total === null} onPay={press} />
      </div>
    </Page>
  );
}

/** A code or a voucher, taken when its sum has come back. */
function Codes({ bad, onType }: { bad: string | null; onType: () => void }) {
  const { t } = useI18n();
  const codes = useTrip((s) => s.codes);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  useEffect(() => {
    if (bad !== null) {
      setOpen(true);
      setText(bad);
    }
  }, [bad]);
  if (codes.length > 0)
    return (
      <div className="gp-code">
        <Icon name="check" size={20} />
        <span className="grow"><Run>{t("g.code.used")}<bdi dir="ltr" className="t">{codes.join(" · ")}</bdi></Run></span>
        <Btn kind="quiet" onClick={() => trip.set({ codes: [] })}>{t("g.code.remove")}</Btn>
      </div>
    );
  if (!open) return <button type="button" className="bare gp-code" onClick={() => setOpen(true)}><Icon name="plus" size={20} /><span className="grow">{t("g.code.have")}</span></button>;
  return (
    <form className="gp-codeform" onSubmit={(e) => { e.preventDefault(); const code = text.trim(); if (code !== "") { onType(); trip.set({ codes: [code] }); setText(""); } }}>
      <TextField label={t("g.code.have")} mono autoFocus autoCapitalize="characters" autoComplete="off" spellCheck={false} value={text} onChange={(e) => { setText(e.target.value); onType(); }} error={bad === null ? undefined : t("g.code.wrong")} />
      <Btn type="submit">{t("g.code.use")}</Btn>
    </form>
  );
}
