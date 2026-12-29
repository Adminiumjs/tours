/** The first evening: four things before the first guest, one after the other; what can wait stands beside them. */
import { useState, type ReactNode } from "react";

import "./setup.css";
import "../office/office.css";

import { hrefOf } from "../../app/address.ts";
import type { ScreenProps } from "../../app/staffScreens.ts";
import { Failed, useEvery, useKept, useSaving } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Btn, classes, Go, Icon, Say, SelectField, TextField, type IconName } from "../../components/ui.tsx";
import { str, yes, type Row } from "../../data/rows.ts";
import { Comma, useI18n } from "../../i18n/index.tsx";
import { weekdayMark, weekdayText } from "../../i18n/format.ts";
import { useFormat } from "../../i18n/useFormat.tsx";
import { Page } from "../../staff/Frame.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { saveSettings } from "../../staff/ports/figures.ts";
import { putOnSale, today } from "../../staff/ports/office.ts";
import { goStaff, useStaff } from "../../staff/state.ts";
import type { StaffView } from "../../surface-nav.ts";
import { refresh } from "../../staff/enter.ts";
import { useAsync } from "../../state/useAsync.ts";
import { useCoins } from "../../i18n/coins.ts";
import { useTyped, whole } from "../office/fields.tsx";
import { amountTyped, previewOf, timeTyped, WEEKDAYS } from "../office/plan.ts";
import { GUIDED } from "../office/Program.tsx";
import { useRhythm } from "../office/Programs.tsx";
import { closuresAhead, doneIn, FIRST_STEPS, makeFirstDays, makeFirstTour, PRESETS, readFirst, removeSample, switchPaying, type First, type FirstStep } from "./first.ts";
import { Ask, CountryField, CURRENCIES, MAIL, Out } from "./parts.tsx";

const ICONS_OF: Record<(typeof PRESETS)[number]["key"], IconName> = { walk: "footprints", boat: "ship", tasting: "utensils" };

export default function SetUp({ port }: ScreenProps) {
  const { t, list } = useI18n();
  const coins = useCoins(port);
  const rhythm = useRhythm();
  const version = useStaff((s) => s.version);
  const read = useKept(useAsync(() => readFirst(port), [port, version]));
  // Somebody connects the payments in another tab and comes back.
  useEvery(60_000, read.reload);
  const [open, setOpen] = useState<FirstStep | null>(null);
  const [worked, setWorked] = useState(false);
  if (read.status === "loading") return <Page title={t("setup.title")}><Loading /></Page>;
  if (read.status === "error") return <Page title={t("setup.title")}><NotRead error={read.error} onRetry={read.reload} /></Page>;
  const f = read.value;
  const done = doneIn(f);
  const next = FIRST_STEPS.find((s) => !done[s]) ?? null;
  const n = FIRST_STEPS.filter((s) => done[s]).length;
  const at = open ?? next;
  const saved = () => {
    setWorked(true);
    setOpen(null);
    void refresh(port);
    read.reload();
  };
  const facts: Record<FirstStep, ReactNode> = {
    company: t("setup.companyIn", { a: str(f.settings?.["name"]) ?? "", b: str(f.settings?.["city"]) ?? "" }),
    tour: <><bdi>{str(f.program?.["name"])}</bdi>{f.price === null ? null : <><Comma />{coins.text(f.price)}</>}</>,
    days: f.slots.length > 0 ? list(rhythm(f.slots, today(port))) : t("setup.singleDays"),
    pay: f.paying.online ? (f.paying.services === null || f.paying.services.length === 0 ? t("setup.payOnline") : list([...f.paying.services])) : t("setup.payLater"),
  };
  const change = (s: FirstStep) => (s === "tour" ? goStaff("program", String(f.program?.["id"])) : s === "days" ? goStaff("weekly") : setOpen(open === s ? null : s));
  const forms: Record<FirstStep, () => ReactNode> = {
    company: () => <Company port={port} f={f} onSaved={saved} />,
    tour: () => (f.program === null ? <Tour port={port} onSaved={saved} /> : <Lacks f={f} />),
    days: () => <Days port={port} program={f.program!} weeks={Number(f.settings?.["weeks_ahead"] ?? 12)} onSaved={saved} />,
    pay: () => <Pay port={port} f={f} selling={done.pay} onSaved={saved} onAgain={read.reload} />,
  };
  return (
    <Page title={next === null ? t("setup.ready") : t("setup.title")} className="set-first">
      {f.sample === true ? <Sample port={port} onGone={saved} /> : n > 0 && next !== null && !worked ? <Say tone="info" icon="info" title={t(`setup.stopped.${next}`)}>{t("setup.stoppedSub")}</Say> : null}
      <div className="set-two">
        <div>
          {next === null ? <Ready port={port} f={f} /> : <p className="mut set-count">{t("setup.count", { n })}</p>}
          <ol className="rule">
            {FIRST_STEPS.map((s, i) => {
              const on = s === at;
              return (
                <li key={s} className={classes("set-step", on && "on", !done[s] && !on && "later")}>
                  <span className="set-no t">{done[s] ? <><Icon name="check" size={30} /><span className="vh">{t("setup.done")}</span></> : i + 1}</span>
                  <div><h2>{t(`setup.step.${s}`)}</h2>{done[s] ? <p>{facts[s]}</p> : null}</div>
                  {done[s] ? <Btn kind="quiet" aria-label={t("setup.changeOf", { what: t(`setup.step.${s}`) })} aria-expanded={s === "company" || s === "pay" ? on : undefined} onClick={() => change(s)}>{t("setup.change")}</Btn> : <span />}
                  {on ? <div className="set-form">{forms[s]()}</div> : null}
                </li>
              );
            })}
          </ol>
        </div>
        <Later f={f} />
      </div>
    </Page>
  );
}

