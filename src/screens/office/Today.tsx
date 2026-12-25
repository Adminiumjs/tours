/** Today: what needs somebody, by the hour it must be done, and beside it the day itself as a timetable. */
import { useEffect, useRef, useState, type ReactNode } from "react";

import { hrefOf } from "../../app/address.ts";
import type { ScreenProps } from "../../app/staffScreens.ts";
import { Failed, useEvery, useKept, useSaving } from "../../components/saving.tsx";
import { DepRow, StateChip } from "../../components/tour.tsx";
import { Btn, classes, Go, Icon, Say } from "../../components/ui.tsx";
import { num, str, type Row } from "../../data/rows.ts";
import { Comma, Run, Stop, useI18n } from "../../i18n/index.tsx";
import { addDays } from "../../i18n/format.ts";
import { useFormat } from "../../i18n/useFormat.tsx";
import { Page } from "../../staff/Frame.tsx";
import { goAhead, readSent } from "../../staff/ports/calloff.ts";
import { askAgain, fillAhead, nameOfTour, readToday, type Waiting } from "../../staff/ports/office.ts";
import { changed, goStaff, tell, useStaff } from "../../staff/state.ts";
import type { StaffPort } from "../../staff/port.ts";
import { useAsync } from "../../state/useAsync.ts";
import { useMedia } from "../../state/useMedia.ts";
import { guideName, needsOf, titleOf, type Need } from "./needs.ts";
import { Day, Dot, Time, useTrouble } from "./parts.tsx";
import { WhoLeads } from "./WhoLeads.tsx";

/** More than so many at once are folded: the first are the ones that press. */
const SHOWN = 8;
interface Act { label: string; press: () => void; label2?: string }
interface Said { key: string; at: number; title: ReactNode; text: ReactNode; red?: boolean; /** The hour counts too, not only the day. */ hour?: boolean; acts: Act[] }

/** Whether anything was ever offered or planned: the first day says so, and what comes first. */
type Begun = "nothing" | "no-days" | "running";
async function read(port: StaffPort): Promise<{ w: Waiting; suppliers: Row[]; begun: Begun; unsent: number; untaxed: Row[] }> {
  const w = await readToday(port);
  const [suppliers, program, tour, sent, sold] = await Promise.all([
    port.me().can("suppliers", "read") ? port.rows("suppliers") : [],
    port.rows("programs", { limit: 1 }),
    w.plan.tours.length > 0 ? w.plan.tours : port.rows("departures", { limit: 1 }),
    port.me().can("messages", "read") ? readSent(port, { only: "missed" }) : null,
    port.me().can("programs", "update") ? port.rows("programs", { where: [{ column: "state", op: "eq", value: "on_sale" }] }) : [],
  ]);
  const untaxed = sold.filter((p) => p["tax_way"] !== "margin" && num(p["tax_rate"]) === null);
  return { w, suppliers, untaxed, unsent: sent?.posts.length ?? 0, begun: program.length === 0 ? "nothing" : tour.length === 0 ? "no-days" : "running" };
}

