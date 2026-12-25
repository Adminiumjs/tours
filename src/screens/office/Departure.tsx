/** One tour on one day: who comes, what it is made of, what it earns, and everything the office does with it. */
import { useState, type ReactNode } from "react";

import { hrefOf } from "../../app/address.ts";
import type { ScreenProps } from "../../app/staffScreens.ts";
import { Failed, useEvery, useKept, useSaving } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Line, StateChip, Sum, type Event } from "../../components/tour.tsx";
import { Btn, Go, Say, Table, TextArea } from "../../components/ui.tsx";
import { groupBy, idOf, num, str, yes, type Row } from "../../data/rows.ts";
import { Colon, Comma, Run, useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { Page } from "../../staff/Frame.tsx";
import { goAhead } from "../../staff/ports/calloff.ts";
import { nameOfTour, readTour, RUNNING, writeNote, type TourPage } from "../../staff/ports/office.ts";
import { mayOpen } from "../../staff/nav.ts";
import { changed, goStaff, tell, useStaff } from "../../staff/state.ts";
import type { StaffPort } from "../../staff/port.ts";
import { useAsync } from "../../state/useAsync.ts";
import { useMedia } from "../../state/useMedia.ts";
import { clashOf, firstName, nameOf, troublesOf, type Clash } from "./plan.ts";
import { Amount, Day, Dot, Sect, Time, useLang, useTrouble } from "./parts.tsx";
import { callTo, costOf, TourParts } from "./TourParts.tsx";
import { WhoLeads } from "./WhoLeads.tsx";
import { WriteToAll } from "../calloff/WriteToAll.tsx";

const LIVE = ["booked", "resold", "awaiting_transfer", "moving", "held", "offered"];
/** The parties of a tour: those who hold a place, or once it is called off, those who held one. */
export const partiesOf = (page: TourPage): Row[] => page.bookings.filter((b) => (page.tour["state"] === "called_off" ? str(b["departure_state"]) !== null && !["kept", "lapsed", "let_go", "cancelled", "cancelled_part", "cancelled_late", "cancelled_by_us"].includes(String(b["state"])) : LIVE.includes(String(b["state"]))));

function Guests({ page }: { page: TourPage }) {
  const { t } = useI18n();
  const f = useFormat();
  const lang = useLang();
  const phone = useMedia("(max-width: 599px)");
  const [whole, setWhole] = useState(false);
  const list = partiesOf(page);
  const first = phone ? 4 : 7;
  const shown = whole ? list : list.slice(0, first);
  const money = list.some((b) => b["total"] !== undefined);
  const name = (b: Row) => <Go href={hrefOf("booking", String(b["id"]))} onGo={() => goStaff("booking", String(b["id"]))} className="o-name"><bdi>{str(b["buyer_name"]) ?? str(b["ref"]) ?? ""}</bdi></Go>;
  const odd = (b: Row) => (["booked", "resold", "to_choose"].includes(String(b["state"])) ? null : <><br /><span className="mut">{t(`bookings.${String(b["state"])}` as "bookings.held")}</span></>);
  const note = (b: Row) => (str(b["note"]) === null ? null : <><br /><span className="mut"><bdi>{str(b["note"])}</bdi></span></>);
  const kept = page.bookings.filter((b) => b["state"] === "kept").reduce((n, b) => n + (num(b["seats"]) ?? 0), 0);
  return (
    <Sect title={t("dep.guests")} className="o-guests" right={list.length === 0 ? undefined : <span>{t("dep.parties", { n: list.length })}</span>}>
      {list.length === 0 ? (
        <p className="o-none">{page.request === null ? <Run><b>{t("dep.nobody")}</b>{RUNNING.includes(String(page.tour["state"])) ? t("dep.nobodySub") : null}</Run> : t("dep.privateNobody", { who: str(page.request["buyer_name"]) ?? "", n: num(page.request["people"]) ?? 0 })}</p>
      ) : phone ? (
        <ul>{shown.map((b, i) => <li key={String(b["id"])} className={i > 0 ? "li o-row" : "o-row"}><span className="grow">{name(b)}<Comma />{num(b["seats"])}<br /><span className="mut">{lang(b["language"])}<Comma />{t(`bookedBy.${String(b["way"])}` as "bookedBy.desk")}</span>{odd(b)}{note(b)}</span>{money ? <Amount>{f.money(num(b["total"]) ?? 0)}</Amount> : null}</li>)}</ul>
      ) : (
        <Table
          label={t("dep.guests")}
          heads={[{ label: t("dep.name") }, { label: t("dep.people"), end: true }, { label: t("common.language") }, { label: t("dep.bookedBy") }, ...(money ? [{ label: t("dep.price"), end: true }] : [])]}
          rows={shown.map((b) => ({ key: String(b["id"]), cells: [<>{name(b)}{odd(b)}{note(b)}</>, num(b["seats"]), lang(b["language"]), t(`bookedBy.${String(b["way"])}` as "bookedBy.desk"), ...(money ? [<Amount>{f.money(num(b["total"]) ?? 0)}</Amount>] : [])] }))}
        />
      )}
      {shown.length === list.length ? null : <div className="o-more"><Btn wide icon="chevron-down" onClick={() => setWhole(true)}>{t("office.showAll", { n: list.length })}</Btn></div>}
      {kept === 0 ? null : <p className="mut o-kept">{t("dep.kept", { n: kept })}</p>}
    </Sect>
  );
}

function Money({ page }: { page: TourPage }) {
  const { t } = useI18n();
  const { tour, parts } = page;
  if (tour["sales"] === undefined || (tour["state"] === "not_run" && num(tour["sales"]) === 0 && (num(tour["parts_cost"]) ?? 0) === 0)) return null;
  const off = tour["state"] === "called_off";
  const n = (c: string) => num(tour[c]) ?? 0;
  if (off) {
    const list = partiesOf(page);
    const open = list.filter((b) => b["state"] === "to_choose");
    const sum = (rows: readonly Row[], c: string) => rows.reduce((s, b) => s + (num(b[c]) ?? 0), 0);
    return (
      <Sect title={t("dep.money")} className="o-money">
        <Sum rows={[{ label: t("dep.paidBy"), amount: sum(list, "paid") }, { label: t("dep.wentBack"), amount: sum(list, "refunded") }]} total={sum(open, "paid") - sum(open, "refunded")} totalLabel={t("dep.couldGo")} note={list.length === 0 ? undefined : t("dep.haveChosen", { n: list.length - open.length, of: list.length })} />
      </Sect>
    );
  }
  // Who may not read what a guide gets sees the sum before it, and that it is so.
  const whole = tour["profit"] !== undefined;
  const left = whole ? n("profit") : n("sales") - n("commissions") - n("parts_cost");
  const rows = [
    { label: t("dep.sales"), amount: n("sales") },
    ...(parts.length > 0 ? costOf(parts).map((p) => ({ label: <bdi>{p.title}</bdi>, amount: -p.amount })) : n("parts_cost") === 0 ? [] : [{ label: t("dep.parts"), amount: -n("parts_cost") }]),
    ...(whole && n("pay") !== 0 ? [{ label: t("dep.guide"), amount: -n("pay") }] : []),
    ...(whole && n("helpers_pay") !== 0 ? [{ label: t("dep.helpersPay"), amount: -n("helpers_pay") }] : []),
    ...(n("commissions") !== 0 ? [{ label: t("dep.commissions"), amount: -n("commissions") }] : []),
  ];
  return (
    <Sect title={t("dep.money")} className="o-money">
      <Sum rows={rows} total={left} totalLabel={t(whole ? "dep.left" : "dep.leftBefore")} note={["settled", "not_run"].includes(String(tour["state"])) ? undefined : t(tour["state"] === "done" ? "dep.notFinal" : "dep.soFar")} />
    </Sect>
  );
}

function Notes({ port, page }: { port: StaffPort; page: TourPage }) {
  const { t } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const may = port.me().can("departure_notes", "create");
  if (!port.me().can("departure_notes", "read")) return null;
  const save = () => {
    if (text.trim() === "") return;
    void saving.run(async () => {
      await writeNote(port, String(page.tour["id"]), text.trim());
      setText("");
      setOpen(false);
      tell(t("dep.noteKept"));
      changed();
    });
  };
  return (
    <Sect title={t("dep.notes")} className="o-notes" right={may ? <Btn className="pill" icon="plus" onClick={() => setOpen(true)}>{t("dep.writeNote")}</Btn> : undefined}>
      {page.notes.length === 0 ? <p className="o-none mut">{t("dep.noNotes")}</p> : <ul className="o-notes-in">{page.notes.map((n) => <li key={String(n["id"])}><b><bdi>{firstName(str(n["made_by"]))}</bdi><Comma /><Day>{f.when(String(n["created_at"]))}</Day></b><br /><bdi>{str(n["text"])}</bdi></li>)}</ul>}
      {!open ? null : (
        <Sheet title={t("dep.writeNote")} onClose={() => setOpen(false)} foot={<Btn kind="main" busy={saving.busy} disabled={text.trim() === ""} onClick={save}>{t("common.save")}</Btn>}>
          <Failed saving={saving} />
          <TextArea label={t("dep.note")} hint={t("dep.noteHint")} rows={4} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
        </Sheet>
      )}
    </Sect>
  );
}

function useHistory(page: TourPage, now: number): Event[] {
  const { t, list, comma } = useI18n();
  const f = useFormat();
  const { tour, parts, bookings, broadcasts, told, from, request } = page;
  const out: Event[] = [];
  const add = (at: unknown, what: ReactNode, who: ReactNode = "") => {
    if (str(at) !== null && Date.parse(String(at)) <= now) out.push({ at: String(at), what, who });
  };
  add(tour["created_at"], request !== null ? t("past.request", { who: str(request["buyer_name"]) ?? "" }) : tour["slot_id"] !== null && tour["slot_id"] !== undefined ? t("past.weekly") : t("past.byHand"));
  for (const [at, asked] of groupBy(parts.filter((p) => str(p["asked_at"]) !== null).map((p) => ({ ...p, minute: String(p["asked_at"]).slice(0, 16) })), "minute")) {
    const who = [...new Set(asked.map((p) => str(p["supplier_name"]) ?? ""))];
    if (at !== "") add(asked[0]!["asked_at"], t("past.asked", { who: list(who), n: who.length }), list(asked.map((p) => str(p["title"]) ?? "")));
  }
  for (const p of parts) if (["confirmed", "declined"].includes(String(p["state"]))) add(p["answered_at"], t(p["state"] === "confirmed" ? "past.confirmed" : "past.declined", { who: str(p["supplier_name"]) ?? "" }), str(p["title"]));
  for (const p of parts) add(p["new_number_at"], t("past.number", { who: str(p["supplier_name"]) ?? "", n: num(p["people"]) ?? 0 }), str(p["title"]));
  for (const m of told.filter((x) => x["kind"] === "moved")) {
    const b = bookings.find((x) => idOf(x["id"]) === idOf(m["booking_id"]));
    const was = from.find((x) => idOf(x["id"]) === idOf(b?.["moving_from_id"]));
    if (b !== undefined) add(m["created_at"], t("past.moved", { who: str(b["buyer_name"]) ?? "", n: num(b["seats"]) ?? 0 }), was === undefined ? "" : t("past.from", { day: f.day(String(was["starts_at"])) }));
  }
  for (const b of broadcasts) add(b["created_at"], t(b["kind"] === "change" ? "past.change" : "past.wrote", { who: firstName(str(b["made_by"])) }), str(b["body"]));
  add(tour["called_off_at"], t("past.off"), [str(tour["off_cause"]) === null ? null : t(`offCause.${String(tour["off_cause"])}` as "offCause.other"), str(tour["off_by"])].filter((x) => x !== null).join(comma));
  if (tour["state"] === "not_run") add(tour["starts_at"], t("departures.not_run"));
  else if (tour["state"] !== "called_off") {
    add(tour["going_at"], t("past.going"), str(tour["going_by"]) ?? "");
    add(tour["starts_at"], t("past.started"));
    if (["done", "settled"].includes(String(tour["state"]))) add(tour["ends_at"], t("past.over"));
    add(tour["settled_at"], t("past.settled"));
  }
  return out.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

/** What has to be known before anything else is read. */
function Alert({ port, page, onLead }: { port: StaffPort; page: TourPage; onLead: () => void }) {
  const { t, list, dayAndHour } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const [numbers, setNumbers] = useState(false);
  const { tour } = page;
  const id = String(tour["id"]);
  const may = port.me().can("departures", "update");
  const guide = firstName(nameOf(page.plan.guides, tour["guide_id"]));
  const said: ReactNode[] = [];
  if (tour["state"] === "to_decide" && num(tour["enough"]) !== 1) {
    const by = str(tour["decide_at"]);
    const left = tour["profit"] !== undefined ? num(tour["profit"]) ?? 0 : tour["sales"] === undefined ? null : (num(tour["sales"]) ?? 0) - (num(tour["commissions"]) ?? 0) - (num(tour["parts_cost"]) ?? 0);
    said.push(
      <Say key="few" tone="warn" icon="hourglass" title={t("dep.decide", { n: num(tour["booked"]) ?? 0, of: num(tour["minimum"]) ?? 0, when: by === null ? "" : f.dayOf(by) === f.dayOf(new Date(port.now()).toISOString()) ? t("common.today") + dayAndHour + f.time(by) : f.when(by) })} act={!may ? undefined : <span className="row wrap"><Btn busy={saving.busy} onClick={() => void saving.run(async () => { await goAhead(port, id); tell(t("today.wentAhead", { tour: nameOfTour(tour) })); changed(); })}>{t("today.goesAhead")}</Btn><Btn onClick={() => goStaff("calloff", id)}>{t("office.callOff")}</Btn></span>}>
        {left === null ? null : <Run>{t(tour["profit"] !== undefined ? "today.ifAhead" : "today.ifAheadBefore")}<Amount>{f.money(left)}</Amount></Run>}
      </Say>,
    );
  }
  if (tour["state"] === "called_off") {
    const parties = partiesOf(page);
    const mails = page.told.filter((m) => m["kind"] !== "moved");
    const reached = (b: Row, states: readonly string[]) => mails.some((m) => idOf(m["booking_id"]) === b["id"] && states.includes(String(m["state"])));
    const missed = parties.filter((b) => !reached(b, ["sent", "queued", "held"]) && reached(b, ["failed", "skipped"]));
    const sent = parties.filter((b) => reached(b, ["sent"])).length;
    if (missed.length > 0)
      said.push(
        <Say key="missed" tone="danger" icon="circle-x" title={t("dep.notReached", { n: missed.length, of: parties.length })} act={numbers || !missed.some((b) => str(b["phone"]) !== null) ? undefined : <Btn kind="main" icon="phone" onClick={() => setNumbers(true)}>{t("dep.showNumbers")}</Btn>}>
          {numbers ? <ul className="o-calls">{missed.map((b) => <li key={String(b["id"])}><b><bdi>{str(b["buyer_name"])}</bdi></b> {str(b["phone"]) === null ? <span>{t("dep.noPhone")}</span> : <Btn className="pill" icon="phone" onClick={() => callTo(str(b["phone"])!)}><bdi dir="ltr">{str(b["phone"])}</bdi></Btn>}</li>)}</ul> : <><bdi>{list(missed.map((b) => str(b["buyer_name"]) ?? ""))}</bdi><Colon />{t("dep.cameBack")}</>}
        </Say>,
      );
    else if (parties.length > 0 && mails.length > 0) said.push(<Say key="told" tone="info" icon="send" title={t("dep.told", { n: sent, of: parties.length })}>{sent < parties.length ? t("dep.othersFollow") : null}</Say>);
  }
  if (tour["state"] === "done") said.push(<Say key="done" tone="info" icon="smartphone" title={t("dep.counting", { n: num(tour["came"]) ?? 0, of: num(tour["booked"]) ?? 0 })}>{t("dep.countingSub")}</Say>);
  if (tour["state"] === "not_run") said.push(<Say key="empty" tone="n" icon="moon">{t((num(tour["parts_cost"]) ?? 0) > 0 ? "dep.notRunBill" : "dep.notRun")}</Say>);
  if (tour["state"] === "settled") said.push(<Say key="settled" tone="n" icon="lock">{t("dep.settled")}</Say>);
  if (RUNNING.includes(String(tour["state"])) && tour["lead_state"] === "declined") said.push(<Say key="no" tone="danger" icon="circle-x" title={t("dep.guideNo", { who: guide })} act={may ? <Btn kind="main" onClick={onLead}>{t("dep.otherGuide")}</Btn> : undefined}>{t("today.noReason")}</Say>);
  if (yes(tour["private"])) said.push(<Say key="private" tone="n" icon="users-round" title={t("dep.private", { who: str(page.request?.["buyer_name"]) ?? "" })} act={page.request === null ? undefined : <Btn onClick={() => goStaff("requests", String(page.request!["id"]))}>{t("dep.seeRequest")}</Btn>}>{t("dep.privateSub")}</Say>);
  return <><Failed saving={saving} />{said}</>;
}

export default function Departure({ port, rest }: ScreenProps) {
  const { t } = useI18n();
  const f = useFormat();
  const lang = useLang();
  const version = useStaff((s) => s.version);
  const read = useKept(useAsync(() => (rest === null ? Promise.resolve(null) : readTour(port, rest)), [port, rest, version]));
  useEvery(60_000, read.reload);
  const [sheet, setSheet] = useState<"lead" | "write" | null>(null);
  const page = read.status === "ready" ? read.value : null;
  const trouble = useTrouble(page?.plan.guides ?? []);
  const history = useHistory(page ?? NOTHING, port.now());
  if (page === null)
    return (
      <Page title={t("nav.departure")} onBack={() => goStaff("week")}>
        {read.status === "loading" ? <Loading /> : read.status === "error" ? <NotRead error={read.error} onRetry={read.reload} /> : <Say tone="info" icon="info" title={t("dep.gone")} act={<Btn onClick={() => goStaff("week")}>{t("nav.week")}</Btn>} />}
      </Page>
    );
  const { tour, plan } = page;
  const me = port.me();
  const id = String(tour["id"]);
  const [starts, ends, state] = [String(tour["starts_at"]), String(tour["ends_at"]), String(tour["state"])];
  const off = state === "called_off";
  const running = RUNNING.includes(state);
  const may = me.can("departures", "update");
  const knows = me.can("guides", "read");
  const parties = partiesOf(page);
  const guide = nameOf(plan.guides, tour["guide_id"]);
  const wrong = running ? troublesOf(tour, plan, f.dayOf, knows).filter((x) => x.kind !== "few") : [];
  const boat = nameOf(plan.vehicles, tour["vehicle_id"]);
  const place = str(page.place?.["name"]);
  const also = (x: Clash) => t("dep.alsoOn", { tour: nameOfTour(x.tour), time: f.time(String(x.tour["starts_at"])) });
  const helpers = page.helpers.filter((h) => h["state"] !== "declined").map((h) => ({ id: String(h["id"]), who: firstName(nameOf(plan.guides, h["guide_id"])), other: running ? clashOf(String(h["guide_id"]), tour, plan) : null }));
  const started = Date.parse(starts) <= port.now();
  return (
    <Page title={<bdi>{nameOfTour(tour)}</bdi>} sub={<b><Day>{f.day(starts)}</Day></b>} actions={<StateChip of="departures" state={state} />} onBack={() => goStaff("week", f.dayOf(starts))} className="o-tour">
      <section className="sky o-sky" aria-label={nameOfTour(tour)}>
        <Line from={starts} to={ends} off={off} where={place === null ? undefined : <bdi>{place}</bdi>} />
        <dl>
          {!knows && guide === null ? null : (
            <><dt>{t("dep.guide")}</dt><dd><span>{guide === null ? <b>{t("plan.noGuide")}</b> : <bdi>{firstName(guide)}</bdi>}{tour["lead_state"] === "asked" ? f.inside(t("lead.asked")) : null}{wrong.filter((x) => x.kind !== "noGuide" && !(x.kind === "twice" && x.helper)).map((x) => <b key={x.kind}>{f.inside(x.kind === "twice" ? also(x.other) : trouble(x))}</b>)}{helpers.map((h) => <span key={h.id}><Dot />{t("dep.with", { who: h.who })}{h.other === null ? null : <b>{f.inside(also(h.other))}</b>}</span>)}</span>{running && may && knows ? <button type="button" className="bare o-link" onClick={() => setSheet("lead")}>{t("common.change")}</button> : null}</dd></>
          )}
          {boat === null ? null : <><dt>{t("dep.boat")}</dt><dd><bdi>{boat}</bdi></dd></>}
          <dt>{t("common.language")}</dt><dd>{lang(tour["language"])}</dd>
        </dl>
        <p className="o-many"><Time><b>{num(tour["booked"]) ?? 0}</b></Time> <span>{t("dep.of", { of: num(tour["places"]) ?? 0 })}</span></p>
      </section>
      <div className="row wrap o-doing">
        {me.can("bookings", "create") && running && !started && !me.can("broadcasts", "create") ? <Btn kind="main" icon="plus" onClick={() => goStaff("desk", id)}>{t("dep.newBooking")}</Btn> : null}
        {me.can("broadcasts", "create") && parties.length > 0 && running ? <Btn icon="mail" onClick={() => setSheet("write")}>{t("dep.writeToAll")}</Btn> : null}
        {may && running && !started ? <><Btn icon="clock" onClick={() => goStaff("change", id)}>{t("dep.change")}</Btn><Btn icon="ban" onClick={() => goStaff("calloff", id)}>{t("office.callOff")}</Btn></> : null}
        {off ? <Btn icon="ban" onClick={() => goStaff("calloff", id)}>{t("dep.seeCallOff")}</Btn> : null}
        {!off && parties.length > 0 && f.dayOf(starts) <= f.dayOf(new Date(port.now()).toISOString()) && mayOpen(me, "guestlist") ? <Btn icon="clipboard-list" onClick={() => goStaff("guestlist", id)}>{t("nav.guestlist")}</Btn> : null}
        {!running && !off && parties.length > 0 ? <Btn icon="printer" onClick={() => window.print()}>{t("dep.print")}</Btn> : null}
      </div>
      <Alert port={port} page={page} onLead={() => setSheet("lead")} />
      <div className="o-two-cols">
        <div className="o-col"><Guests page={page} /><Notes port={port} page={page} /></div>
        <div className="o-col">
          {me.can("departure_parts", "read") ? <TourParts port={port} page={page} /> : null}
          <Money page={page} />
          <Sect title={t("dep.history")} className="o-history"><ol className="past">{history.map((e, i) => <li key={i}><b>{e.what}</b><br /><span className="sm"><Day>{f.when(e.at)}</Day>{e.who === "" || e.who === null ? null : <><Dot /><bdi>{e.who}</bdi></>}</span></li>)}</ol></Sect>
        </div>
      </div>
      {sheet === "lead" ? <WhoLeads port={port} tour={tour} onClose={() => setSheet(null)} /> : null}
      {sheet === "write" ? <WriteToAll port={port} tour={tour} onClose={() => setSheet(null)} /> : null}
    </Page>
  );
}
const NOTHING: TourPage = { tour: {}, parts: [], bookings: [], notes: [], helpers: [], broadcasts: [], suppliers: [], place: null, request: null, told: [], from: [], plan: { tours: [], helpers: [], guides: [], leads: [], absences: [], vehicles: [], closures: [], refusals: [], refusedSlots: [], programs: [] } };
