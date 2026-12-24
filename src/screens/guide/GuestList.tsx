/** The guest list. The number the guide counts to stands largest, whoever is still to come stands first, the tick is under the thumb. */
import { useEffect, useMemo, useState } from "react";

import { useEvery } from "../../components/saving.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Day, Line, StateChip, Time } from "../../components/tour.tsx";
import { Btn, classes, Icon, Say, TextArea } from "../../components/ui.tsx";
import type { ScreenProps } from "../../app/staffScreens.ts";
import { num, str, wordsIn } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { mayOpen } from "../../staff/nav.ts";
import { refusalOf, type StaffPort } from "../../staff/port.ts";
import type { Party } from "../../staff/ports/guide.ts";
import { goStaff } from "../../staff/state.ts";
import { bringPages, count, hereOf, note, noteFor, readList, usePhone, usePhoneOf, useSignal, waits, type List } from "./phone.ts";
import { BackArrow, Big, CallDesk, DeskNumber, GuidePage, HowMany, lastOf, Name, Sign, SignalLine, SignIn } from "./Shell.tsx";

const seatsOf = (p: Party): number => num(p.booking["seats"]) ?? 0;
const idOfParty = (p: Party): string => String(p.booking["id"]);
const nameOf = (p: Party): string => str(p.booking["buyer_name"]) ?? "?";
/** From here on the letters stand above the list. */
const LONG = 12;

/** "A to C", "D to G": at most five keys, each with about as many letters. */
export function keysOf(names: readonly string[]): { label: string; letters: string[] }[] {
  const letters = [...new Set(names.map((n) => (lastOf(n)[0] ?? "").toLocaleUpperCase()))].filter((x) => x !== "").sort((a, b) => a.localeCompare(b));
  const each = Math.ceil(letters.length / 5);
  return Array.from({ length: Math.ceil(letters.length / Math.max(each, 1)) }, (_, i) => letters.slice(i * each, (i + 1) * each)).map((l) => ({ label: l.length === 1 ? l[0]! : `${l[0]!}–${l.at(-1)!}`, letters: l }));
}

export default function GuestList({ port, rest }: ScreenProps) {
  usePhoneOf(port);
  const id = rest ?? "";
  const { t, rich } = useI18n();
  const f = useFormat();
  const { lists, errors, went, signedOut } = usePhone((s) => s);
  const { off } = useSignal();
  const list = lists[id];
  const home = mayOpen(port.me(), "mytours") ? "mytours" : "today";
  const back = <BackArrow label={t(home === "mytours" ? "phone.toMyTours" : "phone.toOffice")} onPress={() => goStaff(home)} />;
  useEffect(() => {
    if (id !== "") void readList(port, id);
    bringPages();
  }, [port, id]);
  useEvery(45_000, () => id !== "" && void readList(port, id));

  const plain = <header className="g-mark back">{back}<b>{t(home === "mytours" ? "nav.mytours" : "nav.today")}</b></header>;
  if (id === "" || list === null) {
    const was = went[id];
    return (
      <GuidePage head={plain} foot={<CallDesk main />}>
        <div className="g-msg">
          <h1>{t(was === undefined ? "phone.notYours" : "phone.gone")}</h1>
          <p>{was === undefined ? t("phone.notYoursSub") : rich("phone.goneWhich", { what: <bdi>{str(was["title"])}</bdi>, when: <Day>{f.when(String(was["starts_at"]))}</Day> })}</p>
          {was === undefined ? null : <p>{t("phone.goneSub")}</p>}
          <Big onPress={() => goStaff(home)}>{t(home === "mytours" ? "nav.mytours" : "nav.today")}</Big>
        </div>
      </GuidePage>
    );
  }
  if (list === undefined) {
    const error = errors[id];
    if (signedOut) return <GuidePage head={plain} foot={<SignIn />}><div className="g-msg"><h1>{t("phone.signedOut")}</h1><p>{t("phone.signedOutKept")}</p></div></GuidePage>;
    if (error != null && refusalOf(error) !== null) return <GuidePage head={plain}><div className="g-msg"><h1>{t("nav.guestlist")}</h1><NotRead error={error} onRetry={() => void readList(port, id)} /></div></GuidePage>;
    if (error == null) return <GuidePage head={plain}><h1 className="vh">{t("nav.guestlist")}</h1><Loading /></GuidePage>;
    return (
      <GuidePage head={plain} foot={<CallDesk main />}>
        <div className="g-msg">
          <h1>{t("phone.never")}</h1>
          <p>{t("phone.neverSub")}</p>
          <p><b>{t("phone.neverDo")}</b></p>
          <ol className="rule g-todo">{(["phone.never1", "phone.never2", "phone.never3"] as const).map((k, i) => <li key={k}><span className="t" aria-hidden="true">{i + 1}</span><span>{t(k)}</span></li>)}</ol>
          <DeskNumber />
          <Big icon="refresh-cw" onPress={() => void readList(port, id)}>{t("common.tryAgain")}</Big>
        </div>
      </GuidePage>
    );
  }
  return <Open port={port} id={id} list={list} back={back} off={off} />;
}