/** Whether a guest can book now, told as it is; and what stands in the way. */
function Ready({ port, f }: { port: StaffPort; f: First }) {
  const { t } = useI18n();
  const on = f.page.state === "on" || port.source === "sample";
  return (
    <>
      <section className="sky set-ready">
        <h2>{t("setup.onSale")}</h2>
        <p>{!on ? t("setup.pageShut") : f.ahead === null ? t("setup.beingMade") : f.paying.online ? t("setup.canBook") : t("setup.canSee")}</p>
        {on && f.page.url !== null ? <a className="btn p big" href={f.page.url} target="_blank" rel="noopener"><Icon name="external-link" size={22} /><span>{t("setup.openPage")}</span></a> : null}
      </section>
      <div className="col set-lacks">
        {on ? null : <Say tone="warn" icon="globe" act={f.page.state === "off" || f.page.state === "closed" ? <Out href={f.page.state === "off" ? "/studio/settings" : "/studio/apps/tours"}>{t("setup.toAdminium")}</Out> : undefined}>{t(`setup.page.${f.page.state === "on" ? "unknown" : f.page.state}`)}</Say>}
        {f.mails === false ? <Say tone="warn" icon="mail-x" act={<Out href="/studio/settings">{t("setup.toAdminium")}</Out>}>{t("setup.noMail")}</Say> : null}
        {f.paying.online ? null : <Say tone="info" icon="info">{t("setup.noOnline")}</Say>}
      </div>
    </>
  );
}
function Later({ f }: { f: First }) {
  const { t } = useI18n();
  const texts = f.texts.length >= 3;
  const row = (icon: IconName, title: string, sub: string, to: { view: StaffView; rest?: string } | string, warn = false) => {
    const inside = <><Icon name={icon} size={22} /><span><b>{title}</b><br /><span className={warn ? "wrn" : "mut"}>{sub}</span></span><Icon name={typeof to === "string" ? "external-link" : "chevron-right"} size={18} /></>;
    return <li key={title}>{typeof to === "string" ? <a className="set-later" href={to} target="_blank" rel="noopener">{inside}</a> : <Go className="set-later" href={hrefOf(to.view, to.rest ?? null)} onGo={() => goStaff(to.view, to.rest ?? null)}>{inside}</Go>}</li>;
  };
  return (
    <aside>
      <h2 className="set-h">{t("setup.canWait")}</h2>
      <ul className="rule set-rows">
        {row("users", t("nav.guides"), t("setup.guidesSub"), { view: "guides" })}
        {row("handshake", t("nav.suppliers"), t("setup.suppliersSub"), { view: "suppliers" })}
        {row("calendar-range", t("setup.sites"), t("setup.sitesSub"), { view: "resellers" })}
        {row("scale", t("setup.legal"), t(texts ? "setup.legalDone" : "setup.legalSub"), "/studio/legal", !texts)}
        {row("app-window", t("setup.website"), t("setup.websiteSub"), { view: "settings", rest: "website" })}
      </ul>
    </aside>
  );
}
function Sample({ port, onGone }: { port: StaffPort; onGone: () => void }) {
  const { t } = useI18n();
  const saving = useSaving();
  const [ask, setAsk] = useState(false);
  return (
    <>
      <Say tone="info" icon="info" title={t("setup.sample")} act={<Btn icon="trash-2" onClick={() => setAsk(true)}>{t("setup.sampleRemove")}</Btn>}>{t("setup.sampleSub")}</Say>
      {ask ? <Ask title={t("setup.sampleAsk")} text={t("setup.sampleAskSub")} label={t("setup.sampleRemove")} saving={saving} onClose={() => setAsk(false)} onYes={() => void saving.run(async () => { await removeSample(port); }).then((ok) => { if (ok) { setAsk(false); onGone(); } })} /> : null}
    </>
  );
}

