/** The money of one booking: what it costs, what came, what went back, what is still owed. */
import { useState } from "react";

import { Failed, useKept, useSaving } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Amount, Day, StateChip } from "../../components/tour.tsx";
import { hrefOf } from "../../app/address.ts";
import { Btn, Chip, Empty, Go, Say } from "../../components/ui.tsx";
import { num, str, yes, type Row } from "../../data/rows.ts";
import { digitsOf, tidy } from "../../i18n/format.ts";
import { Colon, Comma, useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { Page } from "../../staff/Frame.tsx";
import { mayOpen } from "../../staff/nav.ts";
import { refusalOf, type StaffPort } from "../../staff/port.ts";
import { drawInvoice } from "../../staff/ports/money.ts";
import { isMadeUp } from "../../data/sample/made-up.ts";
import { lackingOnPaper, paperReady } from "../../staff/ports/paper.ts";
import { partsOwed, PAYING } from "../../staff/ports/owed.ts";
import { goStaff, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { MoneyHere } from "../desk/Requests.tsx";
import { Sect } from "../office/parts.tsx";
import { useCoins } from "../../i18n/coins.ts";
import { GiveBack, VoidIt } from "./moneySheets.tsx";
import { useWhy } from "./why.ts";

export function OnePayment({ port, id }: { port: StaffPort; id: string }) {
  const { t } = useI18n();
  const f = useFormat();
  const coins = useCoins(port);
  const why = useWhy();
  const version = useStaff((s) => s.version);
  const [sheet, setSheet] = useState<"back" | "here" | { wrong: Row } | null>(null);
  const read = useKept(useAsync(async () => {
    const of = [{ column: "booking_id", op: "eq" as const, value: id }];
    const [booking, payments, refunds] = await Promise.all([port.row("bookings", id), port.rows("payments", { where: of, order: "id.asc" }), port.rows("refunds", { where: of, order: "id.asc" })]);
    if (booking === null) return null;
    const { hand, alone } = partsOwed(booking, payments, refunds, digitsOf(port.currency()));
    return { booking, payments, refunds, owed: hand, alone };
  }, [port, id, version]));
  const back = () => goStaff("payments");
  if (read.status === "error") return <Page title={t("nav.payments")} onBack={back}><NotRead error={read.error} onRetry={read.reload} /></Page>;
  if (read.status !== "ready") return <Page title={t("nav.payments")} onBack={back}><Loading /></Page>;
  if (read.value === null) return <Page title={t("nav.payments")} onBack={back}><Empty>{t("found.gone")}</Empty></Page>;
  const { booking: b, payments, refunds, owed, alone } = read.value;
  const n = (column: string) => num(b[column]) ?? 0;
  const [may, state] = [port.me(), String(b["state"])];
  const due = n("due");
  const gone = refunds.filter((r) => r["refund_state"] !== "not-sent").reduce((s, r) => s + (num(r["amount"]) ?? 0), 0);
  const kept = ["cancelled_part", "cancelled_late", "cancelled_by_us"].includes(state) ? Math.min(n("kept_total"), n("paid")) : 0;
  const sums: [string, number][] = [[t("pays.costs"), n("total")], [t("found.paidWord"), n("paid")], ...(gone > 0 ? [[t("pays.wentBack"), gone] as [string, number]] : []), ...(kept > 0 ? [[t("found.isKept"), kept] as [string, number]] : []), ...(due > 0 ? [[t("found.stillOpen"), due] as [string, number]] : []), ...(owed > 0 ? [[t("pays.owedWord"), owed] as [string, number]] : [])];
  const name = str(b["buyer_name"]) ?? t("found.noName");
  return (
    <Page title={name} sub={<><bdi className="t">{str(b["ref"])}</bdi><Comma /><bdi>{str(b["tour"])}</bdi>{str(b["starts_at"]) === null ? null : <><Comma /><Day>{f.when(String(b["starts_at"]))}</Day></>}</>} actions={<StateChip of="bookings" state={state} />} onBack={back} className="m-money o-form">
      {owed > 0 ? <Say tone="warn" icon="undo-2" title={t("pays.weOwe", { m: coins.text(owed) })} act={may.can("refunds", "create") ? <Btn kind="main" onClick={() => setSheet("back")}>{t("pays.give")}</Btn> : undefined}>{why({ booking: b, refunds, payments, owed })}</Say> : null}
      {alone > 0 ? <Say tone="info" icon="hourglass" title={coins.text(alone)}>{t("pays.alone")}</Say> : null}
      {PAYING.includes(state) && due <= 0 && n("paid") > 0 ? <Say tone="info" icon="info" title={t("pays.isIn")} /> : null}
      <div className="m-one-pay">
        <Sect title={t("pays.sum")}>
          <dl className="m-sums">{sums.map(([word, amount]) => <div key={word}><dt>{word}</dt><dd><Amount>{coins.text(amount)}</Amount></dd></div>)}</dl>
          {b["reseller_id"] === null || b["reseller_id"] === undefined || n("commission") === 0 ? null : <p className="mut">{t(b["collects"] === "them" ? "pays.theyCollect" : "pays.share", { m: coins.text(b["collects"] === "them" ? tidy(n("earned") - n("commission")) : n("commission")) })}</p>}
        </Sect>
        <div className="col">
          <Sect title={t("pays.cameIn")}>
            {payments.length === 0 ? <p className="m-none">{t("pays.nothingYet")}</p> : (
              <ul className="m-rows">
                {payments.map((p) => {
                  const wrong = !yes(p["voided"]) && p["method"] !== "online" && may.can("payments", "update");
                  return (
                    <li key={String(p["id"])}>
                      <span className="m-what"><b>{t(`pays.by.${String(p["method"]) as "till"}`)}{str(p["till_receipt"]) === null ? null : <><Comma /><bdi>{str(p["till_receipt"])}</bdi></>}</b><br /><span className="mut sm"><Day>{f.when(String(p["paid_at"]))}</Day>{str(p["made_by"]) === null ? null : <> · {str(p["made_by"])}</>}</span>{yes(p["voided"]) ? <><br /><span className="sm">{t("pays.void")}<Colon /><bdi>{str(p["void_reason"])}</bdi></span></> : null}</span>
                      <b className={yes(p["voided"]) ? "m-much off" : "m-much"}><Amount>{coins.text(num(p["amount"]) ?? 0)}</Amount></b>
                      {wrong ? <Btn kind="quiet" onClick={() => setSheet({ wrong: p })}>{t("pays.wrong")}</Btn> : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </Sect>
          {refunds.length === 0 ? null : (
            <Sect title={t("pays.wentBack")}>
              <ul className="m-rows">
                {refunds.map((r) => {
                  const s = r["refund_state"];
                  return (
                    <li key={String(r["id"])}>
                      <span className="m-what"><b>{t(r["method"] === "bank" ? "pays.by.bank" : "pays.sameWay")}</b><br /><span className="mut sm"><Day>{f.when(String(r["created_at"]))}</Day>{str(r["made_by"]) === null ? null : <> · {str(r["made_by"])}</>}</span>{str(r["reason"]) === null ? null : <><br /><bdi className="sm">{str(r["reason"])}</bdi></>}</span>
                      <b className={s === "not-sent" ? "m-much off" : "m-much"}><Amount>{coins.text(num(r["amount"]) ?? 0)}</Amount></b>
                      {s === "not-sent" ? <Chip tone="danger" icon="circle-x">{t("pays.notSent")}</Chip> : s === "asked" || s === "pending" ? <Chip tone="info" icon="hourglass">{t("pays.onWayWord")}</Chip> : <Chip tone="pos" icon="check">{t("pays.sent")}</Chip>}
                    </li>
                  );
                })}
              </ul>
            </Sect>
          )}
          <div className="row wrap">
            {due > 0 && [...PAYING, "booked", "moving"].includes(state) && may.can("payments", "create") ? <Btn icon="landmark" onClick={() => setSheet("here")}>{t("pays.noteTransfer")}</Btn> : null}
            {mayOpen(may, "booking") ? <Btn icon="ticket" onClick={() => goStaff("booking", id)}>{t("desk.seeBooking")}</Btn> : null}
            {port.addOns().includes("invoices") && n("total") > 0 ? <Invoice port={port} booking={b} /> : null}
          </div>
        </div>
      </div>
      {sheet === "back" ? <GiveBack port={port} owed={{ booking: b, refunds, payments, owed }} onClose={() => setSheet(null)} /> : sheet === "here" ? <MoneyHere port={port} booking={{ ...b, due }} onClose={() => setSheet(null)} /> : sheet === null ? null : <VoidIt port={port} payment={sheet.wrong} onClose={() => setSheet(null)} />}
    </Page>
  );
}

/** Drawn by the add-on from the booking as it is, in its guest's language, and opened beside this page. */
export function Invoice({ port, booking }: { port: StaffPort; booking: Row }) {
  const { t, locale, list } = useI18n();
  const saving = useSaving();
  const [made, setMade] = useState<string | null>(null);
  const code = refusalOf(saving.error);
  const company = useStaff((s) => s.company);
  const lacking = lackingOnPaper(company);
  const madeUp = isMadeUp(company);
  const owner = port.me().can("settings", "update");
  // Without who sends it, it is no invoice.
  if (port.source === "live" && (lacking.length > 0 || !paperReady(company)))
    return (
      <p className="mut m-all">
        {madeUp ? t("pays.paperSample") : lacking.length > 0 ? t("pays.paperLacks", { what: list(lacking.map((c) => t(`set.f.${c}`))) }) : t("pays.paperOld")}{" "}
        {owner ? <Go className="o-link" href={hrefOf("settings", "company")} onGo={() => goStaff("settings", "company")}>{t("pays.toCompany")}</Go> : t("pays.paperOwner")}
      </p>
    );
  return (
    <>
      <Btn icon="file-text" busy={saving.busy} onClick={() => void saving.run(async () => { const paper = await drawInvoice(port, String(booking["id"]), str(booking["language"]) ?? locale); setMade(paper.contentUrl); })}>{t("pays.invoice")}</Btn>
      {made === null ? null : <a className="btn" href={made} target="_blank" rel="noreferrer">{t("pays.invoiceOpen")}</a>}
      <Failed saving={saving}>{code === null ? undefined : t("pays.invoiceNot")}</Failed>
    </>
  );
}