function Open({ port, id, list, back, off }: { port: StaffPort; id: string; list: List; back: React.ReactNode; off: boolean }) {
  const { t, rich, locale } = useI18n();
  const f = useFormat();
  const lines = usePhone((s) => s.lines);
  const [open, setOpen] = useState<string | null>(null);
  const { tour, point, at } = list;
  const over = tour["state"] === "called_off";
  const may = port.me().can("arrivals", "create") && !over;
  const parties = useMemo(() => [...list.parties].sort((a, b) => lastOf(nameOf(a)).localeCompare(lastOf(nameOf(b)), locale) || nameOf(a).localeCompare(nameOf(b), locale)), [list.parties, locale]);
  const here = (p: Party) => hereOf(p, lines, at);
  const people = parties.reduce((n, p) => n + seatsOf(p), 0);
  const there = parties.reduce((n, p) => n + here(p), 0);
  const fresh = parties.filter((p) => list.fresh.includes(idOfParty(p)) && here(p) === 0);
  const first = (p: Party) => (fresh.includes(p) ? 0 : 1);
  const come = parties.filter((p) => here(p) === 0).sort((a, b) => first(a) - first(b));
  const came = parties.filter((p) => here(p) > 0).sort((a, b) => Number(here(a) >= seatsOf(a)) - Number(here(b) >= seatsOf(b)));
  const me = port.me().name;
  const others = [...new Set(parties.flatMap((p) => p.ticks.map((a) => str(a["made_by"]))).filter((n): n is string => n !== null && n !== me))];
  const picked = parties.find((p) => idOfParty(p) === open);
  const names = new Intl.DisplayNames([locale], { type: "language", languageDisplay: "standard" });
  const speaks = (p: Party) => names.of(String(p.booking["language"] ?? tour["language"]).split("-")[0]!) ?? "";
  const keys = parties.length > LONG ? keysOf(parties.map(nameOf)) : [];
  const jump = (letters: string[]) => {
    const hit = [...come, ...came].find((p) => letters.includes((lastOf(nameOf(p))[0] ?? "").toLocaleUpperCase()));
    const el = hit === undefined ? null : document.getElementById(`party-${idOfParty(hit)}`);
    el?.scrollIntoView({ block: "start" });
    el?.querySelector("button")?.focus({ preventScroll: true });
  };
  const row = (p: Party) => {
    const [n, seats, name] = [here(p), seatsOf(p), nameOf(p)];
    const extra = p.lines.filter((l) => (num(l["seats"]) ?? 1) === 0 && (num(l["qty"]) ?? 0) > 0).map((l) => `${String(num(l["qty"]))} ${wordsIn(l["label_texts"] ?? l["label"], locale) || (str(l["label"]) ?? "")}`);
    const foreign = String(p.booking["language"] ?? "").split("-")[0] !== String(tour["language"] ?? "").split("-")[0];
    const said = str(p.booking["note"]);
    const theirs = p.ticks.filter((a) => str(a["made_by"]) !== me && str(a["made_by"]) !== null);
    return (
      <li key={idOfParty(p)} id={`party-${idOfParty(p)}`} className={classes("guest", fresh.includes(p) && "fresh")}>
        <button type="button" className="bare who" onClick={() => setOpen(idOfParty(p))}>
          <b><Name>{name}</Name> <span className="seats">· {seats}</span></b>
          {n > 0 && n < seats ? <span className="some wrn">{t("guests.some", { n, of: seats })}</span> : null}
          {theirs.length > 0 ? <span className="some">{rich("phone.otherCounted", { name: <bdi>{str(theirs.at(-1)!["made_by"])}</bdi>, n: theirs.reduce((sum, a) => sum + (num(a["people"]) ?? 0), 0) })}</span> : null}
          {fresh.includes(p) ? <span className="some">{t("phone.justNow")}</span> : null}
          {off && waits(p, lines) ? <span className="some">{t("phone.waits")}</span> : null}
          {foreign || extra.length > 0 ? <span className="some speaks">{foreign ? <><Icon name="languages" size={18} />{speaks(p)}</> : null}{extra.length > 0 ? <span>{t("phone.plus", { what: extra.join(", ") })}</span> : null}</span> : null}
          {said === null ? null : <span className="some"><bdi>{said}</bdi></span>}
        </button>
        <button type="button" className={classes("here", n >= seats && "all")} aria-pressed={n > 0} disabled={!may} aria-label={t(n > 0 ? "guests.takeBack" : "guests.allHere", { name })} onClick={() => void count(port, id, p, n > 0 ? 0 : seats)}>
          {n === 0 ? null : n >= seats ? <Icon name="check" size={34} /> : <span className="t">{n}</span>}
        </button>
      </li>
    );
  };
  const part = (title: string, rows: Party[]) => (rows.length === 0 ? null : <section className="g-part"><h2>{title}</h2><ul>{rows.map(row)}</ul></section>);
  return (
    <GuidePage
      className="g-list"
      head={
        <header className="sky g-head">
          <div className="g-row">{back}<b className="grow"><Day>{f.day(String(tour["starts_at"]))}</Day></b>{over ? <StateChip of="departures" state="called_off" /> : null}</div>
          <div className="g-in">
            <div className="g-top">
              <div className="grow"><h1>{str(tour["title"])}</h1>{point === null ? null : <p><bdi>{str(point["name"])}</bdi></p>}</div>
              <p className={classes("g-count", people > 40 && "long")} role="status"><bdi><span className="t">{there}</span> <span className="t small">{t("phone.of", { n: people })}</span></bdi></p>
            </div>
            <Line from={String(tour["starts_at"])} to={String(tour["ends_at"])} off={over} />
          </div>
        </header>
      }
      foot={over ? <CallDesk main /> : <div className="g-two">{may ? <Big icon="scan-line" main onPress={() => goStaff("scan", id)}>{t("phone.scan")}</Big> : null}<CallDesk /></div>}
    >
      {keys.length > 1 ? <nav className="g-keys" aria-label={t("phone.jump")}>{keys.map((k) => <button key={k.label} type="button" className="bare" onClick={() => jump(k.letters)}>{k.label}</button>)}</nav> : null}
      <SignalLine port={port} at={at} />
      {over ? <Say tone="danger" icon="circle-x" title={str(tour["called_off_at"]) === null ? t("phone.offPlain") : rich("phone.off", { time: <Time>{f.time(String(tour["called_off_at"]))}</Time> })}>{t("phone.offCall")}</Say> : null}
      {fresh.length > 0 ? <Say tone="info" icon="user-plus">{fresh.length === 1 ? rich("phone.booked", { name: <bdi>{nameOf(fresh[0]!)}</bdi> }) : rich("phone.bookedMore", { n: fresh.length })} {t("phone.bookedSub")}</Say> : null}
      {others.length > 0 && !over ? <Say tone="info" icon="users">{rich("phone.otherToo", { name: <bdi>{others[0]}</bdi> })}</Say> : null}
      {off ? <Offline /> : null}
      {off ? <YourNote port={port} id={id} list={list} /> : null}
      {parties.length > 0 && there >= people ? <p className="g-all"><Icon name="circle-check" size={34} /><b>{t("phone.allHere", { n: people })}</b></p> : null}
      {parties.length === 0 ? <div className="g-msg"><p><b>{t("phone.nobodyBooked")}</b></p><p>{t("phone.nobodyBookedSub")}</p></div> : null}
      {part(t("phone.come"), come)}
      {part(t("phone.here"), came)}
      {over || off ? null : <p className="g-walk">{rich("phone.walkIn")}</p>}
      {off ? null : <YourNote port={port} id={id} list={list} />}
      {picked === undefined ? null : (
        <PartySheet party={picked} here={here(picked)} may={may} speaks={speaks(picked)} onClose={() => setOpen(null)} onPick={(n) => { setOpen(null); void count(port, id, picked, n); }} />
      )}
    </GuidePage>
  );
}

