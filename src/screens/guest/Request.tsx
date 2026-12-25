/** Asking for a tour of one's own: a letter in seven fields, with no price and no promise. */
import { useState } from "react";

import type { GuestProps } from "../../app/guestScreens.ts";
import { Failed, useSaving } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Btn, classes, Field, Say, SelectField, TextArea, TextField } from "../../components/ui.tsx";
import { mailShown } from "../../data/hints.ts";
import { isMail } from "../../data/public/booking.ts";
import { isRefusal, type PublicPort } from "../../data/public/port.ts";
import { readShelf, type Tour } from "../../data/public/tours.ts";
import { str } from "../../data/rows.ts";
import { addDays } from "../../i18n/format.ts";
import { LANGUAGES, NATIVE } from "../../i18n/locale.ts";
import { Run, useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { carry } from "../../lib/pieces.tsx";
import { goCustomer } from "../../state/customer.ts";
import { createStore, useStore } from "../../state/store.ts";
import { useAsync } from "../../state/useAsync.ts";
import { CallUs, Facts, Page, To } from "./parts.tsx";

interface Letter { tour: string; day: string; day2: string; people: string; language: string; name: string; email: string; phone: string; note: string }
const EMPTY: Letter = { tour: "", day: "", day2: "", people: "", language: "", name: "", email: "", phone: "", note: "" };
const letter = createStore<Letter>(EMPTY);
carry<Letter>("guest-letter", () => (JSON.stringify(letter.get()) === JSON.stringify(EMPTY) ? undefined : letter.get()), (kept) => letter.set({ ...EMPTY, ...kept }));

export default function Request({ port, rest }: GuestProps) {
  const { t, locale } = useI18n();
  const read = useAsync(async () => (await readShelf(port, locale)).tours, [port, locale]);
  const back = { label: t("g.back.tours"), go: () => goCustomer("tours") };
  if (read.status === "loading") return <Page back={back}><h1>{t("g.ask.title")}</h1><Loading /></Page>;
  if (read.status === "error") return <Page back={back}><h1>{t("g.ask.title")}</h1><NotRead error={read.error} onRetry={read.reload} /></Page>;
  const tours = read.value.filter((x) => x.privateOk);
  if (tours.length === 0)
    return <Page className="gp-slim" back={back}><h1 className="gp-mid">{t("g.ask.title")}</h1><p>{t("g.ask.none")}</p><CallUs port={port} /><To view="tours" className="btn w">{t("g.back.seeAll")}</To></Page>;
  return <Write port={port} tours={tours} first={tours.find((x) => x.slug === rest || x.id === rest)?.id ?? null} />;
}
type Fault = "tour" | "day" | "day2" | "people" | "name" | "digits" | "email" | "note";
function Write({ port, tours, first }: { port: PublicPort; tours: Tour[]; first: string | null }) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const v = useStore(letter, (s) => s);
  const [pressed, setPressed] = useState(false);
  const [sent, setSent] = useState<Letter | null>(null);
  const set = (patch: Partial<Letter>) => letter.set(patch);
  const today = f.dayOf(new Date(port.now()).toISOString());
  const tour = tours.find((x) => x.id === v.tour) ?? tours.find((x) => x.id === first) ?? tours[0]!;
  const people = Number(v.people);
  const faults: Fault[] = [];
  if (v.day === "" || v.day < today) faults.push("day");
  if (v.day2 !== "" && v.day2 < today) faults.push("day2");
  if (!Number.isInteger(people) || people < 1 || people > 2000) faults.push("people");
  if (v.name.trim() === "") faults.push("name");
  else if (/\d/.test(v.name)) faults.push("digits");
  if (!isMail(v.email)) faults.push("email");
  if (v.note.length > 500) faults.push("note");
  // A day that is over is said at once, an empty field only when somebody has pressed.
  const bad = (x: Fault) => faults.includes(x) && (pressed || (x === "day" && v.day !== "") || x === "day2");
  const send = () => {
    setPressed(true);
    if (faults.length > 0) return void setTimeout(() => document.querySelector<HTMLElement>("main [aria-invalid]")?.focus(), 0);
    void saving.run(async () => {
      const language = v.language === "" ? locale : v.language;
      await port.make("ask_private", {
        program_id: tour.id, buyer_name: v.name.trim(), email: v.email.trim(), language, people, wish_on: v.day,
        ...(v.day2 === "" ? {} : { wish_on_2: v.day2 }), ...(v.phone.trim() === "" ? {} : { phone: v.phone.trim() }), ...(v.note.trim() === "" ? {} : { note: v.note.trim() }),
      });
      setSent({ ...v, tour: tour.name });
      letter.set({ ...EMPTY, name: v.name, email: v.email, phone: v.phone });
      window.scrollTo?.(0, 0);
    });
  };
  const back = { label: t("g.back.tours"), go: () => goCustomer("tours") };
  if (sent !== null)
    return (
      <Page className="gp-slim" back={back}>
        <h1 className="gp-mid">{t("g.ask.sent")}</h1>
        <p className="gp-lead"><Run>{t("g.ask.answer")}<b>{t("g.ask.nothing")}</b></Run></p>
        <Facts rows={[[t("guest.tour"), sent.tour], [t("g.day"), f.day(sent.day)], sent.day2 === "" ? null : [t("g.ask.day2"), f.day(sent.day2)], [t("g.ask.people"), Number(sent.people)]]} />
        <p>{t("g.ask.wrote", { a: (mailShown(sent.email) ?? "") })}</p>
        <To view="tours" className="btn w">{t("g.back.seeAll")}</To>
      </Page>
    );
  const often = isRefusal(saving.error) && saving.error.status === 429;
  const phone = str(port.company()["phone"]);
  const how = (
    <section>
      <h2>{t("g.ask.how")}</h2>
      <ol className="rule gp-how">{(["g.ask.how1", "g.ask.how2", "g.ask.how3"] as const).map((k) => <li key={k}>{t(k)}</li>)}</ol>
    </section>
  );
  return (
    <Page back={back} side={how} className="gp-ask">
      <h1 className="gp-big">{t("g.ask.title")}</h1>
      {often ? <Say tone="danger" icon="circle-x" title={t("g.ask.often")} act={<CallUs port={port} />}>{t(phone === null ? "g.ask.oftenRead" : "g.ask.oftenSub")}</Say> : null}
      <form className="gp-form" noValidate onSubmit={(e) => { e.preventDefault(); send(); }}>
        <div className="fld" role="group" aria-label={t("g.ask.which")}>
          <span className="lbl">{t("g.ask.which")}</span>
          <div className="gp-seg">{tours.map((x) => <Btn key={x.id} className={classes("pill", x.id === tour.id && "on")} aria-pressed={x.id === tour.id} onClick={() => set({ tour: x.id })}>{x.name}</Btn>)}</div>
        </div>
        <div className="gp-pair">
          <Field label={t("g.ask.day")} error={bad("day") ? t(v.day === "" ? "g.ask.dayMissing" : "g.ask.dayOver") : undefined}>{(p) => <input type="date" min={today} max={addDays(today, 730)} value={v.day} onChange={(e) => set({ day: e.target.value })} {...p} />}</Field>
          <Field label={t("g.ask.day2")} error={bad("day2") ? t("g.ask.dayOver") : undefined}>{(p) => <input type="date" min={today} max={addDays(today, 730)} value={v.day2} onChange={(e) => set({ day2: e.target.value })} {...p} />}</Field>
        </div>
        <div className="gp-pair">
          <TextField label={t("g.ask.many")} type="number" inputMode="numeric" min={1} max={2000} value={v.people} onChange={(e) => set({ people: e.target.value })} error={bad("people") ? t("g.ask.manyMissing") : undefined} />
          <SelectField label={t("common.language")} value={v.language === "" ? locale : v.language} onChange={(e) => set({ language: e.target.value })} options={LANGUAGES.map((l) => ({ value: l, label: NATIVE[l] }))} />
        </div>
        <TextField label={t("g.who.name")} autoComplete="name" value={v.name} onChange={(e) => set({ name: e.target.value })} error={bad("name") ? t("g.who.nameMissing") : bad("digits") ? t("g.who.noDigits") : undefined} />
        <TextField label={t("g.who.mail")} hint={t("g.ask.mailSub")} type="email" inputMode="email" autoComplete="email" value={v.email} onChange={(e) => set({ email: e.target.value })} error={bad("email") ? t("g.who.mailMissing") : undefined} />
        <TextField label={t("g.who.phone")} hint={t("common.optional")} type="tel" autoComplete="tel" value={v.phone} onChange={(e) => set({ phone: e.target.value })} />
        <TextArea label={t("g.ask.note")} hint={t("g.ask.noteSub")} maxLength={500} value={v.note} onChange={(e) => set({ note: e.target.value })} error={bad("note") ? t("g.ask.noteLong") : undefined} />
        {often ? null : <Failed saving={saving} onRetry={send} />}
        <Btn kind="main" size="big" wide type="submit" busy={saving.busy}>{t("g.ask.send")}</Btn>
      </form>
    </Page>
  );
}