function useSaid(port: StaffPort, w: Waiting, run: (work: () => Promise<void>) => void, lead: (tour: Row) => void): (n: Need) => Said {
  const { t, rich } = useI18n();
  const f = useFormat();
  const trouble = useTrouble(w.plan.guides);
  const day = (at: unknown) => <Day>{f.day(String(at))}</Day>;
  return (n) => {
    switch (n.kind) {
      case "few": {
        const { tour } = n;
        const id = String(tour["id"]);
        const [booked, minimum] = [num(tour["booked"]) ?? 0, num(tour["minimum"]) ?? 0];
        // Who may not read what the guide gets is told what is left before it, and that it is so.
        const [left, whole] = tour["profit"] === undefined ? [(num(tour["sales"]) ?? 0) - (num(tour["commissions"]) ?? 0) - (num(tour["parts_cost"]) ?? 0), false] : [num(tour["profit"]) ?? 0, true];
        return {
          key: `few/${id}`, at: n.at,
          title: rich("today.few", { tour: <bdi>{nameOfTour(tour)}</bdi>, day: day(tour["starts_at"]), n: <Time>{booked}</Time>, of: <Time>{minimum}</Time> }),
          text: <Run>{t("today.short", { n: minimum - booked })}<b><Run>{t(whole ? "today.ifAhead" : "today.ifAheadBefore")}<span className={left < 0 ? "bad" : undefined}><Day>{f.money(left)}</Day></span></Run></b></Run>,
          acts: [{ label: t("today.goesAhead"), press: () => run(async () => { await goAhead(port, id); tell(t("today.wentAhead", { tour: nameOfTour(tour) })); }) }, { label: t("office.callOff"), press: () => goStaff("calloff", id) }],
        };
      }
      case "free":
        return {
          key: `free/${String(n.tour["id"])}`, at: n.at, title: t("today.free", { n: n.places }),
          text: <Run><Stop><bdi>{nameOfTour(n.tour)}</bdi><Comma />{day(n.tour["starts_at"])}<Comma /><Time>{f.time(String(n.tour["starts_at"]))}</Time></Stop>{t(n.more === 0 ? "today.waits" : "today.waitsMore", { who: str(n.first["name"]) ?? t("today.somebody"), seats: num(n.first["seats"]) ?? 1, n: n.more })}</Run>,
          acts: [{ label: t("today.offer"), press: () => goStaff("waitlist", String(n.tour["id"])) }],
        };
      case "choosing":
        return {
          key: `off/${String(n.tour["id"])}`, at: n.at, hour: true, title: t("today.notChosen", { n: n.open, of: n.of }),
          text: <>{rich("today.notChosenSub", { tour: <bdi>{nameOfTour(n.tour)}</bdi>, day: day(n.tour["starts_at"]) })}</>,
          acts: [{ label: t("today.seeWho"), press: () => goStaff("bookings", `off-${String(n.tour["id"])}`) }],
        };
      case "guide": {
        const { tour, trouble: x } = n;
        const who = "guide" in x ? guideName(w, x.guide) : "";
        const seats = num(tour["booked"]) ?? 0;
        const about = <><bdi>{nameOfTour(tour)}</bdi><Comma /><Time>{f.time(String(tour["starts_at"]))}</Time><Dot />{t("today.guests", { n: seats })}</>;
        if (x.kind === "twice")
          return {
            key: `guide/${String(tour["id"])}`, at: n.at, red: true, title: t("today.twice", { who }),
            text: rich(x.other.as === "helps" ? "today.twiceHelps" : "today.twiceLeads", { other: <bdi>{nameOfTour(x.other.tour)}</bdi>, a: <Time>{f.time(String(x.other.tour["starts_at"]))}</Time>, tour: <bdi>{nameOfTour(tour)}</bdi>, b: <Time>{f.time(String(tour["starts_at"]))}</Time> }),
            acts: [{ label: t("common.change"), press: () => lead(tour) }],
          };
        const away = x.kind === "away" ? x.guide : null;
        return { key: `guide/${String(tour["id"])}`, at: n.at, red: true, title: away === null ? trouble(x) : t("today.away", { who }), text: about, acts: [{ label: t("today.handOver"), press: () => (away === null ? lead(tour) : goStaff("guides", `away-${away}`)) }] };
      }
      case "silent":
      case "declined": {
        const { part, phone } = n;
        const people = num(n.tour?.["booked"]) ?? num(part["people"]) ?? 0;
        const what = <Run><Stop><bdi>{str(part["title"])}</bdi><Comma />{day(part["starts_at"])}</Stop>{n.kind === "silent" ? rich("today.askedOn", { n: num(part["people"]) ?? 0, day: day(part["asked_at"]) }) : (str(part["supplier_note"]) ?? t("today.noReason"))}</Run>;
        const call: Act[] = phone === null ? [] : [{ label: t("office.call"), label2: phone, press: () => location.assign(`tel:${phone.replace(/[^\d+]/g, "")}`) }];
        return {
          key: `part/${String(part["id"])}`, at: n.at, red: true, title: t(n.kind === "silent" ? "today.silent" : "today.saidNo", { who: n.supplier }), text: what,
          acts: n.kind === "silent" ? [{ label: t("office.askAgain"), press: () => run(async () => { await askAgain(port, part, people); tell(t("office.asked", { who: n.supplier })); }) }, ...call] : [{ label: t("today.another"), press: () => goStaff("departure", String(part["departure_id"])) }, ...call],
        };
      }
      case "short": {
        const b = n.booking;
        return {
          key: `short/${String(b["id"])}`, at: n.at, red: true, title: <Run>{t("found.came", { m: f.money(num(b["money_in"]) ?? 0) })}{(num(b["due"]) ?? 0) > 0 ? t("found.missing", { m: f.money(num(b["due"]) ?? 0) }) : t("found.notCounted")}</Run>,
          text: <Run><Stop><bdi>{str(b["buyer_name"]) ?? t("found.noName")}</bdi><Comma /><bdi>{str(b["tour"])}</bdi>{str(b["starts_at"]) === null ? null : <><Comma />{day(b["starts_at"])}</>}</Stop>{t("today.shortSub")}</Run>,
          acts: [{ label: t("today.open"), press: () => goStaff("booking", String(b["id"])) }],
        };
      }
      case "request":
        return {
          key: `request/${String(n.request["id"])}`, at: n.at, title: t("today.request", { who: str(n.request["buyer_name"]) ?? "", n: num(n.request["people"]) ?? 0 }),
          text: str(n.request["note"]) === null ? <bdi>{str(n.request["tour"])}</bdi> : <Run><Stop><bdi>{str(n.request["tour"])}</bdi></Stop><bdi>{str(n.request["note"])}</bdi></Run>,
          acts: [{ label: t("today.open"), press: () => goStaff("requests", String(n.request["id"])) }],
        };
      case "unpaid": {
        const who = guideName(w, n.guide);
        const may = port.me().roles.some((r) => r === "owner" || r === "money");
        return {
          key: `unpaid/${n.guide}`, at: n.at, title: t("today.unpaid", { who }), text: <Run>{t("today.unpaidSub", { n: n.tours })}{t(may ? "today.unpaidDo" : "today.unpaidAsk")}</Run>,
          acts: [{ label: t(may ? "today.unpaidGo" : "today.open"), press: () => goStaff("guides", may ? `edit-${n.guide}` : n.guide) }],
        };
      }
      case "notMade":
        return {
          key: `not/${String(n.refusal["id"])}`, at: n.at, red: true, title: t("today.notMade"), text: <Run><Stop>{day(n.refusal["slot_on"])}</Stop>{t(`plan.because.${String(n.refusal["reason"])}` as "plan.because.other")}<bdi>{n.title}</bdi></Run>,
          acts: [{ label: t("today.seeWeek"), press: () => goStaff("week", String(n.refusal["slot_on"]).slice(0, 10)) }, { label: t("today.allRight"), press: () => run(async () => { await port.update("slot_refusals", String(n.refusal["id"]), { seen: true }); }) }],
        };
    }
  };
}

