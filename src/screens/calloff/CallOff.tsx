/**
 * Call off: one tour, or several of a day at once. Which, why, and beside it what happens, in numbers and sums, before
 * anybody presses. After the press each tour says how far it is, and the same page goes on where a line broke.
 */
import { useEffect, useMemo, useRef, useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import type { IconName } from "../../components/icons.ts";
import { useEvery, useKept } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Line } from "../../components/tour.tsx";
import { Btn, classes, Empty, Icon, Say } from "../../components/ui.tsx";
import { byId, idOf, num, yes } from "../../data/rows.ts";
import { Comma, useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { Page } from "../../staff/Frame.tsx";
import { CAUSES, callOffAll, enoughOn, foresee, guestsOn, leftBehind, partiesOn, readOff, type Cause, type Foreseen, type OffStep, type OffTour } from "../../staff/ports/calloff.ts";
import { givesVouchers, nameOfTour, RUNNING, today } from "../../staff/ports/office.ts";
import { changed, goStaff, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { useMedia } from "../../state/useMedia.ts";
import { Amount, Sect } from "../office/parts.tsx";
import { Day, Does, joined, lacking, languagesOf, OnlyLook, Texts, Time, useDraft, useSentences } from "./parts.tsx";
import { Result } from "./Result.tsx";

export const CAUSE_ICONS: Record<Cause, IconName> = { weather: "wind", too_few: "users", guide: "user-x", supplier: "truck", other: "ellipsis" };
const names = (list: (rows: readonly string[]) => string, rows: readonly { name: string }[]): string => list(rows.map((r) => r.name).filter((n) => n !== ""));

/** What happens when it is pressed. Nothing here is a promise: Adminium's own rules do it, and this counts what they will find. */
function Happens({ says, tours, short, vouchers }: { says: Foreseen; tours: readonly OffTour[]; short: boolean; /** Whether one is offered instead of the money. */ vouchers: boolean }) {
  const { t, rich, list, gap } = useI18n();
  const f = useFormat();
  const mailed = says.suppliers.filter((s) => s.mail);
  const silent = [...says.suppliers.filter((s) => !s.mail), ...says.guides.filter((g) => !g.mail)];
  const guides = says.guides.filter((g) => g.mail);
  const nobody = says.choose + says.paying + says.unpaid + says.resellers.length === 0;
  const until = <Day>{f.when(says.until)}</Day>;
  return (
    <ul>
      {says.paying > 0 ? <Does icon="credit-card">{t("off.paying", { n: says.paying })}</Does> : null}
      {nobody ? <Does icon="users">{t(tours.length > 1 ? "off.nobodySeveral" : "off.nobody")}</Does> : null}
      {says.choose > 0 ? <Does icon="users">{rich(vouchers ? "off.choose" : "off.choosePlain", { n: says.choose, until })}</Does> : null}
      {says.choose > 0 ? <Does icon="euro">{rich("off.sum", { sum: <Amount><b>{f.money(says.sum)}</b></Amount> })}</Does> : null}
      {says.unreachable.length > 0 ? <Does icon="phone" bad>{t("off.unreachable", { n: says.unreachable.length })}</Does> : null}
      {says.unpaid > 0 ? <Does icon="hourglass">{t("off.unpaid", { n: says.unpaid })}</Does> : null}
      {short ? null : says.resellers.map((r) => <Does key={r.name} icon="landmark" bad={!r.mail}>{rich(r.mail ? "off.reseller" : "off.resellerCall", { n: r.parties, who: <bdi>{r.name}</bdi>, sum: <Amount>{f.money(r.sum)}</Amount> })}</Does>)}
      {short ? (
        mailed.length + guides.length + says.resellers.length === 0 ? null : (
          <Does icon="send">
            {t("off.toldToo", { who: names(list, [...mailed, ...guides, ...says.resellers.filter((r) => r.mail)]) })}
            {says.resellers.map((r) => <span key={r.name}>{gap("")}{rich("off.holds", { n: r.parties, who: <bdi>{r.name}</bdi>, sum: <Amount>{f.money(r.sum)}</Amount> })}</span>)}
          </Does>
        )
      ) : (
        <>
          {mailed.length > 0 ? <Does icon="truck">{t("off.suppliers", { n: mailed.length, who: names(list, mailed) })}</Does> : null}
          {guides.length > 0 ? <Does icon="mail">{t("off.guides", { n: guides.length, who: names(list, guides) })}</Does> : null}
        </>
      )}
      {silent.length > 0 ? <Does icon="phone" bad>{t("off.callThem", { who: names(list, silent) })}</Does> : null}
      {says.waiting > 0 ? <Does icon="hourglass">{t("off.waiting", { n: says.waiting })}</Does> : null}
      {nobody ? <Does icon="undo-2">{t("off.backUntil")}</Does> : null}
    </ul>
  );
}

function Which({ list, today: day, on, look, onTick }: { list: readonly OffTour[]; today: string; on: ReadonlySet<string>; look: boolean; onTick: (id: string, on: boolean) => void }) {
  const { t } = useI18n();
  const f = useFormat();
  return (
    <ul>
      {list.map(({ tour, ...o }) => {
        const id = String(tour["id"]);
        const parties = partiesOn({ parties: o.parties });
        const body = (
          <>
            <span><span className="sm mut">{f.dayOf(String(tour["starts_at"])) === day ? t("common.today") : f.day(String(tour["starts_at"]))}</span><Time>{f.time(String(tour["starts_at"]))}</Time></span>
            <span><b><bdi>{nameOfTour(tour)}</bdi></b><br />{parties.length === 0 ? t("off.none") : <>{t("today.guests", { n: guestsOn(parties) })}<Comma />{t("off.parties", { n: parties.length })}</>}</span>
          </>
        );
        return (
          <li key={id}>
            {look ? <div className="c-which look">{body}</div> : (
              <label className="c-which">
                <input type="checkbox" className="vh" checked={on.has(id)} onChange={(e) => onTick(id, e.target.checked)} />
                <span className={classes("box", on.has(id) && "on")} aria-hidden="true">{on.has(id) ? <Icon name="check" /> : null}</span>
                {body}
              </label>
            )}
          </li>
        );
      })}
    </ul>
  );
}

interface Draft { ticked: string[]; cause: Cause | null; texts: Record<string, string>; own: boolean }
const EMPTY: Draft = { ticked: [], cause: null, texts: {}, own: false };

export default function CallOff({ port, rest }: ScreenProps) {
  const { t } = useI18n();
  const f = useFormat();
  const { version, company, texts: byText } = useStaff((s) => s);
  const wide = useMedia("(min-width: 1200px)");
  const phone = useMedia("(max-width: 899px)");
  const day = /^day-(\d{4}-\d\d-\d\d)$/.exec(rest ?? "")?.[1] ?? (rest === null || rest === undefined ? today(port) : null);
  const one = day === null ? rest! : null;
  const read = useKept(useAsync(() => readOff(port, day === null ? { tours: [one!] } : { day }), [port, rest, version]));
  useEvery(20_000, read.reload);
  const [draft, change, drop] = useDraft<Draft>(`calloff.${rest ?? "today"}`, EMPTY);
  const [steps, setSteps] = useState<readonly OffStep[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [others, setOthers] = useState(false);
  const [held, setHeld] = useState(false);
  const pressed = useRef<{ ids: string[]; cause: Cause; text: string | null } | null>(null);
  const may = port.me().can("departures", "update");
  const back = () => (one === null ? goStaff("today") : goStaff("departure", one));

  const all = useMemo(() => (read.status === "ready" ? read.value.tours : []), [read]);
  const now = port.now();
  const open = all.filter((o) => RUNNING.includes(String(o.tour["state"])) && Date.parse(String(o.tour["starts_at"])) > now);
  const off = all.filter((o) => o.tour["state"] === "called_off");
  const picked = one === null ? open.filter((o) => draft.ticked.includes(String(o.tour["id"]))) : open;
  const parties = picked.flatMap((o) => partiesOn(o));
  const languages = languagesOf(parties, picked.map((o) => o.tour));
  const say = useSentences(languages);
  // The app's own sentence until somebody writes another one.
  const texts = draft.own ? draft.texts : draft.cause === null ? {} : say(`off.say.${draft.cause}`);
  const missing = lacking(languages, texts);
  const enough = enoughOn(picked.map((o) => o.tour));
  const cause = draft.cause === "too_few" && enough.length > 0 ? null : draft.cause;

  const leaving = useRef(false);
  leaving.current = busy;
  useEffect(() => {
    // Half of the tours are off: whoever closes the page is asked, and what is done stays done either way.
    const ask = (e: BeforeUnloadEvent) => (leaving.current ? e.preventDefault() : undefined);
    addEventListener("beforeunload", ask);
    return () => removeEventListener("beforeunload", ask);
  }, []);
  const go = async (ids: string[], why: Cause, text: string | null, before: readonly OffStep[] = []) => {
    if (busy) return;
    pressed.current = { ids, cause: why, text };
    setBusy(true);
    const done = await callOffAll(port, ids, why, text, setSteps, before);
    setSteps(done);
    setBusy(false);
    if (done.every((s) => s.state === "off" || s.state === "theirs")) drop();
    changed();
  };
  const press = () => {
    setTried(true);
    // One language may be missing: those guests read the others. Nothing at all is never sent.
    if (cause === null || picked.length === 0 || missing.length === languages.length) return document.querySelector(cause === null ? ".c-why" : ".fld textarea")?.scrollIntoView({ block: "center" });
    void go(picked.map((o) => String(o.tour["id"])), cause, joined(languages, texts));
  };

  const title = one === null ? t("off.title") : t("off.titleOne");
  if (read.status === "loading") return <Page title={title} onBack={back}><Loading /></Page>;
  if (read.status === "error") return <Page title={title} onBack={back}><NotRead error={read.error} onRetry={read.reload} /></Page>;
  const single = one === null ? null : (all[0] ?? null);
  if (one !== null && single === null) return <Page title={title} onBack={back}><Say tone="info" icon="circle-help">{t("dep.gone")}</Say></Page>;

  if (steps !== null)
    return <Result port={port} around={read.value} ids={steps.map((s) => s.id)} steps={steps} busy={busy} mine onGoOn={() => { const p = pressed.current!; void go(p.ids, p.cause, p.text, steps); }} onAnother={() => { setSteps(null); setTried(false); }} />;
  if (single !== null && (single.tour["state"] === "called_off" || leftBehind(single).length > 0 || held)) return <Result port={port} around={read.value} ids={[one!]} steps={null} busy={false} mine={false} onHold={setHeld} />;
  if (single !== null && open.length === 0)
    return <Page title={title} onBack={back}><Say tone="info" icon="clock" title={t("off.tooLate")}>{t("off.tooLateSub")}</Say></Page>;

  const wait = <OnlyLook port={port}>{t("off.lookOnly")}</OnlyLook>;
  if (!may)
    return (
      <Page title={title} onBack={back}>
        {wait}
        <Sect title={t("off.bothDays")}>{open.length === 0 ? <p className="o-none">{t("off.noTours")}</p> : <Which list={open} today={today(port)} on={new Set()} look onTick={() => undefined} />}</Sect>
      </Page>
    );

  const kinds = byId(read.value.programs);
  const isBoat = (o: OffTour) => kinds.get(idOf(o.tour["program_id"]) ?? "")?.["kind"] === "boat";
  const boats = open.filter(isBoat).map((o) => String(o.tour["id"]));
  const onlyBoats = boats.length > 0 && draft.ticked.length === boats.length && boats.every((b) => draft.ticked.includes(b));
  // Ticked one by one, every tour keeps its place in the list; only the boats together fold the others away.
  const ticked = new Set(picked.map((o) => String(o.tour["id"])));
  const rest_ = open.filter((o) => !ticked.has(String(o.tour["id"])));
  const tick = (id: string, on: boolean) => change({ ticked: on ? [...draft.ticked, id] : draft.ticked.filter((x) => x !== id) });
  const hours = num(company["choose_hours"]) ?? 72;
  const says = foresee({ ...read.value, tours: picked }, { now, hours, texts: byText });
  const ready = picked.length > 0 && cause !== null;
  const button = <Btn kind="main" size="big" wide icon="ban" busy={busy} disabled={picked.length === 0} onClick={press}>{one === null && picked.length > 0 ? t("off.do", { n: picked.length }) : t(one === null ? "office.callOff" : "off.titleOne")}</Btn>;
  const num_ = (n: number, words: string) => <span className="c-num"><i>{n}</i>{words}</span>;
  const from = one === null ? 1 : 0;

  const which = one !== null ? null : (
    <Sect title={num_(1, t("off.which"))} right={boats.length > 0 && boats.length < open.length ? <Btn className={classes("pill", onlyBoats && "on")} aria-pressed={onlyBoats} icon="ship" onClick={() => change({ ticked: onlyBoats ? [] : boats })}>{t("off.boats")}</Btn> : undefined}>
      {open.length === 0 ? <Empty>{t("off.noTours")}</Empty> : !onlyBoats ? <Which list={open} today={day!} on={ticked} look={false} onTick={tick} /> : (
        <>
          <Which list={picked} today={day!} on={ticked} look={false} onTick={tick} />
          {rest_.length === 0 ? null : (
            <>
              <button type="button" className="bare o-open" aria-expanded={others} onClick={() => setOthers(!others)}><span className="grow">{t("off.notTicked", { n: rest_.length })}</span><Icon name={others ? "chevron-up" : "chevron-down"} size={22} /></button>
              {others ? <Which list={rest_} today={day!} on={ticked} look={false} onTick={tick} /> : null}
            </>
          )}
        </>
      )}
      {off.length === 0 ? null : <ul>{off.map((o) => <li key={String(o.tour["id"])}><button type="button" className="bare o-open" onClick={() => goStaff("calloff", String(o.tour["id"]))}><span className="grow"><Time>{f.time(String(o.tour["starts_at"]))}</Time> <bdi>{nameOfTour(o.tour)}</bdi><br /><span className="mut">{t("off.isOff", { time: f.time(String(o.tour["called_off_at"])) })}</span></span><Icon name="chevron-right" size={20} /></button></li>)}</ul>}
    </Sect>
  );
  const why = (
    <Sect title={num_(from + 1, t("off.why"))}>
      <div className="c-in c-stack">
        <fieldset>
          <legend className="vh">{t("off.why")}</legend>
          <div className="c-why">
            {CAUSES.map((c) => <Btn key={c} icon={CAUSE_ICONS[c]} aria-pressed={cause === c} className={classes(cause === c && "on")} disabled={c === "too_few" && enough.length > 0} onClick={() => change({ cause: c, own: false, texts: {} })}>{t(`off.cause.${c}`)}</Btn>)}
          </div>
        </fieldset>
        {enough.length === 0 ? null : <Say tone={draft.cause === "too_few" ? "danger" : "info"} icon="users">{enough.length === 1 && picked.length === 1 ? t("off.enough", { n: num(enough[0]!["booked"]) ?? 0 }) : t("off.enoughOf", { tour: nameOfTour(enough[0]!), n: num(enough[0]!["booked"]) ?? 0 })}</Say>}
        {cause === null ? <p className={classes(tried ? "bad" : "mut")} role={tried ? "alert" : undefined}>{t("off.pick")}</p>
          : phone && !draft.own && missing.length === 0 ? (
            <div><div className="o-h"><b className="grow">{t("off.theyRead")}</b><Btn icon="pencil" onClick={() => change({ own: true, texts })}>{t("common.change")}</Btn></div>{languages.map((l) => <p key={l} lang={l} dir="auto">{texts[l]}</p>)}</div>
          ) : <Texts languages={languages} texts={texts} label={t("off.theyRead")} max={500} onChange={(next) => change({ own: true, texts: next })} />}
      </div>
    </Sect>
  );
  const what = (
    <Sect title={num_(from + 2, t("off.what"))} className="c-what">
      {picked.length === 0 ? <p className="o-none">{t("off.tickFirst")}</p> : one !== null && enough.length > 0 && draft.cause === "too_few" ? <p className="o-none">{t("off.nothingYet")}</p> : <Happens says={says} tours={picked} short={phone} vouchers={givesVouchers(port, company)} />}
      {!yes(company["vouchers_on"]) || givesVouchers(port, company) || !picked.some((o) => partiesOn(o).length > 0) ? null : <Say tone="warn" icon="gift" title={t("off.noVouchers")}>{t("off.noVouchersSub")}</Say>}
      {wide || !phone ? <div className="c-in">{button}{tried && picked.length > 0 && !ready ? <p className="bad" role="alert">{t("off.pickFirst")}</p> : null}</div> : null}
    </Sect>
  );
  return (
    <Page title={title} onBack={back} act={phone ? button : undefined} className="c-off">
      {single === null ? null : (
        <div className="sky c-sky">
          <h2><bdi>{nameOfTour(single.tour)}</bdi><Comma /><Day>{f.day(String(single.tour["starts_at"]))}</Day></h2>
          <Line from={String(single.tour["starts_at"])} to={String(single.tour["ends_at"])} />
          <p>{partiesOn(single).length === 0 ? t("off.none") : <>{t("today.guests", { n: guestsOn(partiesOn(single)) })}<Comma />{t("off.parties", { n: partiesOn(single).length })}</>}</p>
        </div>
      )}
      <div className={classes("c-cols", one !== null && "two")}>{which}{why}{what}</div>
    </Page>
  );
}