function Company({ port, f, onSaved }: { port: StaffPort; f: First; onSaved: () => void }) {
  const { t } = useI18n();
  const saving = useSaving();
  const was = (c: string) => str(f.settings?.[c]) ?? "";
  const [v, set] = useTyped({ name: was("name"), street: was("street"), city: was("city"), country: was("country"), tax_id: was("tax_id"), email: was("email"), phone: was("phone"), currency: f.money.currency ?? "" });
  const [tried, setTried] = useState(false);
  const pick = f.money.mayChange && f.money.currency === null;
  const bad = { name: v.name.trim() === "", city: v.city.trim() === "", country: v.country === "", email: !MAIL.test(v.email.trim()), currency: pick && v.currency === "" };
  const save = () => {
    setTried(true);
    if (Object.values(bad).some(Boolean)) return;
    void saving.run(async () => {
      // Adminium's own currency first: every price typed after this is in it.
      if (pick) await port.setCurrency(v.currency);
      await saveSettings(port, { name: v.name.trim(), street: v.street.trim() === "" ? null : v.street.trim(), city: v.city.trim(), country: v.country, tax_id: v.tax_id.trim() === "" ? null : v.tax_id.trim(), email: v.email.trim(), phone: v.phone.trim() === "" ? null : v.phone.trim(), ...(pick ? { currency: v.currency } : {}) });
    }).then((ok) => ok && onSaved());
  };
  return (
    <form className="col" noValidate onSubmit={(e) => { e.preventDefault(); save(); }}>
      <div className="set-pair">
        <TextField label={t("setup.name")} autoComplete="organization" maxLength={120} value={v.name} error={tried && bad.name ? t("setup.needed") : undefined} onChange={(e) => set({ name: e.target.value })} />
        <TextField label={t("set.f.street")} hint={t("setup.onInvoices")} autoComplete="street-address" maxLength={160} value={v.street} onChange={(e) => set({ street: e.target.value })} />
        <TextField label={t("setup.town")} autoComplete="address-level2" maxLength={160} value={v.city} error={tried && bad.city ? t("setup.needed") : undefined} onChange={(e) => set({ city: e.target.value })} />
        <CountryField value={v.country} hint={t("setup.countryHint")} error={tried && bad.country ? t("setup.needed") : undefined} onChange={(country) => set({ country })} />
        <TextField label={t("set.f.tax_id")} hint={t("setup.onInvoices")} autoComplete="off" maxLength={40} value={v.tax_id} onChange={(e) => set({ tax_id: e.target.value })} />
        <TextField label={t("setup.mail")} type="email" autoComplete="email" maxLength={254} value={v.email} error={tried && bad.email ? t("setup.badMail") : undefined} onChange={(e) => set({ email: e.target.value })} />
        <TextField label={t("setup.phone")} hint={t("common.optional")} type="tel" autoComplete="tel" maxLength={40} value={v.phone} onChange={(e) => set({ phone: e.target.value })} />
        {pick ? <Currency value={v.currency} error={tried && bad.currency ? t("setup.needed") : undefined} onChange={(currency) => set({ currency })} /> : null}
      </div>
      <p className="mut">{t("setup.clock", { zone: port.zone().replaceAll("_", " ") })}</p>
      <Failed saving={saving} />
      <div><Btn kind="main" type="submit" busy={saving.busy}>{t("setup.go")}</Btn></div>
    </form>
  );
}
function Currency({ value, error, onChange }: { value: string; error?: string; onChange: (code: string) => void }) {
  const { t, locale, said } = useI18n();
  const names = new Intl.DisplayNames([locale], { type: "currency" });
  return <SelectField label={t("setup.currency")} hint={t("setup.currencyHint")} error={error} value={value} options={[{ value: "", label: t("setup.pick") }, ...CURRENCIES.map((c) => ({ value: c, label: said(c, names.of(c) ?? c) }))]} onChange={(e) => onChange(e.target.value)} />;
}

