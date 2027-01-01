/** What the company decided once: who it is, the money, the times, the words guests read, which messages go, and its page. */
import { useState, type ReactNode } from "react";

import { hrefOf } from "../../app/address.ts";
import type { ScreenProps } from "../../app/staffScreens.ts";
import { Failed, useKept, useSaving } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Btn, classes, Go, Icon, Say, SelectField, TextField, Tick, type IconName } from "../../components/ui.tsx";
import { num, str, yes, type Row } from "../../data/rows.ts";
import { Comma, Run, Stop, useI18n } from "../../i18n/index.tsx";
import { Page } from "../../staff/Frame.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { readSettings, saveSettings } from "../../staff/ports/figures.ts";
import { goStaff, tell, useStaff } from "../../staff/state.ts";
import { refresh } from "../../staff/enter.ts";
import { useAsync } from "../../state/useAsync.ts";
import { useMedia } from "../../state/useMedia.ts";
import { useCoins } from "../../i18n/coins.ts";
import { whole } from "../office/fields.tsx";
import { Pills } from "../office/parts.tsx";
import { Drafts } from "./Drafts.tsx";
import { CountryField, CURRENCIES, MAIL, Out, PictureField, pictureToSave, TextsField, textsOf, textsToSave, type Picture, type Texts } from "./parts.tsx";
import { Website } from "./Website.tsx";

const PARTS = ["company", "money", "times", "words", "messages", "page"] as const;
type Part = (typeof PARTS)[number];
const ICONS_OF: Record<Part, IconName> = { company: "store", money: "wallet", times: "clock", words: "file-text", messages: "mail", page: "globe" };
/** Whole numbers with their bounds, as Adminium holds them. */
const TIMES = {
  weeks_ahead: [1, 52], close_hours: [0, 8760], decide_hours: [0, 8760], ask_hours: [0, 8760], remind_hours: [0, 168], choose_hours: [0, 336], offer_hours: [0, 720], desk_offer_hours: [0, 48], hold_minutes: [5, 120], settle_hours: [0, 168],
} as const;
const TEXTS = ["weather_text", "minimum_text", "ack_text"] as const;
const MAILS = {
  guests: ["offer", "transfer_how", "transfer_reminder", "lapsed", "payment_received", "day_before", "changed", "choose_reminder", "moved", "money_back", "invoice_sent", "credit_note", "waitlist_joined", "request_received", "request_declined", "review_ask"],
  others: ["guide_changed", "guide_tomorrow", "part_ask", "part_off", "reseller_off"],
} as const;

export default function Settings({ port, rest }: ScreenProps) {
  const { t } = useI18n();
  const narrow = useMedia("(max-width: 899px)");
  const version = useStaff((s) => s.version);
  const read = useKept(useAsync(async () => {
    const [row, money] = await Promise.all([readSettings(port), port.money()]);
    return { row: row ?? {}, money };
  }, [port, version]));
  if (rest === "website") return <Website port={port} />;
  const part = PARTS.find((p) => p === rest) ?? (narrow ? null : "company");
  const menu = (
    <nav className="set-menu" aria-label={t("nav.settings")}>
      <ul className="rule set-rows">
        {PARTS.map((p) => <li key={p}><Go href={hrefOf("settings", p)} onGo={() => goStaff("settings", p)} aria-current={p === part ? "page" : undefined} className="set-later"><Icon name={ICONS_OF[p]} size={22} /><span><b>{t(`set.part.${p}`)}</b><br /><span className="mut">{t(`set.partSub.${p}`)}</span></span><Icon name="chevron-right" size={18} /></Go></li>)}
      </ul>
    </nav>
  );
  return (
    <Page title={part !== null && narrow ? t(`set.part.${part}`) : t("nav.settings")} onBack={narrow && part !== null ? () => goStaff("settings") : undefined}>
      {part === null ? menu : (
        <div className={classes("set-split", narrow && "one")}>
          {narrow ? null : menu}
          {read.status === "loading" ? <Loading /> : read.status === "error" ? <NotRead error={read.error} onRetry={read.reload} /> : <Form key={part} port={port} part={part} row={read.value.row} money={read.value.money} />}
        </div>
      )}
    </Page>
  );
}

