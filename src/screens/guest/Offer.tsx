/**
 * What the office offered: a private tour for a group, or places on a tour, sold by phone or freed for somebody who waited. The
 * price for all of them, how long it stands, and two ways to pay. The page names nobody: a link can be sent on.
 */
import { useEffect, useState } from "react";

import type { GuestProps } from "../../app/guestScreens.ts";
import { Failed, useSaving } from "../../components/saving.tsx";
import { StateChip } from "../../components/tour.tsx";
import { Btn, Icon, Say } from "../../components/ui.tsx";
import { acknowledge, at, calledOff, cutsIn, stateOf, wantsNames } from "../../data/public/booking.ts";
import type { PublicPort } from "../../data/public/port.ts";
import { num, str, yes } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { createStore, useStore } from "../../state/store.ts";
import { useAsync } from "../../state/useAsync.ts";
import { Names } from "./Booking.tsx";
import { checkout, linkProps, toPay } from "./checkout.ts";
import { IntoCalendar, leastOf, type Own, OwnBooking, OwnSky, paidOf, PartHere, partPaid, seatsOf, Transfer } from "./ownBooking.tsx";
import { Ask, Bullets, CallUs, Page, Sect, To, useDesk, useNow } from "./parts.tsx";
import { Acknowledge, GoodToKnow, PayButton, taxSaid } from "./pay.tsx";
import { ackText } from "./words.ts";
import { goOwn } from "./trip.ts";

export default function OfferPage({ port }: GuestProps) {
  const { t } = useI18n();
  return <OwnBooking port={port} title={t("guest.offer")} back={false} every={15_000}>{(own) => <Shown key={own.b.id} port={port} own={own} />}</OwnBooking>;
}
/** The price somebody has looked at, by booking: another one since then is said before it is paid. */
const looked = createStore<Record<string, { price: number; seats: number }>>({});

