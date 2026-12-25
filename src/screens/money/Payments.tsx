/** The money of the guests: whom the company still owes, what is on its way, who will transfer, and everything that came in. */
import { useState } from "react";

import "./shared.css";
import "./money.css";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { useEvery, useKept } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Amount, Day } from "../../components/tour.tsx";
import { Btn, Chip, Field, Go, SelectField } from "../../components/ui.tsx";
import { byId, idOf, num, str, yes, type Row } from "../../data/rows.ts";
import { hrefOf } from "../../app/address.ts";
import { addDays, monthText } from "../../i18n/format.ts";
import { Comma, useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { Page } from "../../staff/Frame.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { awaited, findPayments, paymentsOf, readOwed, type Owed } from "../../staff/ports/money.ts";
import { today } from "../../staff/ports/office.ts";
import { goStaff, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { MoneyHere } from "../desk/Requests.tsx";
import { Sect } from "../office/parts.tsx";
import { useCoins } from "../../i18n/coins.ts";
import { GiveBack } from "./moneySheets.tsx";
import { OnePayment } from "./OnePayment.tsx";
import { useWhy } from "./why.ts";

export default function Payments({ port, rest }: ScreenProps) {
  return rest === null ? <All port={port} /> : <OnePayment key={rest} port={port} id={rest} />;
}
const nameOf = (b: Row | undefined, none: string) => str(b?.["buyer_name"]) ?? none;

function All({ port }: { port: StaffPort }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const coins = useCoins(port);
  const why = useWhy();
  const version = useStaff((s) => s.version);
  const [back, setBack] = useState<Owed | null>(null);
  const [here, setHere] = useState<Row | null>(null);
  const read = useKept(useAsync(async () => {
    const [money, waiting] = await Promise.all([readOwed(port), awaited(port)]);
    const ids = [...new Set(money.onWay.flatMap((r) => idOf(r["booking_id"]) ?? []))];
    const names = ids.length === 0 ? [] : await port.rows("bookings", { where: [{ column: "id", op: "in", value: ids }] });
    return { ...money, waiting, names: byId(names) };
  }, [port, version]));
  useEvery(60_000, read.reload);
  if (read.status === "error") return <Page title={t("nav.payments")}><NotRead error={read.error} onRetry={read.reload} /></Page>;
  if (read.status !== "ready") return <Page title={t("nav.payments")}><Loading /></Page>;
  const { owed, alone, onWay, waiting, names } = read.value;
  const sum = owed.reduce((s, o) => s + o.owed, 0);
  const tourOf = (b: Row) => <><bdi>{str(b["tour"])}</bdi>{str(b["starts_at"]) === null ? null : <><Comma /><Day>{f.day(String(b["starts_at"]))}</Day></>}</>;
  const open = (id: string) => ({ href: hrefOf("payments", id), onGo: () => goStaff("payments", id) });
  return (
    <Page title={t("nav.payments")} className="m-money o-form">
      <Sect title={t("pays.owed")} right={owed.length === 0 ? undefined : <b><Amount>{coins.text(sum)}</Amount></b>}>
        {owed.length === 0 ? <p className="m-none">{t("pays.owedNone")}</p> : (
          <ul className="m-rows">
            {owed.map((o) => (
              <li key={String(o.booking["id"])}>
                <Go className="m-what" {...open(String(o.booking["id"]))}><b><bdi>{nameOf(o.booking, t("found.noName"))}</bdi></b><br /><span>{why(o)}</span><br /><span className="mut sm">{tourOf(o.booking)}</span></Go>
                <b className="m-much"><Amount>{coins.text(o.owed)}</Amount></b>
                <Btn onClick={() => setBack(o)} aria-label={t("pays.giveTo", { name: nameOf(o.booking, t("found.noName")) })}>{t("pays.give")}</Btn>
              </li>
            ))}
          </ul>
        )}
      </Sect>
      {waiting.length === 0 ? null : (
        <Sect title={t("pays.waiting")}>
          <ul className="m-rows">
            {waiting.map((b) => {
              const [due, by] = [num(b["due"]) ?? 0, str(b["pay_by"])];
              return (
                <li key={String(b["id"])}>
                  <Go className="m-what" {...open(String(b["id"]))}><b><bdi>{nameOf(b, t("found.noName"))}</bdi></b><Comma /><bdi className="t">{str(b["ref"])}</bdi><br />{due <= 0 ? <span>{t("pays.isIn")}</span> : by === null ? null : rich("pays.until", { when: <Day>{f.day(by)}</Day> })}<br /><span className="mut sm">{tourOf(b)}</span></Go>
                  <b className="m-much"><Amount>{coins.text(due)}</Amount></b>
                  {due <= 0 ? <Chip tone="pos" icon="check">{t("found.paidWord")}</Chip> : <Btn onClick={() => setHere(b)} aria-label={t("pays.hereFrom", { name: nameOf(b, t("found.noName")) })}>{t("req.moneyHere")}</Btn>}
                </li>
              );
            })}
          </ul>
        </Sect>
      )}
      {onWay.length + alone.length === 0 ? null : (
        <Sect title={t("pays.onWay")}>
          <ul className="m-rows two">
            {alone.map((o) => <li key={`alone/${String(o.booking["id"])}`}><Go className="m-what" {...open(String(o.booking["id"]))}><b><bdi>{nameOf(o.booking, t("found.noName"))}</bdi></b><br /><span className="mut sm">{t("pays.alone")}</span></Go><b className="m-much"><Amount>{coins.text(o.owed)}</Amount></b></li>)}
            {onWay.map((r) => <li key={String(r["id"])}><Go className="m-what" {...open(String(r["booking_id"]))}><b><bdi>{nameOf(names.get(String(r["booking_id"])), str(r["booking_ref"]) ?? "")}</bdi></b><br /><span className="mut sm">{t("pays.sentOn", { when: f.when(String(r["created_at"])) })}</span></Go><b className="m-much"><Amount>{coins.text(num(r["amount"]) ?? 0)}</Amount></b></li>)}
          </ul>
        </Sect>
      )}
      <CameIn port={port} />
      {back === null ? null : <GiveBack port={port} owed={back} onClose={() => setBack(null)} />}
      {here === null ? null : <MoneyHere port={port} booking={here} onClose={() => setHere(null)} />}
    </Page>
  );
}

const METHODS = ["online", "till", "bank", "voucher"] as const;
function CameIn({ port }: { port: StaffPort }) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const coins = useCoins(port);
  const version = useStaff((s) => s.version);
  const now = today(port);
  const [month, setMonth] = useState(`${now.slice(0, 7)}-01`);
  const [method, setMethod] = useState("");
  const [word, setWord] = useState("");
  const [shown, setShown] = useState(25);
  const months: string[] = [];
  for (let m = `${now.slice(0, 7)}-01`; months.length < 24; m = `${addDays(m, -1).slice(0, 7)}-01`) months.push(m);
  const looks = word.trim().length >= 2;
  const read = useKept(useAsync(() => (looks ? findPayments(port, word) : paymentsOf(port, month, addDays(`${addDays(`${month.slice(0, 7)}-28`, 5).slice(0, 7)}-01`, -1))), [port, month, looks ? word : "", version]));
  const rows = read.status === "ready" ? read.value.filter((p) => method === "" || p["method"] === method) : [];
  const good = rows.filter((p) => !yes(p["voided"]));
  return (
    <Sect title={t("pays.cameIn")} right={read.status === "ready" ? <b><Amount>{coins.text(good.reduce((s, p) => s + (num(p["amount"]) ?? 0), 0))}</Amount></b> : undefined}>
      <div className="m-filter">
        <SelectField label={t("pays.month")} value={month} disabled={looks} options={months.map((m) => ({ value: m, label: monthText(locale, m) }))} onChange={(e) => { setMonth(e.target.value); setShown(25); }} />
        <SelectField label={t("pays.how")} value={method} options={[{ value: "", label: t("pays.all") }, ...METHODS.map((m) => ({ value: m, label: t(`pays.by.${m}`) }))]} onChange={(e) => setMethod(e.target.value)} />
        <Field label={t("pays.find")}>{(p) => <input type="search" {...p} value={word} autoComplete="off" maxLength={40} onChange={(e) => { setWord(e.target.value); setShown(25); }} />}</Field>
      </div>
      {read.status === "error" ? <NotRead error={read.error} onRetry={read.reload} /> : read.status !== "ready" ? <Loading /> : rows.length === 0 ? <p className="m-none">{t(looks ? "pays.notFound" : "pays.nothing")}</p> : (
        <ul className="m-came">
          {rows.slice(0, shown).map((p) => (
            <li key={String(p["id"])} className={yes(p["voided"]) ? "off" : undefined}>
              <Go href={hrefOf("payments", String(p["booking_id"]))} onGo={() => goStaff("payments", String(p["booking_id"]))}>
                <Day>{f.when(String(p["paid_at"]))}</Day>
                <bdi className="t">{str(p["booking_ref"])}</bdi>
                <span>{t(`pays.by.${String(p["method"]) as "till"}`)}{str(p["till_receipt"]) === null ? null : <><Comma /><bdi>{str(p["till_receipt"])}</bdi></>}</span>
                <span>{yes(p["voided"]) ? <Chip icon="ban">{t("pays.void")}</Chip> : null}</span>
                <Amount>{coins.text(num(p["amount"]) ?? 0)}</Amount>
              </Go>
            </li>
          ))}
        </ul>
      )}
      {rows.length > shown ? <div className="m-moreof"><Btn onClick={() => setShown(shown + 100)}>{t("pays.more", { n: rows.length - shown })}</Btn></div> : null}
    </Sect>
  );
}
