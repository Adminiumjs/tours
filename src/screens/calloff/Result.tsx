/** After a call-off: how far each tour is, who was told, whom to phone, what they chose, what is still owed; and the way back if it was a mistake. */
import { useState } from "react";

import { hrefOf } from "../../app/address.ts";
import { Failed, useEvery, useKept, useSaving } from "../../components/saving.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Btn, Chip, Go, Icon, Say } from "../../components/ui.tsx";
import { idOf, num, str, type Row } from "../../data/rows.ts";
import { formatFor } from "../../i18n/format.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { Page } from "../../staff/Frame.tsx";
import { answersOf, backOn, leftBehind, mayGiveBack, newsOf, owedOf, partiesOn, putBackOn, remindOpen, sentBack, tellAll, type Around, type OffNews, type OffState, type OffStep, type OffTour, type Owed } from "../../staff/ports/calloff.ts";
import { nameOfTour } from "../../staff/ports/office.ts";
import type { StaffPort } from "../../staff/port.ts";
import { changed, goStaff, tell, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { Amount, Sect } from "../office/parts.tsx";
import { Day, Does, joined, lacking, languagesOf, PhoneList, subjectOf, Texts, Time, useSentences, type Person } from "./parts.tsx";

const LOOK: Record<OffState, { tone: "n" | "pos" | "warn" | "danger" | "info"; icon: "ban" | "hourglass" | "loader-circle" | "circle-alert" }> = {
  off: { tone: "danger", icon: "ban" }, theirs: { tone: "danger", icon: "ban" }, working: { tone: "info", icon: "hourglass" }, waiting: { tone: "n", icon: "hourglass" }, on: { tone: "warn", icon: "circle-alert" }, refused: { tone: "warn", icon: "circle-alert" },
};

function PutBack({ port, o: now_, onClose }: { port: StaffPort; o: OffTour; onClose: () => void }) {
  // As it was when the sheet opened: once the tour is back on, whom to write to still stands here, also after a broken line.
  const [o] = useState(now_);
  const { t, list, inside } = useI18n();
  const saving = useSaving();
  const now = port.now();
  const plan = backOn(o, now);
  const again = leftBehind(o);
  const stay = plan.stay.length > 0 ? plan.stay : again;
  const languages = languagesOf(stay, [o.tour]);
  const say = useSentences(languages);
  const [own, setOwn] = useState<Record<string, string> | null>(null);
  const texts = own ?? say("back.say");
  const [left, setLeft] = useState<Row[] | null>(null);
  const [unheard, setUnheard] = useState<Row[] | null>(null);
  const id = String(o.tour["id"]);
  // Back on, this address would show the form that calls it off: the tour's own page is where it goes on.
  const away = () => { onClose(); changed(); goStaff("departure", id); };
  const subject = subjectOf(languages, (l) => say("back.subject", { tour: nameOfTour(o.tour), day: formatFor(l, port.zone(), "EUR").day(String(o.tour["starts_at"])) })[l]!);
  const go = () => void saving.run(async () => {
    const done = await putBackOn(port, id);
    const told = done.back === 0 && stay.length === 0 ? null : await tellAll(port, id, { kind: "message", subject, body: joined(languages, texts), byText: false });
    if (done.left.length > 0) return setLeft(done.left);
    if (told !== null && told.missed.length > 0) return setUnheard(told.missed);
    tell(t("back.done", { tour: nameOfTour(o.tour) }));
    away();
  });
  if (unheard !== null)
    return (
      <Sheet title={t("back.title")} onClose={away} foot={<Btn kind="main" size="big" onClick={away}>{t("common.close")}</Btn>}>
        <Say tone="warn" icon="phone" title={t("res.missed", { n: unheard.length })}>{t("res.missedSub")}</Say>
        <PhoneList people={unheard.map((b) => ({ key: String(b["id"]), name: str(b["buyer_name"]) ?? "", phone: str(b["phone"]) }))} />
      </Sheet>
    );
  if (left !== null)
    return (
      <Sheet title={t("back.title")} onClose={away} foot={<Btn kind="main" size="big" onClick={away}>{t("common.close")}</Btn>}>
        <Say tone="warn" icon="users" title={t("back.left", { n: left.length })}>{t("back.leftSub")}</Say>
        <PhoneList people={left.map((b) => ({ key: String(b["id"]), name: str(b["buyer_name"]) ?? "", phone: str(b["phone"]) }))} />
      </Sheet>
    );
  return (
    <Sheet title={t("back.title")} onClose={onClose} foot={<div className="row wrap"><Btn kind="main" size="big" icon="undo-2" busy={saving.busy} disabled={stay.length > 0 && lacking(languages, texts).length === languages.length} onClick={go}>{t("back.do")}</Btn><Btn size="big" onClick={onClose}>{t("back.not")}</Btn></div>}>
      <Failed saving={saving} onRetry={go} />
      <ul>
        {stay.length > 0 ? <Does icon="users">{t("back.stay", { n: stay.length })}</Does> : <Does icon="users">{t("back.nobody")}</Does>}
        {plan.gone.length > 0 ? <Does icon="user-minus" bad>{t("back.gone", { n: plan.gone.length })}</Does> : null}
        {plan.parts.length > 0 ? <Does icon="truck">{t("back.suppliers", { who: list([...new Set(plan.parts.map((p) => str(p["supplier_name"]) ?? str(p["title"]) ?? ""))]) })}</Does> : null}
        {o.guides.length > 0 ? <Does icon="phone" bad>{t("back.guides", { who: list(o.guides.map((g) => (g.phone === null ? g.name : `\u2068${g.name}\u2069${inside(`\u2066${g.phone}\u2069`)}`))) })}</Does> : null}
      </ul>
      {stay.length > 0 ? <Texts languages={languages} texts={texts} label={t("back.text")} max={1200} rows={3} onChange={setOwn} /> : null}
    </Sheet>
  );
}

function OwedList({ port, owed, onDone }: { port: StaffPort; owed: readonly Owed[]; onDone: () => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const company = useStaff((s) => s.company);
  const saving = useSaving();
  const [which, setWhich] = useState<string | null>(null);
  const total = owed.filter((o) => !o.byItself).reduce((n, o) => n + o.amount, 0);
  const alone = owed.filter((o) => o.byItself).reduce((n, o) => n + o.amount, 0);
  const list = owed.filter((o) => !o.byItself);
  const send = (o: Owed) => {
    setWhich(String(o.booking["id"]));
    void saving.run(async () => {
      const done = await sentBack(port, String(o.booking["id"]), o.amount, t("owed.reason"));
      tell(done === null ? t("owed.already") : t("owed.noted", { sum: f.money(done) }));
      onDone();
    });
  };
  const onItsWay = alone === 0 ? null : <p className="c-in">{t("owed.alone", { sum: f.money(alone) })}</p>;
  if (list.length === 0) return onItsWay;
  return (
    <Sect title={t("owed.title")} right={<b><Amount>{f.money(total)}</Amount></b>}>
      <p className="c-in">{t("owed.sub")}</p>
      <Failed saving={saving} />
      <PhoneList people={list.map((o): Person => {
        const id = String(o.booking["id"]);
        const right = <><b><Amount>{f.money(o.amount)}</Amount></b>{o.stuck ? <Btn onClick={() => goStaff("booking", id)}>{t("today.open")}</Btn> : mayGiveBack(port, company, o.amount) ? <Btn icon="check" busy={saving.busy && which === id} disabled={saving.busy} aria-label={f.told(t("owed.sent"), str(o.booking["buyer_name"]) ?? "")} onClick={() => send(o)}>{t("owed.sent")}</Btn> : <span className="mut">{t("owed.ask")}</span>}</>;
        return { key: `${id}/${String(o.stuck)}`, name: str(o.booking["buyer_name"]) ?? "", phone: str(o.booking["phone"]), sub: o.stuck ? <span className="bad">{t("owed.stuck")}</span> : rich("owed.ref", { ref: str(o.booking["ref"]) ?? "" }), right };
      })} />
      {onItsWay}
    </Sect>
  );
}

/** One tour: what its guests chose, what is owed, and the way back. */
function Answered({ port, o, onHold }: { port: StaffPort; o: OffTour; onHold: (on: boolean) => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const id = String(o.tour["id"]);
  const version = useStaff((s) => s.version);
  const company = useStaff((s) => s.company);
  const read = useKept(useAsync(async () => { const [a, owed] = await Promise.all([answersOf(port, id), owedOf(port, id)]); return { a, owed }; }, [port, id, version]));
  useEvery(20_000, read.reload);
  const saving = useSaving();
  const [back, open] = useState(false);
  const setBack = (on: boolean) => { open(on); onHold(on); };
  const may = port.me().can("departures", "update");
  const plan = backOn(o, port.now());
  const stuck = leftBehind(o);
  // Just called off: the page may still hold the tour as it was a moment ago.
  const until = new Date(Date.parse(str(o.tour["called_off_at"]) ?? new Date(port.now()).toISOString()) + (num(company["choose_hours"]) ?? 72) * 3_600_000).toISOString();
  const remind = () => void saving.run(async () => { const n = await remindOpen(port, id); tell(t(n === 0 ? "ans.remindedAll" : "ans.reminded", { n })); changed(); });
  const ahead = Date.parse(String(o.tour["starts_at"])) > port.now();
  return (
    <>
      {read.status !== "ready" || read.value.a.asked + read.value.a.toChoose + read.value.a.moved + read.value.a.voucher + read.value.a.moneyBack === 0 ? null : (
        <Sect title={t("ans.title")}>
          <ul>
            {read.value.a.asked > 0 ? <Does icon="hourglass">{t("ans.asked", { n: read.value.a.asked })}</Does> : null}
            {read.value.a.toChoose > 0 ? <Does icon="circle-help">{rich("ans.open", { n: read.value.a.toChoose, until: <Day>{f.when(until)}</Day> })}</Does> : null}
            {read.value.a.moved > 0 ? <Does icon="calendar-check">{t("ans.moved", { n: read.value.a.moved })}</Does> : null}
            {read.value.a.voucher > 0 ? <Does icon="gift">{t("ans.voucher", { n: read.value.a.voucher })}</Does> : null}
            {read.value.a.moneyBack > 0 ? <Does icon="euro">{t("ans.money", { n: read.value.a.moneyBack })}</Does> : null}
          </ul>
          <Failed saving={saving} />
          {read.value.a.toChoose === 0 ? null : <div className="c-acts c-in">{may ? <Btn icon="send" busy={saving.busy} onClick={remind}>{t("ans.remind")}</Btn> : null}<Btn icon="users" onClick={() => goStaff("bookings", `off-${id}`)}>{t("today.seeWho")}</Btn></div>}
        </Sect>
      )}
      {read.status === "ready" && read.value.owed.length > 0 ? <OwedList port={port} owed={read.value.owed} onDone={() => { read.reload(); changed(); }} /> : null}
      {!may ? null : stuck.length > 0 ? (
        <Say tone="warn" icon="users" title={t("back.stuck", { n: stuck.length })} act={<Btn kind="main" onClick={() => setBack(true)}>{t("back.goOn")}</Btn>}>{t("back.stuckSub")}</Say>
      ) : !ahead || o.tour["state"] !== "called_off" ? null : (
        <Sect title={t("back.mistake")}>
          <p className="c-in">{plan.ready ? t(plan.stay.length > 0 ? "back.can" : plan.gone.length > 0 ? "back.allGone" : "back.untilBooked") : t("back.wait")}</p>
          <div className="c-acts c-in"><Btn icon="undo-2" disabled={!plan.ready} onClick={() => setBack(true)}>{t("back.do")}</Btn></div>
        </Sect>
      )}
      {back ? <PutBack port={port} o={o} onClose={() => setBack(false)} /> : null}
    </>
  );
}

/** Who has been told, over all the tours together. */
function Told({ news }: { news: readonly OffNews[] }) {
  const { t, list } = useI18n();
  const parties = news.flatMap((n) => n.parties);
  const others = news.flatMap((n) => n.others);
  const by = (how: string) => parties.filter((p) => p.how === how);
  const [told, waiting, missed] = [by("told"), by("waiting"), by("missed")];
  const names = (as: "supplier" | "guide", how: string) => [...new Set(others.filter((o) => o.as === as && o.how === how).map((o) => o.name))];
  const lost = [...new Map(others.filter((o) => o.how === "missed").map((o) => [o.key, o])).values()];
  const people = [...missed.map((p): Person => ({ key: String(p.booking["id"]), name: str(p.booking["buyer_name"]) ?? "", phone: str(p.booking["phone"]), sub: p.by === "reseller" ? t("res.byReseller", { who: str(p.booking["reseller_code"]) ?? "" }) : t("found.people", { n: num(p.booking["seats"]) ?? 0 }) })), ...lost.map((o): Person => ({ key: o.key, name: o.name, phone: o.phone, sub: t(o.as === "supplier" ? "res.aSupplier" : "res.aGuide") }))];
  const line = (icon: "truck" | "mail" | "hourglass", key: "res.mailed" | "res.mailing", who: string[]) => (who.length === 0 ? null : <Does icon={icon}>{t(key, { n: who.length, who: list(who) })}</Does>);
  return (
    <Sect title={t("res.told")}>
      <ul aria-live="polite">
        {parties.length === 0 ? <Does icon="users">{t("res.nobody")}</Does> : waiting.length > 0 ? <Does icon="hourglass">{t("res.beingTold", { n: waiting.length })}</Does> : null}
        {told.length > 0 ? <Does icon="check">{t("dep.told", { n: told.length, of: parties.length })}</Does> : null}
        {line("truck", "res.mailed", names("supplier", "told"))}
        {line("mail", "res.mailed", names("guide", "told"))}
        {line("hourglass", "res.mailing", [...names("supplier", "waiting"), ...names("guide", "waiting")])}
      </ul>
      {people.length === 0 ? null : (
        <>
          <Say tone="danger" icon="phone" title={t("res.missed", { n: people.length })}>{t("res.missedSub")}</Say>
          <PhoneList people={people} />
        </>
      )}
    </Sect>
  );
}

export function Result({ port, around, ids, steps, busy, mine, onHold = () => undefined, onGoOn, onAnother }: { port: StaffPort; around: Around; ids: readonly string[]; steps: readonly OffStep[] | null; busy: boolean; mine: boolean; /** A sheet is open that must not go away with the next read. */ onHold?: (on: boolean) => void; onGoOn?: () => void; onAnother?: () => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const version = useStaff((s) => s.version);
  const tours = ids.flatMap((id) => around.tours.find((o) => idOf(o.tour["id"]) === id) ?? []);
  const isOff = (o: OffTour) => steps?.find((s) => s.id === idOf(o.tour["id"]))?.since != null || o.tour["state"] === "called_off";
  const off = tours.filter(isOff).map((o) => String(o.tour["id"]));
  const news = useKept(useAsync(() => (busy || off.length === 0 ? Promise.resolve([]) : newsOf(port, off)), [port, off.join(), busy, version]));
  useEvery(8_000, () => (busy ? undefined : news.reload()));
  const left = steps?.filter((s) => s.state === "on" || s.state === "waiting").length ?? 0;
  const refused = steps?.filter((s) => s.state === "refused").length ?? 0;
  const [done, theirs] = [steps?.filter((s) => s.state === "off").length ?? 0, steps?.filter((s) => s.state === "theirs").length ?? 0];
  const single = tours.length === 1 ? tours[0]! : null;
  const heading = steps === null ? t("res.one") : busy ? t("res.working", { n: done + theirs, of: ids.length }) : left + refused > 0 ? t("res.half", { n: done + theirs, m: left + refused }) : theirs > 0 && done > 0 ? t("res.shared", { n: done, m: theirs }) : ids.length === 1 ? t(theirs > 0 ? "res.theirs" : "res.one") : t("res.all", { n: ids.length });
  const line = (o: OffTour, s: OffStep | null) => {
    const since = s?.since ?? str(o.tour["called_off_at"]);
    const time = since === null ? "" : f.time(since);
    switch (s?.state) {
      case "theirs": return str(o.tour["off_by"]) === null ? t("res.notYou", { time }) : t("res.notYouBy", { who: str(o.tour["off_by"])!, time });
      case "working": return t("res.now");
      case "waiting": return busy ? t("res.next") : t("res.notYet");
      case "on": return s.error === null ? t("res.notYet") : t("res.broke");
      case "refused": return t((s.error as { code?: string } | null)?.code === "NOT_FOUND" ? "dep.gone" : "res.refused");
      default: return partiesOn(o, "booked", "moving", "to_choose", "voucher_wanted", "voucher", "money_back", "resold").length === 0 ? t("res.offNobody", { time }) : mine ? t("res.byYou", { time }) : str(o.tour["off_by"]) === null ? t("off.isOff", { time }) : t("off.isOffBy", { who: str(o.tour["off_by"])!, time });
    }
  };
  const backTo = () => (single === null ? goStaff("today") : goStaff("departure", String(single.tour["id"])));
  return (
    <Page title={heading} onBack={busy ? undefined : backTo} className="c-off">
      {!busy && left > 0 ? <Say tone="warn" icon="wifi-off" title={t("state.offline")} act={<Btn kind="main" onClick={onGoOn}>{t("res.goOn", { n: left })}</Btn>}>{t("res.stays")}</Say> : null}
      <div className="c-cols two">
        <div className="c-stack wide">
          <Sect title={t("res.tours")}>
            <ul aria-live="polite">
              {tours.map((o) => {
                const s = steps?.find((x) => x.id === idOf(o.tour["id"])) ?? null;
                const how: OffState = s?.state ?? (o.tour["state"] === "called_off" ? "off" : "on");
                return (
                  <li key={String(o.tour["id"])}>
                    <div className="c-step">
                      <span><span className="sm mut"><Day>{f.day(String(o.tour["starts_at"]))}</Day></span><br /><Time>{f.time(String(o.tour["starts_at"]))}</Time></span>
                      <span>{single === null && !busy && isOff(o) ? <Go className="c-link" href={hrefOf("calloff", String(o.tour["id"]))} onGo={() => goStaff("calloff", String(o.tour["id"]))}><bdi>{nameOfTour(o.tour)}</bdi></Go> : <b><bdi>{nameOfTour(o.tour)}</bdi></b>}<br />{steps === null && how === "on" ? t("res.isOn") : line(o, s)}</span>
                      <Chip tone={LOOK[how].tone} icon={LOOK[how].icon}>{t(`res.chip.${how}`)}</Chip>
                    </div>
                  </li>
                );
              })}
            </ul>
            {single === null || str(single.tour["off_text"]) === null || !isOff(single) ? null : <p className="c-in" dir="auto" style={{ whiteSpace: "pre-line" }}>{rich("res.text", { text: <bdi>{str(single.tour["off_text"])}</bdi> })}</p>}
          </Sect>
          {news.status === "ready" && news.value.length > 0 ? <Told news={news.value} /> : null}
        </div>
        <div className="c-stack wide">
          {single !== null && !busy ? <Answered port={port} o={single} onHold={onHold} /> : null}
          {busy || left > 0 ? null : <p className="mut row"><Icon name="check" size={20} />{t("res.close")}</p>}
          <div className="c-acts">
            <Btn size="big" disabled={busy} onClick={() => goStaff("today")}>{t("res.toToday")}</Btn>
            {onAnother !== undefined && !busy && refused > 0 ? <Btn size="big" onClick={onAnother}>{t("res.otherReason")}</Btn> : null}
          </div>
        </div>
      </div>
    </Page>
  );
}
