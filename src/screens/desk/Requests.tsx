/** Private tours asked for: who waits for an answer, and the one that is open beside them. */
import { useState, type ReactNode } from "react";

import "../money/shared.css";
import "./requests.css";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { Failed, useEvery, useKept, useSaving } from "../../components/saving.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Amount, Day } from "../../components/tour.tsx";
import { Btn, Chip, classes, Empty, Field, Say, SelectField, TextArea, TextField, type IconName, type Tone } from "../../components/ui.tsx";
import { num, str, type Row } from "../../data/rows.ts";
import { instantIn, tidy } from "../../i18n/format.ts";
import { Comma, Run, useI18n } from "../../i18n/index.tsx";
import { LANGUAGES } from "../../i18n/languages.ts";
import { useFormat } from "../../i18n/useFormat.tsx";
import { Page } from "../../staff/Frame.tsx";
import { mayOpen } from "../../staff/nav.ts";
import { newKey, refusalOf, type StaffPort } from "../../staff/port.ts";
import { confirm, declineRequest, freeTour, moneyIsHere, moreTime, readRequest, readRequests, takeBackOffer, writeRequest, type RequestPage } from "../../staff/ports/money.ts";
import { RUNNING, today } from "../../staff/ports/office.ts";
import { changed, goStaff, tell, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { useMedia } from "../../state/useMedia.ts";
import { useCoins } from "../../i18n/coins.ts";
import { whole } from "../office/fields.tsx";
import { Facts, useLang } from "../office/parts.tsx";
import { dayPart } from "../office/plan.ts";
import { contactOf } from "./sell.ts";
import { OfferForm } from "./OfferForm.tsx";

const LOOKS: Record<string, readonly [Tone, IconName]> = { new: ["info", "inbox"], offered: ["info", "send"], booked: ["pos", "check"], declined: ["n", "x"], lapsed: ["n", "clock"] };
function RequestChip({ state }: { state: string }) {
  const { t } = useI18n();
  const [tone, icon] = LOOKS[state] ?? LOOKS["new"]!;
  return <Chip tone={tone} icon={icon}>{t(state === "lapsed" ? "req.ranOut" : (`requests.${state}` as "requests.new"))}</Chip>;
}
/** Offered or paid by transfer, and nobody was quicker. */
const LIVE = ["held", "offered", "awaiting_transfer", "booked", "moving"];

export default function Requests({ port, rest }: ScreenProps) {
  const { t } = useI18n();
  const version = useStaff((s) => s.version);
  const wide = useMedia("(min-width: 900px)");
  const [writing, setWriting] = useState(false);
  const read = useKept(useAsync(() => readRequests(port), [port, version]));
  useEvery(60_000, read.reload);
  if (read.status === "error") return <Page title={t("nav.requests")}><NotRead error={read.error} onRetry={read.reload} /></Page>;
  if (read.status !== "ready") return <Page title={t("nav.requests")}><Loading /></Page>;
  const list = read.value;
  const open = rest ?? (wide && list[0] !== undefined ? String(list[0]["id"]) : null);
  const add = port.me().can("requests", "create") ? <Btn icon="plus" onClick={() => setWriting(true)}>{t("req.write")}</Btn> : undefined;
  const one = open === null ? null : <One key={open} port={port} id={open} />;
  return (
    <Page title={t("nav.requests")} actions={wide || rest === null ? add : undefined} onBack={!wide && rest !== null ? () => goStaff("requests") : undefined} className="m-requests o-form">
      {list.length === 0 ? <Empty act={add}><b>{t("req.none")}</b><br />{t("req.noneSub")}</Empty> : wide ? <div className="m-beside"><List rows={list} open={open} />{one}</div> : (one ?? <List rows={list} open={null} />)}
      {writing ? <WriteDown port={port} onClose={() => setWriting(false)} /> : null}
    </Page>
  );
}

function List({ rows, open }: { rows: readonly Row[]; open: string | null }) {
  const { t } = useI18n();
  const f = useFormat();
  return (
    <ul className="rule m-list" aria-label={t("nav.requests")}>
      {rows.map((r) => {
        const on = String(r["id"]) === open;
        return (
          <li key={String(r["id"])} className={classes(on && "on")}>
            <button type="button" className="bare" aria-current={on || undefined} onClick={() => goStaff("requests", String(r["id"]))}>
              <span className="row"><b className="grow"><bdi>{str(r["buyer_name"]) ?? t("found.noName")}</bdi></b><RequestChip state={String(r["state"])} /></span>
              <span>{t("req.line", { tour: str(r["tour"]) ?? "", n: num(r["people"]) ?? 0 })}{str(r["wish_on"]) === null ? null : <><Comma /><Day>{f.day(dayPart(r["wish_on"]))}</Day></>}</span>
              <span className="mut sm">{t("req.asked", { when: f.when(String(r["created_at"])) })}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function One({ port, id }: { port: StaffPort; id: string }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const lang = useLang();
  const version = useStaff((s) => s.version);
  const [again, setAgain] = useState(false);
  const [no, setNo] = useState(false);
  const read = useKept(useAsync(() => readRequest(port, id), [port, id, version]));
  if (read.status === "error") return <NotRead error={read.error} onRetry={read.reload} />;
  if (read.status !== "ready") return <Loading />;
  const page = read.value;
  if (page === null) return <Empty>{t("req.gone")}</Empty>;
  const { request: r, offer, tour } = page;
  const state = String(r["state"]);
  const live = offer !== null && LIVE.includes(String(offer["state"]));
  const may = port.me().can("departures", "create") && port.me().can("bookings", "create") && port.me().can("guides", "read");
  const wish = str(r["wish_on"]) === null ? null : f.day(dayPart(r["wish_on"]));
  const contact = [str(r["email"]), str(r["phone"])].filter((x) => x !== null);
  const form = may && page.program !== null ? <OfferForm port={port} page={page} onNo={state === "lapsed" ? undefined : () => setNo(true)} /> : <Say tone="info" icon="info">{t("req.officeOffers")}</Say>;
  let body: ReactNode;
  if (state === "declined") body = <><p>{str(r["declined_at"]) === null ? t("req.declined") : t("req.declinedOn", { day: f.day(String(r["declined_at"])) })}</p><section><h3 className="m-h">{t("req.theyRead")}</h3><p className="m-words"><bdi>{str(r["answer_text"]) ?? t("req.noWords")}</bdi></p></section></>;
  else if (offer !== null && (state === "booked" || offer["state"] === "booked")) body = <Booked offer={offer} />;
  else if (live && offer["state"] === "awaiting_transfer") body = <Waiting port={port} page={page} may={may} />;
  else if (live) body = <Open port={port} page={page} may={may} />;
  else if (state === "lapsed" && !again) {
    const left = tour !== null && RUNNING.includes(String(tour["state"]));
    body = <RanOut port={port} page={page} may={may} left={left} onAgain={() => setAgain(true)} />;
  } else body = <>{state === "offered" ? <Say tone="warn" icon="triangle-alert" title={t("req.half")}>{t("req.halfSub")}</Say> : null}{form}</>;
  return (
    <div className="col m-one">
      <header>
        <div className="row"><h2 className="grow"><bdi>{str(r["buyer_name"]) ?? t("found.noName")}</bdi></h2><RequestChip state={state} /></div>
        <p className="o-17">{rich("req.head", { tour: <bdi>{str(r["tour"]) ?? ""}</bdi>, people: <b>{t("found.people", { n: num(r["people"]) ?? 0 })}</b> })}{wish === null ? null : <><Comma />{rich("req.wished", { day: <Day>{wish}</Day> })}</>}</p>
        <p className="mut">{contact.map((c, i) => <span key={c}>{i === 0 ? "" : " · "}<bdi>{c}</bdi></span>)}{str(r["language"]) === null ? null : <>{contact.length === 0 ? "" : " · "}{lang(r["language"])}</>}</p>
        {str(r["note"]) === null ? null : <p className="m-words"><bdi>{str(r["note"])}</bdi></p>}
      </header>
      {body}
      {no ? <SayNo port={port} request={r} onClose={() => setNo(false)} /> : null}
    </div>
  );
}

/** What one press does: the reason it was refused, or a word that it is done. */
function useStep(port: StaffPort) {
  const { t } = useI18n();
  const saving = useSaving();
  const run = (work: () => Promise<unknown>, said?: string) =>
    void saving.run(async () => {
      try {
        await work();
      } catch (error) {
        changed();
        throw error;
      }
      if (said !== undefined) tell(said);
      changed();
    });
  const code = refusalOf(saving.error)?.code;
  return { run, busy: saving.busy, failed: <Failed saving={saving}>{code === "ROW_CHANGED" ? t("req.quicker") : undefined}</Failed>, port };
}
const SeeTour = ({ offer }: { offer: Row }) => {
  const { t } = useI18n();
  return <div className="row wrap"><Btn onClick={() => goStaff("booking", String(offer["id"]))}>{t("desk.seeBooking")}</Btn>{offer["departure_id"] === null ? null : <Btn onClick={() => goStaff("departure", String(offer["departure_id"]))}>{t("req.seeTour")}</Btn>}</div>;
};
function OfferFacts({ offer, by }: { offer: Row; by?: ReactNode }) {
  const { t } = useI18n();
  const f = useFormat();
  return <Facts rows={[[t("req.day"), str(offer["starts_at"]) === null ? "" : <Day>{f.when(String(offer["starts_at"]))}</Day>], [t("req.reference"), <bdi key="r" className="t">{str(offer["ref"])}</bdi>], [t("req.offered"), <Day key="o">{f.when(String(offer["created_at"]))}</Day>], by === undefined ? null : [t("req.price"), by]]} />;
}
function Booked({ offer }: { offer: Row }) {
  const { t, stop } = useI18n();
  const coins = useCoinsHere();
  return <><Say tone="pos" icon="circle-check" title={t("req.isBooked")}>{stop(t("found.paidOf", { m: coins.text(num(offer["paid"]) ?? 0) }))}</Say><OfferFacts offer={offer} by={<Amount>{coins.text(num(offer["total"]) ?? 0)}</Amount>} /><SeeTour offer={offer} /></>;
}
const useCoinsHere = () => useCoins(useStaff((s) => s.port)!);

function Open({ port, page, may }: { port: StaffPort; page: RequestPage; may: boolean }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const coins = useCoins(port);
  const step = useStep(port);
  const [asking, setAsking] = useState(false);
  const offer = page.offer!;
  const until = String(offer["offer_until"]);
  return (
    <>
      <Say tone="info" icon="hourglass" title={rich("req.openUntil", { when: <Day>{f.when(until)}</Day> })}>{t(num(offer["transfer_ok"]) === 1 || offer["transfer_ok"] === true ? "req.orTransfer" : "req.linkOnly")}</Say>
      <OfferFacts offer={offer} by={<Amount>{coins.text(num(offer["total"]) ?? 0)}</Amount>} />
      {step.failed}
      {may ? <div className="row wrap"><Btn onClick={() => setAsking(true)}>{t("req.moreTime")}</Btn><Btn busy={step.busy} onClick={() => step.run(() => takeBackOffer(port, page), t("req.taken"))}>{t("req.takeBack")}</Btn></div> : null}
      <SeeTour offer={offer} />
      {asking ? <MoreTime port={port} offer={offer} onClose={() => setAsking(false)} /> : null}
    </>
  );
}
function Waiting({ port, page, may }: { port: StaffPort; page: RequestPage; may: boolean }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const coins = useCoins(port);
  const step = useStep(port);
  const [asking, setAsking] = useState(false);
  const [here, setHere] = useState(false);
  const offer = page.offer!;
  const by = str(offer["pay_by"]);
  const came = num(offer["money_in"]) ?? 0;
  if ((num(offer["due"]) ?? 0) <= 0 && may)
    return (
      <>
        <Say tone="pos" icon="circle-check" title={t("pays.isIn")} act={<Btn kind="main" busy={step.busy} onClick={() => step.run(() => confirm(port, String(offer["id"])), t("req.nowBooked"))}>{t("req.bookIt")}</Btn>} />
        {step.failed}
        <OfferFacts offer={offer} by={<Amount>{coins.text(num(offer["total"]) ?? 0)}</Amount>} />
        <SeeTour offer={offer} />
      </>
    );
  const days = by === null ? null : Math.max(0, Math.ceil((Date.parse(by) - port.now()) / 86_400_000));
  return (
    <>
      {came > 0 ? <Say tone="warn" icon="landmark" title={<Run>{t("found.came", { m: coins.text(came) })}{t("found.missing", { m: coins.text(num(offer["due"]) ?? 0) })}</Run>}>{t("req.keepsOpen")}</Say> : <Say tone="warn" icon="landmark" title={<>{rich("req.waitFor", { m: <Amount>{coins.text(num(offer["due"]) ?? 0)}</Amount> })}{f.stop(days === null ? "" : f.comma + t("req.daysLeft", { n: days }))}</>}>{by === null ? undefined : rich("req.freeAgain", { day: <Day>{f.day(by)}</Day> })}</Say>}
      <OfferFacts offer={offer} />
      {step.failed}
      {may ? <div className="row wrap"><Btn kind="main" onClick={() => setHere(true)}>{t("req.moneyHere")}</Btn>{came > 0 ? null : <Btn onClick={() => setAsking(true)}>{t("req.moreTime")}</Btn>}<Btn busy={step.busy} onClick={() => step.run(() => takeBackOffer(port, page), t("req.taken"))}>{t(came > 0 ? "req.takeBackAll" : "req.takeBack")}</Btn></div> : null}
      <SeeTour offer={offer} />
      {here ? <MoneyHere port={port} booking={offer} onClose={() => setHere(false)} /> : null}
      {asking ? <MoreTime port={port} offer={offer} onClose={() => setAsking(false)} /> : null}
    </>
  );
}
function RanOut({ port, page, may, left, onAgain }: { port: StaffPort; page: RequestPage; may: boolean; left: boolean; onAgain: () => void }) {
  const { t } = useI18n();
  const coins = useCoins(port);
  const back = num(page.offer?.["give_back"]) ?? 0;
  const step = useStep(port);
  return (
    <>
      <Say tone="n" icon="clock" title={t("req.over")}>{left ? t("req.overStill") : t("req.overSub")}</Say>
      {back <= 0 ? null : <Say tone="warn" icon="undo-2" title={t("req.lateMoney", { m: coins.text(back) })} act={mayOpen(port.me(), "payments") ? <Btn onClick={() => goStaff("payments", String(page.offer!["id"]))}>{t("nav.payments")}</Btn> : undefined} />}
      {step.failed}
      {may ? <div className="row wrap"><Btn kind="main" icon="send" onClick={onAgain}>{t("req.again")}</Btn>{left ? <Btn busy={step.busy} onClick={() => step.run(() => freeTour(port, page.tour), t("req.freed"))}>{t("req.outOfPlan")}</Btn> : null}</div> : null}
    </>
  );
}

/** An amount that came by transfer. The same press sent twice writes it down once. */
export function MoneyHere({ port, booking, onClose }: { port: StaffPort; booking: Row; onClose: () => void }) {
  const { t } = useI18n();
  const coins = useCoins(port);
  const step = useStep(port);
  const due = num(booking["due"]) ?? 0;
  const [text, setText] = useState(due > 0 ? coins.typed(due) : "");
  const [key] = useState(newKey);
  const amount = coins.above(text);
  return (
    <Sheet title={t("req.moneyHere")} onClose={onClose} foot={<div className="row wrap"><Btn kind="main" busy={step.busy} disabled={amount === null} onClick={() => step.run(async () => { await moneyIsHere(port, booking, amount!, key); onClose(); }, t("req.moneySaved"))}>{t("req.moneySave")}</Btn><Btn onClick={onClose}>{t("common.close")}</Btn></div>}>
      {step.failed}
      <TextField label={t("req.howMuch")} mono inputMode="decimal" value={text} error={text !== "" && amount === null ? t("req.badAmount") : undefined} onChange={(e) => setText(e.target.value)} />
      <p className="mut">{amount !== null && amount < due ? t("req.partHere", { m: coins.text(tidy(due - amount)) }) : t("req.fullHere")}</p>
    </Sheet>
  );
}
function MoreTime({ port, offer, onClose }: { port: StaffPort; offer: Row; onClose: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const step = useStep(port);
  const zone = port.zone();
  const now = String(offer[offer["state"] === "awaiting_transfer" ? "pay_by" : "offer_until"] ?? offer["offer_until"]);
  const close = Date.parse(String(offer["sales_close_at"] ?? offer["starts_at"]));
  const [day, setDay] = useState(f.dayOf(new Date(Math.min(close, Date.parse(now) + 2 * 86_400_000)).toISOString()));
  const until = /^\d{4}-\d{2}-\d{2}$/.test(day) ? Math.min(close, Date.parse(instantIn(day, "20:00", zone))) : NaN;
  const ok = until > port.now();
  return (
    <Sheet title={t("req.moreTime")} onClose={onClose} foot={<div className="row wrap"><Btn kind="main" busy={step.busy} disabled={!ok} onClick={() => step.run(async () => { await moreTime(port, offer, new Date(until).toISOString()); onClose(); }, t("req.timeGiven"))}>{ok ? t("found.giveUntil", { when: f.when(new Date(until).toISOString()) }) : t("req.moreTime")}</Btn><Btn onClick={onClose}>{t("common.close")}</Btn></div>}>
      {step.failed}
      <Field label={t("found.untilWhen")} hint={t("req.notPast", { when: f.when(new Date(close).toISOString()) })} error={ok ? undefined : t("req.pastDay")}>{(p) => <input type="date" {...p} value={day} min={today(port)} max={f.dayOf(new Date(close).toISOString())} onChange={(e) => setDay(e.target.value)} />}</Field>
    </Sheet>
  );
}
function SayNo({ port, request, onClose }: { port: StaffPort; request: Row; onClose: () => void }) {
  const { t } = useI18n();
  const step = useStep(port);
  const [words, setWords] = useState("");
  return (
    <Sheet title={t("req.sayNo")} onClose={onClose} foot={<div className="row wrap"><Btn kind="main" icon="send" busy={step.busy} disabled={words.trim() === ""} onClick={() => step.run(async () => { await declineRequest(port, request, words.trim()); onClose(); }, t("req.saidNo"))}>{t("req.sendNo")}</Btn><Btn onClick={onClose}>{t("common.close")}</Btn></div>}>
      {step.failed}
      <TextArea label={t("req.yourWords")} hint={t("req.yourWordsHint")} rows={5} maxLength={1500} value={words} onChange={(e) => setWords(e.target.value)} />
    </Sheet>
  );
}

function WriteDown({ port, onClose }: { port: StaffPort; onClose: () => void }) {
  const { t, locale } = useI18n();
  const lang = useLang();
  const step = useStep(port);
  const programs = useAsync(() => port.rows("programs", { where: [{ column: "state", op: "eq", value: "on_sale" }], order: "name.asc" }), [port]);
  const list = programs.status === "ready" ? programs.value : [];
  const [v, set] = useState({ program: "", name: "", contact: "", phone: "", people: "", wish: "", wish2: "", language: (LANGUAGES as readonly string[]).includes(locale) ? locale : "en-US", note: "" });
  const [pressed, setPressed] = useState(false);
  const program = v.program === "" ? String(list[0]?.["id"] ?? "") : v.program;
  const people = whole(v.people, 1, 200);
  const { email } = contactOf(v.contact);
  const from = today(port);
  const ok = program !== "" && v.name.trim() !== "" && email !== null && people !== null && v.wish >= from && (v.wish2 === "" || v.wish2 >= from);
  const save = () => {
    setPressed(true);
    if (!ok) return;
    step.run(async () => {
      const made = await writeRequest(port, { program_id: program, buyer_name: v.name.trim(), email, phone: str(v.phone.trim()), language: v.language, people, wish_on: v.wish, wish_on_2: v.wish2 === "" ? null : v.wish2, note: str(v.note.trim()) });
      onClose();
      goStaff("requests", String(made["id"]));
    }, t("req.written"));
  };
  const miss = (bad: boolean, words: string) => (pressed && bad ? words : undefined);
  return (
    <Sheet title={t("req.write")} onClose={onClose} foot={<div className="row wrap"><Btn kind="main" busy={step.busy} onClick={save}>{t("req.writeIt")}</Btn><Btn onClick={onClose}>{t("common.close")}</Btn></div>}>
      {step.failed}
      <SelectField label={t("req.which")} value={program} options={list.map((p) => ({ value: String(p["id"]), label: str(p["name"]) ?? "" }))} onChange={(e) => set({ ...v, program: e.target.value })} />
      <TextField label={t("desk.name")} value={v.name} maxLength={120} autoComplete="off" error={miss(v.name.trim() === "", t("req.needName"))} onChange={(e) => set({ ...v, name: e.target.value })} />
      <TextField label={t("desk.mail")} type="email" value={v.contact} maxLength={254} autoComplete="off" hint={t("req.mailHint")} error={miss(email === null, t("req.needMail"))} onChange={(e) => set({ ...v, contact: e.target.value })} />
      <TextField label={t("req.phone")} type="tel" value={v.phone} maxLength={40} autoComplete="off" onChange={(e) => set({ ...v, phone: e.target.value })} />
      <TextField label={t("req.howMany")} inputMode="numeric" value={v.people} autoComplete="off" error={miss(people === null, t("req.needPeople"))} onChange={(e) => set({ ...v, people: e.target.value })} />
      <Field label={t("req.wishDay")} error={miss(v.wish < from, t("req.needDay"))}>{(p) => <input type="date" {...p} min={from} value={v.wish} onChange={(e) => set({ ...v, wish: e.target.value })} />}</Field>
      <Field label={t("req.wishDay2")}>{(p) => <input type="date" {...p} min={from} value={v.wish2} onChange={(e) => set({ ...v, wish2: e.target.value })} />}</Field>
      <SelectField label={t("common.language")} value={v.language} options={LANGUAGES.map((l) => ({ value: l, label: lang(l) }))} onChange={(e) => set({ ...v, language: e.target.value })} />
      <TextArea label={t("found.note")} rows={3} maxLength={500} value={v.note} onChange={(e) => set({ ...v, note: e.target.value })} />
    </Sheet>
  );
}
