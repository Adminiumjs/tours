/** To decide: tours with too few guests, suppliers who are silent or said no, and guides who cannot. Each with what it means either way. */
import { useEffect, useRef, useState, type ReactNode } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { Failed, useEvery, useKept, useSaving } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Btn, Icon, Say } from "../../components/ui.tsx";
import { idOf, num, str, yes, type Row } from "../../data/rows.ts";
import { Colon, Each, Run, Stop, useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { Page } from "../../staff/Frame.tsx";
import { goAhead, nextDecision, readFew, withoutPart, type FewGuests } from "../../staff/ports/calloff.ts";
import { anotherSupplier, askAgain, nameOfTour, readToday } from "../../staff/ports/office.ts";
import { changed, goStaff, tell, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { guideName, needsOf, type Need } from "../office/needs.ts";
import { Amount, Sect, useTrouble } from "../office/parts.tsx";
import { callTo } from "../office/TourParts.tsx";
import { WhoLeads } from "../office/WhoLeads.tsx";
import { Day, OnlyLook, Time, TourLink, TourName } from "./parts.tsx";

/** The day it must be done by, and beside it the hour where it is today. */
function When({ at, now, hour }: { at: number; now: number; hour: boolean }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const moment = new Date(at).toISOString();
  const today = f.dayOf(moment) === f.dayOf(new Date(now).toISOString());
  if (hour && at < now) return <span className="when bad"><Time>{f.time(moment)}</Time><br /><Day>{today ? t("dec.over") : f.day(moment)}</Day></span>;
  if (hour) return <span className="when">{today ? rich("today.by", { time: <Time>{f.time(moment)}</Time> }) : <Time>{f.time(moment)}</Time>}<br />{today ? t("common.today") : <Day>{f.day(moment)}</Day>}</span>;
  return <span className="when"><b className="t">{f.weekday(moment)}</b><br /><Day>{f.dayMonth(moment)}</Day></span>;
}
const Entry = ({ when, children, acts }: { when: ReactNode; children: ReactNode; acts: ReactNode }) => (
  <li><div className="c-need">{when}<div className="what">{children}</div><div className="o-acts">{acts}</div></div></li>
);
const Group = ({ title, n, children }: { title: string; n: number; children: ReactNode }) => (n === 0 ? null : <Sect title={title} right={<b className="t">{n}</b>} className="c-groups"><ul>{children}</ul></Sect>);

function Few({ x, now, acts }: { x: FewGuests; now: number; acts: ReactNode }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const { tour, parties } = x;
  const [booked, minimum] = [num(tour["booked"]) ?? 0, num(tour["minimum"]) ?? 0];
  const late = Date.parse(String(tour["decide_at"])) < now;
  const auto = str(tour["auto_off_at"]);
  return (
    <Entry when={<When hour at={Date.parse(String(tour["decide_at"]))} now={now} />} acts={acts}>
      <b><TourLink tour={tour} /><Colon /><bdi className="t">{t("office.nOf", { n: booked, of: minimum })}</bdi></b>
      <span>{late ? t("dec.passed", { time: f.when(String(tour["decide_at"])) }) : t("today.short", { n: minimum - booked })}</span>
      <span><Run>{t(x.before ? "today.ifAheadBefore" : "today.ifAhead")}<b className={x.left < 0 ? "bad" : undefined}><Day>{f.money(x.left)}</Day></b></Run><br />{parties.length === 0 ? t("dec.nobody") : rich("dec.ifNot", { sum: <b className="d">{f.money(x.back)}</b> })}</span>
      {auto !== null && Date.parse(auto) > now ? <Say tone="warn" icon="alarm-clock" title={t("dec.auto", { when: f.when(auto) })}>{t("dec.autoSub")}</Say> : null}
      {parties.length === 0 ? null : (
        <ul className="c-two">{parties.map((b) => <li key={String(b["id"])}><b><bdi>{str(b["buyer_name"]) ?? t("off.noName")}</bdi></b><span>{t("found.people", { n: num(b["seats"]) ?? 0 })}</span><Amount>{f.money(num(b["total"]) ?? 0)}</Amount></li>)}</ul>
      )}
      {parties.length === 0 ? null : x.days.length === 0 ? <span className="mut">{t("dec.noDays")}</span> : <span><Run>{t("dec.days", { n: parties.length })}<b><Each>{x.days.map((d) => <Day key={String(d["id"])}>{f.day(String(d["starts_at"]))}</Day>)}</Each></b></Run></span>}
    </Entry>
  );
}

/** What was on the list and is not any more, though nobody pressed here: enough came, or somebody else decided. */
function useGone(few: readonly Row[] | null, mine: ReadonlySet<string>, port: ScreenProps["port"]): Row | null {
  const before = useRef<readonly Row[] | null>(null);
  const [gone, setGone] = useState<Row | null>(null);
  useEffect(() => {
    if (few === null) return;
    const left = before.current?.find((b) => !few.some((x) => x["id"] === b["id"]) && !mine.has(String(b["id"])));
    before.current = few;
    if (left !== undefined) void port.row("departures", String(left["id"])).then(setGone, () => undefined);
  }, [few, mine, port]);
  return gone;
}

export default function Decide({ port }: ScreenProps) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const version = useStaff((s) => s.version);
  const saving = useSaving();
  const [busy, setBusy] = useState<string | null>(null);
  const [lead, setLead] = useState<Row | null>(null);
  const [mine] = useState(() => new Set<string>());
  const may = port.me().can("departures", "update");
  const read = useKept(useAsync(async () => {
    const w = await readToday(port);
    const suppliers = port.me().can("suppliers", "read") ? await port.rows("suppliers") : [];
    const needs = needsOf(port, w, suppliers);
    return { w, suppliers, needs, few: await readFew(port, w.few), next: await nextDecision(port) };
  }, [port, version]));
  useEvery(20_000, read.reload);
  const ready = read.status === "ready" ? read.value : null;
  const gone = useGone(ready?.w.few ?? null, mine, port);
  const trouble = useTrouble(ready?.w.plan.guides ?? []);
  const back = () => goStaff("today");
  if (read.status === "error") return <Page title={t("nav.decide")} onBack={back}><NotRead error={read.error} onRetry={read.reload} /></Page>;
  if (ready === null) return <Page title={t("nav.decide")} onBack={back}><Loading /></Page>;
  const now = port.now();
  const run = (key: string, work: () => Promise<void>) => {
    setBusy(key);
    void saving.run(async () => { await work(); changed(); });
  };
  const on = (key: string) => ({ busy: saving.busy && busy === key, disabled: saving.busy });
  const parts = ready.needs.filter((n): n is Extract<Need, { kind: "silent" | "declined" }> => n.kind === "silent" || n.kind === "declined");
  const guides = ready.needs.filter((n): n is Extract<Need, { kind: "guide" }> => n.kind === "guide");
  const none = ready.few.length + parts.length + guides.length === 0;
  const goneTour = gone === null ? null : { tour: <bdi>{nameOfTour(gone)}</bdi>, day: <Day>{f.day(String(gone["starts_at"]))}</Day> };
  return (
    <Page title={t("nav.decide")} onBack={back} className="c-off">
      <OnlyLook port={port}>{t("dec.lookOnly")}</OnlyLook>
      <Failed saving={saving} />
      {gone === null || goneTour === null ? null : gone["state"] === "called_off" ? <Say tone="info" icon="ban">{rich("today.decidedOff", goneTour)}</Say>
        : gone["state"] === "going" && num(gone["enough"]) !== 1 ? <Say tone="info" icon="circle-check">{rich("today.decidedOn", { ...goneTour, n: num(gone["booked"]) ?? 0 })}</Say>
        : num(gone["enough"]) === 1 ? <Say tone="pos" icon="circle-check" title={t("dec.enough", { n: num(gone["booked"]) ?? 0, of: num(gone["minimum"]) ?? 0 })}>{rich("dec.enoughSub", goneTour)}</Say> : null}
      {none ? (
        <div className="o-none c-stack">
          <p className="row"><Icon name="circle-check" size={24} /><b className="o-17">{t("dec.none")}</b></p>
          {ready.next === null ? <p>{t("dec.noNext")}</p> : <p><Run>{rich("dec.next", { when: <Day>{f.when(String(ready.next["decide_at"]))}</Day> })}<TourLink tour={ready.next} /></Run></p>}
        </div>
      ) : null}
      <Group title={t("dec.few")} n={ready.few.length}>
        {ready.few.map((x) => {
          const id = String(x.tour["id"]);
          return <Few key={id} x={x} now={now} acts={!may ? null : <><Btn className="pill" {...on(id)} onClick={() => run(id, async () => { mine.add(id); await goAhead(port, id); tell(t("today.wentAhead", { tour: nameOfTour(x.tour) })); })}>{t("today.goesAhead")}</Btn><Btn className="pill" disabled={saving.busy} onClick={() => goStaff("calloff", id)}>{t("office.callOff")}</Btn></>} />;
        })}
      </Group>
      {none || ready.few.length > 0 ? null : <p className="row"><Icon name="circle-check" size={22} />{t("dec.allEnough")}</p>}
      {(["silent", "declined"] as const).map((kind) => {
        const of = parts.filter((p) => p.kind === kind);
        return (
          <Group key={kind} title={t(kind === "silent" ? "dec.silent" : "dec.declined")} n={of.length}>
            {of.map((n) => {
              const { part, tour } = n;
              const id = `part/${String(part["id"])}`;
              const people = num(tour?.["booked"]) ?? num(part["people"]) ?? 0;
              const kindOf = ready.suppliers.find((s) => idOf(s["id"]) === idOf(part["supplier_id"]))?.["kind"];
              const other = kind === "silent" ? undefined : ready.suppliers.find((s) => yes(s["active"]) && s["kind"] === kindOf && idOf(s["id"]) !== idOf(part["supplier_id"]));
              const mayAsk = port.me().can("departure_parts", "update");
              const name = str(other?.["name"]) ?? "";
              return (
                <Entry key={id} when={<When hour={false} at={n.at} now={now} />} acts={(
                  <>
                    {!mayAsk ? null : kind === "silent" ? <Btn className="pill" {...on(id)} onClick={() => run(id, async () => { await askAgain(port, part, people); tell(t("office.asked", { who: n.supplier })); })}>{t("office.askAgain")}</Btn> : (
                      <>
                        {other === undefined ? <Btn className="pill" onClick={() => goStaff("departure", String(part["departure_id"]))}>{t("today.another")}</Btn> : <Btn className="pill" {...on(id)} onClick={() => run(id, async () => { await anotherSupplier(port, part, String(other["id"]), people); tell(t("office.asked1", { who: name })); })}>{t("dec.askThem", { who: name })}</Btn>}
                        <Btn className="pill" disabled={saving.busy} onClick={() => run(id, async () => { await withoutPart(port, part); tell(t("dep.notNeeded")); })}>{t("dec.without")}</Btn>
                      </>
                    )}
                    {n.phone === null ? null : <Btn className="pill" aria-label={f.told(t("office.call"), f.said(n.supplier, n.phone))} onClick={() => callTo(n.phone!)}>{t("office.call")}</Btn>}
                  </>
                )}>
                  <b className={kind === "declined" ? "bad" : undefined}>{t(kind === "silent" ? "today.silent" : "today.saidNo", { who: n.supplier })}</b>
                  {tour === null ? null : <span><TourName tour={tour} /></span>}
                  <span><Run><Stop><bdi>{str(part["title"])}</bdi></Stop>{rich("today.askedOn", { n: num(part["people"]) ?? 0, day: <Day>{f.day(String(part["asked_at"]))}</Day> })}</Run></span>
                  {kind === "silent" ? null : <span>{str(part["supplier_note"]) === null ? t("today.noReason") : <q><bdi>{str(part["supplier_note"])}</bdi></q>}</span>}
                </Entry>
              );
            })}
          </Group>
        );
      })}
      <Group title={t("dec.guides")} n={guides.length}>
        {guides.map(({ tour, trouble: x, at }) => {
          const who = "guide" in x ? guideName(ready.w, x.guide) : "";
          return (
            <Entry key={String(tour["id"])} when={<When hour={false} at={at} now={now} />} acts={may ? <Btn className="pill" onClick={() => setLead(tour)}>{t("dec.changeGuide")}</Btn> : null}>
              <b className="bad">{x.kind === "twice" ? t("today.twice", { who }) : x.kind === "away" ? t("today.away", { who }) : trouble(x)}</b>
              <span>{x.kind === "twice" ? rich(x.other.as === "helps" ? "today.twiceHelps" : "today.twiceLeads", { other: <bdi>{nameOfTour(x.other.tour)}</bdi>, a: <Time>{f.time(String(x.other.tour["starts_at"]))}</Time>, tour: <bdi>{nameOfTour(tour)}</bdi>, b: <Time>{f.time(String(tour["starts_at"]))}</Time> }) : <TourLink tour={tour} />}</span>
            </Entry>
          );
        })}
      </Group>
      {lead === null ? null : <WhoLeads port={port} tour={lead} onClose={() => { setLead(null); changed(); }} />}
    </Page>
  );
}