function Shown({ port, own }: { port: PublicPort; own: Own }) {
  const { t, rich, locale } = useI18n();
  const f = useFormat();
  const now = useNow(port);
  const saving = useSaving();
  const desk = useDesk();
  const online = useAsync(() => port.canPay(), [port]);
  const { away, link } = useStore(checkout, (s) => s);
  const before = useStore(looked, (s) => s[own.b.id]);
  const [ack, setAck] = useState(yes(own.b.row["acknowledged"]));
  const [pressed, setPressed] = useState(false);
  const { b } = own;
  const { row } = b;
  const state = stateOf(b);
  const price = num(row["due"]) ?? 0;
  const seats = seatsOf(b);
  const until = at(b, "offer_until");
  // Once they said they pay by transfer, the day the money must be here is the only one.
  const hold = at(b, "pay_by") ?? until;
  useEffect(() => {
    if (state === "offered" && looked.get()[b.id] === undefined) looked.set({ [b.id]: { price, seats } });
  }, [state, b.id, price, seats]);
  // Only a tour asked for is theirs alone; everything else is places among others.
  const alone = row["way"] === "request";
  const title = t(alone ? "g.offer.title" : "g.place.title", { tour: own.title });
  const head = (chip?: string) => <OwnSky own={own} title={title} bare dayOnly chip={chip === undefined ? undefined : <StateChip of="bookings" state={chip} />} />;
  if (partPaid(b) && !calledOff(row)) return <Page head={head()}><PartHere own={own} />{state === "awaiting_transfer" ? <Transfer port={port} own={own} /> : null}<CallUs port={port} wide /></Page>;
  if (state === "awaiting_transfer")
    return (
      <Page head={head("awaiting_transfer")}>
        <Say tone="info" icon="hourglass" title={t("g.owed")}>{hold === null ? t("g.owed.sub") : rich(alone ? "g.offer.hold" : "g.place.hold", { d: <span className="d">{f.day(new Date(hold).toISOString())}</span> })}</Say>
        <Transfer port={port} own={own} />
      </Page>
    );
  if (["booked", "moving"].includes(state) && !calledOff(row))
    return (
      <Page head={head("booked")}>
        <p className="gp-strong">{t(alone ? "g.offer.paid" : "g.place.paid", { m: f.money(paidOf(b)) })}</p>
        <p>{t("g.offer.paidSub")}</p>
        <Btn wide onClick={() => goOwn("booking")}>{t("g.offer.see")}</Btn>
        <IntoCalendar own={own} port={port} />
      </Page>
    );
  if (state !== "offered" || calledOff(row) || (until !== null && now >= until))
    return (
      <Page head={own.starts === "" ? undefined : head()}>
        {own.starts === "" ? <h1>{t("guest.offer")}</h1> : null}
        <Say tone="danger" icon="clock" title={until === null ? t("g.offer.over") : rich("g.offer.ended", { d: <span className="d">{f.day(new Date(until).toISOString())}</span> })}>{t("g.over.nothing")}</Say>
        <p>{t(alone ? "g.offer.askAgain" : "g.place.askAgain")}</p>
        {alone && own.tour?.privateOk === true ? <To view="request" rest={own.tour.slug} className="btn p big w">{t("g.offer.again")}</To> : <CallUs port={port} wide />}
      </Page>
    );
  const changed = before !== undefined && (before.price !== price || before.seats !== seats);
  const needs = ackText(port, locale) !== "";
  const press = (pay: () => Promise<void>) => {
    setPressed(true);
    if (needs && !ack) return void setTimeout(() => document.querySelector<HTMLElement>(".bad-tick input")?.focus(), 0);
    void saving.run(async () => {
      looked.set({ [b.id]: { price, seats } });
      if (needs) await acknowledge(port, b);
      await pay();
    });
  };
  const pay = () => press(async () => { await toPay(port, { id: b.id, doors: b.doors }, price); own.reload(); });
  const transfer = () => press(async () => { await port.change(b.doors.booking, b.id, { state: "awaiting_transfer" }); own.reload(); });
  const canPay = online.status === "ready" && online.value;
  const included = own.tour === null || own.tour.included.length === 0 ? null : <Sect title={t("g.offer.in")}><Bullets rows={own.tour.included.map((words) => ({ icon: "check", words }))} /></Sect>;
  const byTransfer = yes(row["transfer_ok"]) && yes(port.company()["transfer_ready"]) ? <Btn kind={canPay ? undefined : "main"} size={canPay ? undefined : "big"} wide icon="landmark" disabled={saving.busy} onClick={transfer}>{t(canPay ? "g.offer.transfer" : "g.offer.byTransfer")}</Btn> : null;
  const url = link !== null && link.id === b.id ? link.url : null;
  return (
    <Page head={head("offered")} side={desk ? (included ?? undefined) : undefined}>
      {changed ? <Say tone="warn" icon="info" title={t(alone ? "g.offer.changed" : "g.place.changed")}>{t(alone ? "g.offer.was" : "g.place.was", { a: f.money(before.price), n: before.seats })}</Say> : null}
      {away ? <Say tone="warn" icon="triangle-alert" title={t("g.away")} /> : null}
      <section>
        <p className="gp-huge">{f.money(price)}</p>
        <p className="gp-strong">{t(alone ? "g.offer.upTo" : "g.place.for", { n: seats })}</p>
        <p className="sm mut">{t(taxSaid(row) ? "party.taxIn" : "party.noFee")}</p>
      </section>
      {until === null ? null : <p className="gp-mail"><Icon name="clock" size={21} /><b className="grow">{rich("g.offer.until", { d: <span className="d">{f.when(new Date(until).toISOString())}</span> })}</b></p>}
      {desk ? null : included}
      {wantsNames(row) ? <Names port={port} own={own} /> : null}
      <GoodToKnow port={port} cuts={cutsIn(b)} now={now} {...leastOf(row)} onSite={own.tour?.onSite ?? ""} served={own.tour?.served ?? ""} />
      <Acknowledge port={port} on={ack} onChange={setAck} wrong={pressed && needs && !ack} />
      <Failed saving={saving} />
      {canPay ? (
        url === null ? <PayButton port={port} sum={price} busy={saving.busy} onPay={pay}>{byTransfer}</PayButton> : <div className="col gp-pay"><a className="btn p big w" {...linkProps(url)}><Icon name="external-link" size={22} /><span>{t("g.pay.go", { m: f.money(price) })}</span></a>{byTransfer}<p className="sm">{t("g.pay.newTab")}</p></div>
      ) : online.status === "ready" && byTransfer === null ? <Ask port={port} title={t("g.book.offline")}>{t("g.offer.payUs")}</Ask> : byTransfer}
      <p className="sm mut">{t(alone ? "g.offer.ref" : "g.place.ref", { ref: str(row["ref"]) ?? "" })}</p>
    </Page>
  );
}
