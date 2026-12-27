/** What the pages of the set-up share: a way into Adminium itself, a question before something goes, a list whose rows open. */
import { useState, type ReactNode } from "react";

import "./setup.css";
import "../office/office.css";

import { Failed, type useSaving } from "../../components/saving.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Photos } from "../../components/Photos.tsx";
import { Btn, classes, Field, Icon, SelectField, TextArea } from "../../components/ui.tsx";
import { str } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { LANGUAGES } from "../../i18n/languages.ts";
import type { StaffPort } from "../../staff/port.ts";
import { Open, useLang } from "../office/parts.tsx";

/** As much of an address as a typo gives away; Adminium itself looks closer. */
export const MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const CURRENCIES = ["EUR", "GBP", "CHF", "DKK", "SEK", "NOK", "ISK", "PLN", "CZK", "HUF", "RON", "TRY", "USD", "CAD", "MXN", "BRL", "AUD", "NZD", "JPY", "KRW", "CNY", "TWD", "HKD", "SGD", "THB", "IDR", "VND", "INR", "AED", "SAR", "EGP", "MAD", "TND", "ZAR", "KES"] as const;
const COUNTRIES = ["DE", "AT", "CH", "LI", "LU", "BE", "NL", "FR", "MC", "IT", "ES", "PT", "IE", "GB", "DK", "SE", "NO", "FI", "IS", "EE", "LV", "LT", "PL", "CZ", "SK", "HU", "SI", "HR", "RO", "BG", "GR", "CY", "MT", "TR", "US", "CA", "MX", "BR", "AR", "CL", "PE", "CO", "CR", "AU", "NZ", "JP", "KR", "CN", "TW", "HK", "SG", "TH", "VN", "ID", "MY", "PH", "IN", "NP", "LK", "AE", "SA", "QA", "JO", "EG", "MA", "TN", "KE", "TZ", "ZA", "NA"] as const;
export function countryName(locale: string, code: string): string {
  try { return new Intl.DisplayNames([locale], { type: "region" }).of(code) ?? code; } catch { return code; }
}
/** Where the company is. Nobody guesses it: what guests read of their rights hangs on it. */
export function CountryField({ value, hint, error, onChange }: { value: string; hint?: string; error?: string; onChange: (code: string) => void }) {
  const { t, locale } = useI18n();
  const country = (code: string) => countryName(locale, code);
  const codes = [...new Set([value, ...COUNTRIES])].filter((c) => c !== "").sort((a, b) => country(a).localeCompare(country(b), locale));
  return <SelectField label={t("set.f.country")} hint={hint} error={error} autoComplete="country" value={value} options={[...(value === "" ? [{ value: "", label: t("setup.pick") }] : []), ...codes.map((c) => ({ value: c, label: country(c) }))]} onChange={(e) => onChange(e.target.value)} />;
}
/** Something set in Adminium itself, in a tab of its own: this page waits. */
export const Out = ({ href, children }: { href: string; children: ReactNode }) => <a className="btn" href={href} target="_blank" rel="noopener"><Icon name="external-link" /><span>{children}</span></a>;
export function Ask({ title, text, label, saving, onYes, onClose }: { title: string; text: ReactNode; label: string; saving: ReturnType<typeof useSaving>; onYes: () => void; onClose: () => void }) {
  const { t } = useI18n();
  return (
    <Sheet title={title} onClose={onClose} foot={<><Btn kind="main" busy={saving.busy} onClick={onYes}>{label}</Btn><Btn kind="quiet" onClick={onClose}>{t("common.cancel")}</Btn></>}>
      <p>{text}</p>
      <Failed saving={saving} />
    </Sheet>
  );
}

