/** The drafts of the legal texts: read here, copied from here, and published by nobody but the owner, in Adminium. */
import { useState } from "react";

import { Btn, SelectField, TextArea } from "../../components/ui.tsx";
import type { Row } from "../../data/rows.ts";
import { dirFor, useI18n } from "../../i18n/index.tsx";
import { LANGUAGES } from "../../i18n/languages.ts";
import { draftFor, DRAFTS, type DraftKind } from "../../legal/drafts.ts";
import { useLang } from "../office/parts.tsx";

const KINDS: readonly DraftKind[] = ["legal_notice", "privacy", "terms", "accessibility"];
export function Drafts({ company }: { company: Row }) {
  const { t, locale } = useI18n();
  const lang = useLang();
  const [kind, setKind] = useState<DraftKind | "">("");
  const [language, setLanguage] = useState(locale);
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  const text = kind === "" ? "" : draftFor(kind, language, company);
  const copy = () => void Promise.resolve().then(() => navigator.clipboard.writeText(text)).then(() => setCopied("yes"), () => setCopied("no"));
  return (
    <fieldset className="col">
      <legend className="lbl">{t("set.drafts")}</legend>
      <p className="mut">{t("set.draftsSub")}</p>
      <div className="set-pair">
        <SelectField label={t("set.draftWhich")} value={kind} options={[{ value: "", label: t("setup.pick") }, ...KINDS.map((k) => ({ value: k, label: t(`legal.${k}`) }))]} onChange={(e) => { setKind(e.target.value as DraftKind | ""); setCopied(null); }} />
        <SelectField label={t("set.textIn")} value={language} options={LANGUAGES.filter((l) => DRAFTS.some((d) => d.language === l)).map((l) => ({ value: l, label: lang(l) }))} onChange={(e) => { setLanguage(e.target.value); setCopied(null); }} />
      </div>
      {kind === "" ? null : (
        <>
          <TextArea label={t(`legal.${kind}`)} value={text} rows={14} readOnly lang={language} dir={dirFor(language)} />
          <div><Btn icon={copied === "yes" ? "check" : "copy"} onClick={copy}>{t(copied === "yes" ? "set.copied" : "set.copy")}</Btn></div>
          {copied === "no" ? <p className="wrn" role="alert">{t("set.copyNot")}</p> : null}
        </>
      )}
    </fieldset>
  );
}
