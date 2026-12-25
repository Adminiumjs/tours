/** A guide's own tours. The next one is the sky field with the way to its list; then the days, printed like a timetable. */
import { useCallback, useEffect, useState } from "react";

import { Failed, useEvery, useSaving } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Day, Line, StateChip, Time } from "../../components/tour.tsx";
import { classes, Icon, Say } from "../../components/ui.tsx";
import type { ScreenProps } from "../../app/staffScreens.ts";
import { idOf, num, str, type Row } from "../../data/rows.ts";
import { addDays } from "../../i18n/format.ts";
import { Comma, Run, useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { answerAsk, answerHelp } from "../../staff/ports/guide.ts";
import { goStaff, useStaff } from "../../staff/state.ts";
import { bringPages, readDays, usePhone, usePhoneOf, useSignal } from "./phone.ts";
import { Big, CallDesk, GuidePage, Mark, SignalLine } from "./Shell.tsx";

const AHEAD = 14;
const LICENCE = 60;

// ── what changed since they looked ──
interface Seen { [tour: string]: { at: string; point: string | null } }
const keyOf = (who: string | null) => `tours.seen.${who ?? "nobody"}`;
function seenBy(who: string | null): Seen {
  try {
    return JSON.parse(localStorage.getItem(keyOf(who)) ?? "{}") as Seen;
  } catch {
    return {};
  }
}
/** Only times and places are kept, and no guest. */
function keepSeen(who: string | null, seen: Seen): void {
  try {
    localStorage.setItem(keyOf(who), JSON.stringify(seen));
  } catch {
    // Then nothing is marked the next time.
  }
}
export interface Changes { moved: Map<string, string>; place: Set<string>; away: string[] }
export function changesSince(before: Seen, tours: readonly Row[], now: number): Changes {
  const there = new Map(tours.map((d) => [String(d["id"]), d]));
  const known = tours.filter((d) => before[String(d["id"])] !== undefined && d["state"] !== "called_off");
  return {
    moved: new Map(known.filter((d) => Date.parse(before[String(d["id"])]!.at) !== Date.parse(String(d["starts_at"]))).map((d) => [String(d["id"]), before[String(d["id"])]!.at])),
    place: new Set(known.filter((d) => before[String(d["id"])]!.point !== idOf(d["meeting_point_id"])).map((d) => String(d["id"]))),
    away: Object.entries(before).filter(([id, x]) => !there.has(id) && Date.parse(x.at) > now).map(([, x]) => x.at).sort(),
  };
}

export default function MyTours({ port }: ScreenProps) {
  usePhoneOf(port);
  const { t, rich, locale } = useI18n();
  const f = useFormat();
  const guide = useStaff((s) => s.guide);
  const { days, daysAt, daysError, lists } = usePhone((s) => s);
  const { off } = useSignal();
  const saving = useSaving();
  const who = port.me().id;
  // What stood here the last time; it stays the measure until the page is opened anew.
  const [before, setBefore] = useState(() => seenBy(who));
  const read = useCallback(() => (guide === null ? undefined : void readDays(port, guide)), [port, guide]);
  useEffect(() => {
    read();
    bringPages();
  }, [read]);
  useEvery(60_000, read);
  useEffect(() => {
    if (days === null) return;
    const seen: Seen = Object.fromEntries(days.tours.map((d) => [String(d["id"]), { at: String(d["starts_at"]), point: idOf(d["meeting_point_id"]) }]));
    keepSeen(who, seen);
    setBefore((b) => ({ ...seen, ...b }));
  }, [days, who]);

  const page = (body: React.ReactNode) => <GuidePage head={<Mark />} foot={<CallDesk />}>{body}</GuidePage>;
  if (guide !== null && days === null) return page(<><h1 className="vh">{t("nav.mytours")}</h1>{daysError === null ? <Loading /> : <div className="g-msg"><NotRead error={daysError} onRetry={() => read()} /></div>}</>);

  const now = port.now();
  const today = f.dayOf(new Date(now).toISOString());
  const all = days?.tours ?? [];
  const help = (d: Row) => (String(d["guide_id"]) === guide ? undefined : days?.helps.find((h) => String(h["departure_id"]) === String(d["id"])));
  const isAsked = (d: Row) => (help(d)?.["state"] ?? d["lead_state"]) === "asked" && d["state"] !== "called_off";
  const ends = (d: Row) => Date.parse(String(d["ends_at"]));
  const ahead = all.filter((d) => ends(d) > now && !isAsked(d));
  const soon = ahead.filter((d) => f.dayOf(String(d["starts_at"])) <= addDays(today, AHEAD));
  const later = ahead.find((d) => !soon.includes(d));
  const asked = all.filter((d) => ends(d) > now && isAsked(d));
  const over = all.filter((d) => ends(d) <= now && d["state"] !== "called_off" && d["state"] !== "not_run");
  const [next, ...rest] = soon;
  const changes = changesSince(before, all, now);
  const marked = new Set([...changes.moved.keys(), ...changes.place]);
  const place = (d: Row) => str(days?.points.find((p) => String(p["id"]) === idOf(d["meeting_point_id"]))?.["name"]);
  const onDay = (day: string) => (day === today ? rich("phone.todayOn", { day: <Day>{f.day(day)}</Day> }) : day === addDays(today, 1) ? rich("phone.tomorrowOn", { day: <Day>{f.day(day)}</Day> }) : <Day>{f.day(day)}</Day>);
  const people = (d: Row) => ((num(d["booked"]) ?? 0) === 0 ? t("phone.nobody") : t("phone.people", { n: num(d["booked"]) ?? 0 }));
  const speaks = (d: Row) => new Intl.DisplayNames([locale], { type: "language", languageDisplay: "standard" }).of(String(d["language"] ?? "en").split("-")[0]!);
  const licence = str(days?.self?.["licence_until"])?.slice(0, 10) ?? null;
  const held = next === undefined ? undefined : lists[String(next["id"])];
  const answer = (d: Row, coming: boolean) =>
    void saving.run(async () => {
      const row = help(d);
      try {
        await (row === undefined ? answerAsk(port, String(d["id"]), coming) : answerHelp(port, String(row["id"]), coming));
      } finally {
        // Also after a refusal: the office may have given the tour away by now, and then the question goes.
        if (guide !== null) await readDays(port, guide);
      }
      // A no takes the tour off this list, and nobody else did.
      if (!coming) setBefore(({ [String(d["id"])]: _, ...others }) => others);
    });

  const row = (d: Row) => {
    const id = String(d["id"]);
    const was = changes.moved.get(id);
    return (
      <li key={id}>
        <button type="button" className={classes("bare g-tour", marked.has(id) && "changed")} onClick={() => goStaff("guestlist", id)}>
          <span className="g-when">{was === undefined ? null : <s><Time>{f.time(was)}</Time></s>}<Time>{f.time(String(d["starts_at"]))}</Time></span>
          <span>
            <b><bdi>{str(d["title"])}</bdi></b>
            <br />{people(d)}
            {place(d) === null ? null : <><br /><bdi>{place(d)}</bdi></>}
            {help(d) === undefined ? null : <><br /><b>{t("phone.help")}</b></>}
            {d["state"] === "called_off" ? <><br /><StateChip of="departures" state="called_off" /></> : null}
            {was === undefined ? null : <><br /><b>{t("phone.moved")}</b></>}
            {changes.place.has(id) ? <><br /><b>{t("phone.otherPlace")}</b></> : null}
          </span>
          <Icon name="chevron-right" size={22} />
        </button>
      </li>
    );
  };
  const section = (title: React.ReactNode, tours: Row[], key: string) => <section key={key} className="g-part"><h2>{title}</h2><ul>{tours.map(row)}</ul></section>;
  const called = next?.["state"] === "called_off";
  return page(
    <>
      <SignalLine port={port} at={daysAt} />
      {marked.size > 0 ? <Say tone="info" icon="clock" title={t("phone.changed", { n: marked.size })}>{t("phone.changedSub")}</Say> : null}
      {changes.away.map((at) => <div key={at} className="say n" role="status"><Icon name="user-minus" size={20} /><div className="grow"><Run><b>{rich("phone.away", { when: <Day>{f.when(at)}</Day> })}</b>{t("phone.awaySub")}</Run></div></div>)}
      {licence !== null && licence <= addDays(today, LICENCE) ? <Say tone="warn" icon="id-card" title={rich(licence < today ? "phone.licenceOver" : "phone.licence", { day: <Day>{f.day(licence)}</Day> })}>{t("phone.licenceSub")}</Say> : null}
      {next === undefined && asked.length > 0 ? <h1 className="vh">{t("nav.mytours")}</h1> : null}
      {asked.map((d) => (
        <section key={String(d["id"])} className="g-ask" aria-label={t(help(d) === undefined ? "phone.askTitle" : "phone.askHelp")}>
          <h2>{t(help(d) === undefined ? "phone.askTitle" : "phone.askHelp")}</h2>
          <p><b><Day>{f.slot(String(d["starts_at"]), String(d["ends_at"]))}</Day></b><br /><bdi>{str(d["title"])}</bdi><Comma />{speaks(d)}{place(d) === null ? null : <><br /><bdi>{place(d)}</bdi></>}</p>
          <div className="g-yn"><Big disabled={saving.busy || off} onPress={() => answer(d, true)}>{t("common.yes")}</Big><Big disabled={saving.busy || off} onPress={() => answer(d, false)}>{t("common.no")}</Big></div>
        </section>
      ))}
      <Failed saving={saving} />
      {next === undefined ? (
        asked.length > 0 ? null : <div className="g-msg"><h1>{t("phone.none")}</h1><p>{t("phone.noneSub")}</p></div>
      ) : (
        <section className="sky g-next">
          <p className="g-on">{called ? <StateChip of="departures" state="called_off" /> : null} {onDay(f.dayOf(String(next["starts_at"])))}</p>
          <h1><bdi>{str(next["title"])}</bdi></h1>
          <Line from={String(next["starts_at"])} to={String(next["ends_at"])} off={called} where={place(next) === null ? undefined : <bdi>{place(next)}</bdi>} />
          {called ? (
            <div className="g-off">{str(next["off_text"]) === null ? null : <p><b><bdi>{str(next["off_text"])}</bdi></b></p>}<p>{t("phone.offSub")}</p></div>
          ) : (
            <>
              <p className="g-who"><b>{people(next)}</b>{held == null || held.parties.length === 0 ? null : <><Comma />{t("phone.parties", { n: held.parties.length })}</>}<Comma />{speaks(next)}</p>
              {changes.moved.has(String(next["id"])) ? <p><b>{t("phone.moved")}</b></p> : null}
              {changes.place.has(String(next["id"])) ? <p><b>{t("phone.otherPlace")}</b></p> : null}
              {help(next) === undefined ? null : <p><b>{t("phone.help")}</b></p>}
              {(days?.parts ?? []).filter((p) => ["to_ask", "asked", "declined"].includes(String(p["state"]))).map((p) => (
                <p key={String(p["id"])} className="g-open"><Icon name={p["state"] === "declined" ? "circle-x" : "hourglass"} size={21} /><span>{t(p["state"] === "declined" ? "phone.partNo" : "phone.partOpen", { what: str(p["title"]) ?? "" })}</span></p>
              ))}
              <Big icon="users" main onPress={() => goStaff("guestlist", String(next["id"]))}>{t("phone.list")}</Big>
            </>
          )}
        </section>
      )}
      {held == null || called || off ? null : <p className="g-ready good"><Icon name="circle-check" size={23} /><span>{rich("phone.ready", { time: <Time>{f.time(new Date(held.at).toISOString())}</Time> })}</span></p>}
      {[...new Set(rest.map((d) => f.dayOf(String(d["starts_at"]))))].map((day) => section(onDay(day), rest.filter((d) => f.dayOf(String(d["starts_at"])) === day), day))}
      {later === undefined ? null : <p className="g-walk">{rich("phone.later", { day: <Day>{f.day(String(later["starts_at"]))}</Day> })}</p>}
      {over.length === 0 ? null : section(t("phone.justOver"), over, "over")}
    </>,
  );
}
