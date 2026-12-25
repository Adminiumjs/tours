/** Scan and count. The camera fills the page; the count stands above it, the answer below it, under the thumb. */
import { useEffect, useRef, useState, type ReactNode } from "react";

import { useEvery } from "../../components/saving.tsx";
import { Loading } from "../../components/States.tsx";
import { Day, Time } from "../../components/tour.tsx";
import { classes, Icon } from "../../components/ui.tsx";
import type { ScreenProps } from "../../app/staffScreens.ts";
import { num, str, type Row } from "../../data/rows.ts";
import { Run, Stop, useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { problemOf, startScanner, type CameraProblem, type Scanner } from "../../lib/camera.ts";
import { lettersOf, partiesBy, type Party } from "../../staff/ports/guide.ts";
import { goStaff, useStaff } from "../../staff/state.ts";
import { answerTo, type Answer } from "./answer.ts";
import { count, hereOf, phone, readList, usePhone, usePhoneOf, useSignal } from "./phone.ts";
import { BackArrow, Big, CallDesk, GuidePage, HowMany, Name, SignalLine } from "./Shell.tsx";
import type { IconName } from "../../components/icons.ts";

/** So long without a code, and the camera goes off: it is the thirstiest part of a phone. */
const REST = 90_000;
const FOUR = 4;
type Eye = "starting" | "on" | "rests" | CameraProblem;

/** The camera while the page is looked at: off when the phone locks or shows something else, and on again after. */
function useCamera(wanted: boolean, onCode: (code: string) => void) {
  const video = useRef<HTMLVideoElement>(null);
  const scanner = useRef<Scanner | null>(null);
  const told = useRef(onCode);
  told.current = onCode;
  const [eye, setEye] = useState<Eye>("starting");
  const [lamp, setLamp] = useState<boolean | null>(null);
  const [seen, setSeen] = useState(() => document.visibilityState !== "hidden");
  const [turn, setTurn] = useState(0);
  const last = useRef(0);
  useEffect(() => {
    const look = () => setSeen(document.visibilityState !== "hidden");
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, []);
  const runs = wanted && seen && eye !== "rests" && eye !== "blocked" && eye !== "none";
  useEffect(() => {
    if (!runs || video.current === null) return undefined;
    let over = false;
    let awake: { release: () => Promise<void> } | null = null;
    last.current = Date.now();
    startScanner(video.current, (code) => {
      last.current = Date.now();
      told.current(code);
    }).then(
      (s) => {
        if (over) return s.stop();
        scanner.current = s;
        setLamp(s.light === null ? null : false);
        setEye("on");
        // The screen stays on while somebody holds it over a ticket.
        void (navigator as { wakeLock?: { request: (kind: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request("screen").then((lock) => (over ? void lock.release() : (awake = lock)), () => undefined);
      },
      (error: unknown) => !over && setEye(problemOf(error)),
    );
    const idle = setInterval(() => Date.now() - last.current > REST && setEye("rests"), 5_000);
    return () => {
      over = true;
      clearInterval(idle);
      scanner.current?.stop();
      scanner.current = null;
      void awake?.release().catch(() => undefined);
      setLamp(null);
    };
  }, [runs, turn]);
  return {
    video,
    eye,
    lamp,
    light: async () => setLamp((await scanner.current?.light?.(lamp !== true)) ?? null),
    again: () => {
      last.current = Date.now();
      setEye("starting");
      setTurn((n) => n + 1);
    },
    /** A press on the page is work too. */
    touch: () => {
      last.current = Date.now();
    },
  };
}

export default function Scan({ port, rest }: ScreenProps) {
  usePhoneOf(port);
  const id = rest ?? "";
  const { t, rich, locale } = useI18n();
  const f = useFormat();
  const company = str(useStaff((s) => s.company)["name"]) ?? t("app.name");
  const { lists, lines, errors } = usePhone((s) => s);
  const { off } = useSignal();
  const list = lists[id] ?? null;
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [looking, setLooking] = useState(false);
  const [done, setDone] = useState<{ name: string; n: number; of: number } | null>(null);
  const [typing, setTyping] = useState(false);
  // Whoever types because no camera works goes on typing, one guest after the other.
  const [blind, setBlind] = useState(false);
  const [change, setChange] = useState(false);
  const busy = useRef(false);
  useEffect(() => {
    // As the lists stand when the page opens: one that comes later is no reason to read again.
    const there = phone.get().lists[id];
    if (id !== "" && (there == null || port.now() - there.at > 30_000)) void readList(port, id);
  }, [port, id]);
  useEvery(45_000, () => id !== "" && void readList(port, id));

  const ask = async (code: string, typed = false) => {
    if (busy.current) return;
    busy.current = true;
    setLooking(true);
    try {
      const said = await answerTo(port, id, code, typed);
      if ((navigator as { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive === true) navigator.vibrate?.(said.is === "party" ? 60 : [60, 80, 60]);
      setChange(false);
      setDone(null);
      setAnswer(said);
    } finally {
      busy.current = false;
      setLooking(false);
    }
  };
  // While an answer stands, the next code waits for it.
  const camera = useCamera(!typing && list !== null, (code) => answer === null && void ask(code));
  const next = () => {
    camera.touch();
    setAnswer(null);
    setTyping(blind);
  };
  const toCamera = () => {
    setBlind(false);
    setDone(null);
    setTyping(false);
  };
  const toList = () => goStaff("guestlist", id);
  const pick = (party: Party, n: number) => {
    setDone({ name: str(party.booking["buyer_name"]) ?? "", n, of: num(party.booking["seats"]) ?? n });
    next();
    void count(port, id, party, n);
  };

  const people = (list?.parties ?? []).reduce((n, p) => n + (num(p.booking["seats"]) ?? 0), 0);
  const there = (list?.parties ?? []).reduce((n, p) => n + hereOf(p, lines, list!.at), 0);
  const tour = list?.tour;
  const head = (
    <header className="sky g-scan-head">
      <BackArrow label={t("phone.toList")} onPress={toList} />
      <div className="grow"><h1>{tour === undefined ? t("nav.scan") : <bdi>{str(tour["title"])}</bdi>}</h1>{tour === undefined ? null : <Time>{f.time(String(tour["starts_at"]))}</Time>}</div>
      {tour === undefined ? null : <p className="g-count" role="status"><bdi><span className="t">{there}</span> <span className="t small">{t("phone.of", { n: people })}</span></bdi></p>}
    </header>
  );
  if (list === null || tour === undefined || tour["state"] === "called_off") {
    const waiting = lists[id] === undefined && errors[id] == null && id !== "";
    return (
      <GuidePage head={head} foot={<CallDesk main />}>
        {waiting ? <Loading /> : <div className="g-msg"><p><b>{t(tour !== undefined ? "phone.offPlain" : lists[id] === null || id === "" ? "phone.notYours" : "phone.never")}</b></p><Big icon="list" onPress={() => (id === "" ? goStaff("mytours") : toList())}>{t(id === "" ? "nav.mytours" : "phone.toList")}</Big></div>}
      </GuidePage>
    );
  }

  const said = (what: Answer): ReactNode => {
    const many = (b: Row) => t("phone.people", { n: num(b["seats"]) ?? 0 });
    const more = <Big icon="scan-line" main onPress={next}>{t("phone.scanNext")}</Big>;
    const look = <Big icon="list" onPress={toList}>{t("phone.toList")}</Big>;
    if (what.is === "party" || (what.is === "twice" && change)) return <Found party={what.party} here={hereOf(what.party, lines, list.at)} tour={tour} locale={locale} onPick={(n) => pick(what.party, n)} onClose={next} />;
    if (what.is === "twice") {
      const at = str(what.party.ticks.at(-1)?.["came_at"]) ?? str(what.party.ticks.at(-1)?.["created_at"]);
      const name = <bdi>{str(what.party.booking["buyer_name"])}</bdi>;
      return <Panel tone="warn" icon="history" title={at === null ? rich("phone.twicePlain", { name }) : rich("phone.twice", { name, time: <Time>{f.time(at)}</Time> })} text={t("phone.twiceSub", { n: num(what.party.booking["seats"]) ?? 1 })}>{more}<Big icon="pencil" onPress={() => setChange(true)}>{t("phone.change")}</Big></Panel>;
    }
    if (what.is === "elsewhere") {
      const starts = String(what.tour["starts_at"]);
      const names = { what: <bdi>{str(what.tour["title"])}</bdi>, time: <Time>{f.time(starts)}</Time>, who: <bdi>{many(what.booking)}</bdi> };
      const sameDay = f.dayOf(starts) === f.dayOf(new Date(port.now()).toISOString());
      return sameDay ? <Panel tone="danger" icon="clock" title={rich("phone.forTime", names)} text={rich("phone.forTimeSub", names)}>{more}<CallDesk /></Panel> : <Panel tone="danger" icon="calendar-x" title={rich("phone.forDay", { day: <Day>{f.day(starts)}</Day> })} text={rich("phone.forDaySub", names)}>{more}<CallDesk /></Panel>;
    }
    if (what.is === "dropped") return <Panel tone="danger" icon="ban" title={rich("phone.dropped", { name: <bdi>{str(what.party.booking["buyer_name"])}</bdi> })} text={t("phone.droppedSub")}>{more}<CallDesk /></Panel>;
    if (what.is === "cancelled") return <Panel tone="danger" icon="ban" title={t("phone.cancelled")} text={t("phone.cancelledSub")}>{more}<CallDesk /></Panel>;
    if (what.is === "foreign") return <Panel tone="danger" icon="circle-help" title={t("phone.foreign")} text={rich("phone.foreignSub", { company: <bdi>{company}</bdi> })}>{more}{look}</Panel>;
    return <Panel tone={what.is === "unsure" ? "warn" : "danger"} icon="circle-help" title={t(what.is === "unsure" ? "phone.unsure" : "phone.unknown")} text={t(what.is === "unsure" ? "phone.unsureSub" : "phone.unknownSub")}>{more}<CallDesk /></Panel>;
  };

  const counted = (d: NonNullable<typeof done>) => rich(d.of === 1 ? "phone.nextOne" : "phone.next", { name: <bdi>{d.name}</bdi>, n: d.n, of: d.of });
  if (typing) return <TypeIt list={list.parties} head={head} looking={looking} answer={answer === null ? null : said(answer)} done={done === null ? null : counted(done)} onAsk={(letters) => void ask(letters, true)} onCamera={toCamera} />;
  if (camera.eye === "blocked" || camera.eye === "none")
    return (
      <GuidePage head={head}>
        <div className="g-msg">
          <h2>{t(camera.eye === "blocked" ? "phone.camOff" : "phone.camNone")}</h2>
          {camera.eye === "blocked" ? <ol className="rule g-todo">{(["phone.cam1", "phone.cam2", "phone.cam3"] as const).map((k, i) => <li key={k}><span className="t" aria-hidden="true">{i + 1}</span><span>{t(k)}</span></li>)}</ol> : <p>{t("phone.camNoneSub")}</p>}
          <Big icon="keyboard" main onPress={() => { setBlind(true); setTyping(true); }}>{t("phone.type")}</Big>
          <p>{t("phone.camElse")}</p>
          <Big icon="camera" onPress={camera.again}>{t("common.tryAgain")}</Big>
          <Big icon="list" onPress={toList}>{t("phone.toList")}</Big>
        </div>
      </GuidePage>
    );
  const resting = camera.eye === "rests";
  return (
    <GuidePage
      className="g-scan"
      head={<>{head}{off ? <SignalLine port={port} at={list.at} short /> : null}</>}
      foot={
        answer !== null ? undefined : (
          <div className="grow">
            <p role="status" className={classes("g-hint", done !== null && "good")}>
              {done !== null ? <Icon name="circle-check" size={26} /> : null}
              <span>{looking ? t("phone.looking") : done !== null ? counted(done) : t(resting ? "phone.rests" : camera.eye === "starting" ? "phone.starting" : "phone.hold")}</span>
            </p>
            <div className="g-two">
              {camera.lamp === null ? null : <Big icon={camera.lamp ? "flashlight" : "flashlight-off"} on={camera.lamp} onPress={() => void camera.light()}>{t(camera.lamp ? "phone.lightOn" : "phone.light")}</Big>}
              <Big icon="keyboard" onPress={() => { setDone(null); setBlind(camera.eye === "starting"); setTyping(true); }}>{t("phone.type")}</Big>
            </div>
          </div>
        )
      }
    >
      <video ref={camera.video} className="g-eye" muted playsInline aria-hidden="true" />
      {resting ? <div className="g-rest"><Big icon="scan-line" main onPress={camera.again}>{t("phone.wake")}</Big></div> : <span className={classes("g-corners", answer?.is === "party" && "hit")} aria-hidden="true"><i /><i /><i /><i /></span>}
      {answer === null ? null : said(answer)}
    </GuidePage>
  );
}

/** What was read takes the focus, so a reader says it and the next press is near. */
function useFocus<E extends HTMLElement>() {
  const ref = useRef<E>(null);
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  return ref;
}
function Panel({ tone, icon, title, text, children }: { tone: "danger" | "warn"; icon: IconName; title: ReactNode; text: ReactNode; children: ReactNode }) {
  const head = useFocus<HTMLHeadingElement>();
  return (
    <section className={`g-panel ${tone}`} role={tone === "danger" ? "alert" : "status"}>
      <div className="g-row"><Icon name={icon} size={34} /><h2 ref={head} tabIndex={-1}>{title}</h2></div>
      <p>{text}</p>
      {children}
    </section>
  );
}
function Found({ party, here, tour, locale, onPick, onClose }: { party: Party; here: number; tour: Row; locale: string; onPick: (n: number) => void; onClose: () => void }) {
  const { t } = useI18n();
  const head = useFocus<HTMLHeadingElement>();
  const seats = num(party.booking["seats"]) ?? 1;
  const speaks = new Intl.DisplayNames([locale], { type: "language", languageDisplay: "standard" }).of(String(party.booking["language"] ?? tour["language"]).split("-")[0]!);
  const said = str(party.booking["note"]);
  return (
    <section className="g-found" aria-label={str(party.booking["buyer_name"]) ?? undefined}>
      <div className="g-row"><h2 ref={head} tabIndex={-1} className="grow"><Name>{str(party.booking["buyer_name"]) ?? "?"}</Name> <span className="seats">· {seats}</span></h2><button type="button" className="bare g-sq" aria-label={t("common.close")} onClick={onClose}><Icon name="x" size={28} /></button></div>
      <p>{said === null ? speaks : <Run><Stop>{speaks}</Stop><bdi>{said}</bdi></Run>}</p>
      {party.booking["state"] === "resold" ? <p>{t("phone.partner")}</p> : null}
      {here > 0 && here < seats ? <p>{t("guests.some", { n: here, of: seats })}</p> : null}
      <p><b>{t("phone.howMany")}</b></p>
      <HowMany of={seats} here={here} onPick={onPick} />
    </section>
  );
}

/** For a broken screen or a camera that is off: the letters under every code. Four of them tell the parties of a tour apart. */
function TypeIt({ list, head, looking, answer, done, onAsk, onCamera }: { list: readonly Party[]; head: ReactNode; looking: boolean; answer: ReactNode; /** Who was counted in just now. */ done: ReactNode; onAsk: (letters: string) => void; onCamera: () => void }) {
  const { t } = useI18n();
  const [typed, setTyped] = useState("");
  const letters = lettersOf(typed);
  const fits = partiesBy(list, letters);
  const box = useRef<HTMLInputElement>(null);
  const asked = answer !== null;
  // Each code begins with empty boxes.
  useEffect(() => {
    if (asked) return;
    setTyped("");
    box.current?.focus({ preventScroll: true });
  }, [asked]);
  const shown = fits.length <= 4 || letters.length >= FOUR ? fits : [];
  if (answer !== null) return <GuidePage head={head} className="g-scan typed">{answer}</GuidePage>;
  return (
    <GuidePage head={head} foot={<Big icon="scan-line" onPress={onCamera}>{t("phone.camera")}</Big>}>
      <div className="g-msg">
        {done === null ? null : <p role="status" className="g-hint good"><Icon name="circle-check" size={26} /><span>{done}</span></p>}
        <h2>{t("phone.typeTitle")}</h2>
        <p id="g-letters">{t("phone.typeSub")}</p>
        <div className="g-four">
          <input ref={box} aria-label={t("phone.typeField")} aria-describedby="g-letters" dir="ltr" autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false} enterKeyHint="search" value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => e.key === "Enter" && letters.length >= FOUR && onAsk(letters)} />
          <div aria-hidden="true" dir="ltr">{Array.from({ length: FOUR }, (_, i) => <span key={i} className={classes("m", i === Math.min(letters.length, FOUR - 1) && "now")}>{letters[i] ?? ""}</span>)}</div>
        </div>
        <div role="status">
          {letters === "" || (shown.length === 0 && fits.length > 0) ? null : fits.length > 0 ? (
            <section className="g-part"><h2>{t(fits.length === 1 ? "phone.typeOne" : "phone.typeSome")}</h2><ul>{shown.map((p) => <li key={String(p.booking["id"])}><button type="button" className="bare g-hit" onClick={() => onAsk(lettersOf(String(p.booking["ref"])))}><b className="grow"><Name>{str(p.booking["buyer_name"]) ?? "?"}</Name> <span className="seats">· {num(p.booking["seats"])}</span></b><Icon name="chevron-right" size={24} /></button></li>)}</ul></section>
          ) : (
            <><p><b>{t("phone.typeNone")}</b></p>{letters.length >= FOUR ? <Big disabled={looking} onPress={() => onAsk(letters)}>{t("phone.typeLook")}</Big> : null}</>
          )}
        </div>
      </div>
    </GuidePage>
  );
}
