/**
 * Another time or place for a tour with guests on it. How it is now and how it will be, whether they may leave because of it,
 * and the very mail they get, before anybody presses. `rest` is the tour, and after a `-` the day and hour it was dragged to.
 */
import { useMemo, useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { Failed, useKept, useSaving } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Line } from "../../components/tour.tsx";
import { Btn, classes, Say, SelectField, TextField, Tick } from "../../components/ui.tsx";
import { idOf, num, str, yes, type Row } from "../../data/rows.ts";
import { formatFor, instantIn } from "../../i18n/format.ts";
import { Comma, useI18n } from "../../i18n/index.tsx";
import { matchLanguage, SHORT } from "../../i18n/locale.ts";
import { useFormat } from "../../i18n/useFormat.tsx";
import { Page } from "../../staff/Frame.tsx";
import { refusalOf, type StaffPort } from "../../staff/port.ts";
import { aroundTours, askAfterChange, changeTour, endsWith, freeUntil, FREE_FOR, partiesOn, tellAll, untold, type OffTour } from "../../staff/ports/calloff.ts";
import { hhmm, nameOfTour, readPlan, RUNNING, type Plan } from "../../staff/ports/office.ts";
import { changed, goStaff, tell, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { Sect, useLang } from "../office/parts.tsx";
import { boatClash, clashOf, firstName, nameOf, timeTyped } from "../office/plan.ts";
import { Day, Does, joined, lacking, languagesOf, OnlyLook, PhoneList, subjectOf, Texts, useDraft, useSentences } from "./parts.tsx";

const HOUR = 3_600_000;
interface Read { o: OffTour; points: Row[]; broadcasts: Row[] }
async function readChange(port: StaffPort, id: string): Promise<Read | null> {
  const tour = await port.row("departures", id);
  if (tour === null) return null;
  const [around, points, broadcasts] = await Promise.all([aroundTours(port, [tour]), port.rows("meeting_points", { order: "name.asc" }), port.me().can("broadcasts", "read") ? port.rows("broadcasts", { where: [{ column: "departure_id", op: "eq", value: id }] }) : []]);
  return { o: around.tours[0]!, points, broadcasts };
}
interface Draft { day: string; time: string; point: string; big: boolean | null; texts: Record<string, string>; own: boolean; byText: boolean }

/** The sentence each guest reads, in their language, with the days and hours as that language writes them. */
function useChangeText(languages: readonly string[], zone: string, was: { starts: string; point: string }, now: { starts: string; point: string }, until: string | null): Record<string, string> {
  const say = useSentences(languages);
  const moved = Date.parse(was.starts) !== Date.parse(now.starts);
  const place = was.point !== now.point;
  if (!moved && !place) return {};
  const key = moved && place ? "chg.say.both" : moved ? "chg.say.time" : "chg.say.place";
  return Object.fromEntries(languages.map((l) => {
    const f = formatFor(l, zone, "EUR");
    const same = f.dayOf(was.starts) === f.dayOf(now.starts);
    const params = { was: same ? f.time(was.starts) : f.when(was.starts), now: same ? f.time(now.starts) : f.when(now.starts), place: now.point };
    const main = say(key, params)[l]!;
    return [l, main === "" || until === null ? main : `${main} ${say("chg.say.free", { until: f.when(until) })[l]!}`];
  }));
}

export default function Change({ port, rest }: ScreenProps) {
  const { t } = useI18n();
  const version = useStaff((s) => s.version);
  const [, id = rest ?? "", day, time] = /^(.+?)-(\d{4}-\d\d-\d\d)T(\d{4})$/.exec(rest ?? "") ?? [];
  const read = useKept(useAsync(() => readChange(port, id), [port, id, version]));
  const back = () => goStaff("departure", id);
  if (read.status === "loading") return <Page title={t("nav.change")} onBack={back}><Loading /></Page>;
  if (read.status === "error") return <Page title={t("nav.change")} onBack={back}><NotRead error={read.error} onRetry={read.reload} /></Page>;
  if (read.value === null) return <Page title={t("nav.change")} onBack={() => goStaff("week")}><Say tone="info" icon="circle-help">{t("dep.gone")}</Say></Page>;
  const { tour } = read.value.o;
  if (!RUNNING.includes(String(tour["state"])) || Date.parse(String(tour["starts_at"])) <= port.now())
    return <Page title={t("nav.change")} onBack={back}><Say tone="info" icon="clock" title={t("chg.tooLate")}>{t("chg.tooLateSub")}</Say></Page>;
  return <Form key={id} port={port} read={read.value} to={day === undefined || time === undefined ? null : { day, time: `${time.slice(0, 2)}:${time.slice(2)}` }} onBack={back} />;
}

function Form({ port, read, to, onBack }: { port: StaffPort; read: Read; to: { day: string; time: string } | null; onBack: () => void }) {
  const { t, rich, list, locale } = useI18n();
  const f = useFormat();
  const lang = useLang();
  const company = useStaff((s) => s.company);
  const texting = useStaff((s) => s.texts);
  const saving = useSaving();
  const { o, points, broadcasts } = read;
  const { tour } = o;
  const id = String(tour["id"]);
  const parties = partiesOn(o);
  const heard = partiesOn(o, "offered", "awaiting_transfer", "booked", "moving");
  // Saved, and nobody was told: what is left to do is the mail alone.
  const half = untold(tour, broadcasts, heard);
  const old = half ? { starts: str(tour["was_starts_at"]) ?? String(tour["starts_at"]), point: idOf(tour["was_point_id"]) ?? "" } : { starts: String(tour["starts_at"]), point: idOf(tour["meeting_point_id"]) ?? "" };
  const [draft, change, drop] = useDraft<Draft>(`change.${id}`, { day: f.dayOf(String(tour["starts_at"])), time: hhmm(f.time(String(tour["starts_at"]))), point: idOf(tour["meeting_point_id"]) ?? "", big: null, texts: {}, own: false, byText: false, ...(to ?? {}) });
  const [shown, setShown] = useState<string | null>(null);
  const [missed, setMissed] = useState<Row[] | null>(null);
  const typed = timeTyped(draft.time);
  // Left as it is, it stays the very moment it was: a tour made by hand may start between two minutes.
  const [day0, time0] = [f.dayOf(String(tour["starts_at"])), hhmm(f.time(String(tour["starts_at"])))];
  const starts = half || (draft.day === day0 && typed === time0) ? String(tour["starts_at"]) : typed === null || !/^\d{4}-\d\d-\d\d$/.test(draft.day) ? null : instantIn(draft.day, typed, port.zone());
  const point = half ? (idOf(tour["meeting_point_id"]) ?? "") : draft.point;
  const pointName = (which: string) => str(points.find((p) => idOf(p["id"]) === which)?.["name"]) ?? "";
  const now = port.now();
  const next = starts ?? old.starts;
  const far = Math.abs(Date.parse(next) - Date.parse(old.starts));
  const nothing = far === 0 && point === old.point;
  // An hour or more, another day or another place: whoever booked the old one may want out.
  const big = half ? str(tour["free_again_until"]) !== null && Date.parse(String(tour["free_again_until"])) > now : (draft.big ?? (far >= HOUR || point !== old.point));
  const until = big ? (half ? String(tour["free_again_until"]) : freeUntil(next, now)) : null;
  const languages = languagesOf(heard, [tour]);
  const say = useSentences(languages);
  const said = useChangeText(languages, port.zone(), { starts: old.starts, point: pointName(old.point) }, { starts: next, point: pointName(point) }, until);
  const texts = draft.own ? draft.texts : said;
  const look = shown !== null && languages.includes(shown) ? shown : (languages.find((l) => l === locale) ?? languages[0]!);
  const may = port.me().can("departures", "update");
  const day = f.dayOf(next);
  // What else the guide and the boat do on that day.
  const plan = useAsync<Plan | null>(() => (starts === null || nothing || half ? Promise.resolve(null) : readPlan(port, day, day)), [port, day, starts === null || nothing || half]);
  const would = useMemo(() => ({ ...tour, starts_at: next, ends_at: endsWith(tour, next) }), [tour, next]);
  const clash = plan.status !== "ready" || plan.value === null ? null : (() => {
    const guide = idOf(tour["guide_id"]);
    const other = guide === null ? null : clashOf(guide, would, plan.value);
    if (other !== null) return t("chg.guideOut", { who: firstName(nameOf(plan.value.guides, guide)), tour: nameOfTour(other.tour), time: f.time(String(other.tour["starts_at"])) });
    const boat = boatClash(would, plan.value);
    return boat === null ? null : t("chg.boatOut", { tour: nameOfTour(boat), time: f.time(String(boat["starts_at"])) });
  })();
  const past = starts !== null && Date.parse(starts) <= now;
  const suppliers = o.parts.filter((p) => p["source"] === "supplier" && ["asked", "confirmed"].includes(String(p["state"])));
  const asked = [...new Set(suppliers.map((p) => str(p["supplier_name"]) ?? ""))].filter((x) => x !== "");
  const guides = o.guides.map((g) => g.name);
  const subject = subjectOf(languages, (l) => say("chg.subject", { tour: nameOfTour(tour), day: formatFor(l, port.zone(), "EUR").day(old.starts) })[l]!);
  const empty = heard.length > 0 && lacking(languages, texts).length === languages.length;

  const press = () => {
    if (starts === null || past || empty || (nothing && !half)) return;
    void saving.run(async () => {
      if (!half) await changeTour(port, tour, { starts, point: point === "" ? null : point, big, words: joined(languages, texts).slice(0, 500) });
      const told = heard.length === 0 ? null : await tellAll(port, id, { kind: "change", subject, body: joined(languages, texts), byText: draft.byText });
      await askAfterChange(port, id);
      drop();
      tell(heard.length === 0 ? t("chg.doneNobody") : t("chg.done", { n: told?.reached ?? 0 }));
      if (told !== null && told.missed.length > 0) setMissed(told.missed);
      else onBack();
      changed();
    }).then((went) => {
      // The tour may be changed and the mail not out: the page is read again, and goes on from there.
      if (!went) changed();
    });
  };
  if (missed !== null)
    return (
      <Page title={t("nav.change")} onBack={onBack} className="c-off">
        <Say tone="danger" icon="phone" title={t("res.missed", { n: missed.length })}>{t("res.missedSub")}</Say>
        <PhoneList people={missed.map((b) => ({ key: String(b["id"]), name: str(b["buyer_name"]) ?? "", phone: str(b["phone"]) }))} />
        <div><Btn size="big" onClick={onBack}>{t("common.back")}</Btn></div>
      </Page>
    );
  const refused = refusalOf(saving.error);
  const act = <Btn kind="main" size="big" wide icon={heard.length === 0 ? "check" : "send"} busy={saving.busy} disabled={!may || starts === null || past || empty || (nothing && !half)} onClick={press}>{half ? t("chg.tell", { n: heard.length }) : heard.length === 0 ? t("chg.doNobody") : t("chg.do", { n: heard.length })}</Btn>;
  const languageOf = (l: string) => <button type="button" key={l} className={classes("btn pill", l === look && "on")} aria-pressed={l === look} aria-label={lang(l)} onClick={() => setShown(l)}>{SHORT[matchLanguage(l) ?? "en-US"]}</button>;
  return (
    <Page title={t("nav.change")} onBack={onBack} className="c-off">
      <p className="o-17"><b><bdi>{nameOfTour(tour)}</bdi><Comma /><Day>{f.day(old.starts)}</Day></b></p>
      <OnlyLook port={port}>{t("chg.lookOnly")}</OnlyLook>
      <Failed saving={saving} onRetry={press}>{refused?.code === "ROW_CHANGED" ? t("chg.quicker") : refused?.code === "BOOKING_TAKEN" ? t("week.takenNow") : undefined}</Failed>
      {half ? <Say tone="warn" icon="mail-x" title={t("chg.half")}>{t("chg.halfSub", { n: heard.length })}</Say> : null}
      <div className="c-cols two">
        <div className="c-stack wide">
          <div className="c-pair c-was">
            <section><b>{t("chg.was")}</b><br /><Day>{f.day(old.starts)}</Day><Line from={old.starts} to={endsWith(tour, old.starts)} where={pointName(old.point)} /></section>
            <section className={nothing ? "mut" : undefined}><b>{t("chg.new")}</b><br /><Day>{f.day(next)}</Day><Line from={next} to={endsWith(tour, next)} where={pointName(point)} /></section>
          </div>
          {half ? null : (
            <div className="c-pair c-fields">
              <TextField label={t("chg.day")} type="date" value={draft.day} onChange={(e) => change({ day: e.target.value })} />
              <TextField label={t("chg.starts")} inputMode="numeric" value={draft.time} onChange={(e) => change({ time: e.target.value })} error={typed === null ? t("chg.timeBad") : past ? t("week.past") : undefined} />
              <SelectField label={t("chg.point")} value={draft.point} onChange={(e) => change({ point: e.target.value })} options={points.filter((p) => yes(p["active"] ?? true) || idOf(p["id"]) === draft.point).map((p) => ({ value: String(p["id"]), label: str(p["name"]) ?? "" }))} />
            </div>
          )}
          {clash === null ? null : <Say tone="danger" icon="triangle-alert" title={clash}>{t("chg.clashSub")}</Say>}
          {half || parties.length === 0 ? null : (
            <fieldset>
              <legend className="o-17"><b>{t("chg.isBig")}</b></legend>
              <div className="c-kind">
                {([false, true] as const).map((x) => (
                  <label key={String(x)} className={classes(big === x && "on")}>
                    <input type="radio" name="big" className="vh" checked={big === x} onChange={() => change({ big: x })} />
                    <i aria-hidden="true" />
                    <span><b>{t(x ? "chg.big" : "chg.small")}</b><br />{x ? rich("chg.bigSub", { n: <>{FREE_FOR}</>, until: <b className="d">{f.when(freeUntil(next, now))}</b> }) : t("chg.smallSub")}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
        </div>
        <div className="c-stack wide">
          {heard.length === 0 ? null : (
            <Sect title={t("chg.mail")}>
              <div className="c-in c-stack">
                {draft.own ? <Texts languages={[look]} texts={texts} label={t("chg.text")} max={1200} rows={5} onChange={(x) => change({ own: true, texts: { ...texts, ...x } })} /> : (
                  <div className="c-mail" lang={look} dir="auto">
                    <p><b>{t("chg.subjectIs", { subject })}</b></p>
                    <p>{(texts[look] ?? "") === "" ? (nothing ? t("chg.nothing") : t("off.textNone")) : texts[look]}</p>
                    <p>{str(company["name"])}{str(company["phone"]) === null ? null : <><Comma /><bdi dir="ltr">{str(company["phone"])}</bdi></>}</p>
                  </div>
                )}
                {nothing || draft.own ? null : <div><Btn icon="pencil" onClick={() => change({ own: true, texts })}>{t("chg.edit")}</Btn></div>}
                {languages.length > 1 ? <div className="row wrap"><span className="row" role="group" aria-label={t("chg.which")}>{languages.map(languageOf)}</span><span className="mut">{t("chg.both")}</span></div> : null}
                {texting ? <Tick on={draft.byText} onChange={(on) => change({ byText: on })} label={t("write.byText")} sub={t("write.byTextSub")} /> : null}
              </div>
            </Sect>
          )}
          <Sect title={t("off.what")}>
            <ul>
              {heard.length === 0 ? <Does icon="users">{t("week.nobody")}</Does> : <Does icon="users">{t("chg.mailTo", { guests: t("today.guests", { n: heard.reduce((n, b) => n + (num(b["seats"]) ?? 0), 0) }), n: heard.length })}</Does>}
              {parties.length > heard.length ? <Does icon="phone" bad>{t("chg.notMailed", { n: parties.length - heard.length })}</Does> : null}
              {asked.length + guides.length === 0 ? null : <Does icon="handshake">{asked.length > 0 ? t("chg.askedAgain", { n: asked.length, who: list(asked) }) : null}{asked.length > 0 && guides.length > 0 ? " " : null}{guides.length > 0 ? t("off.guides", { n: guides.length, who: list(guides) }) : null}</Does>}
              <Does icon="globe">{t("chg.page")}</Does>
            </ul>
          </Sect>
          <div>{act}</div>
        </div>
      </div>
    </Page>
  );
}
