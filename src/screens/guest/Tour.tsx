/** One tour: what it is, its days with what is free, and everything somebody asks before they come. */
import { useEffect, useState } from "react";

import type { GuestProps } from "../../app/guestScreens.ts";
import { Sheet } from "../../components/Sheet.tsx";
import { Failed, useSaving } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Time, Upright } from "../../components/tour.tsx";
import { Btn, Icon, Say, TextField } from "../../components/ui.tsx";
import { isMail } from "../../data/public/booking.ts";
import { isRefusal, type PublicPort } from "../../data/public/port.ts";
import { readNext, readShelf, type Departure, type Tour } from "../../data/public/tours.ts";
import { wordsIn } from "../../data/rows.ts";
import { Run, useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { goCustomer } from "../../state/customer.ts";
import { useAsync } from "../../state/useAsync.ts";
import { Calendar, useTimeWord } from "./Calendar.tsx";
import { Bullets, CallUs, LinkBtn, Page, Picture, Sect, To, useDesk, useHours, useLanguageName, useNow } from "./parts.tsx";
import { begin, trip } from "./trip.ts";

export default function TourPage({ port, rest }: GuestProps) {
  const { t, locale } = useI18n();
  const read = useAsync(async () => {
    const shelf = await readShelf(port, locale);
    const tour = shelf.tours.find((x) => x.slug === rest || x.id === rest) ?? (rest === null && shelf.tours.length === 1 ? shelf.tours[0]! : null);
    return { tour, alone: shelf.tours.length === 1, places: shelf.places, next: tour === null ? [] : await readNext(port, tour.id) };
  }, [port, locale, rest]);
  const back = { label: t("g.back.tours"), go: () => goCustomer("tours") };
  if (read.status === "loading") return <Page back={back}><h1>{t("guest.tour")}</h1><Loading /></Page>;
  if (read.status === "error") return <Page back={back}><h1>{t("guest.tour")}</h1><NotRead error={read.error} onRetry={read.reload} /></Page>;
  const { tour, next, alone } = read.value;
  if (tour === null)
    return (
      <Page back={back}>
        <h1>{t("g.trip.gone")}</h1>
        <div className="empty"><p>{t("g.trip.goneSub")}</p><To view="tours" className="btn p">{t("g.back.seeAll")}</To></div>
      </Page>
    );
  return <One key={tour.id} port={port} tour={tour} next={next} back={alone ? undefined : back} />;
}

function One({ port, tour, next, back }: { port: PublicPort; tour: Tour; next: Departure[]; back?: { label: string; go: () => void } | undefined }) {
  const { t, rich, comma, list } = useI18n();
  const f = useFormat();
  const hours = useHours();
  const language = useLanguageName();
  const word = useTimeWord();
  const desk = useDesk();
  const now = useNow(port, 20_000);
  const [day, setDay] = useState<{ day: string; on: Departure[] } | null>(null);
  const [dep, setDep] = useState<Departure | null>(null);
  const [tell, setTell] = useState<Departure | null>(null);
  const nextFree = next.find((d) => d.state === "free");
  const first = next[0];
  const pick = (d: Departure) => setDep(d);
  // A time that is over while the page stood open is not picked any more.
  useEffect(() => {
    if (dep !== null && dep.closesAt !== null && Date.parse(dep.closesAt) <= now) setDep(null);
  }, [dep, now]);
  const go = () => {
    if (dep === null) return;
    begin(dep.id, tour.id);
    if (trip.get().held === null) trip.set({ step: "party" });
    goCustomer("book", dep.id);
  };
  const main = [...new Set(next.map((d) => d.language))].sort((a, b) => next.filter((d) => d.language === b).length - next.filter((d) => d.language === a).length);
  const under = (on: Departure[]) => {
    if (on.length === 0) return null;
    const closed = on.filter((d) => d.state === "closed" || (d.closesAt !== null && Date.parse(d.closesAt) <= now));
    const full = on.filter((d) => d.state === "full");
    const other = dep !== null && on.some((d) => d.id === dep.id) ? on.find((d) => d.language !== dep.language) : undefined;
    return (
      <div className="gp-under">
        {full.length > 0 ? (
          <div className="gp-full">
            <p><Run>{full.length === on.length ? rich("g.trip.full", { d: <span className="d">{f.day(on[0]!.starts)}</span> }) : rich("g.trip.fullAt", { t: <Time>{f.time(full[0]!.starts)}</Time> })}{t("g.trip.weWrite")}</Run></p>
            <Btn icon="bell" onClick={() => setTell(full[0]!)}>{t("g.trip.tell")}</Btn>
          </div>
        ) : null}
        {closed.length > 0 && closed[0]!.closesAt !== null ? <Say tone="warn" icon="clock" title={rich("g.trip.closed", { t: <Time>{f.time(closed[0]!.starts)}</Time> })} act={<CallUs port={port} />}>{t("g.trip.closedSub", { t: f.time(closed[0]!.closesAt) })}</Say> : null}
        {other === undefined || dep === null ? null : <Say tone="info" icon="languages">{t("g.trip.guided", { l: language(dep.language), o: language(other.language), t: f.time(other.starts), w: word(other) })}</Say>}
      </div>
    );
  };
  const calendar = (
    <Calendar
      port={port} tours={[tour.id]} title={t("days.pick")} day={day?.day ?? null} asList under={under}
      onDay={(d, on) => { setDay(d === null ? null : { day: d, on }); const free = on.filter((x) => x.state === "free"); if (d !== null && free.length === 1) setDep(free[0]!); else if (dep !== null && !on.some((x) => x.id === dep.id)) setDep(null); }}
      times={{ picked: dep?.id ?? null, onPick: pick }}
      none={(show) => {
        const later = next.find((d) => d.state === "free");
        return later === undefined ? (
          <div className="empty"><p>{t("g.trip.noneAhead")}</p><CallUs port={port} /></div>
        ) : (
          <div className="empty">
            <p>{rich("g.trip.nextStart", { d: <b className="d">{f.day(later.starts)}</b> })}</p>
            <Btn kind="main" onClick={() => show(f.dayOf(later.starts))}>{t("g.trip.show", { d: f.day(later.starts) })}</Btn>
          </div>
        );
      }}
    />
  );
  const facts = (
    <ul className="gp-factrow">
      <li>{hours(tour.minutes)}</li>
      {tour.from === null ? null : <li>{t("g.from", { m: f.money(tour.from) })}</li>}
      <li>{list((main.length > 0 ? main : tour.languages).map(language))}</li>
    </ul>
  );
  const sample = dep ?? nextFree ?? first;
  const until = (h: number) => (h >= 48 && h % 24 === 0 ? t("g.trip.untilDays", { n: h / 24 }) : t("g.trip.untilHours", { n: h }));
  const keeps = (share: number) => (share >= 100 ? t("g.trip.allKept") : share === 50 ? t("g.trip.halfKept") : share === 0 ? t("g.trip.free") : t("g.trip.shareKept", { n: share }));
  const middle = tour.partHours !== null && tour.partHours < tour.freeHours;
  const weather = wordsIn(port.company()["weather_text"], useI18n().locale);
  const included = (
    <div className="gp-more1">
      {tour.long === "" ? null : <p className="gp-long"><bdi>{tour.long}</bdi></p>}
      {tour.included.length === 0 && tour.notIncluded.length === 0 ? null : (
        <Sect title={t("g.trip.inPrice")}>
          <Bullets rows={[...tour.included.map((x) => ({ icon: "check" as const, words: x })), ...(tour.notIncluded.length === 0 ? [] : [{ icon: "minus" as const, words: f.run(t("g.trip.notIn"), tour.notIncluded.join(comma)) }])]} />
        </Sect>
      )}
      {tour.point === null ? null : (
        <Sect title={t("g.trip.where")}>
          {sample === undefined ? <p className="gp-pad"><b><bdi>{tour.point.name}</bdi></b></p> : <div className="gp-pad"><Upright from={sample.starts} to={sample.ends} start={tour.point.name} end={t("tour.backThere")} /></div>}
          <div className="gp-meet">
            {tour.point.photo === null ? null : <Picture src={tour.point.photo} />}
            <div className="col">
              <p><bdi>{tour.point.how}</bdi>{tour.point.address === "" ? null : <>{tour.point.how === "" ? null : <br />}<bdi className="mut">{tour.point.address}</bdi></>}</p>
              {tour.point.map === null ? null : <LinkBtn href={tour.point.map} icon="map-pin" out>{t("g.way")}</LinkBtn>}
            </div>
          </div>
        </Sect>
      )}
    </div>
  );
  const asks = (
    <div className="gp-more2">
      <Sect title={t("g.trip.who")}>
        <p className="gp-pad"><Run>{tour.ageFrom === null ? t("g.trip.everyone") : t("g.trip.fromAge", { n: tour.ageFrom })}{t("g.trip.noChildAlone")}</Run></p>
        {tour.served === "" ? null : <p className="li gp-pad row"><Icon name="info" size={21} /><b className="grow"><bdi>{tour.served}</bdi></b></p>}
        {tour.bring === "" ? null : <p className="li gp-pad"><Run>{t("g.bring")}<bdi>{tour.bring}</bdi></Run></p>}
      </Sect>
      {tour.minimum === null && weather === "" ? null : (
        <Sect title={tour.minimum === null ? t("g.trip.weather") : t("know.few")}>
          {tour.minimum === null ? null : <p className="gp-pad"><Run>{t("g.trip.least", { n: tour.minimum })}{sample?.decideAt == null || Date.parse(sample.decideAt) <= now ? null : t("g.trip.decided", { n: Math.max(1, Math.round((Date.parse(sample.starts) - Date.parse(sample.decideAt)) / 3_600_000)) })}</Run></p>}
          {weather === "" ? null : <p className="gp-pad"><bdi>{weather}</bdi></p>}
        </Sect>
      )}
      <Sect title={t("know.cancel")}>
        <dl className="gp-cuts">
          <div><dt>{until(tour.freeHours)}</dt><dd>{t("g.trip.freeAll")}</dd></div>
          {middle ? <div><dt>{until(tour.partHours!)}</dt><dd>{keeps(tour.partKeep)}</dd></div> : null}
          <div><dt>{t("g.after")}</dt><dd>{keeps(tour.lateKeep)}</dd></div>
        </dl>
      </Sect>
      {tour.privateOk ? <p><Run>{t("g.trip.alone")}<To view="request" rest={tour.slug}>{t("g.ask.title")}</To></Run></p> : null}
    </div>
  );
  const begins = dep === null ? null : <b>{f.when(dep.starts)}</b>;
  const cover = <div className="gp-cover"><Picture first src={tour.photo} kind={tour.kind} /></div>;
  const intro = (
    <div className="gp-intro">
      <h1><bdi>{tour.name}</bdi></h1>
      {tour.short === "" ? null : <p><bdi>{tour.short}</bdi></p>}
      {facts}
    </div>
  );
  const choice = (
    <div className="gp-pick">
      {calendar}
      {dep === null ? null : (
        <div className="gp-chosen" role="group" aria-label={t("g.trip.chosen")}>
          <p>{begins}<br />{hours(tour.minutes)}{comma}{t("g.trip.in", { l: language(dep.language) })}</p>
          <Btn kind="main" size="big" wide onClick={go}>{t("g.trip.choose")}</Btn>
        </div>
      )}
    </div>
  );
  return (
    <Page back={back} className="gp-trip" foot={dep === null ? undefined : <><div className="grow">{begins}<br /><span className="sm">{language(dep.language)}</span></div><Btn kind="main" onClick={go}>{t("g.trip.choose")}</Btn></>}>
      {desk ? <><div className="gp-left">{cover}{intro}{included}</div><div className="gp-right">{choice}{asks}</div></> : <>{cover}{intro}{choice}{included}{asks}</>}
      {tell === null ? null : <TellMe port={port} d={tell} tour={tour} onClose={() => setTell(null)} />}
    </Page>
  );
}

/** A place on the waiting list: a mail comes when places are free, and nothing is held until then. */
export function TellMe({ port, d, tour, seats: wanted = 1, onClose }: { port: PublicPort; d: Departure; tour: Tour; seats?: number; onClose: () => void }) {
  const { t, locale, rich } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const [name, setName] = useState(trip.get().who.name);
  const [email, setEmail] = useState(trip.get().who.email);
  const [seats, setSeats] = useState(wanted);
  const [wrong, setWrong] = useState(false);
  const [done, setDone] = useState(false);
  const send = () => {
    if (!isMail(email) || /\d/.test(name)) return setWrong(true);
    void saving.run(async () => {
      await port.make("join_list", { departure_id: d.id, email: email.trim(), language: locale, seats, ...(name.trim() === "" ? {} : { name: name.trim() }) });
      setDone(true);
    });
  };
  const often = isRefusal(saving.error) && saving.error.status === 429;
  if (done)
    return (
      <Sheet title={t("g.tell.done")} onClose={onClose} foot={<Btn kind="main" wide onClick={onClose}>{t("common.close")}</Btn>}>
        <p>{t("g.tell.doneSub")}</p>
      </Sheet>
    );
  return (
    <Sheet title={t("g.trip.tell")} onClose={onClose}>
      <p>{rich("g.tell.what", { tour: <b><bdi>{tour.name}</bdi></b>, d: <b className="d">{f.when(d.starts)}</b> })}</p>
      <form className="col" noValidate onSubmit={(e) => { e.preventDefault(); send(); }}>
        <div className="count" role="group" aria-label={t("g.tell.places")}>
          <b>{t("g.tell.places")}</b>
          <span className="row">
            <Btn className="sq pill" icon="minus" aria-label={t("party.fewer", { what: t("g.tell.places") })} disabled={seats <= 1} onClick={() => setSeats(seats - 1)} />
            <output className="t many" aria-live="polite">{seats}</output>
            <Btn className="sq pill" icon="plus" aria-label={t("party.more", { what: t("g.tell.places") })} disabled={seats >= tour.maxParty} onClick={() => setSeats(seats + 1)} />
          </span>
        </div>
        <TextField label={t("g.who.name")} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} error={wrong && /\d/.test(name) ? t("g.who.noDigits") : undefined} />
        <TextField label={t("g.who.mail")} type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={wrong && !isMail(email) ? t("g.who.mailMissing") : undefined} />
        <p className="sm mut">{t("g.tell.once")}</p>
        <Failed saving={saving} onRetry={send}>{often ? t("g.tell.often") : undefined}</Failed>
        <Btn kind="main" size="big" wide type="submit" busy={saving.busy}>{t("g.trip.tell")}</Btn>
      </form>
    </Sheet>
  );
}
