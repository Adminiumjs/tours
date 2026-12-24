/** The bookings on the left: found by a word, or the next ones; or everybody of one tour that was called off. */
import { useEffect, useState } from "react";

import { hrefOf } from "../../app/address.ts";
import { Failed, useSaving } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { StateChip } from "../../components/tour.tsx";
import { Btn, Chip, classes, Go, Icon } from "../../components/ui.tsx";
import { num, str, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { mayOpen } from "../../staff/nav.ts";
import type { StaffPort } from "../../staff/port.ts";
import { findBookings, linkAgain, nameOfTour, partiesOfOff } from "../../staff/ports/office.ts";
import { changed, goStaff, staff, tell, useStaff } from "../../staff/state.ts";
import { useAsync, type Async } from "../../state/useAsync.ts";
import { Time } from "./parts.tsx";

/** What the list was about stays while one booking after another is opened from it; it is gone with the page. */
const last: { word: string; off: string | null } = { word: "", off: null };
export interface Found { rows: Row[]; tour: Row | null }
export interface Listing { word: string; type: (word: string) => void; off: string | null; found: Async<Found> & { reload: () => void } }

export function useListing(port: StaffPort, rest: string | null | undefined): Listing {
  const version = useStaff((s) => s.version);
  // `off-…` opens the list of one tour called off, no rest the search; one booking keeps the list it was opened from.
  if (rest !== undefined) last.off = rest?.startsWith("off-") === true ? rest.slice(4) : null;
  const off = last.off;
  const [word, setWord] = useState(last.word);
  const [asked, setAsked] = useState(last.word);
  useEffect(() => {
    last.word = word;
    const wait = setTimeout(() => setAsked(word), 250);
    return () => clearTimeout(wait);
  }, [word]);
  const found = useAsync(async (): Promise<Found> => (off === null ? { rows: await findBookings(port, asked), tour: null } : { rows: await partiesOfOff(port, off), tour: await port.row("departures", off) }), [port, off, asked, version]);
  return { word, type: setWord, off, found };
}

/** What a party of a tour called off chose. */
export function ChosenChip({ booking }: { booking: Row }) {
  const { t } = useI18n();
  return booking["state"] === "to_choose" ? <Chip tone="warn" icon="circle-help">{t("found.noAnswer")}</Chip> : <StateChip of="bookings" state={String(booking["state"])} />;
}

export function BookingList({ port, list, on }: { port: StaffPort; list: Listing; on: string | null }) {
  const { t } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const { found, off, word } = list;
  const rows = found.status === "ready" ? found.value.rows : [];
  const tour = found.status === "ready" ? found.value.tour : null;
  const waiting = off === null ? [] : rows.filter((b) => b["state"] === "to_choose");
  const reachable = waiting.filter((b) => str(b["email"]) !== null);
  const days = [...new Set(rows.map((b) => (str(b["starts_at"]) === null ? "" : f.dayOf(String(b["starts_at"])))))];
  const until = waiting.map((b) => str(b["choose_until"])).find((x) => x !== null);
  const item = (b: Row) => {
    const id = String(b["id"]);
    return (
      <li key={id}>
        <Go className={classes("o-found", on === id && "on")} href={hrefOf("booking", id)} aria-current={on === id ? "true" : undefined} onGo={() => goStaff("booking", id)}>
          <b className="t">{str(b["starts_at"]) === null ? "" : <Time>{f.time(String(b["starts_at"]))}</Time>}</b>
          <span><b><bdi>{str(b["buyer_name"]) ?? t("found.noName")}</bdi></b><br /><span className="mut"><bdi>{str(b["tour"])}</bdi>, {t("found.people", { n: num(b["seats"]) ?? 0 })}</span></span>
          {off === null ? <StateChip of="bookings" state={String(b["state"])} /> : <ChosenChip booking={b} />}
        </Go>
      </li>
    );
  };
  return (
    <section className="o-search" aria-label={t("nav.bookings")}>
      {off === null ? (
        <div className="o-word"><Icon name="search" size={20} /><input type="search" aria-label={t("found.search")} placeholder={t("found.search")} value={word} onChange={(e) => list.type(e.target.value)} /></div>
      ) : (
        <>
          <div><Btn className="pill" icon="search" onClick={() => goStaff("bookings")}>{t("found.all")}</Btn></div>
          {tour === null ? null : <div><h2>{t("found.off", { tour: nameOfTour(tour), when: `${f.day(String(tour["starts_at"]))}, ${f.time(String(tour["starts_at"]))}` })}</h2><p>{rows.length === 0 ? t("found.offNobody") : waiting.length === 0 ? t("found.offAll") : <>{t("found.offSome", { a: rows.length - waiting.length, b: rows.length })} {until === undefined ? null : t("found.offUntil", { when: f.when(until!) })}</>}</p></div>}
        </>
      )}
      <div aria-live="polite" className="vh">{found.status === "ready" && word !== "" ? t("found.count", { n: rows.length }) : ""}</div>
      {found.status === "error" ? <NotRead error={found.error} onRetry={found.reload} /> : found.status === "loading" ? <Loading /> : rows.length === 0 && off === null ? (
        word.trim() === "" ? (
          <div className="o-none"><h2>{t("found.noneYet")}</h2><p>{t("found.noneYetSub")}</p></div>
        ) : (
          <div className="col o-nobody"><h2>{t("found.nobody", { word: word.trim() })}</h2><p>{t("found.nobodySub")}</p>{mayOpen(port.me(), "desk") ? <div><Btn icon="plus" onClick={() => { goStaff("desk"); staff.set({ word: word.trim() }); }}>{t("nav.desk")}</Btn></div> : null}</div>
        )
      ) : days.map((day) => <section key={day}><h2 className="o-when">{day === "" ? t("found.noDay") : f.day(day)}</h2><ul className="rule">{rows.filter((b) => (str(b["starts_at"]) === null ? "" : f.dayOf(String(b["starts_at"]))) === day).map(item)}</ul></section>)}
      {reachable.length === 0 || !port.me().can("bookings", "update") ? null : <div><Failed saving={saving} /><Btn icon="mail" busy={saving.busy} onClick={() => void saving.run(async () => { for (const b of reachable) await linkAgain(port, String(b["id"])); tell(t("found.reminded", { n: reachable.length })); changed(); })}>{t("found.remind", { n: reachable.length })}</Btn></div>}
    </section>
  );
}