function Item({ item, now, phone, busy }: { item: Said; now: number; phone: boolean; busy: boolean }) {
  const { t } = useI18n();
  const f = useFormat();
  const at = new Date(item.at).toISOString();
  const today = f.dayOf(at) === f.dayOf(new Date(now).toISOString());
  const late = item.at < now;
  const [big, small] = today || late ? [late ? t("today.since", { time: f.time(at) }) : t("today.by", { time: f.time(at) }), today ? t("common.today") : f.day(at)] : [f.weekday(at), item.hour === true && !phone ? f.dayMonth(at) + f.dayAndHour + f.time(at) : f.dayMonth(at)];
  const title = <b className={item.red === true ? "bad" : undefined}>{item.title}</b>;
  // On a phone what can wait is one line, and opens where it is dealt with.
  if (phone && !today && !late)
    return (
      <li className="o-need later">
        <button type="button" className="bare" onClick={item.acts[0]!.press}>
          <span className="o-when"><Day><b>{big}</b></Day><Day>{small}</Day></span>
          <span className="grow">{title}</span>
          <Icon name="chevron-right" size={20} />
        </button>
      </li>
    );
  return (
    <li className="o-need">
      <span className="o-when"><Day><b>{big}</b></Day><Day>{small}</Day></span>
      <span className="o-what">{title}<br />{item.text}</span>
      <span className="o-acts">{item.acts.map((a) => <Btn key={a.label} className="pill" disabled={busy} aria-label={a.label2 === undefined ? undefined : f.told(a.label, a.label2)} onClick={a.press}>{a.label}</Btn>)}</span>
    </li>
  );
}

