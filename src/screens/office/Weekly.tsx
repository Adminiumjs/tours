/** Weekly departures: which there are, new ones with everything that comes of them before it is made, and a change or an end from a day on. */
import { useState, type ReactNode } from "react";

import { hrefOf } from "../../app/address.ts";
import type { ScreenProps } from "../../app/staffScreens.ts";
import { Loading, NotRead } from "../../components/States.tsx";
import { Failed, useSaving } from "../../components/saving.tsx";
import { DepRow, StateChip } from "../../components/tour.tsx";
import { Btn, classes, Field, Go, Icon, Say, SelectField } from "../../components/ui.tsx";
import { groupBy, idOf, num, str, yes, type Row } from "../../data/rows.ts";
import { addDays, weekdayMark, weekdayText } from "../../i18n/format.ts";
import { Comma, Run, useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { Page } from "../../staff/Frame.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { changeableFrom, changeWeekly, daysOfSlots, endWeekly, hhmm, makeWeekly, readPlan, staysOn, today, type Plan } from "../../staff/ports/office.ts";
import { changed, goStaff, tell, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { useTyped, whole } from "./fields.tsx";
import { Day, Pills, Sect, useLang } from "./parts.tsx";
import { firstName, languagesOf, mayLead, nameOf, previewOf, timeTyped, WEEKDAYS, weekdayOf, type PreviewDay } from "./plan.ts";
import { liveSlots, useSlotLines } from "./ProgramDays.tsx";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAYS_SHOWN = 21;
/** So many days are named at once; the others behind a press. */
const NAMED = 5;
/** What makes some rows one line: the same tour at the same time with the same guide, for the same stretch. */
const lineOf = (s: Row): string => [s["program_id"], hhmm(s["starts"]), s["guide_id"], s["vehicle_id"], s["language"], s["from_on"], s["until_on"]].join("|");
const spokenBy = (program: Row | undefined): string[] => { const l = languagesOf(program); return l.length === 0 ? ["de-DE"] : l; };

function Weekdays({ list, on, onChange }: { list: readonly string[]; on: readonly string[]; onChange: (v: string[]) => void }) {
  const { t, locale } = useI18n();
  return (
    <fieldset>
      <legend className="lbl">{t("weekly.whichDays")}</legend>
      <div className="o-weekdays">
        {WEEKDAYS.map((w, i) => <Btn key={w} className={on.includes(w) ? "on" : undefined} aria-pressed={on.includes(w)} aria-label={weekdayText(locale, `2027-06-${String(7 + i).padStart(2, "0")}`, "long")} disabled={!list.includes(w)} onClick={() => onChange(on.includes(w) ? on.filter((x) => x !== w) : WEEKDAYS.filter((x) => x === w || on.includes(x)))}>{weekdayMark(locale, `2027-06-${String(7 + i).padStart(2, "0")}`)}</Btn>)}
      </div>
    </fieldset>
  );
}
const DateField = ({ label, value, min, hint, error, onChange }: { label: string; value: string; min?: string; hint?: string; error?: string; onChange: (v: string) => void }) => (
  <Field label={label} hint={hint} error={error}>{(p) => <input type="date" {...p} value={value} min={min} onChange={(e) => onChange(e.target.value)} />}</Field>
);

/** Three weeks as a calendar: what each day gets, and why one gets nothing. */
function Calendar({ days, guides }: { days: readonly PreviewDay[]; guides: readonly Row[] }) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const shown = days.slice(0, DAYS_SHOWN);
  if (shown.length === 0) return null;
  const lead = WEEKDAYS.indexOf(weekdayOf(shown[0]!.day) as "mon");
  const cells: (PreviewDay | null)[] = [...Array<null>(lead).fill(null), ...shown];
  while (cells.length % 7 !== 0) cells.push(null);
  const who = (id: string | null) => firstName(nameOf(guides, id));
  const word = (x: PreviewDay["times"][number]): ReactNode => {
    switch (x.state) {
      case "made": case "no-guide": return null;
      case "away": return <> <b className="wrn">{t("weekly.off", { who: who(x.guide) })}</b></>;
      case "guide-busy": return <> <b className="bad">{t("weekly.busy", { who: who(x.guide) })}</b></>;
      case "boat-out": return <> <b className="bad">{t("weekly.boatOut")}</b></>;
    }
  };
  return (
    <div className="o-cal" role="list" aria-label={t("weekly.calendar")}>
      {WEEKDAYS.map((w, i) => <span key={w} className="wd" role="presentation">{weekdayMark(locale, `2027-06-${String(7 + i).padStart(2, "0")}`)}</span>)}
      {cells.map((d, i) => {
        const edge = classes("o-cell", i % 7 === 6 && "o-end", i >= cells.length - 7 && "low", d === null && "void", d !== null && d.closed !== null && "shut");
        if (d === null) return <span key={`v${String(i)}`} className={edge} role="presentation" />;
        return (
          <div key={d.day} role="listitem" className={edge}>
            <b><span aria-hidden="true">{Number(d.day.slice(8))}</span><span className="vh">{f.day(d.day)}</span></b>
            {d.closed !== null ? <span title={d.closed}>{t("weekly.closed")}</span> : d.times.map((x) => <span key={x.starts}><bdi dir="ltr" className={x.state === "guide-busy" || x.state === "boat-out" ? "o-gone" : undefined}>{x.starts}</bdi>{word(x)}</span>)}
          </div>
        );
      })}
    </div>
  );
}

const Figure = ({ n, children, bad = false }: { n: number; children: ReactNode; bad?: boolean }) => <p><b className={bad ? "bad" : undefined}>{n}</b>{children}</p>;

/** Who may lead a tour, for each time of its own. */
function guideOptions(plan: Plan, program: Row | undefined): Row[] {
  return plan.guides.filter((g) => yes(g["active"]) && (program === undefined || mayLead(g["id"], program["id"], plan.leads)));
}

function Make({ port, plan: first, programId }: { port: StaffPort; plan: Plan; programId: string | null }) {
  const { t, list } = useI18n();
  const f = useFormat();
  const lang = useLang();
  const company = useStaff((s) => s.company);
  const saving = useSaving();
  const now = today(port);
  const programs = first.programs.filter((p) => p["state"] !== "ended");
  const usual = programs.find((p) => p["id"] === programId) ?? (programs.length === 1 ? programs[0] : undefined);
  const [v, set] = useTyped({
    program: idOf(usual?.["id"]) ?? "", weekdays: [] as string[], times: [] as string[], typing: null as string | null, guides: {} as Record<string, string>,
    from: addDays(now, 1), until: "", vehicle: "", places: String(num(usual?.["places"]) ?? 20), language: spokenBy(usual)[0]!,
  });
  const [done] = useState(() => new Set<string>());
  const program = programs.find((p) => p["id"] === v.program);
  const weeksAhead = num(company["weeks_ahead"]) ?? 12;
  const reach = addDays(now, weeksAhead * 7);
  const datesOk = DAY.test(v.from) && (v.until === "" || (DAY.test(v.until) && v.until >= v.from));
  const plan = useAsync(() => (datesOk ? readPlan(port, v.from < now ? now : v.from, v.until !== "" && v.until < reach ? v.until : reach) : Promise.resolve(first)), [port, datesOk, v.from, v.until, now, reach]);
  const there = plan.status === "ready" ? plan.value : first;
  const guides = guideOptions(there, program);
  const guideAt = (starts: string): string | null => { const g = v.guides[starts] ?? ""; return guides.some((x) => x["id"] === g) ? g : null; };
  const places = whole(v.places, 1, 2000);
  const times = [...v.times].sort();
  const p = previewOf({ weekdays: v.weekdays, times: times.map((starts) => ({ starts, guide: guideAt(starts) })), from: v.from, until: v.until === "" ? null : v.until, minutes: num(program?.["minutes"]) ?? 60, vehicle: v.vehicle === "" ? null : v.vehicle, today: now, weeksAhead, zone: port.zone() }, there);
  const asked = program !== undefined && v.weekdays.length > 0 && times.length > 0 && datesOk;
  // Beyond what is made now, the plan still stands: the tours come each night, so a start far off is no mistake.
  const later = asked && v.from > reach;
  const nothing = asked && !later && p.made === 0;
  const addTime = () => {
    const x = v.typing === null ? null : timeTyped(v.typing);
    if (x !== null) set({ times: v.times.includes(x) ? v.times : [...v.times, x], guides: v.times.length === 0 ? v.guides : { ...v.guides, [x]: v.guides[x] ?? v.guides[v.times.at(-1)!] ?? "" }, typing: null });
  };
  const awayNames = [...new Set(p.days.flatMap((d) => (d.closed === null ? d.times.filter((x) => x.state === "away").map((x) => firstName(nameOf(there.guides, x.guide))) : [])))];
  const weekdayMissing = nothing && p.all === 0;
  return (
    <div className="o-weekly">
      <div>
        <Pills label={t("weekly.whichTour")} list={programs.map((x) => ({ value: String(x["id"]), label: str(x["name"]) ?? "" }))} value={v.program} onPick={(id) => { const x = programs.find((y) => y["id"] === id); set({ program: id, places: String(num(x?.["places"]) ?? 20), language: spokenBy(x)[0]! }); }} />
        <Weekdays list={WEEKDAYS} on={v.weekdays} onChange={(weekdays) => set({ weekdays })} />
        <fieldset>
          <legend className="lbl">{t("weekly.whichTimes")}</legend>
          <div className="o-pills">
            {times.map((x) => <Btn key={x} className="pill on" icon="x" aria-label={t("weekly.dropTime", { time: x })} onClick={() => set({ times: v.times.filter((y) => y !== x) })}>{x}</Btn>)}
            {v.typing === null ? <Btn className="pill" icon="plus" onClick={() => set({ typing: "" })}>{t(times.length === 0 ? "weekly.aTime" : "weekly.anotherTime")}</Btn> : (
              <span className="row"><input autoFocus className="o-time" inputMode="numeric" placeholder="10:00" aria-label={t("weekly.time")} value={v.typing} aria-invalid={(v.typing !== "" && timeTyped(v.typing) === null) || undefined} onChange={(e) => set({ typing: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTime(); } }} /><Btn disabled={timeTyped(v.typing) === null} onClick={addTime}>{t("weekly.addTime")}</Btn></span>
            )}
          </div>
        </fieldset>
        <div className="o-pair">
          <DateField label={t("weekly.from")} value={v.from} min={now} onChange={(from) => set({ from })} />
          <DateField label={t("weekly.untilWord")} value={v.until} min={v.from} hint={v.until === "" ? t("weekly.noEndHint", { n: weeksAhead }) : undefined} error={v.until !== "" && v.until < v.from ? t("weekly.endBefore") : undefined} onChange={(until) => set({ until })} />
        </div>
        <div className="o-pair">
          {(times.length === 0 ? [""] : times).map((x) => <SelectField key={x} label={times.length < 2 ? t("dep.guide") : t("weekly.guideAt", { time: x })} value={guideAt(x) ?? ""} onChange={(e) => set({ guides: { ...v.guides, [x]: e.target.value } })} options={[{ value: "", label: t("weekly.noGuideYet") }, ...guides.map((g) => ({ value: String(g["id"]), label: str(g["name"]) ?? "" }))]} />)}
          {there.vehicles.length === 0 ? null : <SelectField label={t("dep.boat")} value={v.vehicle} onChange={(e) => set({ vehicle: e.target.value })} options={[{ value: "", label: t("weekly.onFoot") }, ...there.vehicles.filter((x) => yes(x["active"])).map((x) => ({ value: String(x["id"]), label: str(x["name"]) ?? "" }))]} />}
          <Field label={t("programs.placesWord")} error={places === null ? t("programs.numberBad") : undefined}>{(x) => <input inputMode="numeric" {...x} value={v.places} onChange={(e) => set({ places: e.target.value })} />}</Field>
          <SelectField label={t("common.language")} value={v.language} onChange={(e) => set({ language: e.target.value })} options={spokenBy(program).map((l) => ({ value: l, label: lang(l) }))} />
        </div>
      </div>
      <section className="rule" aria-live="polite">
        <h2>{t("weekly.comes")}</h2>
        {!asked ? <p className="mut">{t("weekly.pickFirst")}</p> : later ? <p>{t("weekly.later", { day: f.day(v.from), n: weeksAhead })}</p> : nothing ? (
          <Say tone="danger" icon="circle-x" title={t("weekly.nothing")}>{weekdayMissing ? t("weekly.noSuchDay", { from: f.day(v.from), to: f.day(p.last) }) : p.onClosed === p.all ? t("weekly.allClosed") : t("weekly.allTaken")}</Say>
        ) : (
          <>
            <div className="o-figs">
              <Figure n={p.aWeek}>{t("weekly.aWeek")}</Figure>
              <Figure n={p.all}>{t("weekly.until", { day: f.day(p.last) })}</Figure>
              {p.onClosed === 0 ? null : <Figure n={p.onClosed}>{t("weekly.onClosed", { n: p.closedDays })}</Figure>}
              {p.noGuide + p.away === 0 ? null : <Figure bad n={p.noGuide + p.away}>{t("weekly.withoutGuide")}</Figure>}
              {p.busy + p.boatOut === 0 ? null : <Figure bad n={p.busy + p.boatOut}>{t("weekly.taken")}</Figure>}
            </div>
            {p.away === 0 ? null : <Say tone="warn" icon="triangle-alert" title={t("weekly.awayThen", { who: list(awayNames) })}>{t("weekly.awaySub", { n: p.away })}</Say>}
            {p.busy === 0 ? null : <Say tone="danger" icon="circle-x" title={t("weekly.busyThen", { n: p.busy })}>{t("weekly.busySub")}</Say>}
            {p.boatOut === 0 ? null : <Say tone="danger" icon="circle-x" title={t("weekly.boatThen", { n: p.boatOut })}>{t("weekly.boatSub")}</Say>}
            {v.until === "" ? <Say tone="n" icon="info">{t("weekly.noEnd")}</Say> : null}
            {p.days.length > DAYS_SHOWN ? <p><b>{t("weekly.firstThree")}</b></p> : null}
            <Calendar days={p.days} guides={there.guides} />
          </>
        )}
        <Failed saving={saving}>{done.size > 0 ? t("weekly.halfDone") : undefined}</Failed>
        <div className="row wrap">
          <Btn kind="main" size="big" busy={saving.busy} disabled={!asked || nothing || places === null || plan.status !== "ready"} onClick={() => void saving.run(async () => {
            await makeWeekly(port, { program: program!, weekdays: v.weekdays, times: times.map((starts) => ({ starts, guide: guideAt(starts) })), from: v.from, until: v.until === "" ? null : v.until, vehicle: v.vehicle === "" ? null : v.vehicle, places: places!, language: v.language }, done);
            tell(t("weekly.made", { tour: str(program!["name"]) ?? "" }));
            changed();
            goStaff("week", v.from);
          })}>{asked && !later && !nothing ? t("weekly.makeN", { n: p.made }) : t("weekly.make")}</Btn>
          {asked && !nothing ? <span className="mut">{t(program["state"] === "on_sale" ? "weekly.atOnce" : "weekly.onceOnSale")}</span> : null}
        </div>
      </section>
    </div>
  );
}

/** Another time, guide, boat or number from a day on, or the end: what guests have booked stays as it is. */
function Edit({ port, plan, slots, id }: { port: StaffPort; plan: Plan; slots: readonly Row[]; id: string }) {
  const { t, list } = useI18n();
  const f = useFormat();
  const lang = useLang();
  const saving = useSaving();
  const now = today(port);
  const slot = slots.find((s) => s["id"] === id)!;
  const line = slots.filter((s) => lineOf(s) === lineOf(slot) && num(s["places"]) === num(slot["places"]) && yes(s["active"]));
  const program = plan.programs.find((p) => p["id"] === slot["program_id"]);
  const [ending, setEnding] = useState(false);
  const [open, setOpen] = useState(false);
  const was = { starts: hhmm(slot["starts"]), guide: idOf(slot["guide_id"]) ?? "", vehicle: idOf(slot["vehicle_id"]) ?? "", places: String(num(slot["places"]) ?? ""), language: str(slot["language"]) ?? "de-DE" };
  const [v, set] = useTyped({ ...was, weekdays: WEEKDAYS.filter((w) => line.some((s) => s["weekday"] === w)) as string[], from: addDays(changeableFrom(port, line), 1), last: addDays(now, 6) });
  const chosen = line.filter((s) => v.weekdays.includes(String(s["weekday"])));
  const from = ending ? (DAY.test(v.last) ? addDays(v.last, 1) : "") : DAY.test(v.from) ? v.from : "";
  const first = changeableFrom(port, chosen);
  const ids = chosen.map((s) => String(s["id"])).join(",");
  const tours = useAsync(() => (from === "" || ids === "" ? Promise.resolve([]) : daysOfSlots(port, ids.split(","), from)), [port, ids, from]);
  const starts = timeTyped(v.starts);
  const places = whole(v.places, 1, 2000);
  const guides = guideOptions(plan, program);
  const who = (g: string) => (g === "" ? t("weekly.nobody") : firstName(nameOf(plan.guides, g)));
  const boat = (b: string) => (b === "" ? t("weekly.onFoot") : (nameOf(plan.vehicles, b) ?? ""));
  const other = (a: string, b: string) => t("weekly.instead", { now: a, before: b });
  const news = [
    starts !== null && starts !== was.starts ? other(starts, was.starts) : null,
    v.guide !== was.guide ? other(who(v.guide), who(was.guide)) : null,
    v.vehicle !== was.vehicle ? other(boat(v.vehicle), boat(was.vehicle)) : null,
    places !== null && String(places) !== was.places ? t("weekly.placesInstead", { now: places, before: Number(was.places) }) : null,
    v.language !== was.language ? other(lang(v.language), lang(was.language)) : null,
  ].filter((x) => x !== null);
  const values: Row = { ...(starts === was.starts ? {} : { starts }), ...(v.guide === was.guide ? {} : { guide_id: v.guide === "" ? null : v.guide }), ...(v.vehicle === was.vehicle ? {} : { vehicle_id: v.vehicle === "" ? null : v.vehicle }), ...(String(places) === was.places ? {} : { places }), ...(v.language === was.language ? {} : { language: v.language }) };
  const back = () => goStaff("weekly");
  /** The days that do not simply follow, each with what happens to it. */
  const stays = (tours.status === "ready" ? tours.value : []).flatMap((tour) => {
    if (tour["state"] === "called_off") return ending ? [] : [{ tour, words: t("weekly.offStays") }];
    if (ending) return (num(tour["booked"]) ?? 0) > 0 ? [{ tour, words: t("weekly.staysWhole") }] : [];
    const kept = staysOn(tour, values);
    const says = { starts: f.time(String(tour["starts_at"])), language: lang(str(tour["language"]) ?? ""), guide_id: who(idOf(tour["guide_id"]) ?? ""), vehicle_id: boat(idOf(tour["vehicle_id"]) ?? ""), places: t("weekly.placesOf", { n: num(tour["places"]) ?? 0 }) };
    return kept.length === 0 ? [] : [{ tour, words: kept.length === Object.keys(values).length ? t("weekly.staysWhole") : t("weekly.keeps", { what: list(kept.map((c) => says[c])) }) }];
  });
  const booked = stays.reduce((n, { tour }) => n + (tour["state"] === "called_off" ? 0 : (num(tour["booked"]) ?? 0)), 0);
  const can = chosen.length > 0 && from !== "" && tours.status === "ready" && (ending || (news.length > 0 && starts !== null && places !== null && v.from >= first));
  return (
    <div className="o-weekly">
      <div>
        <p className="o-17"><b><bdi>{str(program?.["name"])}</bdi></b> {was.starts}</p>
        <Pills hidden label={t("weekly.whatToDo")} list={[{ value: "change", label: t("weekly.changeIt") }, { value: "end", label: t("weekly.endIt") }]} value={ending ? "end" : "change"} onPick={(x) => { setEnding(x === "end"); setOpen(false); }} />
        <Weekdays list={line.map((s) => String(s["weekday"]))} on={v.weekdays} onChange={(weekdays) => set({ weekdays })} />
        {ending ? <DateField label={t("weekly.lastDay")} value={v.last} min={addDays(now, -1)} onChange={(last) => set({ last })} /> : (
          <>
            <div className="o-pair">
              <DateField label={t("weekly.fromDay")} value={v.from} min={first} hint={first > now ? t("weekly.notBefore", { day: f.day(first) }) : undefined} error={v.from !== "" && v.from < first ? t("weekly.tooEarly", { day: f.day(first) }) : undefined} onChange={(x) => set({ from: x })} />
              <Field label={t("weekly.time")} error={starts === null ? t("weekly.timeBad") : undefined}>{(x) => <input inputMode="numeric" {...x} value={v.starts} onChange={(e) => set({ starts: e.target.value })} />}</Field>
              <SelectField label={t("dep.guide")} value={v.guide} onChange={(e) => set({ guide: e.target.value })} options={[{ value: "", label: t("weekly.noGuideYet") }, ...plan.guides.filter((g) => guides.includes(g) || g["id"] === was.guide).map((g) => ({ value: String(g["id"]), label: str(g["name"]) ?? "" }))]} />
              {plan.vehicles.length === 0 ? null : <SelectField label={t("dep.boat")} value={v.vehicle} onChange={(e) => set({ vehicle: e.target.value })} options={[{ value: "", label: t("weekly.onFoot") }, ...plan.vehicles.filter((x) => yes(x["active"]) || x["id"] === was.vehicle).map((x) => ({ value: String(x["id"]), label: str(x["name"]) ?? "" }))]} />}
              <Field label={t("programs.placesWord")} error={places === null ? t("programs.numberBad") : undefined}>{(x) => <input inputMode="numeric" {...x} value={v.places} onChange={(e) => set({ places: e.target.value })} />}</Field>
              <SelectField label={t("common.language")} value={v.language} onChange={(e) => set({ language: e.target.value })} options={[...new Set([was.language, ...spokenBy(program)])].map((l) => ({ value: l, label: lang(l) }))} />
            </div>
          </>
        )}
      </div>
      <section className="rule" aria-live="polite">
        <h2>{t("weekly.comes")}</h2>
        {chosen.length === 0 ? <p className="mut">{t("weekly.pickDay")}</p> : !ending && news.length === 0 ? <p className="mut">{t("weekly.noChange")}</p> : (
          <>
            <div>
              <h3 className="o-say-h">{ending ? t("weekly.endAfter", { tour: str(program?.["name"]) ?? "", time: was.starts, day: DAY.test(v.last) ? f.day(v.last) : "" }) : f.run(t("weekly.fromThen", { day: from === "" ? "" : f.day(from) }), list(news))}</h3>
              <p className="o-17">{t(ending ? "weekly.quietly" : "weekly.earlierStay")}</p>
            </div>
            {tours.status !== "ready" ? <Loading /> : stays.length === 0 ? <p>{t("weekly.allFollow")}</p> : (
              <Say tone={ending ? "info" : "warn"} icon="users" title={ending ? t("weekly.stay", { n: stays.length }) : t("weekly.someStay", { n: stays.length })} act={stays.length <= NAMED ? undefined : <Btn aria-expanded={open} onClick={() => setOpen(!open)}>{t(open ? "weekly.hide" : "weekly.show", { n: stays.length })}</Btn>}>{ending ? t("weekly.staySub") : <Run>{booked === 0 ? null : t("weekly.haveBooked", { n: booked })}{t("weekly.oneADay")}</Run>}</Say>
            )}
            {stays.length === 0 ? null : <ul className="o-deps">{(open ? stays : stays.slice(0, NAMED)).map(({ tour: x, words }) => <li key={String(x["id"])}><Go className="o-go" href={hrefOf("departure", String(x["id"]))} onGo={() => goStaff("departure", String(x["id"]))}><DepRow starts={String(x["starts_at"])} title={<Day>{f.day(String(x["starts_at"]))}</Day>} chip={<StateChip of="departures" state={String(x["state"])} />}><Run>{words}{x["state"] === "called_off" ? null : t("office.nOf", { n: num(x["booked"]) ?? 0, of: num(x["places"]) ?? 0 })}</Run></DepRow></Go></li>)}</ul>}
          </>
        )}
        <Failed saving={saving} />
        <div><Btn kind="main" size="big" busy={saving.busy} disabled={!can} onClick={() => void saving.run(async () => {
          const left: Row[] = [];
          if (ending) await endWeekly(port, chosen, v.last);
          else for (const s of chosen) await changeWeekly(port, s, v.from, values, left);
          tell(left.length === 0 ? t(ending ? "weekly.ended" : "weekly.changed") : t("weekly.changedBut", { days: list(left.map((x) => f.day(String(x["starts_at"])))) }));
          changed();
          back();
        })}>{ending ? t("weekly.endIt") : from === "" ? t("weekly.changeIt") : t("weekly.changeFrom", { day: f.day(from) })}</Btn></div>
      </section>
    </div>
  );
}

function List({ port, slots, plan }: { port: StaffPort; slots: readonly Row[]; plan: Plan }) {
  const { t } = useI18n();
  const lines = useSlotLines(plan.guides);
  const of = groupBy(liveSlots(slots, today(port)), "program_id");
  const programs = plan.programs.filter((p) => of.has(String(p["id"])));
  if (programs.length === 0) return <Say tone="n" icon="calendar-days" title={t("weekly.none")} act={port.me().can("departure_slots", "create") ? <Btn kind="main" icon="plus" onClick={() => (plan.programs.length === 0 ? goStaff("program", "new") : goStaff("weekly", "new"))}>{t(plan.programs.length === 0 ? "programs.new" : "week.new")}</Btn> : undefined}>{t(plan.programs.length === 0 ? "weekly.tourFirst" : "programs.noWeeklySub")}</Say>;
  return (
    <>
      {programs.map((p) => (
        <Sect key={String(p["id"])} title={<bdi>{str(p["name"])}</bdi>}>
          <ul className="o-lines">{lines(of.get(String(p["id"]))!).map((l) => <li key={l.key}><Go className="o-line" href={hrefOf("weekly", l.id)} onGo={() => goStaff("weekly", l.id)}><b className="t o-17">{l.starts}</b><span className="grow"><b>{l.days}</b><br /><span className="mut">{l.guide === "" ? t("weekly.noGuide") : l.guide}<Comma />{l.span}</span></span><Icon name="chevron-right" size={20} /></Go></li>)}</ul>
        </Sect>
      ))}
    </>
  );
}

export default function Weekly({ port, rest }: ScreenProps) {
  const { t } = useI18n();
  const version = useStaff((s) => s.version);
  const now = today(port);
  const read = useAsync(async () => ({ plan: await readPlan(port, now, addDays(now, 27)), slots: await port.rows("departure_slots", { order: "starts.asc" }) }), [port, now, version]);
  const fresh = rest !== null && /^new(-|$)/.test(rest);
  const slot = rest !== null && !fresh && read.status === "ready" ? read.value.slots.find((s) => s["id"] === rest) : undefined;
  const may = port.me().can("departure_slots", "create");
  const title = fresh ? t("week.new") : slot !== undefined ? t("weekly.change") : t("nav.weekly");
  return (
    <Page title={title} onBack={() => (rest === null ? goStaff("week") : fresh && rest !== "new" ? goStaff("program", `days-${rest.slice(4)}`) : slot !== undefined ? goStaff("weekly") : goStaff("week"))} actions={rest === null && may ? <Btn kind="main" icon="plus" onClick={() => goStaff("weekly", "new")}>{t("week.new")}</Btn> : undefined} className={rest === null ? "o-list" : "o-weeklies"}>
      {read.status === "loading" ? <Loading /> : read.status === "error" ? <NotRead error={read.error} onRetry={read.reload} /> : fresh ? (
        read.value.plan.programs.every((p) => p["state"] === "ended") ? <List port={port} slots={[]} plan={{ ...read.value.plan, programs: [] }} /> : <Make key={rest} port={port} plan={read.value.plan} programId={rest === "new" ? null : rest!.slice(4)} />
      ) : slot !== undefined && may ? <Edit key={rest} port={port} plan={read.value.plan} slots={read.value.slots} id={rest!} /> : (
        <>{rest !== null && slot === undefined ? <Say tone="info" icon="info" title={t("weekly.goneNow")} /> : null}<List port={port} slots={read.value.slots} plan={read.value.plan} /></>
      )}
    </Page>
  );
}