interface FormProps {
  port: StaffPort;
  part: Part;
  row: Row;
  money: { currency: string | null; mayChange: boolean };
}
function Form({ port, part, row, money }: FormProps) {
  const { t, locale, said } = useI18n();
  const coins = useCoins(port);
  const saving = useSaving();
  // On a phone the part is the page, and its name the first heading.
  const Sub = useMedia("(max-width: 899px)") ? "h2" : "h3";
  /** Only what was changed: somebody else may be at another part of the same row. */
  const [draft, setDraft] = useState<Record<string, unknown>>({});
  const [logo, setLogo] = useState<Picture>({ kept: row["logo"] ?? null, files: [] });
  const [currency, setCurrency] = useState(money.currency ?? "");
  const [tried, setTried] = useState(false);
  const set = (patch: Record<string, unknown>) => setDraft((d) => ({ ...d, ...patch }));
  const text = (c: string): string => (c in draft ? String(draft[c]) : (str(row[c]) ?? ""));
  const flag = (c: string): boolean => (c in draft ? draft[c] === true : yes(row[c]));
  const problems: Record<string, string> = {};
  const patch: Row = {};
  for (const [c, v] of Object.entries(draft)) {
    if (typeof v === "boolean") patch[c] = v;
    else if ((TEXTS as readonly string[]).includes(c)) patch[c] = textsToSave(v as Texts);
    else if (c in TIMES || c === "transfer_days") {
      const [a, b] = c === "transfer_days" ? [1, 60] : TIMES[c as keyof typeof TIMES];
      const value = whole(String(v), a, b);
      if (value === null) problems[c] = t("set.wholeNumber", { a, b });
      else patch[c] = value;
    } else if (c === "invoice_first_number") {
      const value = whole(String(v), 1, 999_999_999);
      if (value === null) problems[c] = t("set.wholeNumber", { a: 1, b: 999_999_999 });
      else patch[c] = value;
    } else if (c === "refund_limit") {
      const value = String(v).trim() === "" ? null : coins.read(String(v));
      if (value === null && String(v).trim() !== "") problems[c] = t("fig.badAmount");
      else patch[c] = value;
    } else patch[c] = String(v).trim() === "" ? null : String(v).trim();
  }
  if (part === "company") {
    if (text("name").trim() === "") problems["name"] = t("setup.needed");
    if (text("email").trim() !== "" && !MAIL.test(text("email").trim())) problems["email"] = t("setup.badMail");
    if (!/^[A-Za-z]{2}$/.test(text("country"))) problems["country"] = t("setup.needed");
    if (("invoice_prefix" in draft || "credit_prefix" in draft) && text("invoice_prefix").trim() === text("credit_prefix").trim()) problems["credit_prefix"] = t("set.samePrefix");
  }
  // Whoever agreed did so to the sentence that stood there: a new sentence is a new version.
  if ("ack_text" in patch) patch["ack_version"] = (num(row["ack_version"]) ?? 1) + 1;
  const newMoney = part === "money" && currency !== "" && currency !== (money.currency ?? "");
  const dirty = Object.keys(draft).length > 0 || logo.files.length > 0 || str(logo.kept) !== str(row["logo"]) || newMoney;
  const save = () => {
    setTried(true);
    if (Object.keys(problems).length > 0) return;
    void saving.run(async () => {
      if (newMoney) await port.setCurrency(currency);
      await saveSettings(port, { ...patch, ...(newMoney ? { currency } : {}), ...(part === "company" ? await pictureToSave(port, "settings", "logo", row["logo"], logo, str(row["id"]) ?? undefined) : {}) });
    }).then((ok) => {
      if (!ok) return;
      setDraft({});
      setLogo((l) => ({ ...l, files: [] }));
      setTried(false);
      tell(t("programs.saved"));
      void refresh(port);
    });
  };
  const err = (c: string) => (tried || c in TIMES ? problems[c] : undefined);
  const field = (c: string, more: { hint?: string; type?: string; mono?: boolean; numeric?: boolean; max?: number; complete?: string } = {}) => (
    <TextField label={t(`set.f.${c}` as "set.f.name")} hint={more.hint} error={err(c)} type={more.type} mono={more.mono} inputMode={more.numeric === true ? "numeric" : undefined} autoComplete={more.complete ?? "off"} maxLength={more.max ?? 160} value={text(c)} onChange={(e) => set({ [c]: e.target.value })} />
  );
  const tick = (c: string, sub = true) => <Tick on={flag(c)} onChange={(on) => set({ [c]: on })} label={t(`set.f.${c}` as "set.f.name")} sub={sub ? t(`set.h.${c}` as "set.h.tax_id") : undefined} />;
  const forms: Record<Part, () => ReactNode> = {
    company: () => {
      return (
        <>
          <div className="set-pair">{field("name", { max: 120, complete: "organization" })}{field("tax_id", { max: 40, hint: t("set.h.tax_id") })}{field("street", { complete: "street-address" })}{field("city")}
            <CountryField value={text("country").toUpperCase()} hint={t("setup.countryHint")} error={err("country")} onChange={(country) => set({ country })} />
            {field("phone", { type: "tel", max: 40 })}{field("email", { type: "email", max: 254 })}</div>
          <PictureField port={port} label={t("set.f.logo")} value={logo} onChange={setLogo} />
          {tick("small_trader")}
          {port.addOns().includes("invoices") ? <><div><Sub className="set-sub">{t("pays.inv")}</Sub><p className="mut">{t("set.invoicesSub")}</p></div><div className="set-pair">{field("invoice_prefix", { max: 12, mono: true })}{field("credit_prefix", { max: 12, mono: true })}{field("invoice_first_number", { numeric: true, max: 9, hint: t("set.h.invoice_first_number") })}</div></> : null}
        </>
      );
    },
    money: () => {
      const names = new Intl.DisplayNames([locale], { type: "currency" });
      const codes = [...new Set([port.currency(), ...CURRENCIES])];
      return (
        <>
          {money.mayChange ? <SelectField label={t("setup.currency")} hint={t("set.currencyHint")} value={currency} options={[...(currency === "" ? [{ value: "", label: t("setup.pick") }] : []), ...codes.map((c) => ({ value: c, label: said(c, names.of(c) ?? c) }))]} onChange={(e) => setCurrency(e.target.value)} /> : <p><b>{t("setup.currency")}</b><br /><Run><Stop>{port.currency()}<Comma />{names.of(port.currency())}</Stop><span className="mut">{t("set.currencyAdmin")}</span></Run></p>}
          <div><Sub className="set-sub">{t("set.transfer")}</Sub><p className="mut">{t("set.transferSub")}</p></div>
          <div className="set-pair">{field("transfer_holder", { max: 120 })}{field("transfer_iban", { max: 40, mono: true })}{field("transfer_bic", { max: 16, mono: true })}{field("transfer_days", { numeric: true })}</div>
          <TextField label={t("set.f.refund_limit", { sign: coins.sign })} hint={t("set.h.refund_limit")} error={err("refund_limit")} mono inputMode="decimal" autoComplete="off" value={"refund_limit" in draft ? String(draft["refund_limit"]) : num(row["refund_limit"]) === null ? "" : coins.typed(num(row["refund_limit"])!)} onChange={(e) => set({ refund_limit: e.target.value })} />
          {tick("vouchers_on")}
          <p><Out href="/studio/payments">{t("set.toPayments")}</Out></p>
        </>
      );
    },
    times: () => <><p className="mut">{t("set.timesSub")}</p><div className="set-pair">{(Object.keys(TIMES) as (keyof typeof TIMES)[]).map((c) => <div key={c}>{field(c, { numeric: true, hint: t(`set.h.${c}` as "set.h.tax_id") })}</div>)}</div>{tick("guides_accept")}</>,
    words: () => <><p className="mut">{t("set.wordsSub")}</p>{TEXTS.map((c) => <TextsField key={c} label={t(`set.f.${c}`)} hint={t(`set.h.${c}`)} value={c in draft ? (draft[c] as Texts) : textsOf(row[c])} onChange={(v) => set({ [c]: v })} />)}<p><Out href="/studio/legal">{t("set.toLegal")}</Out></p></>,
    messages: () => (
      <>
        <p className="mut">{t("set.mailsSub")}</p>
        {(["guests", "others"] as const).map((g) => <fieldset key={g}><legend><Sub className="set-sub">{t(`set.mails.${g}`)}</Sub></legend><div className="set-ticks">{MAILS[g].filter((m) => port.addOns().includes("invoices") || (m !== "invoice_sent" && m !== "credit_note")).map((m) => <div key={m}>{tick(`${m}_on`, false)}</div>)}</div></fieldset>)}
        <fieldset><legend><Sub className="set-sub">{t("set.mails.texts")}</Sub></legend>{tick("texts_on")}</fieldset>
        <Say tone="info" icon="info">{t("set.mailsAlways")}</Say>
      </>
    ),
    page: () => (
      <>
        <Pills label={t("set.f.page_look")} list={(["line", "soft", "poster"] as const).map((v) => ({ value: v, label: t(`set.look.${v}`) }))} value={(text("page_look") || "line") as "line"} onPick={(v) => set({ page_look: v })} />
        <p className="mut">{t("set.lookSub")}</p>
        <Go href={hrefOf("settings", "website")} onGo={() => goStaff("settings", "website")} className="set-later alone"><Icon name="app-window" size={22} /><span><b>{t("setup.website")}</b><br /><span className="mut">{t("setup.websiteSub")}</span></span><Icon name="chevron-right" size={18} /></Go>
        <Drafts company={row} />
        <p><Out href="/studio/legal">{t("set.toLegal")}</Out></p>
      </>
    ),
  };
  return (
    <form className="col set-body" noValidate onSubmit={(e) => { e.preventDefault(); save(); }}>
      <h2 className="set-only">{t(`set.part.${part}`)}</h2>
      {forms[part]()}
      <Failed saving={saving} />
      {tried && Object.keys(problems).length > 0 ? <p className="bad" role="alert">{t("set.notYet")}</p> : null}
      <div className="row wrap set-save"><Btn kind="main" type="submit" busy={saving.busy} disabled={!dirty}>{t("common.save")}</Btn>{dirty ? <Btn kind="quiet" onClick={() => { setDraft({}); setLogo({ kept: row["logo"] ?? null, files: [] }); setCurrency(money.currency ?? ""); setTried(false); saving.clear(); }}>{t("set.undo")}</Btn> : null}</div>
    </form>
  );
}
