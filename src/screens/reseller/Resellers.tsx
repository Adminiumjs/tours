/** Who sells for the company: how the money goes, their share, and where their statement is sent. */
import { useState } from "react";

import "../money/shared.css";
import "./reseller.css";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { Failed, useKept, useSaving } from "../../components/saving.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Btn, Chip, Choose, Empty, Say, SelectField, TextField, Tick } from "../../components/ui.tsx";
import { num, str, yes, type Row } from "../../data/rows.ts";
import { numberText } from "../../i18n/format.ts";
import { Comma, Run, useI18n } from "../../i18n/index.tsx";
import { LANGUAGES } from "../../i18n/languages.ts";
import { Page } from "../../staff/Frame.tsx";
import { refusalOf, type StaffPort } from "../../staff/port.ts";
import { codeFor, mayChangeWay, readResellers, saveReseller } from "../../staff/ports/money.ts";
import { payees } from "../../staff/ports/office.ts";
import { changed, goStaff, tell, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { useTyped } from "../office/fields.tsx";
import { Open, useLang } from "../office/parts.tsx";
import { useShare } from "./parts.ts";

const KINDS = ["hotel", "tourist_office", "site", "other"] as const;

export default function Resellers({ port, rest }: ScreenProps) {
  const { t } = useI18n();
  const share = useShare();
  const version = useStaff((s) => s.version);
  const read = useKept(useAsync(() => readResellers(port), [port, version]));
  if (read.status === "error") return <Page title={t("nav.resellers")}><NotRead error={read.error} onRetry={read.reload} /></Page>;
  if (read.status !== "ready") return <Page title={t("nav.resellers")}><Loading /></Page>;
  const rows = [...read.value].sort((a, b) => Number(yes(b["active"])) - Number(yes(a["active"])));
  const add = port.me().can("resellers", "create") ? <Btn icon="plus" onClick={() => goStaff("resellers", "new")}>{t("res.add")}</Btn> : undefined;
  const one = rest === "new" ? null : rows.find((r) => r["id"] === rest);
  return (
    <Page title={t("nav.resellers")} actions={add} className="o-form">
      {rows.length === 0 ? <Empty act={add}><b>{t("res.none")}</b><br />{t("res.noneSub")}</Empty> : (
        <ul className="rule m-sellers">
          {rows.map((r) => (
            <li key={String(r["id"])}>
              <Open onOpen={() => goStaff("resellers", String(r["id"]))} right={yes(r["active"]) ? undefined : <Chip icon="ban">{t("res.off")}</Chip>}>
                <b>{str(r["name"])}</b><Comma />{t(`res.kind.${String(r["kind"]) as "hotel"}`)}<br />
                <span className="mut"><Run>{share(r)}{str(r["email"]) === null ? t("res.noMail") : null}</Run></span>
              </Open>
            </li>
          ))}
        </ul>
      )}
      {rest === null || one === undefined ? null : <Form key={rest} port={port} row={one} all={rows} onClose={() => goStaff("resellers")} />}
    </Page>
  );
}

function Form({ port, row, all, onClose }: { port: StaffPort; row: Row | null; all: readonly Row[]; onClose: () => void }) {
  const { t, locale } = useI18n();
  const lang = useLang();
  const saving = useSaving();
  const id = row === null ? null : String(row["id"]);
  const [v, set] = useTyped({
    name: str(row?.["name"]) ?? "", kind: (str(row?.["kind"]) ?? "hotel") as (typeof KINDS)[number], email: str(row?.["email"]) ?? "", language: str(row?.["language"]) ?? ((LANGUAGES as readonly string[]).includes(locale) ? locale : "en-US"),
    collects: (str(row?.["collects"]) ?? "us") as "us" | "them", percent: row === null ? "15" : numberText(locale, num(row["percent"]) ?? 0), code: str(row?.["code"]) ?? "", payee: str(row?.["payee_code"]) ?? "", active: row === null || yes(row["active"]),
  });
  const [pressed, setPressed] = useState(false);
  const free = useAsync(async () => ({ way: id === null || (await mayChangeWay(port, id)), payees: await payees(port) }), [port, id]);
  const way = free.status !== "ready" || free.value.way;
  const earners = free.status === "ready" ? free.value.payees : null;
  const typed = v.percent.trim().replace(",", ".");
  const percent = /^\d{1,3}(\.\d{1,2})?$/.test(typed) && Number(typed) <= 100 ? Number(typed) : null;
  const mail = v.email.trim() === "" || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email.trim());
  const code = v.code.trim().toUpperCase().replace(/[^A-Z0-9]/g, "") || codeFor(v.name, all.flatMap((r) => str(r["code"]) ?? []));
  const twice = all.some((r) => r["id"] !== id && str(r["code"]) === code);
  const ok = v.name.trim() !== "" && percent !== null && mail && !twice;
  const save = () => {
    setPressed(true);
    if (!ok) return;
    void saving.run(async () => {
      await saveReseller(port, id, {
        name: v.name.trim(), kind: v.kind, email: v.email.trim() === "" ? null : v.email.trim().toLowerCase(), language: v.language, percent, code, active: v.active,
        ...(way && free.status === "ready" ? { collects: v.collects } : {}), ...(earners === null ? {} : { payee_code: v.payee === "" ? null : v.payee }),
      });
      tell(t("res.saved"));
      changed();
      onClose();
    });
  };
  const taken = refusalOf(saving.error)?.code === "UNIQUE_VIOLATION" || refusalOf(saving.error)?.code === "CONFLICT";
  return (
    <Sheet title={row === null ? t("res.add") : v.name} onClose={onClose} foot={<div className="row wrap"><Btn kind="main" busy={saving.busy} onClick={save}>{t("common.save")}</Btn><Btn onClick={onClose}>{t("common.close")}</Btn></div>}>
      <Failed saving={saving}>{taken ? t("res.codeTaken") : undefined}</Failed>
      <TextField label={t("desk.name")} value={v.name} maxLength={120} autoComplete="off" error={pressed && v.name.trim() === "" ? t("req.needName") : undefined} onChange={(e) => set({ name: e.target.value })} />
      <SelectField label={t("res.kind")} value={v.kind} options={KINDS.map((k) => ({ value: k, label: t(`res.kind.${k}`) }))} onChange={(e) => set({ kind: e.target.value as "hotel" })} />
      <Choose label={t("res.whoTakes")} stack value={v.collects} onPick={(collects) => { if (way) set({ collects }); }} list={[{ value: "us", label: t("res.weTake"), sub: t("res.weTakeSub") }, { value: "them", label: t("res.theyTake"), sub: t("res.theyTakeSub") }]} />
      {way ? null : <Say tone="info" icon="lock">{t("res.wayLocked")}</Say>}
      <TextField label={t("res.percent")} inputMode="decimal" value={v.percent} hint={t("res.percentHint")} error={percent === null ? t("res.percentBad") : undefined} onChange={(e) => set({ percent: e.target.value })} />
      <TextField label={t("desk.mail")} type="email" value={v.email} maxLength={254} autoComplete="off" hint={t("res.mailHint")} error={mail ? undefined : t("res.mailBad")} onChange={(e) => set({ email: e.target.value })} />
      <SelectField label={t("desk.mailsIn")} value={v.language} options={LANGUAGES.map((l) => ({ value: l, label: lang(l) }))} onChange={(e) => set({ language: e.target.value })} />
      <TextField label={t("res.code")} mono value={v.code} maxLength={32} autoComplete="off" placeholder={v.name.trim() === "" ? undefined : code} hint={t("res.codeHint")} error={twice ? t("res.codeTaken") : undefined} onChange={(e) => set({ code: e.target.value })} />
      {earners === null ? null : <SelectField label={t("res.earnings")} value={v.payee} hint={t("res.earningsHint")} options={[{ value: "", label: t("desk.nobody") }, ...earners.map((e) => ({ value: str(e["code"]) ?? "", label: str(e["name"]) ?? "" }))]} onChange={(e) => set({ payee: e.target.value })} />}
      <Tick on={v.active} onChange={(active) => set({ active })} label={t("res.active")} sub={t("res.activeSub")} />
    </Sheet>
  );
}