/** What is there, each opening its own form; what is not used any more stands last and pale. */
export const Rows = ({ rows }: { rows: readonly { key: string; title: ReactNode; sub: ReactNode; pale?: boolean; right?: ReactNode; onOpen: () => void }[] }) => (
  <ul className="rule set-rows">
    {rows.map((r) => <li key={r.key} className={classes(r.pale === true && "set-pale")}><Open onOpen={r.onOpen} right={r.right}><b>{r.title}</b><br /><span className="mut">{r.sub}</span></Open></li>)}
  </ul>
);
export const DateField = ({ label, value, min, hint, error, onChange }: { label: string; value: string; min?: string; hint?: string; error?: string; onChange: (v: string) => void }) => (
  <Field label={label} hint={hint} error={error}>{(p) => <input type="date" {...p} value={value} min={min} onChange={(e) => onChange(e.target.value)} />}</Field>
);

export type Texts = Record<string, string>;
/** A text in several languages as the row holds it. */
export function textsOf(v: unknown): Texts {
  let all: unknown = v;
  if (typeof v === "string") {
    try {
      all = JSON.parse(v);
    } catch {
      return str(v) === null ? {} : { "en-US": v };
    }
  }
  return typeof all === "object" && all !== null ? Object.fromEntries(Object.entries(all).filter((x): x is [string, string] => typeof x[1] === "string" && x[1].trim() !== "")) : {};
}
/** Null where nothing is written: then the app's own sentence stands there. */
export const textsToSave = (all: Texts): Texts | null => {
  const kept = Object.entries(all).filter(([, v]) => v.trim() !== "").map(([k, v]) => [k, v.trim()]);
  return kept.length === 0 ? null : Object.fromEntries(kept);
};
/** One text, a language at a time: the page shows a guest theirs, and English to whoever's is missing. */
export function TextsField({ label, hint, value, rows = 3, onChange }: { label: string; hint?: string; value: Texts; rows?: number; onChange: (v: Texts) => void }) {
  const { t, locale, inside } = useI18n();
  const lang = useLang();
  const [at, setAt] = useState<string>(() => Object.keys(value).find((l) => l.split("-")[0] === locale.split("-")[0]) ?? Object.keys(value)[0] ?? LANGUAGES.find((l) => l === locale) ?? "en-US");
  const name = (l: string) => (l === "zh-CN" ? t("set.chineseCn") : l === "zh-TW" ? t("set.chineseTw") : lang(l));
  const all = [...new Set([...LANGUAGES, ...Object.keys(value)])];
  return (
    <div className="set-texts">
      <TextArea label={label} hint={hint} rows={rows} maxLength={1000} lang={at} dir="auto" value={value[at] ?? ""} onChange={(e) => onChange({ ...value, [at]: e.target.value })} />
      <SelectField label={t("set.textIn")} value={at} options={all.map((l) => ({ value: l, label: name(l) + ((value[l] ?? "").trim() === "" ? "" : inside(t("set.written"))) }))} onChange={(e) => setAt(e.target.value)} />
    </div>
  );
}

export interface Picture {
  kept: unknown;
  files: readonly File[];
}
/** One picture: the one that is there, or another in its place. */
export function PictureField({ port, label, value, onChange }: { port: StaffPort; label: string; value: Picture; onChange: (v: Picture) => void }) {
  const { t } = useI18n();
  const url = port.fileUrl(value.kept);
  return (
    <div className="col set-picture">
      <p className="lbl">{label}</p>
      {url === null ? null : <div className="shots"><figure><img src={url} alt={label} /><button type="button" className="btn sq" aria-label={t("set.dropPicture")} onClick={() => onChange({ ...value, kept: null })}><Icon name="x" size={20} /></button></figure></div>}
      <Photos files={value.files} onChange={(files) => onChange({ ...value, files })} max={url === null ? 1 : 0} />
    </div>
  );
}
/** Sends a new picture and says what its column then holds; undefined when nothing about it changed. */
export async function pictureToSave(port: StaffPort, table: string, column: string, was: unknown, { kept, files }: Picture, id?: string): Promise<Record<string, unknown>> {
  const [file] = files;
  if (file !== undefined) return { [column]: await port.upload(table, column, file, file.name, id) };
  return str(kept) === str(was) ? {} : { [column]: str(kept) };
}