function TourLine({ tour, w, next, now }: { tour: Row; w: Waiting; next: boolean; now: number }) {
  const { t } = useI18n();
  const f = useFormat();
  const id = String(tour["id"]);
  const guide = guideName(w, tour["guide_id"]);
  const [starts, ends] = [String(tour["starts_at"]), String(tour["ends_at"])];
  const minutes = Math.round((Date.parse(starts) - now) / 60_000);
  return (
    <li>
      <Go className="o-go" href={hrefOf("departure", id)} onGo={() => goStaff("departure", id)}>
        <DepRow starts={starts} title={<bdi>{nameOfTour(tour)}</bdi>} now={next} chip={<StateChip of="departures" state={String(tour["state"])} />}>
          {tour["guide_id"] === null ? <span className="bad">{t("plan.noGuideSmall")}</span> : guide === "" ? null : <bdi>{guide}</bdi>}
          {tour["guide_id"] !== null && guide === "" ? null : <Dot />}
          {t("office.nOf", { n: num(tour["booked"]) ?? 0, of: num(tour["places"]) ?? 0 })}
          {!next ? null : <><br />{minutes > 90 ? null : minutes > 0 ? t("today.startsIn", { n: minutes }) : t("today.runs", { time: f.time(ends) })}</>}
        </DepRow>
      </Go>
    </li>
  );
}
function TheDay({ port, w, begun }: { port: StaffPort; w: Waiting; begun: Begun }) {
  const { t } = useI18n();
  const f = useFormat();
  const [open, setOpen] = useState(false);
  const now = port.now();
  const day = f.dayOf(new Date(now).toISOString());
  const on = (d: string) => w.plan.tours.filter((x) => f.dayOf(String(x["starts_at"])) === d);
  const [today, tomorrow] = [on(day), on(addDays(day, 1))];
  const next = today.find((x) => Date.parse(String(x["ends_at"])) > now && x["state"] !== "called_off");
  return (
    <section className="o-sect">
      <div className="o-h"><h2 className="grow">{t("nav.today")}</h2></div>
      <div className="rule">
        {today.length === 0 ? <p className="o-none">{t("today.nothingOn")}</p> : <ul>{today.map((x) => <TourLine key={String(x["id"])} tour={x} w={w} next={x === next} now={now} />)}</ul>}
        {tomorrow.length === 0 ? (begun === "running" ? <p className="o-none li mut">{t("today.nothingTomorrow", { day: f.day(addDays(day, 1)) })}</p> : null) : (
          <>
            <button type="button" className="bare o-open li" aria-expanded={open} onClick={() => setOpen(!open)}>
              <span className="grow"><b className="o-17">{t("today.tomorrow", { day: f.day(addDays(day, 1)) })}</b><br />{t("today.toursAnd", { n: tomorrow.length })}<Comma />{t("today.guests", { n: tomorrow.reduce((n, x) => n + (num(x["booked"]) ?? 0), 0) })}</span>
              <Icon name={open ? "chevron-up" : "chevron-down"} size={22} />
            </button>
            {open ? <ul>{tomorrow.map((x) => <TourLine key={String(x["id"])} tour={x} w={w} next={false} now={now} />)}</ul> : null}
          </>
        )}
      </div>
    </section>
  );
}

