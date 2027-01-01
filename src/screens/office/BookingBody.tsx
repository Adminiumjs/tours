/** One party: when they come, what they paid, what can be done for them, who they are, and what happened. */
import { useState, type ReactNode } from "react";

import { hrefOf } from "../../app/address.ts";
import { Failed, useEvery, useKept, useSaving } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { StateChip, MailLink, PhoneLink } from "../../components/tour.tsx";
import { Btn, Go, Say } from "../../components/ui.tsx";
import { addressOf } from "../../data/address.ts";
import { num, str, yes, type Row } from "../../data/rows.ts";
import { Comma, Run, useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { mayOpen } from "../../staff/nav.ts";
import type { StaffPort } from "../../staff/port.ts";
import { cancelStep, linkAgain, mayMove, readBooking, type BookingPage } from "../../staff/ports/office.ts";
import { changed, goStaff, tell, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { Papers } from "../money/Papers.tsx";
import { BookingSheet, type SheetName } from "./bookingSheets.tsx";
import { ChosenChip } from "./bookingList.tsx";
import { Day, Dot, Facts, Sect, Time, useLang } from "./parts.tsx";

const PAYING = ["held", "offered", "awaiting_transfer", "booked"];
const CALLED_OFF = ["to_choose", "voucher_wanted", "voucher", "money_back"];

function useStory({ booking, payments, refunds, changes }: BookingPage): { what: ReactNode; at: string; who: string | null }[] {
  const { t } = useI18n();
  const f = useFormat();
  const at = (row: Row, column: string) => str(row[column]);
  const by = t(`bookedBy.${String(booking["way"])}` as "bookedBy.desk");
  const online = payments.length === 1 && Math.abs(Date.parse(String(payments[0]!["paid_at"])) - Date.parse(String(booking["created_at"]))) < 3_600_000;
  const kept = num(booking["keep_percent"]) ?? 0;
  const list: ({ what: ReactNode; at: string | null; who: string | null })[] = [
    { what: online ? t("found.bookedPaid") : t("bookings.booked"), at: at(booking, "created_at"), who: by },
    ...(online ? [] : payments.filter((p) => !yes(p["voided"])).map((p) => ({ what: t("found.paidOf", { m: f.money(num(p["amount"]) ?? 0) }), at: at(p, "paid_at") ?? at(p, "created_at"), who: t(`found.by.${String(p["method"])}` as "found.by.till") }))),
    ...refunds.map((r) => ({ what: t(r["refund_state"] === "not-sent" ? "found.refused" : r["refund_state"] === "done" || r["method"] === "bank" ? "found.sentBack" : "found.goesBack", { m: f.money(num(r["amount"]) ?? 0) }), at: at(r, "created_at"), who: str(r["reason"]) })),
    ...changes.map((c) => ({ what: c.seats !== undefined ? t("found.partyWas", { from: c.seats[0], n: c.seats[1] }) : c.day?.[0] == null || c.day[1] === null ? t("found.dayWas") : t("found.dayFrom", { from: f.when(c.day[0]), to: f.when(c.day[1]) }), at: c.at, who: c.who })),
    { what: t("found.wasOff"), at: at(booking, "called_off_at"), who: str(booking["off_text"]) },
    { what: t(booking["cancelled_by"] === "guest" ? "found.byGuest" : "found.byUs"), at: at(booking, "cancelled_at"), who: [kept === 0 ? t("found.keptNone") : t("found.keptShare", { n: kept }), at(booking, booking["cancelled_by"] === "guest" ? "leave_reason" : "cancelled_text")].filter((x) => x !== null).join(" · ") },
    { what: t("found.voucherOut"), at: at(booking, "voucher_at"), who: null },
  ];
  return list.flatMap((e) => (e.at === null ? [] : [{ ...e, at: e.at }])).sort((a, b) => b.at.localeCompare(a.at));
}

function Notices({ port, page, office, onOpen }: { port: StaffPort; page: BookingPage; office: boolean; onOpen: (s: SheetName) => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const { booking: b, refunds, messages } = page;
  const state = String(b["state"]);
  const m = (column: string) => f.money(num(b[column]) ?? 0);
  const [due, back] = [num(b["due"]) ?? 0, num(b["give_back"]) ?? 0];
  const short = num(b["pay_step"]) === 2;
  const failed = refunds.find((r) => r["refund_state"] === "not-sent");
  const onWay = refunds.some((r) => r["refund_state"] === "asked" || r["refund_state"] === "pending");
  const mail = [...messages].sort((x, y) => String(y["created_at"]).localeCompare(String(x["created_at"])))[0];
  const toMoney = mayOpen(port.me(), "payments") ? <Btn onClick={() => goStaff("payments", String(b["id"]))}>{t("nav.payments")}</Btn> : undefined;
  const may = port.me().can("bookings", "create");
  const until = (column: string) => (str(b[column]) === null ? "" : f.when(String(b[column])));
  return (
    <>
      <Failed saving={saving} />
      {state === "resold" ? <Say tone="info" icon="handshake" title={t("found.theyHave", { who: str(page.reseller?.["name"]) ?? t("bookedBy.reseller") })}>{t("found.theyHaveSub")}</Say> : null}
      {short ? <Say tone="warn" icon="wallet" title={<Run>{t("found.came", { m: m("money_in") })}{due > 0 ? t("found.missing", { m: m("due") }) : t("found.notCounted")}</Run>} act={may ? <span className="row wrap">{due > 0 ? <Btn kind="main" icon="landmark" onClick={() => onOpen("rest")}>{t("found.restHere")}</Btn> : null}{office ? <Btn onClick={() => onOpen("by-us")}>{t("found.allBack")}</Btn> : null}</span> : undefined}>{t(office ? "found.shortSub" : "found.shortAsk")}</Say> : null}
      {short ? null : state === "held" ? <Say tone="info" icon="hourglass" title={t("found.held", { when: until("held_until") })}>{t("found.heldSub")}</Say> : null}
      {short ? null : state === "offered" ? <Say tone="info" icon="hourglass" title={t("found.offered", { when: until("offer_until") })} /> : null}
      {short ? null : state === "awaiting_transfer" ? <Say tone="info" icon="hourglass" title={t("found.transfer", { when: until("pay_by") })} /> : null}
      {state === "to_choose" ? <Say tone="warn" icon="circle-help" title={t("found.choose", { when: until("choose_until") })} act={may ? <Btn onClick={() => onOpen("choose")}>{t("found.chooseFor")}</Btn> : undefined}>{t("found.chooseSub")}</Say> : null}
      {PAYING.includes(state) && due > 0 && !short ? <Say tone="warn" icon="wallet" title={t("found.open", { m: m("due") })} act={may ? <span className="row wrap"><Btn icon="receipt" onClick={() => onOpen("till")}>{t("found.atTill")}</Btn>{str(b["email"]) === null ? null : <Btn icon="send" busy={saving.busy} onClick={() => void saving.run(async () => { await linkAgain(port, String(b["id"])); tell(t("found.linkSent")); changed(); })}>{t("found.payLink")}</Btn>}</span> : undefined}>{t("found.openSub")}</Say> : null}
      {failed !== undefined && back > 0 ? <Say tone="danger" icon="circle-x" title={t("found.notSent", { m: f.money(num(failed["amount"]) ?? 0) })} act={toMoney}>{t(toMoney === undefined ? "found.owedAsk" : "found.notSentSub")}</Say>
        : back > 0 && !onWay ? <Say tone="warn" icon="wallet" title={t("found.owed", { m: m("give_back") })} act={toMoney}>{t(toMoney === undefined ? "found.owedAsk" : "found.owedSub")}</Say>
        : onWay ? <Say tone="info" icon="hourglass" title={t("found.onWay")} /> : null}
      {mail?.["state"] === "failed" ? <Say tone="danger" icon="circle-x" title={t("found.mailFailed")}>{t("found.mailFailedSub")}</Say> : null}
    </>
  );
}

function Body({ port, page, heading }: { port: StaffPort; page: BookingPage; heading: boolean }) {
  const { t, list } = useI18n();
  const f = useFormat();
  const lang = useLang();
  const saving = useSaving();
  const [sheet, setSheet] = useState<SheetName | null>(null);
  const { booking: b, lines, people, reseller, tour } = page;
  const me = port.me();
  const id = String(b["id"]);
  const state = String(b["state"]);
  const may = me.can("bookings", "create");
  const office = me.roles.some((r) => r === "office" || r === "owner");
  const [name, phone, mail, starts] = [str(b["buyer_name"]), str(b["phone"]), str(b["email"]), str(b["starts_at"])];
  const home = addressOf(b);
  const live = state === "booked" && cancelStep(b, port.now()) !== null;
  const story = useStory(page);
  const m = (column: string) => f.money(num(b[column]) ?? 0);
  const theirs = b["collects"] === "them";
  const over = !["booked", "held", "offered", "awaiting_transfer", "moving", "resold"].includes(state);
  const sums: [string, string][] = b["total"] === undefined ? [] : theirs ? [[m("total"), t("found.paidThem", { who: str(reseller?.["name"]) ?? t("bookedBy.reseller") })]] : [[m("total"), t(over ? "found.costOnce" : "found.costs")], [m("paid"), t("found.paid")], ...((num(b["refunded"]) ?? 0) > 0 || over ? [[m("refunded"), t("found.back")] as [string, string]] : []), ...(over && !CALLED_OFF.includes(state) ? [[m("kept_total"), t("found.kept")] as [string, string]] : [])];
  const act = (icon: "calendar-days" | "users" | "x" | "ban" | "calendar-clock", key: SheetName, label: string) => <Btn icon={icon} onClick={() => setSheet(key)}>{label}</Btn>;
  return (
    <div className="col o-booking">
      <div className="row o-top"><div className="grow">{heading ? <h2 className="o-guide-h"><bdi>{name ?? t("found.noName")}</bdi></h2> : null}<p><bdi dir="ltr" className="m">{str(b["ref"])}</bdi></p></div>{CALLED_OFF.includes(state) ? <ChosenChip booking={b} /> : <StateChip of="bookings" state={state} />}</div>
      <Notices port={port} page={page} office={office} onOpen={setSheet} />
      <p className="o-17">{tour === null ? <b><bdi>{str(b["tour"])}</bdi></b> : <Go className="o-link" href={hrefOf("departure", String(tour["id"]))} onGo={() => goStaff("departure", String(tour["id"]))}><b><bdi>{str(b["tour"])}</bdi></b></Go>}{starts === null ? null : <><br /><Day>{f.day(starts)}</Day><Comma /><b><Time>{f.time(starts)}</Time></b></>}</p>
      {sums.length === 0 ? null : <div className="rule o-sums">{sums.map(([v, w]) => <p key={w}><b className="m">{v}</b><br />{w}</p>)}</div>}
      {!may ? null : (
        <div className="row wrap">
          {live && (mayMove(b, port.now()) || office) ? act("calendar-days", "move", t("found.move")) : null}
          {live ? <>{act("users", "party", t("found.party"))}{act("x", "cancel", t("found.cancel"))}</> : null}
          {(live || state === "resold") && office ? act("ban", "by-us", t("found.weCancel")) : null}
          {live && office ? act("calendar-clock", "let-move", t("found.letMove")) : null}
          {mail === null || state === "lapsed" || state === "resold" ? null : <Btn icon="send" busy={saving.busy} onClick={() => void saving.run(async () => { await linkAgain(port, id); tell(t("found.linkSent")); changed(); })}>{t("found.linkAgain")}</Btn>}
          {live && !office ? <span className="mut o-all">{t("found.askOffice")}</span> : null}
        </div>
      )}
      <Failed saving={saving} />
      <div className="o-halves">
        <Sect title={t("found.who")} right={may && state !== "lapsed" ? <Btn className="pill" icon="pencil" aria-label={f.told(t("common.change"), t("found.who"))} onClick={() => setSheet("who")}>{t("common.change")}</Btn> : undefined}>
          <Facts
            rows={[
              [t("found.partyWord"), lines.length === 0 ? t("found.people", { n: num(b["seats"]) ?? 0 }) : list(lines.filter((l) => (num(l["qty"]) ?? 0) > 0).map((l) => t("found.line", { n: num(l["qty"]) ?? 0, what: str(l["label"]) ?? "" })))],
              people.length === 0 ? null : [t("found.names"), <bdi>{list(people.map((p) => str(p["name"]) ?? ""))}</bdi>],
              phone === null ? null : [t("guides.phone"), <PhoneLink phone={phone} />],
              mail === null ? null : [t("guides.mail"), <MailLink mail={mail} />],
              str(b["company"]) === null ? null : [t("found.company"), <bdi className="o-pre">{[str(b["company"]), home.street, [home.postcode, home.town].join(" ").trim()].filter((x) => x !== null && x !== "").join("\n")}</bdi>],
              [t("common.language"), str(b["language"]) === null ? t("common.notSaid") : lang(b["language"])],
              [t("dep.bookedBy"), <>{str(reseller?.["name"]) ?? t(`bookedBy.${String(b["way"])}` as "bookedBy.desk")}{str(b["reseller_ref"]) === null ? null : <><Comma /><bdi dir="ltr">{str(b["reseller_ref"])}</bdi></>}</>],
            ]}
          />
        </Sect>
        <Sect title={t("dep.history")} className="o-history"><ol className="past">{story.map((e, i) => <li key={i}><b>{e.what}</b><br /><span className="sm"><Day>{f.when(e.at)}</Day>{e.who === null || e.who === "" ? null : <><Dot /><bdi>{e.who}</bdi></>}</span></li>)}</ol></Sect>
      </div>
      {b["note"] === undefined && !may ? null : (
        <Sect title={t("found.note")} right={may && state !== "lapsed" ? <Btn className="pill" icon={str(b["note"]) === null ? "plus" : "pencil"} aria-label={str(b["note"]) === null ? undefined : f.told(t("common.change"), t("found.note"))} onClick={() => setSheet("note")}>{str(b["note"]) === null ? t("dep.writeNote") : t("common.change")}</Btn> : undefined}>
          <p className={str(b["note"]) === null ? "mut o-none" : "o-none o-pre"}><bdi>{str(b["note"]) ?? t("found.noNote")}</bdi></p>
        </Sect>
      )}
      {me.can("invoices", "create") ? <Papers port={port} booking={b} who={str(reseller?.["name"])} /> : null}
      {sheet === null ? null : <BookingSheet name={sheet} port={port} page={page} office={office} onOpen={setSheet} onClose={() => setSheet(null)} />}
    </div>
  );
}

export function BookingBody({ port, id, heading }: { port: StaffPort; id: string; heading: boolean }) {
  const { t } = useI18n();
  const version = useStaff((s) => s.version);
  const read = useKept(useAsync(() => readBooking(port, id), [port, id, version]));
  useEvery(60_000, read.reload);
  const page = read.status === "ready" ? read.value : null;
  if (page === null) return read.status === "loading" ? <Loading /> : read.status === "error" ? <NotRead error={read.error} onRetry={read.reload} /> : <Say tone="info" icon="info" title={t("found.gone")} act={<Btn onClick={() => goStaff("bookings")}>{t("nav.bookings")}</Btn>} />;
  return <Body port={port} page={page} heading={heading} />;
}
