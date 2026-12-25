/** The pieces of the desk: the days, the starts of one day, who that might be, the sum, and what is read out on the phone. */
import { Fragment, useEffect, useState } from "react";

import { Amount, Day, Time } from "../../components/tour.tsx";
import { Btn, Chip, classes, Icon } from "../../components/ui.tsx";
import { num, str, type Row } from "../../data/rows.ts";
import { addDays, weekdayText } from "../../i18n/format.ts";
import { Comma, Run, useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { knownGuests, linksOfToday, roomOf, type Room } from "../../staff/ports/money.ts";
import { nameOfTour } from "../../staff/ports/office.ts";
import { goStaff, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { useLang } from "../office/parts.tsx";
import { contactOf, readingOf, saleTime, write, type Party, type Typed } from "./sell.ts";

export function Keys() {
  const { t, dir } = useI18n();
  const groups = [[dir === "rtl" ? ["→", "←"] : ["←", "→"], "desk.key.day"], [["↑", "↓"], "desk.key.start"], [["+", "−"], "desk.key.people"], [["Tab"], "desk.key.next"], [["Enter"], "desk.key.send"]] as const;
  return <p className="m-keys" aria-label={t("desk.keys")}>{groups.map(([keys, word]) => <Fragment key={word}>{keys.map((k) => <kbd key={k}>{k}</kbd>)}<span>{t(word)}</span></Fragment>)}</p>;
}

export function DayStrip({ from, picked, onPick }: { from: string; picked: string; onPick: (day: string) => void }) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const days = Array.from({ length: 8 }, (_, i) => addDays(from, i));
  return (
    <div className="m-strip" role="group" aria-label={t("days.pick")}>
      {days.map((d) => <button key={d} type="button" className="m-day" aria-pressed={d === picked} aria-label={f.day(d)} onClick={() => onPick(d)}><span>{weekdayText(locale, d)}</span><b>{Number(d.slice(8))}</b></button>)}
    </div>
  );
}

export function TourList({ tours, kept, picked, now, day, onPick }: { tours: readonly Row[]; kept: readonly Row[]; picked: string | null; now: number; day: string; onPick: (id: string) => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const lang = useLang();
  if (tours.length === 0) return <p className="m-none">{t("desk.noTours", { day: f.day(day) })}</p>;
  const free = (tour: Row, { free: n, kept: back }: Room) => (saleTime(tour, now) === "late" ? t(tour["state"] === "done" || now >= Date.parse(String(tour["ends_at"])) ? "desk.isOver" : "desk.onNow") : back > 0 ? t("desk.freeKept", { a: n, b: back }) : n === 0 ? t("days.full") : t("desk.free", { a: n }));
  // Two starts of one tour at one time, in two languages: only then does the language say which is which.
  const twin = (x: Row) => tours.some((o) => o !== x && o["starts_at"] === x["starts_at"] && o["program_id"] === x["program_id"]);
  return (
    <div className="m-starts" role="group" aria-label={t("days.times")}>
      {tours.map((x) => {
        const on = String(x["id"]) === picked;
        return (
          <button key={String(x["id"])} type="button" className={classes("bare m-start", on && "on")} aria-pressed={on} onClick={() => onPick(String(x["id"]))}>
            <Time>{f.time(String(x["starts_at"]))}</Time>
            <b>{f.said(nameOfTour(x), twin(x) && lang(x["language"]))}</b>
            <span>{free(x, roomOf(x, kept))}</span>
            <span className="m-tickmark">{on ? <Icon name="check" size={20} /> : null}</span>
          </button>
        );
      })}
    </div>
  );
}

/** While a name or an address is typed: who is on file already. One press fills in the rest. */
export function KnownGuest({ port, typed }: { port: StaffPort; typed: Typed }) {
  const { t } = useI18n();
  const lang = useLang();
  const [asked, setAsked] = useState({ name: typed.name, contact: typed.contact });
  useEffect(() => {
    const wait = setTimeout(() => setAsked({ name: typed.name, contact: typed.contact }), 250);
    return () => clearTimeout(wait);
  }, [typed.name, typed.contact]);
  const found = useAsync(async () => (port.me().can("customers", "read") ? knownGuests(port, asked.name, asked.contact) : []), [port, asked]);
  if (found.status !== "ready" || (typed.name.trim() === "" && typed.contact.trim() === "")) return null;
  const { email, phone } = contactOf(typed.contact);
  const flat = (x: unknown) => String(x ?? "").replace(/\D/g, "");
  const isIt = (g: Row) => (email !== null && str(g["email"]) === email) || (phone !== null && flat(g["phone"]) === flat(phone));
  const known = found.value.find(isIt);
  const speaks = (g: Row) => (str(g["language"]) === null ? t("desk.wasHere") : t("desk.wasHereReads", { language: lang(g["language"]) }));
  if (known !== undefined) {
    const [name, language] = [str(known["name"]), str(known["language"])];
    const done = typed.name.trim() !== "" && (language === null || typed.language !== null);
    return <div className="m-known"><Icon name="user-check" size={20} /><span className="grow"><Run><b>{name ?? t("found.noName")}</b>{speaks(known)}</Run></span>{done ? null : <Btn onClick={() => write({ ...(typed.name.trim() === "" && name !== null ? { name } : {}), ...(typed.language === null && language !== null ? { language } : {}) })}>{t("desk.useThis")}</Btn>}</div>;
  }
  const others = typed.contact.trim() === "" ? found.value.filter((g) => str(g["email"]) !== null || str(g["phone"]) !== null) : [];
  return others.length === 0 ? null : (
    <ul className="m-guess" aria-label={t("desk.onFile")}>
      {others.map((g) => (
        <li key={String(g["id"])}>
          <button type="button" className="bare" onClick={() => write({ name: str(g["name"]) ?? "", contact: str(g["email"]) ?? str(g["phone"]) ?? "", ...(str(g["language"]) === null ? {} : { language: str(g["language"]) }) })}>
            <Icon name="user" size={18} /><b>{str(g["name"])}</b><bdi className="mut">{str(g["email"]) ?? str(g["phone"])}</bdi>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function YourSum({ tour, party, text }: { tour: Row; party: Party; text: (n: number) => string }) {
  const { t, comma } = useI18n();
  const f = useFormat();
  const lang = useLang();
  const starts = String(tour["starts_at"]);
  return (
    <section className="m-sum" aria-live="polite">
      <h2>{nameOfTour(tour)}{comma}<Time>{f.time(starts)}</Time></h2>
      <p><b><Day>{f.day(starts)}</Day>{comma}{lang(tour["language"])}</b></p>
      <dl className="sum">
        {party.prices.map(({ price, qty }) => <Fragment key={String(price["id"])}><dt>{t("found.line", { n: qty, what: str(price["label"]) ?? "" })}</dt><dd><Amount>{text(qty * (num(price["price"]) ?? 0))}</Amount></dd></Fragment>)}
        <dt className="all">{t("party.total")}</dt>
        <dd className="all"><Amount>{text(party.total)}</Amount></dd>
      </dl>
    </section>
  );
}

export function ReadThis({ tour, program, now }: { tour: Row; program: Row; now: number }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const share = (n: number) => (n >= 100 ? t("desk.share.all") : n === 50 ? t("desk.share.half") : n <= 0 ? t("desk.share.none") : t("desk.share.part", { n }));
  return (
    <section>
      <h2 className="m-h">{t("desk.read")}</h2>
      <p className="m-read">
        {readingOf(tour, program, now).map(({ key, keep, at }) => (
          <Fragment key={key}>
            {key === "free" ? rich("desk.read.free", { when: <b><Day>{f.when(at!)}</Day></b> }) : key === "from" ? rich("desk.read.from", { when: <Day>{f.when(at!)}</Day>, share: <>{share(keep)}</> }) : key === "needs" ? t("desk.read.needs", { n: keep }) : key === "now" ? t(keep >= 100 ? "desk.read.nothing" : "desk.read.now", { share: share(keep) }) : t("desk.read.then", { share: share(keep) })}{" "}
          </Fragment>
        ))}
      </p>
    </section>
  );
}

/** What became of the links sent today; one that ran out is one press from being sent again. */
export function LinksSent({ port, onAgain }: { port: StaffPort; onAgain: (booking: Row) => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const version = useStaff((s) => s.version);
  const read = useAsync(() => linksOfToday(port), [port, version]);
  if (read.status !== "ready" || read.value.length === 0) return null;
  return (
    <section>
      <h2 className="m-h">{t("desk.links")}</h2>
      <ul className="m-links">
        {read.value.map((b) => {
          const state = String(b["state"]);
          const gone = state === "lapsed" || (state === "offered" && Date.parse(String(b["offer_until"])) <= port.now());
          const name = str(b["buyer_name"]) ?? t("found.noName");
          return (
            <li key={String(b["id"])}>
              <button type="button" className="bare grow" onClick={() => goStaff("booking", String(b["id"]))}><b>{name}</b><br /><span className="mut sm"><bdi>{str(b["tour"])}</bdi><Comma /><Day>{f.when(String(b["starts_at"]))}</Day></span></button>
              {gone ? <Btn aria-label={t("desk.againFor", { name })} onClick={() => onAgain(b)}>{t("desk.again")}</Btn> : state === "offered" ? <Chip tone="info" icon="hourglass">{t("desk.until", { when: f.dayOf(String(b["offer_until"])) === f.dayOf(new Date(port.now()).toISOString()) ? f.time(String(b["offer_until"])) : f.when(String(b["offer_until"])) })}</Chip> : state === "booked" ? <Chip tone="pos" icon="circle-check">{t("found.paidWord")}</Chip> : <Chip icon="circle-x">{t(`bookings.${state}` as "bookings.lapsed")}</Chip>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