/** What went from the list while this page stood open, though nobody pressed anything here: somebody else decided. */
function useDecided(few: readonly Row[] | null, mine: ReadonlySet<string>, port: StaffPort): { tour: Row; off: boolean } | null {
  const before = useRef<readonly Row[] | null>(null);
  const [said, setSaid] = useState<{ tour: Row; off: boolean } | null>(null);
  useEffect(() => {
    if (few === null) return undefined;
    let live = true;
    const gone = before.current?.find((x) => !few.some((y) => y["id"] === x["id"]) && !mine.has(String(x["id"])));
    before.current = few;
    if (gone === undefined) return undefined;
    void port.row("departures", String(gone["id"])).then((tour) => live && tour !== null && ["going", "called_off"].includes(String(tour["state"])) && setSaid({ tour, off: tour["state"] === "called_off" }), () => undefined);
    return () => {
      live = false;
    };
  }, [few, mine, port]);
  return said;
}

export default function Today({ port }: ScreenProps) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const version = useStaff((s) => s.version);
  const phone = useMedia("(max-width: 599px)");
  const all = useKept(useAsync(() => read(port), [port, version]));
  const saving = useSaving();
  const [lead, setLead] = useState<Row | null>(null);
  const [whole, setWhole] = useState(false);
  const mine = useRef(new Set<string>()).current;
  useEvery(60_000, all.reload);
  const ready = all.status === "ready" ? all.value : null;
  // Tours made by the clock get their parts here, in time for the suppliers to be asked. A try that fails is made again with the next look.
  const tours = ready?.w.plan.tours;
  useEffect(() => {
    if (tours !== undefined) void fillAhead(port, tours).catch(() => undefined);
  }, [port, tours]);
  const decided = useDecided(ready?.w.few ?? null, mine, port);
  const me = port.me();
  const today = f.dayOf(new Date(port.now()).toISOString());
  const actions = (
    <span className="o-both">
      {me.can("departures", "update") ? <Btn icon="ban" onClick={() => goStaff("calloff", `day-${today}`)}>{t("today.callOff")}</Btn> : null}
      <Btn kind="main" icon="plus" onClick={() => goStaff("desk")}>{t("nav.desk")}</Btn>
    </span>
  );
  return (
    <Page title={f.day(today)} actions={actions} className="o-today">
      {ready === null || ready.unsent === 0 ? null : <Say tone="danger" icon="circle-x" title={t("today.untold", { n: ready.unsent })} act={<Btn kind="main" icon="send" onClick={() => goStaff("messages")}>{t("today.tellNow")}</Btn>}>{t("today.untoldSub")}</Say>}
      {ready?.untaxed[0] === undefined ? null : <Say tone="warn" icon="receipt-text" title={t("today.noTax", { tour: str(ready.untaxed[0]["name"]) ?? "" })} act={<Btn onClick={() => goStaff("program", `tax-${String(ready.untaxed[0]!["id"])}`)}>{t("today.enterTax")}</Btn>}>{t("today.noTaxSub")}</Say>}
      <div className="o-side">
        <section className="o-sect">
          {ready === null ? <div className="o-h"><h2 className="grow">{t("today.needs")}</h2></div> : null}
          {all.status === "loading" ? (
            <div className="rule col o-sk" role="status" aria-busy="true"><span className="vh">{t("common.loading")}</span>{[0, 1, 2, 3, 4].map((i) => <span key={i} className="sk" />)}<span className="spin vh" /></div>
          ) : all.status === "error" ? (
            <div className="rule" style={{ paddingTop: 12 }}><Say tone="danger" icon="circle-x" title={t("today.broken")} act={<Btn icon="refresh-cw" onClick={all.reload}>{t("common.tryAgain")}</Btn>}>{t("today.brokenSub")}</Say></div>
          ) : (
            <Needs port={port} w={all.value.w} suppliers={all.value.suppliers} begun={all.value.begun} phone={phone} whole={whole} onWhole={() => setWhole(true)} busy={saving.busy} onLead={setLead}
              onRun={(work, tour) => { if (tour !== null) mine.add(tour); void saving.run(async () => { await work(); changed(); }).then((ok) => { if (!ok) all.reload(); }); }}
              top={<><Failed saving={saving} />{decided === null ? null : <Say tone="info" icon="users">{rich(decided.off ? "today.decidedOff" : "today.decidedOn", { tour: <bdi>{nameOfTour(decided.tour)}</bdi>, day: <Day>{f.day(String(decided.tour["starts_at"]))}</Day>, n: num(decided.tour["booked"]) ?? 0 })}</Say>}</>} />
          )}
        </section>
        {ready === null ? <div /> : <TheDay port={port} w={ready.w} begun={ready.begun} />}
      </div>
      {lead === null ? null : <WhoLeads port={port} tour={lead} onClose={() => setLead(null)} />}
    </Page>
  );
}
function Needs({ port, w, suppliers, begun, phone, whole, onWhole, busy, onRun, onLead, top }: { port: StaffPort; w: Waiting; suppliers: Row[]; begun: Begun; phone: boolean; whole: boolean; onWhole: () => void; busy: boolean; onRun: (work: () => Promise<void>, tour: string | null) => void; onLead: (tour: Row) => void; top: ReactNode }) {
  const { t } = useI18n();
  const f = useFormat();
  const current = useRef<string | null>(null);
  const say = useSaid(port, w, (work) => onRun(work, current.current), onLead);
  const needs = needsOf(port, w, suppliers);
  const list = needs.map((n) => {
    const said = say(n);
    return n.kind !== "few" ? said : { ...said, acts: said.acts.map((a) => ({ ...a, press: () => { current.current = String(n.tour["id"]); a.press(); } })) };
  });
  const now = port.now();
  const next = w.plan.tours.find((x) => Date.parse(String(x["starts_at"])) > now && x["state"] !== "called_off");
  const mayPlan = port.me().can("programs", "create");
  return (
    <>
      <div className="o-h"><h2 className="grow">{t("today.needs")}</h2>{list.length === 0 ? null : <span className="t o-count">{list.length}</span>}</div>
      <div className="rule">
        {top}
        {list.length === 0 && begun !== "running" ? (
          <div className="o-first">
            <p><b>{t(begun === "nothing" ? "today.noTours" : "today.noDays")}</b></p>
            <p>{t(!mayPlan ? "today.noToursDesk" : begun === "nothing" ? "today.noToursSub" : "today.noDaysSub")}</p>
            {!mayPlan ? null : port.me().can("settings", "update") ? <Btn kind="main" onClick={() => goStaff("setup")}>{t(begun === "nothing" ? "today.firstSteps" : "today.nextSteps")}</Btn> : begun === "nothing" ? <Btn kind="main" onClick={() => goStaff("program", "new")}>{t("today.firstTour")}</Btn> : <Btn kind="main" onClick={() => goStaff("weekly", "new")}>{t("week.make")}</Btn>}
          </div>
        ) : list.length === 0 ? (
          <div className="o-first">
            <p className="row"><Icon name="circle-check" size={30} className="good" /><b>{t("today.done")}</b></p>
            {next === undefined ? null : <p>{f.dayOf(String(next["starts_at"])) === f.dayOf(new Date(now).toISOString()) ? t("today.nextAt", { tour: titleOf(next), time: f.time(String(next["starts_at"])) }) : t("today.nextOn", { tour: titleOf(next), when: f.when(String(next["starts_at"])) })}</p>}
          </div>
        ) : (
          <>
            <ul className={classes("o-needs", phone && "phone")}>{(whole ? list : list.slice(0, SHOWN)).map((x) => <Item key={x.key} item={x} now={now} phone={phone} busy={busy} />)}</ul>
            {whole || list.length <= SHOWN ? null : <div className="li o-more"><Btn wide icon="chevron-down" onClick={onWhole}>{t("office.showAll", { n: list.length })}</Btn></div>}
          </>
        )}
      </div>
    </>
  );
}
