/**
 * Another day for a booking that stands. The old day stays theirs until they say yes to the new one: only that press takes the
 * places over, in three saves right after each other. When the last of them did not go through, this page finds the booking
 * on the way and offers to finish it.
 */
import { useState } from "react";

import type { GuestProps } from "../../app/guestScreens.ts";
import { Failed, useSaving } from "../../components/saving.tsx";
import { Line } from "../../components/tour.tsx";
import { Btn, Say } from "../../components/ui.tsx";
import { calledOff, finishMove, moveTo, moveUntil, stateOf } from "../../data/public/booking.ts";
import { isRefusal, type PublicPort } from "../../data/public/port.ts";
import type { Departure } from "../../data/public/tours.ts";
import { idOf } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { goCustomer } from "../../state/customer.ts";
import { Calendar } from "./Calendar.tsx";
import { IntoCalendar, OwnBooking, seatsOf, type Own } from "./ownBooking.tsx";
import { Ask, Page, useLanguageName, useNow } from "./parts.tsx";

export default function Move({ port }: GuestProps) {
  const { t } = useI18n();
  return <OwnBooking port={port} title={t("g.act.move")}>{(own) => <Days key={own.b.id} port={port} own={own} />}</OwnBooking>;
}
function Strip({ label, starts, ends, on = false }: { label: string; starts: string; ends: string; on?: boolean }) {
  const f = useFormat();
  return (
    <section className={on ? "sky gp-strip" : "gp-strip old"}>
      <p className="row"><b className="grow">{label}</b><b className="d">{f.day(starts)}</b></p>
      <Line from={starts} to={ends} />
    </section>
  );
}
function Days({ port, own }: { port: PublicPort; own: Own }) {
  const { t, comma } = useI18n();
  const f = useFormat();
  const now = useNow(port);
  const language = useLanguageName();
  const saving = useSaving();
  const [day, setDay] = useState<string | null>(null);
  const [to, setTo] = useState<Departure | null>(null);
  const [filled, setFilled] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [nth, setNth] = useState(0);
  const { b } = own;
  const seats = seatsOf(b);
  const state = stateOf(b);
  const back = { label: t("g.back.booking"), go: () => (to === null || done ? goCustomer("booking") : setTo(null)) };
  const see = <Btn wide onClick={() => goCustomer("booking")}>{t("g.move.see")}</Btn>;
  if (done)
    return (
      <Page className="gp-slim" back={{ label: t("g.back.booking"), go: () => goCustomer("booking") }}>
        <h1 className="gp-mid">{t("g.move.done", { d: `${f.day(own.starts)}${comma}${f.time(own.starts)}` })}</h1>
        <Strip on label={t("g.move.new")} starts={own.starts} ends={own.ends} />
        <p>{t("g.move.doneSub")}</p>
        <IntoCalendar own={own} port={port} />
        {see}
      </Page>
    );
  // The last save did not come through: the new day is held, and one press finishes it.
  if (state === "moving") {
    const finish = () => void saving.run(async () => { await finishMove(port, b); own.reload(); setDone(true); });
    return (
      <Page className="gp-slim" back={{ label: t("g.back.booking"), go: () => goCustomer("booking") }}>
        <h1 className="gp-mid">{t("g.act.move")}</h1>
        <Say tone="info" icon="info" title={t("g.move.unfinished")}>{t("g.move.halfway")}</Say>
        <Strip on label={t("g.move.yours")} starts={own.starts} ends={own.ends} />
        <Failed saving={saving} onRetry={finish} />
        <Btn kind="main" size="big" wide busy={saving.busy} onClick={finish}>{t("g.move.take")}</Btn>
      </Page>
    );
  }
  const until = moveUntil(b);
  if (state !== "booked" || calledOff(b.row) || until === null || now >= until)
    return (
      <Page className="gp-slim" back={back}>
        <h1 className="gp-mid">{t("g.act.move")}</h1>
        <Ask port={port} icon="clock" title={until !== null && now >= until && state === "booked" ? t("g.move.late", { a: f.when(new Date(until).toISOString()) }) : t("g.move.not")}>{t("g.move.lateSub")}</Ask>
        {see}
      </Page>
    );
  const take = () => {
    if (to === null) return;
    void saving.run(async () => {
      const how = await moveTo(port, b, to.id).catch((error: unknown) => {
        // What went through is on the row: the page shows it and goes on from there.
        own.reload();
        throw error;
      });
      if (how === "full") {
        setFilled(f.day(to.starts));
        setTo(null);
        setDay(null);
        setNth((n) => n + 1);
        own.reload();
        return;
      }
      own.reload();
      setDone(true);
    });
  };
  const old = <Strip on={to === null} label={t(to === null ? "g.move.yours" : "g.move.until")} starts={own.starts} ends={own.ends} />;
  return (
    <Page back={back} side={<div className="gp-desk">{old}</div>} className="gp-move">
      <h1 className="gp-mid">{t("g.act.move")}</h1>
      <div className="gp-phone">{old}</div>
      {to === null ? (
        <>
          {filled === null ? null : <Say tone="danger" icon="circle-x" title={t("days.justFull", { day: filled })}>{t("g.move.stillYours", { n: seats })}</Say>}
          <Calendar
            key={nth} port={port} tours={[idOf(b.row["program_id"]) ?? ""]} title={t("g.move.pick")} day={day} onDay={(d) => setDay(d)} party={seats} own={idOf(b.row["departure_id"])}
            times={{ picked: null, onPick: (d) => { setTo(d); setFilled(null); window.scrollTo?.(0, 0); } }}
          />
          <p className="sm">{t("g.move.room", { n: seats })}</p>
        </>
      ) : (
        <>
          <Strip on label={t("g.move.new")} starts={to.starts} ends={to.ends} />
          {to.language !== b.row["tour_language"] ? <Say tone="info" icon="languages">{t("g.move.language", { l: language(to.language) })}</Say> : null}
          <p>{t("g.move.free")}</p>
          <Failed saving={saving} onRetry={take}>{isRefusal(saving.error) && saving.error.status === 429 ? t("g.book.often") : undefined}</Failed>
          <div className="col gp-gap">
            <Btn kind="main" size="big" wide busy={saving.busy} onClick={take}>{t("g.move.take")}</Btn>
            <Btn wide onClick={() => goCustomer("booking")}>{t("g.move.keep")}</Btn>
          </div>
        </>
      )}
    </Page>
  );
}
