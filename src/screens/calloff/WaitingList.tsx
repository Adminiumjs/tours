/** The list for a place, tour by tour: who waits, who fits into what is free now, and the offer that holds the places for them. */
import { useState, type ReactNode } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { Failed, useEvery, useKept, useSaving } from "../../components/saving.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { PartyCount } from "../../components/tour.tsx";
import { Btn, Chip, Icon, Say, SelectField, TextField } from "../../components/ui.tsx";
import { idOf, num, str, yes, type Row } from "../../data/rows.ts";
import { Comma, Run, useI18n } from "../../i18n/index.tsx";
import { LANGUAGES } from "../../i18n/languages.ts";
import { useFormat } from "../../i18n/useFormat.tsx";
import { Page } from "../../staff/Frame.tsx";
import { refusalOf, type StaffPort } from "../../staff/port.ts";
import { halfOffered, offerTo, offerUntil, offList, putOnList, readLists, waitAgain, type Listed } from "../../staff/ports/calloff.ts";
import { RUNNING, toursBetween } from "../../staff/ports/office.ts";
import { changed, goStaff, tell, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { addDays } from "../../i18n/format.ts";
import { Sect, useLang } from "../office/parts.tsx";
import { Day, TourLink, TourName } from "./parts.tsx";

const seatsOf = (e: Row): number => num(e["seats"]) ?? 1;
const nameOf = (e: Row): string => str(e["name"]) ?? str(e["email"]) ?? "";
const over = (tour: Row, now: number): boolean => !RUNNING.includes(String(tour["state"])) || Date.parse(String(tour["sales_close_at"] ?? tour["starts_at"])) <= now;

/** So many of each price, until the places they asked for are filled; then what it costs, and until when it stands. */
function Offer({ port, of, entry, onClose }: { port: StaffPort; of: Listed; entry: Row; onClose: () => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const company = useStaff((s) => s.company);
  const saving = useSaving();
  const seats = seatsOf(entry);
  const first = of.prices.find((p) => (num(p["seats"]) ?? 1) === 1);
  const [counts, setCounts] = useState<Record<string, number>>(() => (first === undefined ? {} : { [String(first["id"])]: seats }));
  const picked = of.prices.map((price) => ({ price, qty: counts[String(price["id"])] ?? 0 }));
  const taken = picked.reduce((n, { price, qty }) => n + qty * (num(price["seats"]) ?? 1), 0);
  const sum = picked.reduce((n, { price, qty }) => n + qty * (num(price["price"]) ?? 0), 0);
  const until = offerUntil(of.tour, company, port.now());
  const code = refusalOf(saving.error)?.code;
  const fits = taken > 0 && taken <= of.free;
  const press = () => void saving.run(async () => {
    await offerTo(port, of.tour, entry, picked, until!);
    tell(t("wait.offered", { who: nameOf(entry) }));
    changed();
    onClose();
  });
  return (
    <Sheet title={t("wait.offerTo", { who: nameOf(entry) })} onClose={onClose} foot={<div className="row wrap"><Btn kind="main" size="big" icon="send" busy={saving.busy} disabled={!fits || until === null} onClick={press}>{t("wait.send", { sum: f.money(sum) })}</Btn><Btn size="big" onClick={onClose}>{t("write.notNow")}</Btn></div>}>
      <p><b><TourName tour={of.tour} /></b><br /><Run>{t("wait.wants", { n: seats })}{t("wait.free", { n: of.free })}</Run></p>
      <Failed saving={saving} onRetry={press}>{code === undefined ? undefined : code === "ROW_CHANGED" ? t("wait.quicker") : t("wait.noRoom")}</Failed>
      <div className="c-stack">
        {of.prices.map((p) => {
          const id = String(p["id"]);
          return <PartyCount key={id} label={str(p["label"]) ?? ""} price={num(p["price"]) ?? 0} value={counts[id] ?? 0} max={of.free} onChange={(n) => setCounts({ ...counts, [id]: n })} />;
        })}
      </div>
      {fits ? null : <p className="bad">{taken === 0 ? t("wait.nobodyPicked") : t("wait.tooMany", { n: of.free })}</p>}
      {until === null ? <Say tone="warn" icon="clock">{t("wait.tooLate")}</Say> : <p>{rich("wait.stands", { until: <b><Day>{f.when(until)}</Day></b> })}</p>}
    </Sheet>
  );
}

/** Somebody who calls about a tour that is full. */
function Add({ port, tours, first, onClose }: { port: StaffPort; tours: readonly Row[]; first: Row | null; onClose: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const lang = useLang();
  const saving = useSaving();
  const [tour, setTour] = useState(first === null ? "" : String(first["id"]));
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [seats, setSeats] = useState("2");
  const seatsOk = /^\d{1,2}$/.test(seats) && Number(seats) >= 1 && Number(seats) <= 60;
  const chosen = tours.find((x) => String(x["id"]) === tour);
  const [language, setLanguage] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const mailOk = /^\S+@\S+\.\S+$/.test(email.trim());
  const send = () => {
    setTried(true);
    if (chosen === undefined || !mailOk || !seatsOk) return;
    void saving.run(async () => {
      await putOnList(port, chosen, { name, email, seats: Number(seats), language: language ?? String(chosen["language"]) });
      tell(t("wait.added", { who: name.trim() === "" ? email.trim() : name.trim() }));
      changed();
      onClose();
    });
  };
  return (
    <Sheet title={t("wait.add")} onClose={onClose} foot={<div className="row wrap"><Btn kind="main" size="big" busy={saving.busy} onClick={send}>{t("wait.putOn")}</Btn><Btn size="big" onClick={onClose}>{t("write.notNow")}</Btn></div>}>
      <Failed saving={saving}>{refusalOf(saving.error) === null ? undefined : t("wait.notAdded")}</Failed>
      <SelectField label={t("wait.tour")} value={tour} error={tried && chosen === undefined ? t("lead.pick") : undefined} onChange={(e) => setTour(e.target.value)} options={[{ value: "", label: t("lead.pick") }, ...tours.map((x) => ({ value: String(x["id"]), label: f.said(f.when(String(x["starts_at"])), str(x["title"])) }))]} />
      <TextField label={t("wait.name")} value={name} maxLength={120} autoComplete="off" onChange={(e) => setName(e.target.value)} />
      <TextField label={t("wait.mail")} type="email" value={email} maxLength={254} autoComplete="off" error={tried && !mailOk ? t("wait.mailBad") : undefined} onChange={(e) => setEmail(e.target.value)} />
      <TextField label={t("wait.places")} type="number" min={1} max={60} value={seats} error={tried && !seatsOk ? t("wait.placesBad") : undefined} onChange={(e) => setSeats(e.target.value)} />
      <SelectField label={t("common.language")} value={language ?? String(chosen?.["language"] ?? "en-US")} onChange={(e) => setLanguage(e.target.value)} options={LANGUAGES.map((l) => ({ value: l, label: lang(l) }))} />
    </Sheet>
  );
}

const TONES = { waiting: ["n", "hourglass"], offered: ["info", "mail"], claimed: ["pos", "circle-check"], missed: ["warn", "clock-alert"], left: ["n", "x"], removed: ["n", "x"] } as const;

export default function WaitingList({ port, rest }: ScreenProps) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const version = useStaff((s) => s.version);
  const saving = useSaving();
  const [busy, setBusy] = useState<string | null>(null);
  const [offer, setOffer] = useState<{ of: Listed; entry: Row } | null>(null);
  const [add, setAdd] = useState(false);
  const may = port.me().can("waitlist", "update") && port.me().can("bookings", "create");
  const read = useKept(useAsync(async () => {
    const today = f.dayOf(new Date(port.now()).toISOString());
    const [lists, ahead] = await Promise.all([readLists(port, rest), port.me().can("waitlist", "create") ? toursBetween(port, today, addDays(today, 60)) : []]);
    return { lists, ahead: ahead.filter((x) => !over(x, port.now()) && !yes(x["private"])) };
  }, [port, rest, version]));
  useEvery(30_000, read.reload);
  const onBack = rest === null ? undefined : () => goStaff("waitlist");
  const ready = read.status === "ready" ? read.value : null;
  const head = { title: t("nav.waitlist"), sub: t("wait.sub"), onBack, className: "c-off" };
  if (read.status === "error") return <Page {...head}><NotRead error={read.error} onRetry={read.reload} /></Page>;
  if (ready === null) return <Page {...head}><Loading /></Page>;
  const now = port.now();
  const act = (key: string, work: () => Promise<unknown>, said: string) => {
    setBusy(key);
    void saving.run(async () => { await work(); tell(said); changed(); });
  };
  const entryOf = (of: Listed, e: Row, place: number | null): ReactNode => {
    const id = String(e["id"]);
    const state = String(e["state"]) as keyof typeof TONES;
    const half = halfOffered(e, of.offers);
    const made = of.offers.find((b) => idOf(b["waitlist_id"]) === id && ["offered", "awaiting_transfer", "booked"].includes(String(b["state"])));
    const [tone, icon] = TONES[state];
    const done = over(of.tour, now);
    const fits = seatsOf(e) <= of.free;
    const pressed = { busy: saving.busy && busy === id, disabled: saving.busy };
    return (
      <li key={id}>
        <div className="c-entry">
          <b className="t">{place ?? ""}</b>
          <span><b><bdi>{nameOf(e)}</bdi></b><Comma />{t("found.people", { n: seatsOf(e) })}<br /><span className="mut">{half ? t("wait.half") : state === "offered" && made !== undefined && str(made["offer_until"]) !== null ? rich("wait.until", { when: <Day>{f.when(String(made["offer_until"]))}</Day> }) : rich("wait.since", { when: <Day>{f.when(String(e["created_at"]))}</Day> })}</span></span>
          {state === "waiting" ? <span className={fits ? "good" : "mut"}>{done ? "" : t(fits ? "wait.fits" : "wait.fitsNot")}</span> : <Chip tone={tone} icon={icon}>{t(`wait.is.${state}`)}</Chip>}
          {!may ? null : (
            <span className="o-acts">
              {made === undefined ? null : <Btn className="pill" onClick={() => goStaff("booking", String(made["id"]))}>{t("wait.see")}</Btn>}
              {!done && fits && (state === "waiting" || half) ? <Btn className="pill" disabled={saving.busy} onClick={() => setOffer({ of, entry: e })}>{t("today.offer")}</Btn> : null}
              {!done && state === "missed" ? <Btn className="pill" {...pressed} onClick={() => act(id, () => waitAgain(port, e), t("wait.again", { who: nameOf(e) }))}>{t("wait.waitAgain")}</Btn> : null}
              {state === "waiting" || state === "missed" ? <Btn className="pill" {...pressed} aria-label={f.told(t("wait.off"), nameOf(e))} onClick={() => act(id, () => offList(port, e), t("wait.isOff", { who: nameOf(e) }))}>{t("wait.off")}</Btn> : null}
            </span>
          )}
        </div>
      </li>
    );
  };
  const shown = ready.lists.filter((l) => rest !== null || l.entries.length > 0);
  return (
    <Page {...head} actions={port.me().can("waitlist", "create") ? <Btn icon="plus" aria-label={t("wait.add")} onClick={() => setAdd(true)}>{t("wait.addShort")}</Btn> : undefined}>
      <Failed saving={saving}>{refusalOf(saving.error)?.code === "ROW_CHANGED" ? t("wait.quicker") : undefined}</Failed>
      {shown.length === 0 ? <div className="o-none c-stack"><p className="row"><Icon name="circle-check" size={24} /><b className="o-17">{t("wait.none")}</b></p><p>{t("wait.noneSub")}</p></div> : null}
      {shown.map((l) => {
        const waiting = l.entries.filter((e) => e["state"] === "waiting");
        const others = l.entries.filter((e) => e["state"] !== "waiting");
        const off = l.tour["state"] === "called_off";
        return (
          <Sect key={String(l.tour["id"])} title={<TourLink tour={l.tour} />} right={<b className={l.free > 0 && !off ? "good" : undefined}>{off ? t("wait.calledOff") : over(l.tour, now) ? t("wait.over") : l.free === 0 ? t("days.full") : t("wait.free", { n: l.free })}</b>}>
            {off && waiting.length > 0 ? <Say tone="info" icon="ban">{t("wait.calledOffSub")}</Say> : null}
            {l.entries.length === 0 ? <p className="c-in">{t("wait.nobody")}</p> : <ul>{waiting.map((e, i) => entryOf(l, e, i + 1))}{others.map((e) => entryOf(l, e, null))}</ul>}
          </Sect>
        );
      })}
      {offer === null ? null : <Offer port={port} of={offer.of} entry={offer.entry} onClose={() => { setOffer(null); changed(); }} />}
      {add ? <Add port={port} tours={ready.ahead} first={ready.lists.find((l) => String(l.tour["id"]) === rest)?.tour ?? null} onClose={() => setAdd(false)} /> : null}
    </Page>
  );
}