function Tour({ port, onSaved }: { port: StaffPort; onSaved: () => void }) {
  const { t, locale } = useI18n();
  const coins = useCoins(port);
  const saving = useSaving();
  const points = useAsync(async () => (await port.rows("meeting_points", { order: "name.asc" })).filter((p) => yes(p["active"])), [port]);
  const there = points.status === "ready" ? points.value : [];
  const [v, set] = useTyped({ preset: "", name: "", price: "", tax: "", point: "", at: "" });
  const [tried, setTried] = useState(false);
  const preset = PRESETS.find((p) => p.key === v.preset);
  const price = coins.read(v.price);
  const tax = amountTyped(v.tax, 2);
  const known = there.length > 0 && v.at !== "+";
  const bad = { preset: preset === undefined, name: v.name.trim() === "", price: price === null || price <= 0, tax: tax === null || Number(tax) > 50, point: known ? false : v.point.trim() === "" };
  const save = () => {
    setTried(true);
    if (preset === undefined || price === null || tax === null || Object.values(bad).some(Boolean)) return;
    void saving.run(async () => {
      const language = GUIDED.find((l) => l.split("-")[0] === locale.split("-")[0]) ?? "en-US";
      await makeFirstTour(port, { preset, name: v.name, price, tax: Number(tax), language, point: known ? { id: v.at === "" ? String(there[0]!["id"]) : v.at } : { name: v.point }, words: { adult: t("programs.adult"), part: preset.part === null ? "" : t(preset.part.word) } });
    }).then((ok) => ok && onSaved());
  };
  return (
    <form className="col" noValidate onSubmit={(e) => { e.preventDefault(); save(); }}>
      <fieldset>
        <legend>{t("setup.startFrom")}</legend>
        <div className="set-cards">
          {PRESETS.map((p) => (
            <Btn key={p.key} className={classes("set-card", v.preset === p.key && "on")} aria-pressed={v.preset === p.key} onClick={() => set({ preset: p.key, ...(v.name.trim() === "" || PRESETS.some((x) => t(`setup.presetName.${x.key}`) === v.name) ? { name: t(`setup.presetName.${p.key}`) } : {}) })}>
              <Icon name={ICONS_OF[p.key]} size={26} /><b>{t(`setup.preset.${p.key}`)}</b><span>{t(`setup.presetSub.${p.key}`)}</span>
            </Btn>
          ))}
        </div>
        {tried && bad.preset ? <p className="bad" role="alert">{t("setup.pickOne")}</p> : null}
      </fieldset>
      <div className="set-pair">
        <TextField label={t("setup.tourName")} maxLength={120} value={v.name} error={tried && bad.name ? t("setup.needed") : undefined} onChange={(e) => set({ name: e.target.value })} />
        <TextField label={t("setup.price", { sign: coins.sign })} mono inputMode="decimal" autoComplete="off" value={v.price} error={tried && bad.price ? t("setup.badPrice") : undefined} onChange={(e) => set({ price: e.target.value })} />
        <TextField label={t("setup.tax")} hint={t("setup.taxHint")} mono inputMode="decimal" autoComplete="off" value={v.tax} error={tried && bad.tax ? t("setup.badTax") : undefined} onChange={(e) => set({ tax: e.target.value })} />
        {there.length === 0 ? null : <SelectField label={t("programs.where")} value={v.at === "" ? String(there[0]!["id"]) : v.at} options={[...there.map((p) => ({ value: String(p["id"]), label: str(p["name"]) ?? "" })), { value: "+", label: t("programs.newPoint") }]} onChange={(e) => set({ at: e.target.value })} />}
        {known ? null : <TextField label={there.length === 0 ? t("programs.where") : t("programs.pointName")} hint={t("setup.pointHint")} maxLength={120} value={v.point} error={tried && bad.point ? t("setup.needed") : undefined} onChange={(e) => set({ point: e.target.value })} />}
      </div>
      <Failed saving={saving} />
      <div><Btn kind="main" type="submit" busy={saving.busy}>{t("setup.go")}</Btn></div>
    </form>
  );
}
/** A tour that was begun elsewhere: what it still needs, and the way to its page. */
function Lacks({ f }: { f: First }) {
  const { t, list } = useI18n();
  const id = String(f.program!["id"]);
  return (
    <div className="col">
      <p>{t("setup.lacks", { tour: str(f.program!["name"]) ?? "", what: list(f.lacking.map((l) => t(`programs.lack.${l}`))) })}</p>
      <div><Btn kind="main" onClick={() => goStaff("program", id)}>{t("setup.openTour")}</Btn></div>
    </div>
  );
}

