/** What is done for one party, each in a sheet of its own: another day, more or fewer people, a cancel and what it costs, a payment. */
import { useState, type ReactNode } from "react";

import { Failed, useSaving } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Days, PartyCount, Times } from "../../components/tour.tsx";
import { Btn, Field, Say, SelectField, TextArea, TextField } from "../../components/ui.tsx";
import { idOf, num, str, type Row } from "../../data/rows.ts";
import { addDays, instantIn, rounded, tidy, typed } from "../../i18n/format.ts";
import { useI18n } from "../../i18n/index.tsx";
import { LANGUAGES } from "../../i18n/languages.ts";
import { useFormat } from "../../i18n/useFormat.tsx";
import { newKey, refusalOf, type StaffPort } from "../../staff/port.ts";
import { confirm, takeAtTill } from "../../staff/ports/money.ts";
import { cancelBooking, cancelByUs, cancelStep, changeParty, changeWho, chooseFor, daysFor, givesVouchers, letMoveUntil, linkAgain, mayMove, moveBooking, today, type BookingPage } from "../../staff/ports/office.ts";
import { changed, tell, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { Num, useTyped, whole } from "./fields.tsx";
import { MoneyHere } from "../desk/Requests.tsx";
import { Amount, Pills, useLang } from "./parts.tsx";
import { amountTyped } from "./plan.ts";

export type SheetName = "move" | "party" | "cancel" | "by-us" | "let-move" | "choose" | "till" | "rest" | "who" | "note";
interface Props { port: StaffPort; page: BookingPage; office: boolean; onOpen: (s: SheetName) => void; onClose: () => void }

const Figures = ({ rows }: { rows: readonly (readonly [string, string])[] }) => (
  <dl className="o-figures">{rows.map(([k, v], i) => <div key={k} className={i === rows.length - 1 ? "all" : undefined}><dt>{k}</dt><dd><Amount>{v}</Amount></dd></div>)}</dl>
);
/** The sheet every one of them stands in: what went wrong in its words, one main button, and a way out that changes nothing. */
function Frame({ title, children, label, can = true, run, said, leave, onClose, wrong }: { title: string; children: ReactNode; label: string; can?: boolean; run: () => Promise<unknown>; said: string; leave?: string; onClose: () => void; wrong?: (code: string) => string | undefined }) {
  const { t } = useI18n();
  const saving = useSaving();
  const code = refusalOf(saving.error)?.code;
  const words = code === undefined ? undefined : code === "ROW_CHANGED" ? t("found.quicker") : wrong?.(code);
  return (
    <Sheet title={title} onClose={onClose} foot={<div className="row wrap"><Btn kind="main" busy={saving.busy} disabled={!can} onClick={() => void saving.run(async () => { try { await run(); } catch (error) { changed(); throw error; } tell(said); changed(); onClose(); })}>{label}</Btn><Btn kind="quiet" onClick={onClose}>{leave ?? t("common.close")}</Btn></div>}>
      <Failed saving={saving}>{words}</Failed>
      {children}
    </Sheet>
  );
}
const paidOf = (b: Row): number => (num(b["paid"]) ?? 0) - (num(b["refunded"]) ?? 0);

function Move({ port, page, office, onClose }: Props) {
  const { t } = useI18n();
  const f = useFormat();
  const { booking: b } = page;
  const days = useAsync(() => daysFor(port, b), [port, b["id"], b["departure_id"]]);
  const [from, setFrom] = useState(today(port));
  const [day, setDay] = useState<string | null>(null);
  const [tour, setTour] = useState<string | null>(null);
  const list = days.status === "ready" ? days.value : [];
  const on = (d: string) => list.filter((x) => f.dayOf(String(x["starts_at"])) === d);
  const left = (x: Row) => (num(x["places"]) ?? 0) - (num(x["booked"]) ?? 0);
  const target = list.find((x) => x["id"] === tour);
  const late = b["state"] === "booked" && !mayMove(b, port.now());
  const last = list.length === 0 ? "" : f.dayOf(String(list.at(-1)!["starts_at"]));
  return (
    <Frame
      title={t("found.moveTitle")} label={target === undefined ? t("found.move") : t("found.moveTo", { when: f.when(String(target["starts_at"])) })} can={target !== undefined && (!late || office)} said={t("found.moved")} onClose={onClose}
      run={async () => {
        // The time to move is over for them; the office opens it for the few minutes this takes.
        if (late) await letMoveUntil(port, String(b["id"]), new Date(port.now() + 15 * 60_000).toISOString());
        await moveBooking(port, String(b["id"]), String(target!["id"]));
      }}
      wrong={() => t("found.noRoom")}
    >
      <p>{t("found.moveSub", { n: num(b["seats"]) ?? 0 })}</p>
      {late ? <Say tone="info" icon="info">{t(office ? "found.moveLate" : "found.askOffice")}</Say> : null}
      {days.status === "loading" ? <Loading /> : days.status === "error" ? <NotRead error={days.error} onRetry={days.reload} /> : list.length === 0 ? <Say tone="warn" icon="calendar-days" title={t("found.noOtherDay")}>{t("found.noOtherDaySub")}</Say> : (
        <>
          <Days days={[...Array(28).keys()].map((i) => { const d = addDays(from, i); const n = on(d); return { day: d, state: n.length > 0 ? ("free" as const) : ("none" as const), left: null }; })} picked={day} onPick={(d) => { setDay(d); setTour(on(d).length === 1 ? String(on(d)[0]!["id"]) : null); }} />
          <div className="row wrap">{from > today(port) ? <Btn icon="chevron-left" onClick={() => setFrom(addDays(from, -28))}>{t("found.earlier")}</Btn> : null}{last >= addDays(from, 28) ? <Btn icon="chevron-right" onClick={() => setFrom(addDays(from, 28))}>{t("found.later")}</Btn> : null}</div>
          {day === null ? null : <Times times={on(day).map((x) => ({ id: String(x["id"]), starts: String(x["starts_at"]), language: String(x["language"]), state: "free" as const, left: left(x) }))} picked={tour} onPick={setTour} />}
        </>
      )}
    </Frame>
  );
}
function Party({ port, page, onClose }: Props) {
  const { t } = useI18n();
  const f = useFormat();
  const { booking: b, lines, prices, tour } = page;
  const lineOf = (p: Row) => lines.find((l) => idOf(l["price_id"]) === p["id"]);
  const [counts, setCounts] = useState<ReadonlyMap<string, number>>(() => new Map(prices.map((p) => [String(p["id"]), num(lineOf(p)?.["qty"]) ?? 0])));
  const priceOf = (p: Row) => num(lineOf(p)?.["price"]) ?? num(p["price"]) ?? 0;
  const n = (p: Row) => counts.get(String(p["id"])) ?? 0;
  const seats = prices.reduce((s, p) => s + n(p) * (num(p["seats"]) ?? 1), 0);
  const adults = prices.reduce((s, p) => s + n(p) * (num(p["is_adult"]) ?? 0), 0);
  const was = num(b["seats"]) ?? 0;
  const room = tour === null ? 0 : (num(tour["places"]) ?? 0) - (num(tour["booked"]) ?? 0);
  const sum = tidy(prices.reduce((s, p) => s + n(p) * priceOf(p), 0));
  // A code may take a share or a fixed sum off: what the new party has off is known once Adminium has worked it out.
  const off = (num(b["discount"]) ?? 0) > 0;
  const open = sum - paidOf(b);
  const same = prices.every((p) => n(p) === (num(lineOf(p)?.["qty"]) ?? 0));
  const full = seats - was > room;
  return (
    <Frame title={t("found.party")} label={t("common.save")} can={!same && seats > 0 && adults > 0 && !full} said={t("found.partySaved")} onClose={onClose} run={() => changeParty(port, page, counts)} wrong={(code) => (code.startsWith("CAPACITY") ? t("found.noRoom") : undefined)}>
      {prices.map((p) => <PartyCount key={String(p["id"])} label={str(p["label"]) ?? ""} price={priceOf(p)} value={n(p)} onChange={(x) => setCounts(new Map(counts).set(String(p["id"]), x))} />)}
      {full ? <p className="bad" role="alert">{room <= 0 ? t("found.roomNone") : t("found.roomFor", { n: room })}</p> : adults === 0 ? <p className="bad" role="alert">{t("found.needsAdult")}</p> : <p className="mut">{t("found.placesFree", { n: Math.max(0, room - (seats - was)) })}</p>}
      {off ? <p className="mut">{t("found.codeOff")}</p> : <Figures rows={[[t("found.paidWord"), f.money(paidOf(b))], [t("found.newSum"), f.money(sum)], [t(open >= 0 ? "found.stillOpen" : "found.goesBackWord"), f.money(Math.abs(open))]]} />}
      {same || off || open === 0 ? null : <p className="mut">{t(open > 0 ? "found.thenPaid" : "found.thenBack")}</p>}
    </Frame>
  );
}
/** What stays with the company of a booking cancelled at this share: what goes back is rounded, as Adminium does it. */
const keptOf = (b: Row, percent: number, digits: number): number => {
  const total = num(b["total"]) ?? 0;
  return tidy(total - rounded((total * (100 - percent)) / 100, digits));
};
function Cancel({ port, page, onClose }: Props) {
  const { t } = useI18n();
  const f = useFormat();
  const { booking: b, payments } = page;
  const [step] = useState(() => cancelStep(b, port.now()));
  if (step === null) return <Sheet title={t("found.cancel")} onClose={onClose}><p>{t("found.tooLate")}</p></Sheet>;
  const kept = keptOf(b, step.keep, f.digits);
  const back = Math.max(0, paidOf(b) - kept);
  const free = [str(b["free_again_until"]), str(b["free_until"])].flatMap((x) => (x === null ? [] : [x])).sort().at(-1);
  const alone = step.keep === 0 && payments.length > 0 && payments.every((p) => p["method"] === "online");
  return (
    <Frame title={str(b["buyer_name"]) === null ? t("found.cancelThis") : t("found.cancelFor", { who: str(b["buyer_name"])! })} label={t("found.cancelDo")} leave={t("found.keepIt")} said={t(str(b["email"]) === null ? "found.cancelledCall" : "found.cancelledNow")} onClose={onClose} run={() => cancelBooking(port, b, step)} wrong={() => t("found.stepOver")}>
      <p>{step.keep === 0 && free !== undefined ? t("found.freeUntil", { when: f.when(free) }) : t("found.keepNow", { n: step.keep })}</p>
      <Figures rows={[[t("found.paidWord"), f.money(paidOf(b))], [t("found.isKept"), f.money(Math.min(kept, paidOf(b)))], [t("found.goesBackWord"), f.money(back)]]} />
      {back === 0 ? null : <p className="mut">{t(alone ? "found.byItself" : "found.byHand")}</p>}
    </Frame>
  );
}
function ByUs({ port, page, onClose }: Props) {
  const { t } = useI18n();
  const f = useFormat();
  const { booking: b, reseller } = page;
  // Money that came for less than the whole goes back whole; only a booking that stood can cost something.
  const short = num(b["pay_step"]) === 2;
  const [text, setText] = useState("0");
  const [why, setWhy] = useState("");
  const share = whole(text, 0, 100);
  const kept = keptOf(b, share ?? 0, f.digits);
  const back = Math.max(0, paidOf(b) - kept);
  const theirs = b["collects"] === "them";
  return (
    <Frame title={t("found.weCancel")} label={back > 0 ? t("found.weCancelBack", { m: f.money(back) }) : t("found.cancelDo")} can={share !== null} said={t(str(b["email"]) === null ? "found.cancelledCall" : "found.cancelledNow")} onClose={onClose} run={() => cancelByUs(port, b, share ?? 0, why)}>
      <p>{t("found.weCancelSub")}</p>
      {theirs ? <Say tone="info" icon="handshake">{t("found.theyPayBack", { who: str(reseller?.["name"]) ?? t("bookedBy.reseller") })}</Say> : null}
      {short ? null : <Num label={t("found.weKeep")} before={t("found.weKeep")} value={text} onChange={setText} after={t("found.ofSum", { m: f.money(num(b["total"]) ?? 0) })} bad={share === null} />}
      <Figures rows={[[t("found.paidWord"), f.money(paidOf(b))], [t("found.isKept"), f.money(Math.min(kept, paidOf(b)))], [t("found.goesBackWord"), f.money(back)]]} />
      {back === 0 ? null : <p className="mut">{t("found.byHand")}</p>}
      <TextArea label={t("found.why")} hint={t("found.whyHint")} rows={3} maxLength={500} value={why} onChange={(e) => setWhy(e.target.value)} />
    </Frame>
  );
}
function LetMove({ port, page, onClose }: Props) {
  const { t } = useI18n();
  const f = useFormat();
  const { booking: b } = page;
  const starts = String(b["starts_at"]);
  const eve = instantIn(addDays(f.dayOf(starts), -1), "20:00", port.zone());
  const close = str(b["sales_close_at"]) ?? starts;
  const ready = [...new Set([eve, close])].filter((x) => Date.parse(x) > port.now());
  const [pick, setPick] = useState(ready[0] ?? "other");
  const [own, setOwn] = useState({ day: f.dayOf(starts), time: "08:00" });
  const until = pick !== "other" ? pick : /^\d{4}-\d{2}-\d{2}$/.test(own.day) && /^\d{2}:\d{2}/.test(own.time) ? instantIn(own.day, own.time.slice(0, 5), port.zone()) : null;
  const ok = until !== null && Date.parse(until) > port.now() && Date.parse(until) <= Date.parse(starts);
  const ends = ["move_until", "free_again_until", "free_until"].flatMap((c) => str(b[c]) ?? []).sort().at(-1);
  const mail = str(b["email"]) !== null;
  return (
    <Frame title={t("found.letMove")} label={ok ? t("found.giveUntil", { when: f.when(until) }) : t("found.give")} can={ok} said={t("found.given")} onClose={onClose} run={async () => { await letMoveUntil(port, String(b["id"]), until!); if (mail) await linkAgain(port, String(b["id"])); }}>
      <p>{ends === undefined ? null : `${t(Date.parse(ends) > port.now() ? "found.moveIsFree" : "found.moveWasFree", { when: f.when(ends) })} `}{t("found.moreTime")}</p>
      <Pills hidden label={t("found.untilWhen")} list={[...ready.map((x) => ({ value: x, label: f.when(x) })), { value: "other", label: t("found.otherTime") }]} value={pick} onPick={setPick} />
      {pick !== "other" ? null : <div className="o-pair"><Field label={t("weekly.day")}>{(p) => <input type="date" {...p} value={own.day} min={today(port)} max={f.dayOf(starts)} onChange={(e) => setOwn({ ...own, day: e.target.value })} />}</Field><Field label={t("found.time")} error={until !== null && !ok ? t("found.timeBad") : undefined}>{(p) => <input type="time" {...p} value={own.time} onChange={(e) => setOwn({ ...own, time: e.target.value })} />}</Field></div>}
      <p>{t(mail ? "found.costsNothing" : "found.costsNothingCall")}</p>
    </Frame>
  );
}
function ChooseSheet({ port, page, onOpen, onClose }: Props) {
  const { t } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const { booking: b } = page;
  const m = f.money(num(b["voucher_amount"]) ?? paidOf(b));
  const vouchers = givesVouchers(port, useStaff((s) => s.company));
  const pick = (what: "money_back" | "voucher_wanted") => void saving.run(async () => { await chooseFor(port, String(b["id"]), what); tell(t("found.chosen")); changed(); onClose(); });
  return (
    <Sheet title={t("found.chooseFor")} onClose={onClose}>
      <p>{t("found.chooseForSub")}</p>
      <Failed saving={saving} />
      <div className="col">
        <Btn wide icon="calendar-days" onClick={() => onOpen("move")}>{t("found.otherDay")}</Btn>
        {vouchers ? <Btn wide icon="gift" busy={saving.busy} onClick={() => pick("voucher_wanted")}>{t("found.voucherOf", { m })}</Btn> : null}
        <Btn wide icon="wallet" busy={saving.busy} onClick={() => pick("money_back")}>{t("found.backOf", { m })}</Btn>
      </div>
    </Sheet>
  );
}
function Till({ port, page, onClose }: Props) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const { booking: b } = page;
  const due = num(b["due"]) ?? 0;
  const [v, set] = useTyped({ amount: typed(due, locale, f.digits), receipt: "" });
  // One press is one payment, however often the save is tried.
  const [key] = useState(newKey);
  const amount = amountTyped(v.amount, f.digits);
  const ok = amount !== null && Number(amount) > 0 && Number(amount) <= due && v.receipt.trim() !== "";
  return (
    <Frame title={t("found.atTill")} label={t("found.takePaid", { m: amount === null ? "" : f.money(Number(amount)) })} can={ok} said={t("found.tillDone")} onClose={onClose} run={async () => { await takeAtTill(port, b, v.receipt.trim(), key, Number(amount)); if (Number(amount) >= due && ["held", "offered", "awaiting_transfer"].includes(String(b["state"]))) await confirm(port, String(b["id"])); }}>
      <p>{t("found.tillSub")}</p>
      <Num wide label={t("found.amount")} before={t("found.amount")} value={v.amount} onChange={(x) => set({ amount: x })} after={f.money(0).replace(/[\d.,\s]/g, "")} bad={amount === null || Number(amount) > due || Number(amount) <= 0} />
      <TextField label={t("found.receipt")} hint={t("found.receiptHint")} maxLength={60} value={v.receipt} onChange={(e) => set({ receipt: e.target.value })} />
    </Frame>
  );
}
const Rest = ({ port, page, onClose }: Props) => <MoneyHere port={port} booking={page.booking} onClose={onClose} />;
function Who({ port, page, onClose }: Props) {
  const { t } = useI18n();
  const lang = useLang();
  const { booking: b } = page;
  const [v, set] = useTyped({ name: str(b["buyer_name"]) ?? "", phone: str(b["phone"]) ?? "", email: str(b["email"]) ?? "", language: str(b["language"]) ?? "de-DE" });
  const orNull = (x: string) => (x.trim() === "" ? null : x.trim());
  const mailOk = v.email.trim() === "" || /^\S+@\S+\.\S+$/.test(v.email.trim());
  const locked = ["money_back", "voucher", "cancelled", "cancelled_part", "cancelled_late", "cancelled_by_us"].includes(String(b["state"]));
  // Adminium takes no digits and no address in a name: it stands in mails and on lists others read.
  const nameBad = v.name.trim() === "" ? t("programs.needsName") : /[\p{Nd}/@#<>=%]/u.test(v.name) ? t("found.nameBad") : undefined;
  const now: Row = { buyer_name: v.name.trim(), phone: orNull(v.phone), email: orNull(v.email), ...(locked ? {} : { language: v.language }) };
  const patch = Object.fromEntries(Object.entries(now).filter(([k, x]) => x !== (str(b[k]) ?? null)));
  return (
    <Frame title={t("found.who")} label={t("common.save")} can={nameBad === undefined && mailOk && Object.keys(patch).length > 0} said={t("programs.saved")} onClose={onClose} run={() => changeWho(port, b, patch)}>
      <TextField label={t("guides.name")} maxLength={120} autoComplete="off" value={v.name} error={nameBad} onChange={(e) => set({ name: e.target.value })} />
      <TextField label={t("guides.phone")} type="tel" maxLength={40} autoComplete="off" value={v.phone} onChange={(e) => set({ phone: e.target.value })} />
      <TextField label={t("guides.mail")} type="email" maxLength={254} autoComplete="off" value={v.email} error={mailOk ? undefined : t("guides.mailBad")} onChange={(e) => set({ email: e.target.value })} />
      {locked ? null : <SelectField label={t("suppliers.writeIn")} value={v.language} onChange={(e) => set({ language: e.target.value })} options={LANGUAGES.map((l) => ({ value: l, label: lang(l) }))} />}
      <p className="mut">{t("found.whoSub")}</p>
    </Frame>
  );
}
function Note({ port, page, onClose }: Props) {
  const { t } = useI18n();
  const { booking: b } = page;
  const [text, setText] = useState(str(b["note"]) ?? "");
  return (
    <Frame title={t("found.note")} label={t("common.save")} said={t("programs.saved")} onClose={onClose} run={() => port.update("bookings", String(b["id"]), { note: text.trim() === "" ? null : text.trim() }, undefined, { note: b["note"] ?? null })}>
      <TextArea label={t("found.note")} hint={t("found.noteHint")} rows={4} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
    </Frame>
  );
}
const SHEETS: Record<SheetName, (p: Props) => ReactNode> = { move: Move, party: Party, cancel: Cancel, "by-us": ByUs, "let-move": LetMove, choose: ChooseSheet, till: Till, rest: Rest, who: Who, note: Note };
export function BookingSheet({ name, ...rest }: Props & { name: SheetName }) {
  const One = SHEETS[name];
  return <One key={name} {...rest} />;
}