function Offline() {
  const { t } = useI18n();
  return (
    <ul className="g-works">
      <li><span className="good"><Icon name="check" size={26} /></span><span><b>{t("phone.works")}</b><br />{t("phone.worksSub")}</span></li>
      <li><span className="mut"><Icon name="x" size={26} /></span><span><b>{t("phone.notNow")}</b><br />{t("phone.notNowSub")}</span></li>
    </ul>
  );
}

function PartySheet({ party, here, may, speaks, onClose, onPick }: { party: Party; here: number; may: boolean; speaks: string; onClose: () => void; onPick: (n: number) => void }) {
  const { t, locale } = useI18n();
  const phone = str(party.booking["phone"]);
  const what = party.lines.map((l) => `${String(num(l["qty"]) ?? 0)} ${wordsIn(l["label_texts"] ?? l["label"], locale) || (str(l["label"]) ?? "")}`).join(", ");
  const people = party.people.map((p) => str(p["name"])).filter((n): n is string => n !== null);
  return (
    <Sheet title={<><Name>{nameOf(party)}</Name> · {seatsOf(party)}</>} onClose={onClose}>
      <div className="g-sheet">
        {may ? <><p><b>{t("phone.howMany")}</b></p><HowMany of={seatsOf(party)} here={here} onPick={onPick} /></> : null}
        <p>{what === "" ? null : <><bdi>{what}</bdi> · </>}{speaks}</p>
        {people.length === 0 ? null : <p><b>{t("phone.names")}</b><br /><bdi>{people.join(", ")}</bdi></p>}
        {phone === null ? null : <a className="btn big g-big" href={`tel:${phone.replace(/[^\d+]/g, "")}`}><Icon name="phone" size={24} /><span>{t("phone.call", { phone: `\u2066${phone}\u2069` })}</span></a>}
        {may && here > 0 ? <Big icon="undo-2" onPress={() => onPick(0)}>{t("phone.takeBack")}</Big> : null}
      </div>
    </Sheet>
  );
}