function Days({ port, program, weeks, onSaved }: { port: StaffPort; program: Row; weeks: number; onSaved: () => void }) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const closures = useAsync(() => closuresAhead(port, weeks), [port, weeks]);
  const [days, setDays] = useState<readonly string[]>([]);
  const [times, setTimes] = useState<readonly string[]>([]);
  const [text, setText] = useState("11:00");
  const [adding, setAdding] = useState(true);
  const [tried, setTried] = useState(false);
  const typed = timeTyped(text);
  // What stands in the field counts too: nobody has to press "add" for a single time.
  const all = [...new Set([...times, ...(adding && typed !== null ? [typed] : [])])].sort();
  const add = () => {
    if (typed === null) return;
    setTimes(all);
    setText("");
    setAdding(false);
  };
  const made = previewOf({ weekdays: days, times: all.map((starts) => ({ starts, guide: null })), from: today(port), until: null, minutes: whole(String(program["minutes"]), 1, 9999) ?? 60, vehicle: null, today: today(port), weeksAhead: weeks, zone: port.zone() }, { tours: [], helpers: [], absences: [], closures: closures.status === "ready" ? closures.value : [] }).made;
  const badTime = adding && text.trim() !== "" && typed === null;
  const save = () => {
    setTried(true);
    if (days.length === 0 || all.length === 0 || badTime) return;
    void saving.run(() => makeFirstDays(port, program, days, all)).then((ok) => ok && onSaved());
  };
  return (
    <form className="col" noValidate onSubmit={(e) => { e.preventDefault(); save(); }}>
      <fieldset>
        <legend className="lbl">{t("setup.whichDays")}</legend>
        <div className="o-weekdays set-days">
          {WEEKDAYS.map((w, i) => <Btn key={w} className={days.includes(w) ? "on" : undefined} aria-pressed={days.includes(w)} aria-label={weekdayText(locale, `2027-06-${String(7 + i).padStart(2, "0")}`, "long")} onClick={() => setDays(days.includes(w) ? days.filter((x) => x !== w) : [...days, w])}>{weekdayMark(locale, `2027-06-${String(7 + i).padStart(2, "0")}`)}</Btn>)}
        </div>
        {tried && days.length === 0 ? <p className="bad" role="alert">{t("setup.oneDay")}</p> : null}
      </fieldset>
      <fieldset>
        <legend className="lbl">{t("setup.whatTimes")}</legend>
        <div className="row wrap">
          {times.map((x) => <Btn key={x} className="on pill" icon="x" aria-label={t("setup.dropTime", { time: x })} onClick={() => { setTimes(times.filter((y) => y !== x)); if (times.length === 1) setAdding(true); }}>{x}</Btn>)}
          {adding ? (
            <span className="set-time"><input aria-label={t("setup.time")} placeholder="11:00" inputMode="text" autoComplete="off" value={text} aria-invalid={badTime || undefined} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && typed !== null && times.length > 0) { e.preventDefault(); add(); } }} />{typed === null ? null : <Btn className="pill" icon="plus" onClick={add}>{t("setup.anotherTime")}</Btn>}</span>
          ) : <Btn className="pill" icon="plus" onClick={() => setAdding(true)}>{t("setup.anotherTime")}</Btn>}
        </div>
        {badTime || (tried && all.length === 0) ? <p className="bad" role="alert">{t("setup.badTime")}</p> : null}
      </fieldset>
      <p aria-live="polite">{days.length === 0 || all.length === 0 ? t("setup.weeksAhead", { n: weeks }) : t("setup.makes", { w: f.count(weeks, "week"), n: made })}</p>
      <Failed saving={saving}>{undefined}</Failed>
      {saving.failed ? <p>{t("setup.daysHalf")}</p> : null}
      <div><Btn kind="main" type="submit" busy={saving.busy}>{t("setup.go")}</Btn></div>
    </form>
  );
}

