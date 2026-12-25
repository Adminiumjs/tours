/** The tours on offer: what each is, how long, from what price, and when the next one with room starts. The whole row is the link. */
import { useState } from "react";

import { guestHref } from "../../app/address.ts";
import type { GuestProps } from "../../app/guestScreens.ts";
import { Sheet } from "../../components/Sheet.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Btn, classes, Go, Icon, IconBtn } from "../../components/ui.tsx";
import type { PublicPort } from "../../data/public/port.ts";
import { readDepartures, readNext, readShelf, type Departure, type Tour } from "../../data/public/tours.ts";
import { addDays } from "../../i18n/format.ts";
import { Run, useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { goCustomer } from "../../state/customer.ts";
import { useAsync } from "../../state/useAsync.ts";
import { Calendar, SPAN, useTimeWord } from "./Calendar.tsx";
import { CallUs, Page, Picture, useHours } from "./parts.tsx";
import TourPage from "./Tour.tsx";

/** From this many on, the kinds stand over the list and the rest waits behind a button. */
const MANY = 7;
const FIRST = 4;

/** The next departure with room for each tour: most are in the first two weeks, and only the others are asked for alone. */
async function nextOnes(port: PublicPort, tours: readonly Tour[], today: string): Promise<Map<string, Departure>> {
  const free = (list: readonly Departure[], id: string) => list.find((d) => d.tour === id && d.state === "free");
  const soon = await readDepartures(port, tours.map((x) => x.id), { from: today, days: SPAN });
  const found = await Promise.all(tours.map(async (x) => [x.id, free(soon, x.id) ?? free(await readNext(port, x.id), x.id)] as const));
  return new Map(found.flatMap(([id, d]) => (d === undefined ? [] : [[id, d] as const])));
}
/** "Kiel", out of "24103 Kiel". */
const townOf = (city: unknown): string => String(city ?? "").replace(/^[\d\s-]+/, "").trim();

export default function Tours({ port }: GuestProps) {
  const { locale, t } = useI18n();
  const f = useFormat();
  const today = f.dayOf(new Date(port.now()).toISOString());
  const read = useAsync(async () => {
    const shelf = await readShelf(port, locale);
    return { ...shelf, next: shelf.tours.length === 1 ? new Map<string, Departure>() : await nextOnes(port, shelf.tours, today) };
  }, [port, locale, today]);
  const town = townOf(port.company()["city"]);
  const title = town === "" ? t("guest.tours") : t("g.tours.title", { town });
  if (read.status === "loading") return <Page><h1 className="gp-big">{title}</h1><Loading /></Page>;
  if (read.status === "error") return <Page><h1 className="gp-big">{title}</h1><NotRead error={read.error} onRetry={read.reload} /></Page>;
  // With one tour there is nothing to pick from: this is its page.
  if (read.value.tours.length === 1) return <TourPage port={port} rest={read.value.tours[0]!.slug} />;
  return <List port={port} title={title} tours={read.value.tours} next={read.value.next} today={today} />;
}

interface OnDay { day: string; list: Departure[] }
function List({ port, title, tours, next, today }: { port: PublicPort; title: string; tours: Tour[]; next: Map<string, Departure>; today: string }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const [picking, setPicking] = useState(false);
  const [on, setOn] = useState<OnDay | null>(null);
  const [kind, setKind] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  // The nearest days with a tour, for a day that has none.
  const near = useAsync(async () => {
    if (on === null || on.list.length > 0) return [];
    const from = addDays(on.day, -SPAN) < today ? today : addDays(on.day, -SPAN);
    const list = (await readDepartures(port, tours.map((x) => x.id), { from, days: 2 * SPAN + 1 })).filter((d) => d.state === "free");
    const far = (d: Departure) => Math.abs(Date.parse(f.dayOf(d.starts)) - Date.parse(on.day));
    return [...list].sort((a, b) => far(a) - far(b) || a.starts.localeCompare(b.starts)).slice(0, 2);
  }, [on]);
  if (tours.length === 0 || (next.size === 0 && on === null))
    return (
      <Page>
        <h1 className="gp-big">{title}</h1>
        <div className="empty">
          <p className="gp-strong">{t("g.tours.none")}</p>
          <p>{t("g.tours.noneSub")}</p>
          <CallUs port={port} />
        </div>
      </Page>
    );
  const kinds = [...new Set(tours.map((x) => x.kind))];
  const many = tours.length >= MANY;
  let rows: { tour: Tour; d: Departure | undefined }[];
  if (on !== null && on.list.length === 0) rows = (near.status === "ready" ? near.value : []).flatMap((d) => tours.filter((x) => x.id === d.tour).map((tour) => ({ tour, d })));
  else if (on !== null) rows = tours.flatMap((tour) => { const mine = on.list.filter((d) => d.tour === tour.id); return mine.length === 0 ? [] : [{ tour, d: mine.find((d) => d.state === "free") ?? mine[0] }]; });
  else rows = tours.map((tour) => ({ tour, d: next.get(tour.id) }));
  if (kind !== null) rows = rows.filter((r) => r.tour.kind === kind);
  const more = many && !all && on === null ? rows.length - FIRST : 0;
  const shown = more > 1 ? rows.slice(0, FIRST) : rows;
  return (
    <Page className="gp-tours">
      <div className="gp-tops">
        <h1 className="gp-big">{title}</h1>
        <div className="gp-any">
          <Btn icon="calendar-days" aria-haspopup="dialog" onClick={() => setPicking(true)}>{on === null ? t("g.tours.anyDay") : f.day(on.day)}{on === null ? <Icon name="chevron-down" size={20} /> : null}</Btn>
          {on === null ? null : <IconBtn icon="x" quiet label={t("g.tours.anyDay")} onClick={() => setOn(null)} />}
        </div>
      </div>
      {many ? (
        <div className="gp-seg" role="group" aria-label={t("g.tours.kinds")}>
          <Btn className={classes("pill", kind === null && "on")} aria-pressed={kind === null} onClick={() => setKind(null)}>{t("g.tours.all", { n: tours.length })}</Btn>
          {kinds.map((k) => <Btn key={k} className={classes("pill", kind === k && "on")} aria-pressed={kind === k} onClick={() => setKind(k)}>{t(`g.kinds.${k as "walk"}`)}</Btn>)}
        </div>
      ) : null}
      {on !== null && on.list.length === 0 ? <p className="gp-near" role="status"><Run>{rich("g.tours.notOn", { d: <b className="d">{f.day(on.day)}</b> })}{near.status === "ready" && near.value.length > 0 ? t("g.tours.nearest") : null}</Run></p> : null}
      <ul className="rule rows gp-rows">{shown.map(({ tour, d }, i) => <Row key={`${tour.id}-${String(i)}`} tour={tour} d={d} today={today} />)}</ul>
      {on !== null && on.list.length > 0 ? <p className="li gp-count" role="status">{t("g.tours.onDay", { n: rows.length })}</p> : null}
      {more > 1 ? <div className="li gp-count"><Btn wide icon="chevron-down" onClick={() => setAll(true)}>{t("g.tours.more", { n: more })}</Btn></div> : null}
      {picking ? (
        <Sheet title={t("g.tours.which")} onClose={() => setPicking(false)} foot={<Btn wide onClick={() => { setOn(null); setPicking(false); }}>{t("g.tours.anyDay")}</Btn>}>
          <AnyDay port={port} tours={tours} onPick={(day, list) => { setOn({ day, list }); setPicking(false); }} />
        </Sheet>
      ) : null}
    </Page>
  );
}
function AnyDay({ port, tours, onPick }: { port: PublicPort; tours: Tour[]; onPick: (day: string, list: Departure[]) => void }) {
  const { t } = useI18n();
  return <Calendar port={port} tours={tours.map((x) => x.id)} title={t("days.pick")} day={null} onDay={(day, list) => (day === null ? undefined : onPick(day, list))} anyDay />;
}
/** "Today", "Tomorrow", or the day. */
export function useNear(today: string): (at: string) => string {
  const { t } = useI18n();
  const f = useFormat();
  return (at) => {
    const day = f.dayOf(at);
    return day === today ? t("g.today") : day === addDays(today, 1) ? t("g.tomorrow") : f.day(at);
  };
}
function Row({ tour, d, today }: { tour: Tour; d: Departure | undefined; today: string }) {
  const { t, comma } = useI18n();
  const f = useFormat();
  const hours = useHours();
  const near = useNear(today);
  const word = useTimeWord();
  const facts = <>{hours(tour.minutes)}{tour.from === null ? null : <>{comma}{t("g.from", { m: f.money(tour.from) })}</>}</>;
  const when = d === undefined ? <span>{t("g.tours.noDay")}</span> : <><b className="gp-when">{near(d.starts)}{comma}{f.time(d.starts)}</b>{d.left !== null || d.state !== "free" ? <span className="wrn">{word(d)}</span> : null}</>;
  return (
    <li>
      <Go href={guestHref("tour", tour.slug)} onGo={() => goCustomer("tour", tour.slug)} className="gp-row">
        <Picture src={tour.photo} kind={tour.kind} />
        <span className="gp-what">
          <b className="gp-name"><bdi>{tour.name}</bdi></b>
          <span><bdi>{tour.short}</bdi></span>
          <span className="gp-inline gp-strong2">{facts}</span>
          <span className="gp-inline row wrap">{when}</span>
        </span>
        <span className="gp-third">
          <span className="gp-strong2">{facts}</span>
          {d === undefined ? null : <span className="sm">{t("g.tours.next")}</span>}
          {when}
        </span>
      </Go>
    </li>
  );
}