function YourNote({ port, id, list }: { port: StaffPort; id: string; list: List }) {
  const { t } = useI18n();
  const lines = usePhone((s) => s.lines);
  const mine = noteFor(list, lines, id, port.me().name);
  const [text, setText] = useState<string | null>(null);
  if (!port.me().can("departure_notes", "create")) return null;
  const save = () => {
    const words = (text ?? "").trim();
    setText(null);
    if (words !== "" && words !== mine?.text) void note(port, id, words);
  };
  return (
    <section className="g-note">
      <h2>{t("phone.note")}</h2>
      {mine === null ? (
        <Big icon="pencil" onPress={() => setText("")}>{t("phone.noteWrite")}</Big>
      ) : (
        <div className="g-row">
          <p className="grow"><bdi>{mine.text}</bdi><br /><span className={mine.waits ? "wrn" : "good"}>{t(mine.waits ? "phone.noteWaits" : "phone.noteSent")}</span></p>
          <button type="button" className="bare g-sq" aria-label={t(mine.waits ? "phone.noteChange" : "phone.noteMore")} onClick={() => setText(mine.waits ? mine.text : "")}><Sign name={mine.waits ? "pencil" : "plus"} /></button>
        </div>
      )}
      {text === null ? null : (
        <Sheet title={t("phone.noteFor")} onClose={() => setText(null)} foot={<Btn kind="main" size="big" wide onClick={save}>{t("common.save")}</Btn>}>
          <TextArea label={t("phone.note")} hint={t("phone.noteHint")} rows={4} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
        </Sheet>
      )}
    </section>
  );
}
