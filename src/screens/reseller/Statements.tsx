/** What the company and its resellers owe each other for one month: worked out until it is sent, and never changed after that. */
import { useState, type ReactNode } from "react";

import "../money/shared.css";
import "./reseller.css";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { Failed, useKept, useSaving } from "../../components/saving.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Amount, Day } from "../../components/tour.tsx";
import { Btn, Chip, classes, Empty, Say, TextField, type IconName, type Tone } from "../../components/ui.tsx";
import { num, str, type Row } from "../../data/rows.ts";
import { addDays, monthText, tidy } from "../../i18n/format.ts";
import { Comma, Run, Stop, useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { Page } from "../../staff/Frame.tsx";
import { refusalOf, type StaffPort } from "../../staff/port.ts";
import { agreeStatement, monthOver, readStatements, saleOfLine, sendStatement, settleStatement, weOwe, type Statement } from "../../staff/ports/money.ts";
import { today } from "../../staff/ports/office.ts";
import { changed, goStaff, tell, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { useMedia } from "../../state/useMedia.ts";
import { useCoins } from "../../i18n/coins.ts";
import { oneShare, percentText, statementFile, useShare } from "./parts.ts";

const LOOKS: Record<string, readonly [Tone, IconName]> = { draft: ["n", "pencil"], sent: ["info", "send"], agreed: ["pos", "check"], settled: ["n", "check-check"] };
const stateOf = (s: Statement): string => (s.sent ? (s.row?.["state"] === "draft" ? "sent" : String(s.row?.["state"])) : "draft");

/** The page's address holds the month and the reseller: `2027-05` or `2027-05-3`. */
const placeOf = (rest: string | null, first: string): { month: string; reseller: string | null } => {
  const m = /^(\d{4}-\d{2})(?:-(.+))?$/.exec(rest ?? "");
  return m === null ? { month: first, reseller: null } : { month: `${m[1]!}-01`, reseller: m[2] ?? null };
};
const goTo = (month: string, reseller: string | null = null): void => goStaff("statements", `${month.slice(0, 7)}${reseller === null ? "" : `-${reseller}`}`);

/** "We owe Haus am Kai €111.30", or the other way round, whichever way the money goes. */
function useOwes(port: StaffPort) {
  const { rich } = useI18n();
  const coins = useCoins(port);
  return (s: Statement): ReactNode => {
    const name = <bdi>{str(s.row?.["reseller_name"]) ?? str(s.reseller["name"])}</bdi>;
    if (s.total === 0) return rich("stat.nothing", { name });
    return rich(weOwe(s) === s.total > 0 ? "stat.weOwe" : "stat.theyOwe", { name, m: <Amount>{coins.text(Math.abs(s.total))}</Amount> });
  };
}

export default function Statements({ port, rest }: ScreenProps) {
  const { t, locale } = useI18n();
  const wide = useMedia("(min-width: 900px)");
  const version = useStaff((s) => s.version);
  const owes = useOwes(port);
  const share = useShare();
  const now = `${today(port).slice(0, 7)}-01`;
  const last = `${addDays(now, -1).slice(0, 7)}-01`;
  const { month, reseller } = placeOf(rest, last);
  const read = useKept(useAsync(async () => ({ month, list: await readStatements(port, month) }), [port, month, version]));
  const months: string[] = [];
  for (let m = month > now ? month : now; months.length < 24; m = `${addDays(m, -1).slice(0, 7)}-01`) months.push(m);
  if (!months.includes(month)) months.push(month);
  const pick = (
    <label className="m-month">
      <span className="vh">{t("pays.month")}</span>
      <select value={month} onChange={(e) => goTo(e.target.value)}>{months.map((m) => <option key={m} value={m}>{monthText(locale, m)}</option>)}</select>
    </label>
  );
  if (read.status === "error") return <Page title={t("nav.statements")} actions={pick}><NotRead error={read.error} onRetry={read.reload} /></Page>;
  if (read.status !== "ready" || read.value.month !== month) return <Page title={t("nav.statements")} actions={pick}><Loading /></Page>;
  const list = read.value.list.filter((s) => s.lines.length > 0 || s.row !== null || s.reseller["active"] !== false);
  const open = list.find((s) => s.reseller["id"] === reseller) ?? (wide && reseller === null ? [...list].sort((a, b) => Number(b.lines.length > 0) - Number(a.lines.length > 0))[0] : undefined);
  const resellers = (
    <section>
      <h2 className="m-h">{t("nav.resellers")}</h2>
      <ul className="rule m-owes">
        {list.map((s) => {
          const on = s === open;
          return (
            <li key={String(s.reseller["id"])} className={classes(on && "on")}>
              <button type="button" className="bare" aria-current={on || undefined} onClick={() => goTo(month, String(s.reseller["id"]))}><b>{owes(s)}</b><span className="mut">{share(s.reseller, s.row)}</span></button>
            </li>
          );
        })}
      </ul>
    </section>
  );
  const one = open === undefined ? null : <One key={`${month}${String(open.reseller["id"])}`} port={port} s={open} />;
  const back = !wide && reseller !== null;
  return (
    <Page title={t("nav.statements")} actions={back ? undefined : pick} onBack={back ? () => goTo(month) : undefined} className="o-form">
      {list.length === 0 ? <Empty act={<Btn onClick={() => goStaff("resellers")}>{t("nav.resellers")}</Btn>}><b>{t("res.none")}</b><br />{t("res.noneSub")}</Empty> : wide ? <div className="m-state">{resellers}{one}</div> : (one ?? resellers)}
    </Page>
  );
}

function One({ port, s }: { port: StaffPort; s: Statement }) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const coins = useCoins(port);
  const owes = useOwes(port);
  const saving = useSaving();
  const [sheet, setSheet] = useState<"send" | "look" | null>(null);
  const state = stateOf(s);
  const [tone, icon] = LOOKS[state]!;
  const word = monthText(locale, s.month);
  const name = str(s.row?.["reseller_name"]) ?? str(s.reseller["name"]) ?? "";
  const over = monthOver(port, s.month);
  const mail = s.sent ? str(s.row!["email"]) : str(s.reseller["email"]);
  const may = port.me().can("reseller_statements", "update");
  const weDo = weOwe(s) === s.total > 0;
  const act = (work: () => Promise<unknown>, said: string) => void saving.run(async () => {
    try {
      await work();
    } catch (error) {
      changed();
      throw error;
    }
    tell(said);
    changed();
  });
  const fixes = s.lines.filter((l) => l.correction);
  const older = s.lines.filter((l) => !l.correction && str(l.booking["starts_at"]) !== null && f.dayOf(String(l.booking["starts_at"])) < s.month);
  const sentOn = s.sent ? f.day(String(s.row!["sent_at"])) : "";
  const dayOf = (column: string) => (str(s.row?.[column]) === null ? null : f.day(String(s.row![column])));
  const save = () => {
    const file = statementFile([t("stat.day"), t("stat.number"), t("desk.theirNumber"), t("stat.tour"), t("stat.places"), t("stat.sum"), t(weOwe(s) ? "stat.theirs" : "stat.ours")], s.lines, f.dayOf, f.digits);
    const url = URL.createObjectURL(new Blob([file], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `${s.month.slice(0, 7)}-${String(s.reseller["code"] ?? s.reseller["id"])}.csv` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1_000);
  };
  return (
    <section className="col m-paper">
      <header><div className="row"><h2 className="grow"><bdi>{name}</bdi><Comma />{word}</h2><Chip tone={tone} icon={icon}>{t(`stat.${state as "draft"}`)}</Chip></div><p>{owes(s)}</p></header>
      {!s.sent || state === "settled" ? null : state === "agreed" ? <Say tone="pos" icon="check" title={dayOf("agreed_at") === null ? t("stat.agreedSay") : t("stat.agreedOn", { day: dayOf("agreed_at")! })}>{s.total === 0 ? undefined : t(weDo ? "stat.thenPay" : "stat.thenWait", { m: coins.text(Math.abs(s.total)) })}</Say> : <Say tone="info" icon="send" title={t("stat.sentOn", { day: sentOn })}>{s.row!["state"] === "draft" ? t("stat.brokeOff") : t("stat.noAnswer")}</Say>}
      {state !== "settled" ? null : <Say tone="n" icon="lock" title={dayOf("settled_at") === null ? undefined : t("stat.settledOn", { day: dayOf("settled_at")! })}>{t("stat.settledSay")}</Say>}
      {fixes.length === 0 ? null : <Say tone="info" icon="history" title={t("stat.fixes", { n: fixes.length })}>{fixes.slice(0, 4).map((l) => <span key={String(l.booking["id"])} className="m-fix"><Run>{t(l.booking["departure_state"] === "called_off" ? "stat.fixOff" : "stat.fix", { tour: str(l.booking["tour"]) ?? "", day: str(l.booking["starts_at"]) === null ? "" : f.day(String(l.booking["starts_at"])), number: str(l.booking["ref"]) ?? "" })}{t(l.amount < 0 ? "stat.less" : "stat.moreNow", { m: coins.text(Math.abs(l.amount)) })}</Run> </span>)}</Say>}
      {older.length === 0 ? null : <Say tone="n" icon="info">{t("stat.older", { n: older.length, month: word })}</Say>}
      {s.lines.length === 0 ? <p className="m-none rule">{t("stat.empty")}</p> : <Lines port={port} s={s} />}
      {s.since === 0 ? null : <Say tone="warn" icon="history" title={t("stat.since", { m: coins.text(Math.abs(s.since)) })}>{t("stat.sinceSub")}</Say>}
      {s.lines.length === 0 ? null : <p className="mut">{t("stat.noNames")}</p>}
      <Failed saving={saving}>{refusalOf(saving.error)?.code === "ROW_CHANGED" ? t("stat.quicker") : undefined}</Failed>
      {state === "draft" && s.lines.length > 0 && !over ? <p className="mut">{t("stat.notOver", { month: word })}</p> : null}
      {state === "draft" && s.lines.length > 0 && mail === null ? <Say tone="warn" icon="mail" title={t("stat.noMail", { name })} act={<Btn onClick={() => goStaff("resellers", String(s.reseller["id"]))}>{t("stat.addMail")}</Btn>} /> : null}
      <div className="row wrap">
        {!may || s.lines.length === 0 || state !== "draft" ? null : <Btn kind="main" icon="send" disabled={!over || mail === null} onClick={() => setSheet("send")}>{t("stat.send")}</Btn>}
        {s.lines.length === 0 || state !== "draft" ? null : <Btn icon="eye" onClick={() => setSheet("look")}>{t("stat.look")}</Btn>}
        {may && state === "sent" ? <><Btn kind="main" icon="check" busy={saving.busy} disabled={s.row!["state"] !== "sent"} onClick={() => act(() => agreeStatement(port, s.row!), t("stat.isAgreed"))}>{t("stat.agree")}</Btn><Btn icon="send" onClick={() => setSheet("send")}>{t("desk.sendAgain")}</Btn></> : null}
        {may && state === "agreed" ? <Btn kind="main" icon="check-check" busy={saving.busy} onClick={() => act(() => settleStatement(port, s.row!), t("stat.isSettled"))}>{t(weDo || s.total === 0 ? "stat.paid" : "req.moneyHere")}</Btn> : null}
        {!s.sent ? null : <Btn icon="download" onClick={save}>{t("stat.download")}</Btn>}
      </div>
      {state === "sent" || state === "agreed" ? <p className="mut">{t("stat.wrongLine")}</p> : null}
      {sheet === null ? null : <Mail port={port} s={s} to={mail} only={sheet === "look"} onClose={() => setSheet(null)} />}
    </section>
  );
}

function Lines({ port, s }: { port: StaffPort; s: Statement }) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const coins = useCoins(port);
  const share = oneShare(s.lines);
  const theirs = weOwe(s);
  const head = share === null ? t(theirs ? "stat.theirs" : "stat.ours") : t(theirs ? "stat.theirShare" : "stat.ourShare", { n: percentText(theirs ? share : 100 - share, locale) });
  const day = (b: Row) => (str(b["starts_at"]) === null ? "–" : f.day(String(b["starts_at"])));
  return (
    <table className="tbl m-lines">
      <thead><tr><th scope="col">{t("stat.day")}</th><th scope="col">{t("stat.number")}</th><th scope="col">{t("stat.tour")}</th><th scope="col" className="end">{t("stat.places")}</th><th scope="col" className="end">{t("stat.sum")}</th><th scope="col" className="end">{head}</th></tr></thead>
      <tbody>
        {s.lines.map((l) => (
          <tr key={String(l.booking["id"])}>
            <td><Day>{day(l.booking)}</Day></td><td><bdi className="t">{str(l.booking["ref"])}</bdi></td><td><bdi>{str(l.booking["tour"])}</bdi>{l.correction ? <span className="mut"><Comma />{t("stat.changed")}</span> : null}</td>
            <td className="end">{num(l.booking["seats"])}</td><td className="end"><Amount>{coins.text(saleOfLine(l, coins.digits))}</Amount></td><td className="end"><Amount>{coins.text(l.amount)}</Amount></td>
          </tr>
        ))}
      </tbody>
      <tfoot><tr><th scope="row" colSpan={4}>{t("stat.count", { n: s.lines.length })}</th><td className="end"><Amount>{coins.text(tidy(s.lines.reduce((x, l) => x + saleOfLine(l, coins.digits), 0)))}</Amount></td><td className="end"><Amount>{coins.text(s.total)}</Amount></td></tr></tfoot>
    </table>
  );
}

/** What goes out, before it does. Adminium writes the mail in the reseller's language; this shows what it says. */
function Mail({ port, s, to, only, onClose }: { port: StaffPort; s: Statement; to: string | null; only: boolean; onClose: () => void }) {
  const { t, locale } = useI18n();
  const owes = useOwes(port);
  const saving = useSaving();
  const company = useStaff((x) => x.company);
  const [invoice, setInvoice] = useState("");
  const code = refusalOf(saving.error)?.code;
  const month = monthText(locale, s.month);
  const send = () => void saving.run(async () => {
    try {
      await sendStatement(port, s, invoice.trim() === "" ? null : invoice.trim());
    } catch (error) {
      changed();
      throw error;
    }
    tell(t("stat.isSent"));
    changed();
    onClose();
  });
  return (
    <Sheet title={t(only ? "stat.look" : "stat.send")} onClose={onClose} foot={<div className="row wrap">{only ? null : <Btn kind="main" icon="send" busy={saving.busy} onClick={send}>{t("req.sendNo")}</Btn>}<Btn onClick={onClose}>{t("common.close")}</Btn></div>}>
      <Failed saving={saving}>{code === "ROW_CHANGED" || code === "UNIQUE_VIOLATION" || code === "CONFLICT" ? t("stat.quicker") : undefined}</Failed>
      <dl className="m-mail"><div><dt>{t("stat.to")}</dt><dd><bdi>{to ?? "–"}</bdi></dd></div><div><dt>{t("stat.subject")}</dt><dd>{t("stat.subjectIs", { month })}</dd></div></dl>
      <div className="m-letter"><p>{t("stat.hello", { name: str(s.row?.["reseller_name"]) ?? str(s.reseller["name"]) ?? "" })}</p><p><Run>{t("stat.came", { n: s.lines.length, month })}<Stop>{owes(s)}</Stop></Run></p><p>{t("stat.tellUs")}</p><p><bdi>{str(company["name"]) ?? ""}</bdi></p></div>
      <Lines port={port} s={s} />
      {s.lines.length > 50 ? <p className="mut">{t("stat.firstLines", { n: 50 })}</p> : null}
      {only || s.sent ? null : <TextField label={t("stat.invoice")} hint={t("stat.invoiceHint")} value={invoice} maxLength={40} autoComplete="off" onChange={(e) => setInvoice(e.target.value)} />}
      {only || s.sent ? null : <p className="mut">{t("stat.fixed")}</p>}
    </Sheet>
  );
}
