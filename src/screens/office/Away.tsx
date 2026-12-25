/** A guide is away: from when to when, and each of their tours in these days to whoever is free. One save for all of it. */
import { useState } from "react";

import { Failed, useSaving } from "../../components/saving.tsx";
import { Btn, classes, Field, Say } from "../../components/ui.tsx";
import { idOf, num, str, yes, type Row } from "../../data/rows.ts";
import { Comma, useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { refusalOf, type StaffPort } from "../../staff/port.ts";
import { handOver, nameOfTour, readPlan, setAway, today, type HandedOver, type Plan } from "../../staff/ports/office.ts";
import { changed, goStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { Pills, Sect, Time, useLang } from "./parts.tsx";
import { dayPart, firstName, isOn, meet, nameOf, optionsFor, type Option } from "./plan.ts";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const OFF = "off";
type Picks = Readonly<Record<string, string>>;
/** Free, and not picked already for another of these tours at the same time. */
const stillFree = (o: Option, tour: Row, tours: readonly Row[], picks: Picks): boolean => o.fit === "free" && !tours.some((x) => x["id"] !== tour["id"] && picks[String(x["id"])] === o.guide["id"] && meet(x, tour));
/** Whoever is free first for each tour, with the touched ones as they were picked; no two at once to the same guide. */
export function picksFor(tours: readonly Row[], options: (tour: Row) => Option[], own: Picks): Picks {
  const out: Record<string, string> = Object.fromEntries(tours.flatMap((x) => (own[String(x["id"])] === undefined ? [] : [[String(x["id"]), own[String(x["id"])]!]])));
  for (const x of tours) {
    const id = String(x["id"]);
    if (out[id] === undefined) out[id] = String(options(x).find((o) => stillFree(o, x, tours, out))?.guide["id"] ?? "");
  }
  return out;
}

export function Away({ port, plan: near, guide, absence, known, heading }: { port: StaffPort; plan: Plan; guide: Row; absence: string | null; known: boolean; heading: boolean }) {
  const { t } = useI18n();
  const f = useFormat();
  const lang = useLang();
  const saving = useSaving();
  const now = today(port);
  const id = String(guide["id"]);
  const who = firstName(str(guide["name"]));
  const [row, setRow] = useState<Row | undefined>(() => {
    const own = near.absences.filter((a) => idOf(a["guide_id"]) === id && dayPart(a["to_on"]) >= now).sort((a, b) => dayPart(a["from_on"]).localeCompare(dayPart(b["from_on"])));
    const inside = (a: Row) => near.tours.some((x) => idOf(x["guide_id"]) === id && isOn(x) && Date.parse(String(x["starts_at"])) > port.now() && dayPart(a["from_on"]) <= f.dayOf(String(x["starts_at"])) && f.dayOf(String(x["starts_at"])) <= dayPart(a["to_on"]));
    return absence !== null ? own.find((a) => a["id"] === absence) : known ? (own.find(inside) ?? own[0]) : undefined;
  });
  const [from, setFrom] = useState(row === undefined ? now : dayPart(row["from_on"]));
  const [to, setTo] = useState(row === undefined ? now : dayPart(row["to_on"]));
  const [reason, setReason] = useState<"holiday" | "other">(row?.["reason"] === "other" ? "other" : "holiday");
  const [own, setOwn] = useState<Picks>({});
  const [done, setDone] = useState<HandedOver[]>([]);
  const ok = DAY.test(from) && DAY.test(to) && from <= to;
  const read = useAsync(() => (ok ? readPlan(port, from < now ? now : from, to < now ? now : to) : Promise.resolve(null)), [port, ok, from, to, now, done]);
  const plan = read.status === "ready" ? read.value : null;
  const tours = plan === null ? [] : plan.tours.filter((x) => idOf(x["guide_id"]) === id && isOn(x) && Date.parse(String(x["starts_at"])) > port.now() && from <= f.dayOf(String(x["starts_at"])) && f.dayOf(String(x["starts_at"])) <= to);
  const helps = plan === null ? [] : plan.helpers.filter((h) => idOf(h["guide_id"]) === id).flatMap((h) => plan.tours.filter((x) => x["id"] === idOf(h["departure_id"]) && isOn(x) && Date.parse(String(x["starts_at"])) > port.now() && from <= f.dayOf(String(x["starts_at"])) && f.dayOf(String(x["starts_at"])) <= to));
  const options = (tour: Row): Option[] => optionsFor(tour, plan!, f.dayOf).filter((o) => o.guide["id"] !== id && o.fit !== "may-not" && yes(o.guide["active"]));
  const picks = picksFor(tours, options, own);
  const given = tours.filter((x) => (picks[String(x["id"])] ?? "") !== "" && picks[String(x["id"])] !== OFF);
  const good = done.filter((d) => d.error === null);
  const bad = new Map(done.filter((d) => d.error !== null).map((d) => [String(d.tour["id"]), d.error]));
  const finished = done.length > 0 && tours.length === 0;
  const why = (o: Option): string => (o.fit === "leads" || o.fit === "helps" ? t(`guides.fit.${o.fit}`, { time: f.time(String(o.other!["starts_at"])) }) : o.fit === "free" && o.speaks === false ? t("guides.fit.silent") : t(`lead.fit.${o.fit}` as "lead.fit.free"));
  const save = () =>
    void saving.run(async () => {
      // Kept at once: a hand-over that breaks off leaves the days, and they are not written a second time.
      const kept = await setAway(port, id, from, to, reason, row === undefined ? null : String(row["id"]));
      setRow(kept);
      const list = await handOver(port, given.map((tour) => ({ tour, guide: picks[String(tour["id"])]! })));
      setDone([...good, ...list]);
      setOwn(Object.fromEntries(Object.entries(own).filter(([k]) => !list.some((x) => String(x.tour["id"]) === k))));
      changed();
      if (tours.length === 0) goStaff("guides", id);
    });
  const about = (x: Row) => (
    <div className="o-day-row">
      <span className="when"><b>{f.day(String(x["starts_at"]))}</b><Time>{f.time(String(x["starts_at"]))}</Time></span>
      <span className="grow"><b className="o-17"><bdi>{nameOfTour(x)}</bdi></b><br />{t("guides.guests", { n: num(x["booked"]) ?? 0 })}<Comma />{lang(x["language"])}</span>
    </div>
  );
  return (
    <>
      {heading ? <h2 className="o-guide-h">{t(finished ? "guides.allGiven" : "guides.whoAway", { who })}</h2> : null}
      {finished ? null : (
        <div className="o-away">
          <Field label={t("weekly.from")}>{(p) => <input type="date" {...p} value={from} onChange={(e) => { setFrom(e.target.value); if (to < e.target.value) setTo(e.target.value); }} />}</Field>
          <Field label={t("weekly.untilWord")} error={ok ? undefined : t("weekly.endBefore")}>{(p) => <input type="date" {...p} min={from} value={to} onChange={(e) => setTo(e.target.value)} />}</Field>
          <Pills label={t("guides.why")} list={[{ value: "holiday", label: t("guides.holiday") }, { value: "other", label: t("guides.other") }]} value={reason} onPick={setReason} />
        </div>
      )}
      {good.length === 0 ? null : (
        <Sect title={t("guides.given")} right={<b className="o-count">{good.length}</b>}>
          <ul className="o-lines">{good.map(({ tour }) => <li key={String(tour["id"])} className="o-away-tour">{about(tour)}<p className="good">{t(tour["lead_state"] === "asked" ? "guides.wasAsked" : "guides.hasIt", { who: firstName(nameOf(near.guides, tour["guide_id"])) })}</p></li>)}</ul>
        </Sect>
      )}
      {!ok || finished ? null : read.status === "error" ? <Failed saving={{ ...saving, failed: true, error: read.error }} onRetry={read.reload} /> : (
        <Sect title={t(good.length > 0 ? "guides.stillOpen" : "guides.theirTours", { who })} right={<b className="o-count">{tours.length}</b>}>
          {tours.length === 0 ? <p className="o-none">{t("guides.noneThen", { who })}</p> : (
            <ul className="o-lines">
              {tours.map((x) => {
                const tour = String(x["id"]);
                const refused = refusalOf(bad.get(tour))?.code;
                const list = options(x);
                const none = !list.some((o) => stillFree(o, x, tours, picks));
                return (
                  <li key={tour} className="o-away-tour">
                    {about(x)}
                    {!bad.has(tour) ? null : <p className="bad" role="alert">{t(refused === "BOOKING_TAKEN" ? "lead.taken" : refused === "ROW_CHANGED" ? "lead.quicker" : "guides.notGiven")}</p>}
                    {none ? <p className="wrn"><b>{t("guides.nobodyCan")}</b></p> : null}
                    <div role="group" aria-label={t("guides.whoTakes", { tour: nameOfTour(x), time: f.time(String(x["starts_at"])) })} className="o-takers">
                      {list.map((o) => {
                        const g = String(o.guide["id"]);
                        const on = picks[tour] === g;
                        const can = on || stillFree(o, x, tours, picks);
                        return <Btn key={g} className={classes(on && "on")} aria-pressed={on} disabled={!can} onClick={() => setOwn({ ...own, [tour]: on ? "" : g })}><b><bdi>{firstName(str(o.guide["name"]))}</bdi></b><span>{can || o.fit !== "free" ? why(o) : t("guides.fit.picked")}</span></Btn>;
                      })}
                      <Btn className={classes(picks[tour] === OFF && "on")} aria-pressed={picks[tour] === OFF} onClick={() => setOwn({ ...own, [tour]: picks[tour] === OFF ? "" : OFF })}><b>{t("nav.calloff")}</b><span>{t("guides.tellGuests")}</span></Btn>
                    </div>
                    {picks[tour] !== OFF ? null : <div className="row wrap"><span className="grow mut">{t("guides.offNext")}</span><Btn icon="chevron-right" onClick={() => goStaff("calloff", tour)}>{t("guides.toCallOff")}</Btn></div>}
                  </li>
                );
              })}
            </ul>
          )}
        </Sect>
      )}
      {helps.length === 0 || finished ? null : <Say tone="info" icon="users" title={t("guides.alsoHelps", { who, n: helps.length })}>{helps.map((x) => <span key={String(x["id"])}><button type="button" className="bare o-link" onClick={() => goStaff("departure", String(x["id"]))}>{nameOfTour(x)}<Comma />{f.slot(String(x["starts_at"]), String(x["ends_at"]))}</button> </span>)}</Say>}
      <Failed saving={saving} />
      {finished ? <div className="row wrap"><Btn kind="main" onClick={() => goStaff("today")}>{t("guides.toToday")}</Btn><Btn onClick={() => goStaff("guides", id)}>{t("common.close")}</Btn></div> : (
        <div className="row wrap">
          <Btn kind="main" size="big" busy={saving.busy} disabled={!ok || plan === null} onClick={save}>{given.length === 0 ? t("guides.saveDays") : t("guides.handOver", { n: given.length })}</Btn>
          <span className="mut o-note">{given.length < tours.length ? t("guides.restOpen", { n: tours.length - given.length }) : tours.length === 0 ? t("guides.nobodyTold") : t("guides.bothTold", { who })}</span>
        </div>
      )}
    </>
  );
}