function Pay({ port, f, selling, onSaved, onAgain }: { port: StaffPort; f: First; selling: boolean; onSaved: () => void; onAgain: () => void }) {
  const { t, list } = useI18n();
  const saving = useSaving();
  const [later, setLater] = useState(false);
  const { online, on, services, maySwitch } = f.paying;
  const connected = services !== null && services.length > 0;
  const sell = () => void saving.run(async () => { await putOnSale(port, String(f.program!["id"])); }).then((ok) => ok && onSaved());
  const card = (name: string, sub: string) => <a key={name} className="btn set-way" href="/studio/payments" target="_blank" rel="noopener"><b>{name}</b><span className="set-out">{sub}<Icon name="external-link" size={16} /></span></a>;
  return (
    <div className="col">
      <p>{t("setup.payOwn")}</p>
      {online ? <Say tone="pos" icon="circle-check">{connected ? t("setup.connected", { who: list([...services]) }) : t("setup.payOnline")}</Say> : connected && !on && maySwitch ? (
        <Say tone="info" icon="info" act={<Btn busy={saving.busy} onClick={() => void saving.run(() => switchPaying(port)).then((ok) => ok && onAgain())}>{t("setup.switchOn")}</Btn>}>{t("setup.connectedOff", { who: list([...services]) })}</Say>
      ) : (
        <>
          <div className="set-ways">
            {card("Stripe", t("setup.stripeSub"))}
            {card("PayPal", t("setup.paypalSub"))}
            {selling ? null : <Btn className={classes("set-way", later && "on")} aria-pressed={later} onClick={() => setLater(!later)}><b>{t("setup.later")}</b><span>{t("setup.laterSub")}</span></Btn>}
          </div>
          <p className="mut">{t(services === null ? "setup.payAdmin" : "setup.payTab")}</p>
          <Say tone="warn" icon="info">{t("setup.payWarn")}</Say>
        </>
      )}
      <Failed saving={saving} />
      {selling ? null : <div><Btn kind="main" size="big" busy={saving.busy} disabled={!online && !later} onClick={sell}>{t(later && !online ? "setup.goWithout" : "setup.putOnSale")}</Btn></div>}
    </div>
  );
}
