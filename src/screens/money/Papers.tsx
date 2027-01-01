/**
 * The invoices of one booking, on its page and on the page of its money: written once from what was sold, sent and printed,
 * something taken off by a credit note, or taken back whole. The add-on Invoices draws them; without it none is written.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";

import "./shared.css";
import "./money.css";

import { hrefOf } from "../../app/address.ts";
import { Failed, useKept, useSaving } from "../../components/saving.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { NotRead, SaidList } from "../../components/States.tsx";
import { Amount, Day } from "../../components/tour.tsx";
import { Btn, Chip, Choose, Go, Say, TextArea, TextField } from "../../components/ui.tsx";
import { num, str, yes, type Row } from "../../data/rows.ts";
import { isMadeUp } from "../../data/sample/made-up.ts";
import { useCoins } from "../../i18n/coins.ts";
import { Comma, useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { newKey, refusalOf, type Checked, type Said, type StaffPort } from "../../staff/port.ts";
import { apartFrom, buyerFrom, buyerOf, checkInvoice, INVOICES, isBack, keepBuyer, readPapers, saysNow, standing, takeBack, takeOff, tooLate, writeInvoice, type Buyer, type Papers as Drawn } from "../../staff/ports/invoices.ts";
import { lackingOnPaper, paperReady } from "../../staff/ports/paper.ts";
import { changed, goStaff, tell, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { Sect } from "../office/parts.tsx";
import { CountryField } from "../setup/parts.tsx";

type Open = { what: "write" } | { what: "off"; invoice: Row; much: number } | { what: "back"; invoice: Row };

export function Papers({ port, booking, who }: { port: StaffPort; booking: Row; who?: string | null }) {
  const { t } = useI18n();
  const version = useStaff((s) => s.version);
  const may = port.me();
  const reads = port.addOns().includes(INVOICES) && may.can("invoices", "read");
  const id = String(booking["id"]);
  const read = useKept(useAsync(async () => (reads ? readPapers(port, id) : null), [port, id, version, reads]));
  if (read.status === "error") return <Sect title={t("pays.inv")}><NotRead error={read.error} onRetry={read.reload} /></Sect>;
  if (read.status !== "ready" || read.value === null) return null;
  const papers = read.value;
  const theirs = booking["collects"] === "them";
  const billable = num(booking["billable"]) ?? 0;
  if (papers.invoices.length + papers.before.length === 0 && billable <= 0 && !theirs) return null;
  return <Sect title={t("pays.inv")}><List port={port} booking={booking} papers={papers} theirs={theirs ? (who ?? t("bookedBy.reseller")) : null} billable={billable} /></Sect>;
}

function List({ port, booking, papers, theirs, billable }: { port: StaffPort; booking: Row; papers: Drawn; theirs: string | null; billable: number }) {
  const { t, list, rich, locale } = useI18n();
  const f = useFormat();
  const coins = useCoins(port);
  const company = useStaff((s) => s.company);
  const opening = useSaving();
  const [sheet, setSheet] = useState<Open | null>(null);
  const may = port.me();
  const [writes, fixes] = [may.can("invoices", "create"), may.can("credits", "create")];
  const lacking = lackingOnPaper(company);
  const ready = port.source === "sample" || (lacking.length === 0 && paperReady(company));
  const owner = may.can("settings", "update");
  const now = standing(papers);
  const apart = now === null ? null : apartFrom(port, booking, now);
  const language = str(booking["language"]) ?? locale;
  const print = (kind: "invoice" | "credit-note", table: "invoices" | "credits", row: Row) => void opening.run(async () => {
    const at = await port.paper(kind, table, String(row["id"]), language);
    if (at === null) return tell(t("pays.inv.noPaper"));
    const page = window.open(at, "_blank");
    // A browser that opens no new page shows it in this one.
    if (page === null) window.location.assign(at);
    else page.opener = null;
  });
  const open = (kind: "invoice" | "credit-note", table: "invoices" | "credits", row: Row, label = t("pays.inv.open")) => <Btn icon="file-text" disabled={opening.busy} onClick={() => print(kind, table, row)}>{label}</Btn>;
  const fix = (what: Open, label: string) => (fixes ? <Btn onClick={() => setSheet(what)}>{label}</Btn> : undefined);
  const askMoney = fixes ? null : <> {t("pays.inv.askMoney")}</>;
  // With a credit note on it an invoice is not taken back whole any more: the rest goes the same way.
  const byCredit = (num(now?.["credited"]) ?? 0) > 0;
  let notice: ReactNode = null;
  if (now !== null && apart !== null) {
    const again = t(byCredit ? "pays.inv.restOff" : "pays.inv.anew");
    const back = byCredit ? fix({ what: "off", invoice: now, much: saysNow(now) }, t("pays.inv.offDo")) : fix({ what: "back", invoice: now }, t("pays.inv.takeBack"));
    if (apart.over > 0 && (billable > 0 || byCredit)) notice = <Say tone="warn" icon="file-text" title={t("pays.inv.over", { m: coins.text(apart.over) })} act={fix({ what: "off", invoice: now, much: apart.over }, t("pays.inv.offDo"))}>{t("pays.inv.overSub")}{askMoney}</Say>;
    else if (apart.over > 0) notice = <Say tone="warn" icon="file-text" title={t("pays.inv.gone")} act={back}>{t("pays.inv.goneSub")}{askMoney}</Say>;
    // A credit note given for something else leaves the booking as it was: that much apart is meant.
    else if (apart.over < 0 && -apart.over > (num(now["credited"]) ?? 0) + 0.005) notice = <Say tone="warn" icon="file-text" title={t("pays.inv.under", { m: coins.text(-apart.over) })} act={back}>{again}{askMoney}</Say>;
    else if (apart.otherDay) notice = <Say tone="warn" icon="file-text" title={t("pays.inv.otherDay")} act={back}>{again}{askMoney}</Say>;
  }
  return (
    <div className="col m-papers">
      <Failed saving={opening} />
      {notice}
      {papers.invoices.length + papers.before.length === 0 ? null : (
        <ul className="m-rows">
          {papers.invoices.map((i) => (
            <li key={String(i["id"])}>
              <span className="m-what"><b><bdi dir="ltr">{str(i["number"])}</bdi></b>{isBack(i) ? <> <Chip icon="undo-2">{t("pays.inv.isBack")}</Chip></> : null}<br />
                <span className="mut sm"><Day>{f.day(String(i["issued_on"]))}</Day><Comma /><bdi>{str(i["buyer_name"])}</bdi></span>
                {isBack(i) ? <><br /><span className="mut sm"><bdi>{str(i["void_reason"])}</bdi></span></> : null}
                {papers.credits.filter((c) => String(c["invoice_id"]) === String(i["id"])).map((c) => (
                  <span key={String(c["id"])} className="m-credit sm"><span>{rich("pays.inv.credit", { n: <bdi dir="ltr">{str(c["number"])}</bdi>, m: <Amount>{coins.text(-(num(c["amount"]) ?? 0))}</Amount> })}</span> <Btn kind="quiet" icon="file-text" disabled={opening.busy} onClick={() => print("credit-note", "credits", c)}>{t("pays.inv.open")}</Btn></span>
                ))}
              </span>
              <b className={isBack(i) ? "m-much off" : "m-much"}><Amount>{coins.text(num(i["total"]) ?? 0)}</Amount></b>
              <span className="row wrap">{open("invoice", "invoices", i)}{isBack(i) ? open("credit-note", "invoices", i, t("pays.inv.openBack")) : null}</span>
            </li>
          ))}
          {papers.before.map((p) => (
            <li key={`was-${p.id}`}><span className="m-what">{t("pays.inv.before")}<br /><span className="mut sm"><Day>{f.day(new Date(p.madeAt).toISOString())}</Day></span></span><span /><a className="btn" href={p.url} target="_blank" rel="noopener noreferrer">{t("pays.inv.open")}</a></li>
          ))}
        </ul>
      )}
      {theirs !== null ? <p className="mut">{rich("pays.inv.theirs", { who: <bdi>{theirs}</bdi> })}</p> : now !== null ? (
        fixes && (notice === null || (apart !== null && apart.over <= 0 && !byCredit)) ? (
          <div className="row wrap">
            {saysNow(now) > 0 ? <Btn icon="minus" onClick={() => setSheet({ what: "off", invoice: now, much: 0 })}>{t("pays.inv.takeOff")}</Btn> : null}
            {byCredit || notice !== null ? null : <Btn icon="undo-2" onClick={() => setSheet({ what: "back", invoice: now })}>{t("pays.inv.takeBack")}</Btn>}
          </div>
        ) : null
      ) : billable <= 0 || !writes ? null : ready ? (
        <div className="row wrap"><Btn icon="file-text" onClick={() => setSheet({ what: "write" })}>{t("pays.inv.write")}</Btn></div>
      ) : (
        // Without who sends it, it is no invoice.
        <p className="mut m-all">
          {isMadeUp(company) ? t("pays.paperSample") : lacking.length > 0 ? t("pays.paperLacks", { what: list(lacking.map((c) => t(`set.f.${c}`))) }) : t("pays.paperOld")}{" "}
          {owner ? <Go className="o-link" href={hrefOf("settings", "company")} onGo={() => goStaff("settings", "company")}>{t("pays.toCompany")}</Go> : t("pays.paperOwner")}
        </p>
      )}
      {sheet === null ? null : sheet.what === "write" ? <Write port={port} booking={booking} last={papers.invoices[0]} before={papers.before} onClose={() => setSheet(null)} /> : <Undo port={port} open={sheet} onClose={() => setSheet(null)} />}
    </div>
  );
}

const NOTHING: Checked = { reasons: [], hints: [] };
const same = (a: Said, b: Said) => a.code === b.code && JSON.stringify(a.text) === JSON.stringify(b.text);
/** Whom it is for. What was sold and what it costs, Adminium takes from the booking. */
function Write({ port, booking, last, before, onClose }: { port: StaffPort; booking: Row; last: Row | undefined; before: Drawn["before"]; onClose: () => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const coins = useCoins(port);
  const company = useStaff((s) => s.company);
  const saving = useSaving();
  const [buyer, setBuyer] = useState<Buyer>(() => { const b = last === undefined ? buyerOf(booking) : buyerFrom(last); return { ...b, country: b.country || (str(company["country"]) ?? "") }; });
  // It goes on the invoice of a private person too, so it is shown wherever one was given.
  const [named] = useState(buyer.reference !== "");
  const [key, setKey] = useState(newKey);
  // What the add-on said of it: what is missing stops it, what is only worth a look stops it once.
  const [said, setSaid] = useState<Checked>(NOTHING);
  // No answer came: it may be written by now, so the next press sends the very same again.
  const unsure = saving.failed && refusalOf(saving.error) === null;
  const set = (patch: Partial<Buyer>) => { if (!unsure && !saving.busy) setBuyer({ ...buyer, ...patch }); };
  const field = (c: Exclude<keyof Buyer, "business">, label: string, max: number, hint?: string) => <TextField label={label} hint={hint} maxLength={max} autoComplete="off" readOnly={unsure} value={buyer[c]} onChange={(e) => set({ [c]: e.target.value })} />;
  const kept = ["cancelled_part", "cancelled_late", "cancelled_by_us"].includes(String(booking["state"]));
  const mail = str(booking["email"]);
  const on = yes(company["invoice_sent_on"] ?? true);
  const save = () => void saving.run(async () => {
    if (!unsure) {
      const heard = await checkInvoice(port, booking, buyer);
      const fresh = !heard.hints.every((h) => said.hints.some((shown) => same(shown, h)));
      setSaid(heard);
      if (heard.reasons.length > 0 || fresh) return;
    }
    try {
      await writeInvoice(port, booking, buyer, key);
    } catch (error) {
      // Refused, so there is none under this key: what is put right is a new one.
      if (refusalOf(error) !== null) setKey(newKey());
      changed();
      throw error;
    }
    // The invoice is out: whether the booking keeps the address too is no reason to say it failed.
    await keepBuyer(port, booking, buyer).catch(() => undefined);
    tell(t("pays.inv.written"));
    changed();
    onClose();
  });
  // Beside the button that was pressed: the sheet is longer than most screens.
  const told = useRef<HTMLDivElement>(null);
  useEffect(() => { if (saving.failed || said.reasons.length + said.hints.length > 0) told.current?.scrollIntoView({ block: "nearest" }); }, [said, saving.failed]);
  const lacks = buyer.name.trim() === "";
  return (
    <Sheet title={t("pays.inv.write")} onClose={onClose} foot={<div className="row wrap"><Btn kind="main" icon="file-text" busy={saving.busy} disabled={lacks} onClick={save}>{t("pays.inv.writeSum", { m: coins.text(num(booking["billable"]) ?? 0) })}</Btn><Btn onClick={onClose}>{t("common.close")}</Btn></div>}>
      {before.length > 0 ? <Say tone="warn" icon="file-text" title={t("pays.inv.already", { d: f.day(new Date(before[0]!.madeAt).toISOString()) })} act={<a className="btn" href={before[0]!.url} target="_blank" rel="noopener noreferrer">{t("pays.inv.open")}</a>}>{t("pays.inv.alreadySub")}</Say> : null}
      {kept ? <p>{t("pays.inv.forKept")}</p> : null}
      <Choose label={t("pays.inv.who")} value={buyer.business ? "business" : "private"} onPick={(v) => set(v === "business" ? { business: true, name: str(booking["company"]) ?? "", taxId: buyer.taxId || (str(booking["tax_id"]) ?? "") } : { business: false, name: str(booking["buyer_name"]) ?? "" })} list={[{ value: "private", label: t("pays.inv.private") }, { value: "business", label: t("pays.inv.business") }]} />
      {field("name", t(buyer.business ? "pays.inv.company" : "pays.inv.name"), 160)}
      {field("street", t("pays.inv.street"), 160)}
      <div className="m-place">{field("postcode", t("pays.inv.postcode"), 20)}{field("town", t("pays.inv.town"), 120)}</div>
      <CountryField value={buyer.country} onChange={(country) => set({ country })} />
      {buyer.business ? <>{field("taxId", t("pays.inv.taxId"), 40, t("common.optional"))}{field("order", t("pays.inv.order"), 60, t("common.optional"))}</> : null}
      {buyer.business || named || buyer.reference !== "" ? field("reference", t("pays.inv.reference"), 100, t("pays.inv.referenceHint")) : null}
      <p className="mut">{mail === null ? t("pays.inv.noMail") : on ? rich("pays.inv.mails", { a: <bdi dir="ltr">{mail}</bdi> }) : t("pays.inv.mailOff")} {t("pays.inv.final")}</p>
      <div className="col m-told" ref={told}>
        <Failed saving={saving} onRetry={save}>{tooLate(refusalOf(saving.error)?.code) ? t("pays.quicker") : undefined}</Failed>
        {said.reasons.length > 0 ? <Say tone="danger" icon="circle-x" title={t("refused.heldBack")}><SaidList said={said.reasons} />{said.reasons.some((r) => r.about === "settings") ? t("refused.heldSettings") : null}</Say> : null}
        {said.hints.length > 0 ? <Say tone="warn" icon="triangle-alert" title={t("pays.inv.look")}><SaidList said={said.hints} />{said.reasons.length > 0 ? null : t("pays.inv.lookSub")}</Say> : null}
      </div>
    </Sheet>
  );
}

/** A credit note, or the whole invoice taken back: both with the reason, which stands on the paper. */
function Undo({ port, open, onClose }: { port: StaffPort; open: Exclude<Open, { what: "write" }>; onClose: () => void }) {
  const { t } = useI18n();
  const coins = useCoins(port);
  const saving = useSaving();
  const { invoice } = open;
  const most = saysNow(invoice);
  const off = open.what === "off";
  const [text, setText] = useState(() => (off && open.much > 0 ? coins.typed(Math.min(open.much, most)) : ""));
  const [reason, setReason] = useState("");
  const [key, setKey] = useState(newKey);
  const unsure = saving.failed && refusalOf(saving.error) === null;
  const amount = coins.above(text);
  const wrong = text.trim() === "" ? undefined : amount === null || amount < 0 ? t("req.badAmount") : amount > most ? t("pays.inv.most", { m: coins.text(most) }) : undefined;
  const number = str(invoice["number"]) ?? "";
  const save = () => void saving.run(async () => {
    try {
      if (off) await takeOff(port, invoice, amount!, reason, key);
      else await takeBack(port, invoice, reason);
    } catch (error) {
      if (refusalOf(error) !== null) setKey(newKey());
      changed();
      throw error;
    }
    tell(t(off ? "pays.inv.offDone" : "pays.inv.backDone"));
    changed();
    onClose();
  });
  return (
    <Sheet title={t(off ? "pays.inv.offTitle" : "pays.inv.backTitle", { n: number })} onClose={onClose} foot={<div className="row wrap"><Btn kind="main" busy={saving.busy} disabled={reason.trim() === "" || (off && (amount === null || wrong !== undefined))} onClick={save}>{t(off ? "pays.inv.offDo" : "pays.inv.takeBack")}</Btn><Btn onClick={onClose}>{t("common.close")}</Btn></div>}>
      <Failed saving={saving} onRetry={save}>{tooLate(refusalOf(saving.error)?.code) ? t("pays.quicker") : undefined}</Failed>
      <p>{t(off ? "pays.inv.offSub" : "pays.inv.backSub")}</p>
      {off ? <TextField label={t("pays.howMuch")} mono inputMode="decimal" autoComplete="off" readOnly={unsure} value={text} hint={t("pays.inv.most", { m: coins.text(most) })} error={wrong} onChange={(e) => setText(e.target.value)} /> : null}
      <TextArea label={t("pays.inv.why")} hint={t("pays.inv.whyHint")} rows={2} maxLength={300} readOnly={unsure} value={reason} onChange={(e) => setReason(e.target.value)} />
    </Sheet>
  );
}
