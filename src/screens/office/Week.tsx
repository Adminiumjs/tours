/** The week: hours down and days across, each tour with its line at its edge. Where there is no room for hours, the days as lists. */
import { useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";

import { hrefOf } from "../../app/address.ts";
import type { ScreenProps } from "../../app/staffScreens.ts";
import { Failed, useEvery, useKept, useSaving } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Btn, classes, Go, Say } from "../../components/ui.tsx";
import { groupBy, idOf, num, str, yes, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { addDays, instantIn, mondayOf, weekFrom } from "../../i18n/format.ts";
import { useFormat } from "../../i18n/useFormat.tsx";
import { Page } from "../../staff/Frame.tsx";
import { hhmm, moveTour, nameOfTour, readPlan, type Plan } from "../../staff/ports/office.ts";
import { changed, goStaff, tell, useStaff } from "../../staff/state.ts";
import { refusalOf } from "../../staff/port.ts";
import { useAsync } from "../../state/useAsync.ts";
import { useMedia } from "../../state/useMedia.ts";
import { boatClash, clashOf, dayPart, firstName, minutesOf, nameOf, troublesOf, type Clash } from "./plan.ts";
import { Day, Dot, Step, Time, useTrouble } from "./parts.tsx";

const HOUR = 60;
const TOP = 8;
/** A tour let go on another day or hour, and what is in its way there. */
interface Moved { tour: Row; day: string; starts: string; ends: string; boat: Row | null; guide: Clash | null; parties: number; past: boolean }
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** What every drawing of a tour says of it. */
function useTour(plan: Plan, knows: boolean) {
  const { t } = useI18n();
  const f = useFormat();
  const trouble = useTrouble(plan.guides);
  return (tour: Row) => {
    const off = tour["state"] === "called_off";
    const marks = troublesOf(tour, plan, f.dayOf, knows).map(trouble);
    const guide = firstName(nameOf(plan.guides, tour["guide_id"]));
    const many = yes(tour["private"]) && (num(tour["booked"]) ?? 0) === 0 ? t("week.private") : t("office.nOf", { n: num(tour["booked"]) ?? 0, of: num(tour["places"]) ?? 0 });
    return { off, marks, guide, many, name: nameOfTour(tour), time: f.time(String(tour["starts_at"])) };
  };
}
const minutesIn = (f: ReturnType<typeof useFormat>, at: unknown) => minutesOf(f.time(String(at)));

/** Side by side where two run at once: each group of tours that meet shares the width of the day. */
function lanesOf(tours: readonly Row[]): Map<Row, [lane: number, of: number]> {
  const out = new Map<Row, [number, number]>();
  let group: { row: Row; lane: number; end: number }[] = [];
  let until = 0;
  const close = () => {
    const of = Math.max(...group.map((g) => g.lane)) + 1;
    for (const g of group) out.set(g.row, [g.lane, of]);
    group = [];
  };
  for (const row of [...tours].sort((a, b) => Date.parse(String(a["starts_at"])) - Date.parse(String(b["starts_at"])))) {
    const [from, end] = [Date.parse(String(row["starts_at"])), Date.parse(String(row["ends_at"]))];
    if (group.length > 0 && from >= until) close();
    let lane = 0;
    while (group.some((g) => g.lane === lane && g.end > from)) lane += 1;
    group.push({ row, lane, end });
    until = Math.max(group.length === 1 ? 0 : until, end);
  }
  if (group.length > 0) close();
  return out;
}

function Hours({ days, plan, knows, mayMove, shown, onMoved }: { days: readonly string[]; plan: Plan; knows: boolean; mayMove: boolean; shown: (tour: Row) => boolean; onMoved: (tour: Row, day: string, starts: string) => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const now = useStaff((s) => s.port)!.now();
  const today = f.dayOf(new Date(now).toISOString());
  const about = useTour(plan, knows);
  const grid = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ tour: Row; day: string; at: number } | null>(null);
  const held = useRef<{ tour: Row; x: number; y: number; grab: number; moving: boolean } | null>(null);
  const pressed = useRef(false);
  const tours = plan.tours.filter((x) => days.includes(f.dayOf(String(x["starts_at"]))) && shown(x));
  const byDay = groupBy(tours.map((x) => ({ row: x, day: f.dayOf(String(x["starts_at"])) })) as unknown as Row[], "day") as unknown as Map<string, { row: Row }[]>;
  const missed = plan.refusals.flatMap((r) => {
    const slot = plan.refusedSlots.find((s) => idOf(s["id"]) === idOf(r["slot_id"]));
    return slot === undefined || !days.includes(dayPart(r["slot_on"])) ? [] : [{ refusal: r, slot, day: dayPart(r["slot_on"]) }];
  });
  const first = Math.min(10, ...tours.map((x) => Math.floor(minutesIn(f, x["starts_at"]) / 60)), ...missed.map((m) => Math.floor(minutesOf(hhmm(m.slot["starts"])) / 60)));
  const last = Math.max(20, ...tours.map((x) => Math.ceil((minutesIn(f, x["starts_at"]) + (Date.parse(String(x["ends_at"])) - Date.parse(String(x["starts_at"]))) / 60_000) / 60)));
  const end = Math.min(24, last);
  const top = (minutes: number) => ((minutes - first * 60) * HOUR) / 60 + TOP;

  const down = (e: PointerEvent, tour: Row) => {
    pressed.current = false;
    if (!mayMove || e.pointerType === "touch" || e.button !== 0 || !["planned", "to_decide", "going"].includes(String(tour["state"])) || Date.parse(String(tour["starts_at"])) <= now) return;
    held.current = { tour, x: e.clientX, y: e.clientY, grab: e.clientY - e.currentTarget.getBoundingClientRect().top, moving: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const place = (e: PointerEvent): { day: string; at: number } | null => {
    const cols = [...(grid.current?.querySelectorAll<HTMLElement>("[data-day]") ?? [])];
    const col = cols.find((c) => { const r = c.getBoundingClientRect(); return e.clientX >= r.left && e.clientX < r.right; });
    if (col === undefined || held.current === null) return null;
    const y = e.clientY - held.current.grab - col.getBoundingClientRect().top - TOP;
    const at = Math.round((y * 60) / HOUR / 15) * 15 + first * 60;
    return { day: col.dataset["day"]!, at: Math.max(0, Math.min(23 * 60 + 45, at)) };
  };
  const move = (e: PointerEvent) => {
    const h = held.current;
    if (h === null) return;
    if (!h.moving && Math.hypot(e.clientX - h.x, e.clientY - h.y) < 7) return;
    h.moving = pressed.current = true;
    const to = place(e);
    if (to !== null) setDrag({ tour: h.tour, ...to });
  };
  const up = () => {
    const h = held.current;
    held.current = null;
    if (h?.moving === true && drag !== null) onMoved(h.tour, drag.day, `${String(Math.floor(drag.at / 60)).padStart(2, "0")}:${String(drag.at % 60).padStart(2, "0")}`);
    setDrag(null);
  };

  const block = (tour: Row, [lane, of]: [number, number], ghost: { at: number } | null = null) => {
    const id = String(tour["id"]);
    const say = about(tour);
    const at = ghost?.at ?? minutesIn(f, tour["starts_at"]);
    const long = (Date.parse(String(tour["ends_at"])) - Date.parse(String(tour["starts_at"]))) / 60_000;
    const style = { "--at": `${String(top(at))}px`, "--long": `${String(Math.max(44, (long * HOUR) / 60 - 4))}px`, "--lane": lane, "--of": of } as CSSProperties;
    const cls = classes("w-tour", say.off && "off", say.marks.length > 0 && "red", ghost !== null && "ghost", ghost === null && drag?.tour === tour && "gone");
    const inside = (
      <>
        <span className="w-line" aria-hidden="true"><i /><b /><u /></span>
        <Time>{ghost === null ? say.time : `${String(Math.floor(at / 60)).padStart(2, "0")}:${String(at % 60).padStart(2, "0")}`}</Time>
        <b className="w-name"><bdi>{say.name}</bdi></b>
        {say.off ? <span className="bad">{t("departures.called_off")}</span> : <>{say.guide === "" ? null : <bdi>{say.guide}</bdi>}<span>{say.many}</span>{say.marks.map((m) => <span key={m} className="bad">{m}</span>)}</>}
      </>
    );
    if (ghost !== null) return <div key="ghost" className={cls} style={style} aria-hidden="true">{inside}</div>;
    return (
      <Go key={id} href={hrefOf("departure", id)} className={cls} style={style} draggable={false} onGo={() => { if (!pressed.current) goStaff("departure", id); }} onPointerDown={(e) => down(e, tour)} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { held.current = null; setDrag(null); }}>
        {inside}
      </Go>
    );
  };
  return (
    <div className="w-grid" ref={grid} style={{ "--hours": end - first } as CSSProperties}>
      <span />
      {days.map((d) => <div key={d} className="w-head"><b className={d === today ? "now" : undefined}><Day>{f.day(d)}</Day></b>{d === today ? <span className="sm"> {t("common.today")}</span> : null}</div>)}
      <div className="w-hours" aria-hidden="true">{Array.from({ length: end - first }, (_, i) => <span key={i} style={{ top: i * HOUR - 2 }} className="sm mut">{`${String(first + i)}:00`}</span>)}</div>
      {days.map((d) => {
        const mine = (byDay.get(d) ?? []).map((x) => x.row);
        const lanes = lanesOf(mine);
        const shut = plan.closures.find((c) => dayPart(c["from_on"]) <= d && d <= dayPart(c["to_on"]));
        return (
          <div key={d} className="w-day" data-day={d}>
            {shut === undefined ? null : <div className="w-shut"><b>{t("week.closed")}</b><br /><bdi>{str(shut["reason"])}</bdi></div>}
            {mine.map((x) => block(x, lanes.get(x)!))}
            {missed.filter((m) => m.day === d).map((m) => (
              <div key={String(m.refusal["id"])} className="w-missed" style={{ "--at": `${String(top(minutesOf(hhmm(m.slot["starts"]))))}px` } as CSSProperties}>
                <Time>{hhmm(m.slot["starts"])}</Time><b><bdi>{nameOf(plan.programs, m.slot["program_id"])}</bdi></b><span className="bad">{t("week.notMade")}</span><span>{t(`plan.because.${String(m.refusal["reason"])}` as "plan.because.other")}</span>
              </div>
            ))}
            {drag?.day === d ? block(drag.tour, [mine.some((x) => x !== drag.tour) ? 1 : 0, mine.some((x) => x !== drag.tour) ? 2 : 1], { at: drag.at }) : null}
          </div>
        );
      })}
    </div>
  );
}

/** The days as lists. The arrows go from tour to tour and from day to day, as in a timetable. */
function Lists({ days, plan, knows, shown }: { days: readonly string[]; plan: Plan; knows: boolean; shown: (tour: Row) => boolean }) {
  const { t } = useI18n();
  const f = useFormat();
  const about = useTour(plan, knows);
  const now = useStaff((s) => s.port)!.now();
  const box = useRef<HTMLDivElement>(null);
  const key = (e: KeyboardEvent) => {
    const here = (e.target as HTMLElement).closest("a");
    if (here === null || !["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight"].includes(e.key)) return;
    e.preventDefault();
    const all = [...box.current!.querySelectorAll<HTMLElement>("section a")];
    const sections = [...box.current!.querySelectorAll("section")].filter((s) => s.querySelector("a") !== null);
    const at = sections.indexOf(here.closest("section")!);
    const rtl = getComputedStyle(here).direction === "rtl";
    const step = (e.key === "ArrowRight") === !rtl ? 1 : -1;
    (e.key === "ArrowDown" ? all[all.indexOf(here) + 1] : e.key === "ArrowUp" ? all[all.indexOf(here) - 1] : sections[at + step]?.querySelector<HTMLElement>("a"))?.focus();
  };
  return (
    <div className="w-lists" ref={box} onKeyDown={key}>
      {days.map((d) => {
        const mine = plan.tours.filter((x) => f.dayOf(String(x["starts_at"])) === d && shown(x));
        const shut = plan.closures.find((c) => dayPart(c["from_on"]) <= d && d <= dayPart(c["to_on"]));
        const missed = plan.refusals.filter((r) => dayPart(r["slot_on"]) === d);
        return (
          <section key={d}>
            <h3><Day>{f.day(d)}</Day>{d === f.dayOf(new Date(now).toISOString()) ? <span className="mut sm"> {t("common.today")}</span> : null}</h3>
            <ul className="rule">
              {shut === undefined ? null : <li className="w-row"><b>{t("week.closed")}</b><Dot /><bdi>{str(shut["reason"])}</bdi></li>}
              {mine.length === 0 && shut === undefined && missed.length === 0 ? <li className="w-row mut">{t("days.none")}</li> : null}
              {mine.map((x) => {
                const say = about(x);
                const id = String(x["id"]);
                return (
                  <li key={id}>
                    <Go href={hrefOf("departure", id)} className="w-item" onGo={() => goStaff("departure", id)}>
                      <span className={say.off ? "off-time" : undefined}><Time>{say.time}</Time></span>
                      <span><b><bdi>{say.name}</bdi></b>{say.guide === "" ? null : <><Dot /><bdi>{say.guide}</bdi></>}{say.off ? <><br /><span className="bad">{t("departures.called_off")}</span></> : say.marks.length === 0 ? null : <><br /><span className="bad">{say.marks.join(" · ")}</span></>}</span>
                      <span>{say.off ? null : say.many}</span>
                    </Go>
                  </li>
                );
              })}
              {missed.map((r) => <li key={String(r["id"])} className="w-row"><b>{hhmm(plan.refusedSlots.find((s) => idOf(s["id"]) === idOf(r["slot_id"]))?.["starts"])}</b> <span className="bad">{t("week.notMade")}</span> {t(`plan.because.${String(r["reason"])}` as "plan.because.other")}</li>)}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

const Filter = ({ label, all, value, list, onPick }: { label: string; all: string; value: string; list: readonly Row[]; onPick: (v: string) => void }) => (
  <select className={classes("w-pick", value !== "" && "on")} aria-label={label} value={value} onChange={(e) => onPick(e.target.value)}>
    <option value="">{all}</option>
    {list.map((r) => <option key={String(r["id"])} value={String(r["id"])}>{str(r["name"])}</option>)}
  </select>
);

export default function Week({ port, rest }: ScreenProps) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const version = useStaff((s) => s.version);
  const wide = useMedia("(min-width: 1200px)");
  const today = f.dayOf(new Date(port.now()).toISOString());
  const monday = mondayOf(rest !== null && DAY.test(rest) ? rest : today);
  const days = useMemo(() => weekFrom(monday), [monday]);
  const read = useKept(useAsync(async () => ({ monday, plan: await readPlan(port, monday, addDays(monday, 6)) }), [port, monday, version]));
  useEvery(60_000, read.reload);
  const [picked, setPicked] = useState({ program: "", guide: "", boat: "" });
  const [moved, setMoved] = useState<Moved | null>(null);
  const saving = useSaving();
  const me = port.me();
  const knows = me.can("guides", "read");
  const mayPlan = me.can("departures", "create");
  const go = (day: string) => goStaff("week", day === mondayOf(today) ? null : day);
  const plan = read.status === "ready" && read.value.monday === monday ? read.value.plan : null;
  const shown = (x: Row) => (picked.program === "" || x["program_id"] === picked.program) && (picked.guide === "" || x["guide_id"] === picked.guide || (plan?.helpers.some((h) => h["departure_id"] === x["id"] && h["guide_id"] === picked.guide) ?? false)) && (picked.boat === "" || x["vehicle_id"] === picked.boat);

  const drop = async (tour: Row, day: string, starts: string) => {
    if (plan === null) return;
    const from = instantIn(day, starts, port.zone());
    if (from === new Date(String(tour["starts_at"])).toISOString()) return;
    const then: Row = { ...tour, starts_at: from, ends_at: new Date(Date.parse(from) + Date.parse(String(tour["ends_at"])) - Date.parse(String(tour["starts_at"]))).toISOString() };
    const guide = idOf(tour["guide_id"]);
    const parties = (num(tour["booked"]) ?? 0) === 0 ? 0 : (await port.rows("bookings", { where: [{ column: "departure_id", op: "eq", value: tour["id"] }] })).filter((b) => (num(b["seats_live"]) ?? 0) > 0).length;
    saving.clear();
    setMoved({ tour, day, starts, ends: String(then["ends_at"]), boat: boatClash(then, plan), guide: guide === null ? null : clashOf(guide, then, plan), parties, past: Date.parse(from) <= port.now() });
  };
  const none = plan !== null && !plan.tours.some((x) => days.includes(f.dayOf(String(x["starts_at"]))));
  const stay = () => setMoved(null);
  const was = moved === null ? "" : f.time(String(moved.tour["starts_at"]));
  const inWay = moved?.boat ?? moved?.guide?.tour ?? null;
  const refused = refusalOf(saving.error);
  return (
    <Page title={t("week.title")} className="o-week" actions={mayPlan ? <Btn icon="plus" onClick={() => goStaff("weekly", "new")}>{t("week.new")}</Btn> : undefined}>
      <div className="w-bar">
        <span className="row w-steps"><Step back label={t("week.before")} onStep={() => go(addDays(monday, -7))} /><Step back={false} label={t("week.after")} onStep={() => go(addDays(monday, 7))} /></span>
        <h2 className="grow"><Day>{f.day(days[0]!)}</Day> {t("week.to")} <Day>{f.day(days[6]!)}</Day></h2>
        {monday === mondayOf(today) ? null : <Btn className="pill" onClick={() => go(mondayOf(today))}>{t("week.this")}</Btn>}
        {plan === null ? null : (
          <span className="w-picks">
            <Filter label={t("week.whichTour")} all={t("week.allTours")} value={picked.program} list={plan.programs.filter((p) => p["state"] !== "draft")} onPick={(program) => setPicked({ ...picked, program })} />
            {knows ? <Filter label={t("week.whichGuide")} all={t("week.allGuides")} value={picked.guide} list={plan.guides.filter((g) => yes(g["active"]))} onPick={(guide) => setPicked({ ...picked, guide })} /> : null}
            {plan.vehicles.length === 0 ? null : <Filter label={t("week.whichBoat")} all={t("week.allBoats")} value={picked.boat} list={plan.vehicles.filter((v) => yes(v["active"]))} onPick={(boat) => setPicked({ ...picked, boat })} />}
          </span>
        )}
      </div>
      {read.status === "error" ? <NotRead error={read.error} onRetry={read.reload} /> : plan === null ? <Loading /> : (
        <>
          {none ? (
            <div className="o-first"><p><b>{t("week.none")}</b></p><p>{t(mayPlan ? "week.noneSub" : "week.noneDesk")}</p>{mayPlan ? <Btn kind="main" icon="plus" onClick={() => goStaff("weekly", "new")}>{t("week.make")}</Btn> : null}</div>
          ) : null}
          {none && !plan.closures.length && !plan.refusals.length ? null : wide ? <Hours days={days} plan={plan} knows={knows} mayMove={me.can("departures", "update")} shown={shown} onMoved={(...a) => void drop(...a)} /> : <Lists days={days} plan={plan} knows={knows} shown={shown} />}
          {wide || none ? null : <p className="mut w-keys">{t("week.keys")}</p>}
        </>
      )}
      {moved === null ? null : inWay !== null || moved.past ? (
        <Sheet title={moved.past ? t("week.past") : moved.boat !== null ? t("week.boatOut", { boat: nameOf(plan?.vehicles ?? [], moved.tour["vehicle_id"]) ?? "", time: f.time(String(inWay!["ends_at"])) }) : t("week.guideOut", { who: firstName(nameOf(plan?.guides ?? [], moved.tour["guide_id"])), time: f.time(String(inWay!["ends_at"])) })} onClose={stay}>
          <p>{moved.past ? null : <>{t("week.onOther", { tour: nameOfTour(inWay!), time: f.time(String(inWay!["starts_at"])) })} </>}{t("week.stays", { tour: nameOfTour(moved.tour), time: was })}</p>
          <Btn onClick={stay}>{t("today.allRight")}</Btn>
        </Sheet>
      ) : (
        <Sheet title={f.dayOf(String(moved.tour["starts_at"])) === moved.day ? t("week.moveTime", { from: was, to: moved.starts }) : t("week.moveDay", { from: f.when(String(moved.tour["starts_at"])), to: `${f.day(moved.day)}, ${moved.starts}` })} onClose={stay}>
          <p><b><bdi>{nameOfTour(moved.tour)}</bdi></b><br />{moved.parties === 0 ? t("week.nobody") : rich("week.haveBooked", { a: num(moved.tour["booked"]) ?? 0, b: moved.parties })}</p>
          <Failed saving={saving}>{refused?.code === "BOOKING_TAKEN" ? t("week.takenNow") : refused?.code === "ROW_CHANGED" ? t("week.quicker") : undefined}</Failed>
          <div className="col">
            {moved.parties > 0
              // Whoever has booked is told, and may have the right to leave: that is decided where a change is made.
              ? <Btn kind="main" onClick={() => goStaff("calloff", `change-${String(moved.tour["id"])}-${moved.day}T${moved.starts.replace(":", "")}`)}>{t("week.goOn")}</Btn>
              : <Btn kind="main" busy={saving.busy} onClick={() => void saving.run(async () => { await moveTour(port, moved.tour, moved.day, moved.starts); tell(t("week.moved")); changed(); stay(); })}>{t("week.moveIt")}</Btn>}
            <Btn onClick={stay}>{t("week.leave", { time: was })}</Btn>
          </div>
        </Sheet>
      )}
      {read.status === "ready" && saving.failed && moved === null ? <Say tone="danger" icon="circle-x">{t("refused.other")}</Say> : null}
    </Page>
  );
}
