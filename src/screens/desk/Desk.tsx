/**
 * Selling at the desk. The day and the start on top, everything under it in the order it is asked on the phone, the sum and
 * the one button beside it. Made for the keyboard: a queue is waiting.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";

import "../money/shared.css";
import "./desk.css";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { useEvery, useKept, useSaving } from "../../components/saving.tsx";
import { Loading, NotRead, Refused } from "../../components/States.tsx";
import { Amount, PartyCount } from "../../components/tour.tsx";
import { Btn, Icon, IconBtn, Say, SelectField, TextArea, TextField, Tick } from "../../components/ui.tsx";
import { groupBy, idOf, num, str, yes, type Row } from "../../data/rows.ts";
import { mailShown, phoneShown } from "../../data/hints.ts";
import { addDays, monthText } from "../../i18n/format.ts";
import { useI18n } from "../../i18n/index.tsx";
import { LANGUAGES } from "../../i18n/languages.ts";
import { useFormat } from "../../i18n/useFormat.tsx";
import { Page } from "../../staff/Frame.tsx";
import { beforeSignOut } from "../../staff/leaving.ts";
import { refusalOf } from "../../staff/port.ts";
import { linkUntil, lowerKept, pricesOf, readDesk, receiptUsed, readResellers, roomOf, sellAtTill, sellForReseller, sendPayLink } from "../../staff/ports/money.ts";
import { today } from "../../staff/ports/office.ts";
import { changed, goStaff, useStaff } from "../../staff/state.ts";
import { useStore } from "../../state/store.ts";
import { useAsync } from "../../state/useAsync.ts";
import { useMedia } from "../../state/useMedia.ts";
import { useCoins } from "../../i18n/coins.ts";
import { paysOnline } from "../../staff/ports/online.ts";
import { useOnline } from "../money/useOnline.ts";
import { Pills, useLang } from "../office/parts.tsx";
import { DayStrip, Keys, KnownGuest, LinksSent, ReadThis, TourList, YourSum } from "./deskParts.tsx";
import { again, contactOf, desk, deskParty, EMPTY, isTyped, keptAfter, next, partyOf, problemsOf, saleTime, write, type Asked, type Done, type Problem } from "./sell.ts";

beforeSignOut(async () => ({ waiting: 0, clear: async () => desk.set({ typed: EMPTY, done: null }) }));

export default function Desk({ port, rest }: ScreenProps) {
  const { t, locale, dir } = useI18n();
  const f = useFormat();
  const lang = useLang();
  const coins = useCoins(port);
  const wide = useMedia("(min-width: 900px)");
  const { typed, sale, done } = useStore(desk, (s) => s);
  const { company, texts, version, word } = useStaff((s) => s);
  const saving = useSaving();
  const online = useOnline();
  const first = today(port);
  const [from, setFrom] = useState(typed.day !== null && typed.day > addDays(first, 7) ? typed.day : first);
  const [pressed, setPressed] = useState(false);
  const [used, setUsed] = useState<{ receipt: string; day: string; name: string } | null>(null);
  const form = useRef<HTMLFormElement>(null);

  const read = useKept(useAsync(async () => {
    // Opened from a tour: its day comes first, however far away it is.
    const asked = rest === null ? null : await port.row("departures", rest);
    const days = asked === null ? from : ((d: string) => (d < addDays(from, 8) && d >= from ? from : d))(f.dayOf(String(asked["starts_at"])));
    const list = await readDesk(port, days);
    const programs = [...new Set(list.tours.map((x) => String(x["program_id"])))];
    const [prices, rows, resellers] = await Promise.all([pricesOf(port, programs), programs.length === 0 ? [] : port.rows("programs", { where: [{ column: "id", op: "in", value: programs }] }), readResellers(port)]);
    return { ...list, from: days, asked: list.tours.some((x) => x["id"] === asked?.["id"]) ? asked : null, prices: groupBy(prices, "program_id"), programs: rows, resellers: resellers.filter((r) => yes(r["active"]) && str(r["code"]) !== null) };
  }, [port, from, rest, version]));
  useEvery(30_000, read.reload);
  const data = read.status === "ready" ? read.value : null;

  // The tour somebody came from, or the name they looked for, is filled in once.
  const came = useRef<string | null>(null);
  useEffect(() => {
    if (data?.asked == null || came.current === rest) return;
    came.current = rest;
    write({ day: f.dayOf(String(data.asked["starts_at"])), tour: String(data.asked["id"]) });
  }, [data, rest, f]);
  useEffect(() => {
    if (word !== "" && !isTyped(desk.get().typed)) write(contactOf(word).wrong ? { name: word } : { contact: word });
  }, [word]);

  const now = port.now();
  // Nobody has picked a day yet: the first one with a tour to sell.
  const soonest = data?.tours.find((x) => saleTime(x, now) !== "late");
  const day = typed.day ?? (soonest === undefined ? (data?.from ?? from) : f.dayOf(String(soonest["starts_at"])));
  const tours = useMemo(() => (data?.tours ?? []).filter((x) => f.dayOf(String(x["starts_at"])) === day), [data, day, f]);
  const tour = tours.find((x) => x["id"] === typed.tour) ?? null;
  const program = tour === null ? null : (data?.programs.find((p) => p["id"] === tour["program_id"]) ?? null);
  const prices = tour === null ? [] : (data?.prices.get(String(tour["program_id"])) ?? []);
  const party = partyOf(prices, typed.counts);
  const room = tour === null ? { free: 0, kept: 0 } : roomOf(tour, data?.kept ?? []);
  const time = tour === null ? "open" : saleTime(tour, now);
  const reach = useAsync(() => paysOnline(port), [port]);
  const noLink = reach.status === "ready" && reach.value === false;
  const how = typed.how === "link" && (time !== "open" || noLink) ? "till" : typed.how;
  const collecting = (data?.resellers ?? []).filter((r) => r["collects"] === "them");
  const sending = (data?.resellers ?? []).filter((r) => r["collects"] !== "them");
  const seller = collecting.find((r) => r["id"] === typed.reseller) ?? (collecting.length === 1 ? collecting[0] : undefined);
  const site = how === "reseller" && seller?.["kind"] === "site";
  const asked: Asked = { typed: { ...typed, how, reseller: seller === undefined ? "" : String(seller["id"]) }, tour, party, room, time, texts };
  const problems = problemsOf(asked);
  const [language, setLanguage] = [typed.language ?? str(tour?.["language"]) ?? "en-US", (x: string) => write({ language: x })];
  const link = tour === null ? null : linkUntil(port, tour, num(company["desk_offer_hours"]) ?? 2);
  const over = party.seats > room.free;
  const lowerTo = keptAfter(room, party.seats, site && typed.lower);
  const locked = sale.paid;

  const pickTour = (id: string) => write({ tour: id, ...(tour !== null && data?.tours.find((x) => x["id"] === id)?.["program_id"] !== tour["program_id"] ? { counts: {} } : {}) });
  const pickDay = useCallback((d: string) => {
    if (d < first) return;
    if (d < from || d > addDays(from, 7)) setFrom(d < from ? (addDays(d, -7) < first ? first : addDays(d, -7)) : d);
    write({ day: d, tour: null });
  }, [first, from]);
  // One start that day needs no press; of several the first that has room.
  useEffect(() => {
    // The tour somebody came from was filled in a moment ago, in this same pass: it is not written over.
    if (desk.get().typed.tour !== typed.tour) return;
    if (tour === null && tours.length > 0 && data !== null && done === null) {
      const room = tours.filter((x) => roomOf(x, data.kept).free > 0);
      // None left to book by link: the one about to start, for whoever stands at the till.
      const next = room.find((x) => saleTime(x, port.now()) === "open") ?? room.find((x) => saleTime(x, port.now()) === "closed");
      if (next !== undefined) desk.set((s) => ({ typed: { ...s.typed, day, tour: String(next["id"]) } }));
    }
  }, [tour, tours, data, done, day, port, typed.tour]);

  /** The number of a receipt is looked up as soon as it is typed, and again when it is sent. */
  const look = async (receipt: string) => {
    const found = receipt === "" ? null : await receiptUsed(port, receipt).catch(() => null);
    const hit = found === null ? null : { receipt, day: f.day(String(found.payment["paid_at"] ?? found.payment["created_at"])), name: found.name ?? t("found.noName") };
    setUsed(hit);
    return hit;
  };
  const send = () => {
    setPressed(true);
    if (problems.length > 0 || tour === null || data === null) {
      setTimeout(() => form.current?.querySelector<HTMLElement>(["people", "adult", "room"].includes(problems[0]!) ? ".m-counts button:not(:disabled)" : '[aria-invalid="true"]')?.focus(), 0);
      return;
    }
    void saving.run(async () => {
      const receipt = typed.receipt.trim();
      if (how === "till" && !sale.paid && party.total > 0 && (await look(receipt)) !== null) return;
      const what = deskParty(asked, data.resellers, language);
      const kept = data.kept.find((k) => idOf(k["departure_id"]) === tour["id"]);
      let booking;
      try {
        booking = how === "link" ? await sendPayLink(port, what, link!.until, sale) : how === "till" ? await sellAtTill(port, what, receipt, sale) : await sellForReseller(port, what, sale);
      } catch (error) {
        changed();
        throw error;
      }
      // The second step: the booking stands whether or not it goes through, and the page says so.
      const keptFailed = kept !== undefined && lowerTo < room.kept ? await lowerKept(port, kept, lowerTo).then(() => false, () => true) : false;
      const id = String(booking["id"]);
      const result: Done = how === "link" ? { what: "sent", to: mailShown(what.email) ?? phoneShown(what.phone) ?? "", until: String(booking["offer_until"] ?? link!.until), booking: id } : { what: time === "late" ? "late" : "booked", name: what.name, seats: party.seats, booking: id, keptFailed };
      next(result);
      setPressed(false);
      changed();
      document.getElementById("main")?.scrollTo?.(0, 0);
      window.scrollTo?.(0, 0);
      form.current?.querySelector<HTMLElement>('.m-day[aria-pressed="true"]')?.focus();
    });
  };

  // The keys of the page, wherever no field has them.
  const keys = useRef<(e: KeyboardEvent) => void>(() => undefined);
  keys.current = (e) => {
    const el = e.target as HTMLElement;
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || el.closest("input:not([type=checkbox]), textarea, select, [role=dialog]") !== null) return;
    const across = { ArrowLeft: dir === "rtl" ? 1 : -1, ArrowRight: dir === "rtl" ? -1 : 1 }[e.key];
    const down = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    const many = { "+": 1, "=": 1, "-": -1, "−": -1 }[e.key];
    if (across !== undefined) pickDay(addDays(day, across));
    else if (down !== undefined && tours.length > 0) {
      const i = tours.findIndex((x) => x["id"] === typed.tour);
      pickTour(String(tours[Math.min(tours.length - 1, Math.max(0, i < 0 ? (down > 0 ? 0 : tours.length - 1) : i + down))]!["id"]));
    } else if (many !== undefined && prices[0] !== undefined) {
      const id = el.closest<HTMLElement>("[data-price]")?.dataset["price"] ?? String(prices[0]["id"]);
      write({ counts: { ...typed.counts, [id]: Math.max(0, (typed.counts[id] ?? 0) + many) } });
    } else if (e.key === "Enter" && el.closest("button, a") === null) send();
    else return;
    e.preventDefault();
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  const bad = (p: Problem) => pressed && problems.includes(p);
  const label = how === "link" ? t(done?.what === "ranOut" ? "desk.sendAgain" : "desk.sendLink") : time === "late" ? t("desk.writeIn") : party.seats === 0 ? t("desk.book") : t("desk.bookPlaces", { n: party.seats });
  const go = <Btn type="submit" form="desk" kind="main" size="big" wide busy={saving.busy} disabled={tour === null || (used !== null && used.receipt === typed.receipt.trim() && how === "till")}>{label}</Btn>;
  const failed = refusalOf(saving.error);
  const words = failed === null ? undefined : failed.code.startsWith("CAPACITY") ? t("desk.full") : failed.column === "wrong_tour" ? t("desk.gone") : undefined;

  if (read.status === "error") return <Page title={t("nav.desk")}><NotRead error={read.error} onRetry={read.reload} /></Page>;
  if (data === null) return <Page title={t("nav.desk")}><Loading /></Page>;
  const who = (
    <section className="col">
      <div className="m-two">
        <TextField label={t("desk.name")} hint={time === "late" || how === "till" ? t("desk.mayBeEmpty") : undefined} value={typed.name} maxLength={120} autoComplete="off" onChange={(e) => write({ name: e.target.value })} />
        {how === "reseller" ? <TextField label={t("desk.theirNumber")} mono value={typed.ref} maxLength={60} autoComplete="off" onChange={(e) => write({ ref: e.target.value })} />
          : time === "late" ? null
          : <TextField label={t(texts || how === "till" ? "desk.contact" : "desk.mail")} hint={how === "till" ? t("desk.mayBeEmpty") : undefined} error={bad("contactWrong") ? t("desk.contactWrong") : bad("contact") ? t(texts ? "desk.contactNeeded" : "desk.mailNeeded") : undefined} dir="ltr" inputMode="email" value={typed.contact} maxLength={254} autoComplete="off" onChange={(e) => write({ contact: e.target.value })} />}
      </div>
      {how === "reseller" || time === "late" ? null : <KnownGuest port={port} typed={typed} />}
      <div className="m-more">
        {how === "reseller" || time === "late" ? null : <SelectField label={t("desk.mailsIn")} value={language} options={LANGUAGES.map((l) => ({ value: l, label: lang(l) }))} onChange={(e) => setLanguage(e.target.value)} />}
        {typed.note === null ? <Btn kind="quiet" icon="plus" onClick={() => write({ note: "" })}>{t("desk.addNote")}</Btn> : null}
      </div>
      {typed.note === null ? null : <TextArea label={t("found.note")} hint={t("found.noteHint")} rows={2} maxLength={500} value={typed.note} onChange={(e) => write({ note: e.target.value })} />}
    </section>
  );
  const pays = (
    <section className="col">
      <h2 className="m-h">{t("desk.howPaid")}</h2>
      <Pills hidden label={t("desk.howPaid")} value={how} onPick={(x) => write({ how: x })} list={[...(time === "open" && !noLink ? [{ value: "link" as const, label: t("desk.payLink") }] : []), { value: "till" as const, label: t("desk.atTill") }, ...(collecting.length > 0 ? [{ value: "reseller" as const, label: t(collecting.every((r) => r["kind"] === "site") ? "desk.siteHas" : "desk.resellerHas") }] : [])]} />
      {how !== "till" || party.total === 0 ? null : <div className="m-receipt"><TextField label={t("desk.receipt")} mono value={typed.receipt} maxLength={40} autoComplete="off" error={used !== null && used.receipt === typed.receipt.trim() ? t("desk.receiptUsed", { n: used.receipt, d: used.day, name: used.name }) : bad("receipt") ? t("desk.receiptNeeded") : undefined} onChange={(e) => { setUsed(null); write({ receipt: e.target.value }); }} onBlur={(e) => void look(e.target.value.trim())} /></div>}
      {how === "till" && prices.length > 0 && party.seats > 0 && party.total === 0 ? <p className="mut">{t("desk.costsNothing")}</p> : null}
      {how !== "reseller" ? null : <div className="m-receipt"><SelectField label={t("desk.who")} value={seller === undefined ? "" : String(seller["id"])} error={bad("reseller") ? t("desk.whoNeeded") : undefined} options={[...(seller === undefined ? [{ value: "", label: "" }] : []), ...collecting.map((r) => ({ value: String(r["id"]), label: str(r["name"]) ?? "" }))]} onChange={(e) => write({ reseller: e.target.value })} /></div>}
      {how === "reseller" || sending.length === 0 ? null : <div className="m-receipt"><SelectField label={t("desk.sentBy")} value={typed.sentBy} options={[{ value: "", label: t("desk.nobody") }, ...sending.map((r) => ({ value: String(r["id"]), label: str(r["name"]) ?? "" }))]} onChange={(e) => write({ sentBy: e.target.value })} /></div>}
      {how === "reseller" ? null : <p className="mut">{noLink && time === "open" ? <>{t("desk.noOnline")} </> : null}{t("desk.noTransfer")}</p>}
    </section>
  );
  const refill = (booking: Row) => void saving.run(async () => {
    const lines = await port.rows("booking_lines", { where: [{ column: "booking_id", op: "eq", value: booking["id"] }] });
    const on = str(booking["starts_at"]);
    const to = on === null ? day : f.dayOf(on);
    setPressed(false);
    if (to < from || to > addDays(from, 7)) setFrom(to);
    again(booking, lines, to);
    window.scrollTo?.(0, 0);
  });
  const notices = (
    <>
      {online ? null : <Say tone="warn" icon="wifi-off" title={t("desk.offline")}>{t("desk.offlineSub")}</Say>}
      {done?.what === "ranOut" ? <Say tone="warn" icon="clock" title={t("desk.ranOut", { name: done.name === "" ? t("found.noName") : done.name })}>{tour === null || party.seats === 0 || party.seats > room.free + room.kept ? t("desk.ranOutFull") : t("desk.ranOutFree", { n: party.seats })}</Say> : null}
      {done?.what === "sent" ? <Say tone="pos" icon="circle-check" title={t("desk.sent", { to: done.to })} act={<Btn onClick={() => goStaff("booking", done.booking)}>{t("desk.seeBooking")}</Btn>}>{t("desk.heldUntil", { when: f.dayOf(done.until) === first ? f.time(done.until) : f.when(done.until) })}</Say> : null}
      {done !== null && (done.what === "booked" || done.what === "late") ? <Say tone="pos" icon="circle-check" title={done.name === "" ? t("desk.booked", { n: done.seats }) : t("desk.bookedFor", { n: done.seats, name: done.name })} act={<Btn onClick={() => goStaff("booking", done.booking)}>{t("desk.seeBooking")}</Btn>}>{done.what === "late" ? t("desk.noMail") : undefined}</Say> : null}
      {done !== null && (done.what === "booked" || done.what === "late") && done.keptFailed ? <Say tone="warn" icon="triangle-alert" title={t("desk.keptFailed")}>{t("desk.keptFailedSub")}</Say> : null}
      {time === "late" ? <Say tone="warn" icon="history" title={t(now >= Date.parse(String(tour!["ends_at"])) ? "desk.over" : "desk.begun")}>{t("desk.overSub")}</Say> : time === "closed" ? <Say tone="info" icon="info" title={t("desk.closed")}>{t("desk.closedSub")}</Say> : null}
      {tour !== null && room.kept > 0 && over && party.seats <= room.free + room.kept ? <Say tone="info" icon="info" title={t("desk.keptRoom", { a: room.free, b: room.kept })}>{t("desk.keptRoomSub", { a: room.kept, b: lowerTo })}</Say> : null}
      {saving.failed ? <Refused error={saving.error}>{words}</Refused> : null}
      {locked ? <Say tone="warn" icon="triangle-alert" title={t("desk.half")}>{t("desk.halfSub")}</Say> : null}
    </>
  );
  return (
    <Page title={t("nav.desk")} actions={wide ? <Keys /> : undefined} className="m-desk o-form" act={wide || tour === null ? undefined : <div className="m-foot">{party.total > 0 ? <p className="row"><b className="grow">{t("party.total")}</b><Amount>{coins.text(party.total)}</Amount></p> : null}{go}</div>}>
      {notices}
      <form id="desk" ref={form} className="m-sell" onSubmit={(e: FormEvent) => { e.preventDefault(); send(); }} noValidate>
        <div className="col m-left">
          <section>
            <div className="row m-jump">
              <b className="grow">{monthText(locale, day)}</b>
              <IconBtn icon="chevron-left" className="pill" label={t("desk.earlier")} disabled={data.from <= first} onClick={() => pickDay(addDays(data.from, -8) < first ? first : addDays(data.from, -8))} />
              <IconBtn icon="chevron-right" className="pill" label={t("desk.later")} onClick={() => pickDay(addDays(data.from, 8))} />
              <label className="m-date"><span className="vh">{t("desk.otherDay")}</span><input type="date" value={day} min={first} onChange={(e) => { if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) pickDay(e.target.value); }} /></label>
            </div>
            <DayStrip from={data.from} picked={day} onPick={pickDay} />
            <TourList tours={tours} kept={data.kept} picked={tour === null ? null : String(tour["id"])} now={now} onPick={pickTour} day={day} />
          </section>
          {tour === null ? null : (
            <>
              <section>
                <h2 className="m-h">{t("desk.whoComes")}</h2>
                <div className="rule m-counts">
                  {prices.map((p) => <div key={String(p["id"])} data-price={String(p["id"])}><PartyCount label={str(p["label"]) ?? ""} price={num(p["price"]) ?? 0} value={typed.counts[String(p["id"])] ?? 0} max={200} onChange={(n) => write({ counts: { ...typed.counts, [String(p["id"])]: n } })} /></div>)}
                </div>
                {prices.length === 0 ? <p className="bad" role="alert">{t("desk.noPrice")}</p> : party.seats > room.free + room.kept ? <p className="bad" role="alert">{room.free + room.kept <= 0 ? t("found.roomNone") : t("found.roomFor", { n: room.free + room.kept })}</p> : bad("people") ? <p className="bad" role="alert">{t("desk.peopleNeeded")}</p> : party.seats > 0 && party.adults === 0 ? <p className="bad" role="alert">{t("found.needsAdult")}</p> : null}
              </section>
              {who}
              {!site || room.kept === 0 || party.seats === 0 ? null : <section><h2 className="m-h">{t("desk.keptPlaces")}</h2><div className="rule m-tick"><Tick on={typed.lower || over} disabled={over} onChange={(on) => write({ lower: on })} label={<b>{t("desk.lower", { a: room.kept, b: keptAfter(room, party.seats, true) })}</b>} sub={t("desk.lowerSub")} /></div></section>}
              {pays}
            </>
          )}
        </div>
        <div className="col m-right">
          {tour === null ? <p className="mut">{t("desk.chooseFirst")}</p> : (
            <>
              <YourSum tour={tour} party={party} text={coins.text} />
              {time === "late" || program === null || how === "reseller" ? null : <ReadThis tour={tour} program={program} now={now} />}
              {how !== "link" || link === null ? null : <p className="row m-clock"><Icon name="clock" size={22} /><b>{link.closes ? t("desk.openTillClose", { when: f.dayOf(link.until) === first ? f.time(link.until) : f.when(link.until) }) : t("desk.openFor", { n: num(company["desk_offer_hours"]) ?? 2, when: f.dayOf(link.until) === first ? f.time(link.until) : f.when(link.until) })}</b></p>}
              {wide ? go : null}
            </>
          )}
          <LinksSent port={port} onAgain={refill} />
        </div>
      </form>
    </Page>
  );
}
