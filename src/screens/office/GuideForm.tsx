/** A guide's own row: how to reach them, what they speak and lead, the licence, and for whoever may see it the pay and the sign-in. */
import { useState } from "react";

import { useSaving } from "../../components/saving.tsx";
import { Btn, Field, SelectField, TextField, Tick } from "../../components/ui.tsx";
import { num, str, yes, type Row } from "../../data/rows.ts";
import { typed } from "../../i18n/format.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { lastToLead, newPayee, payees, setLeads, tieSignIn, type Plan } from "../../staff/ports/office.ts";
import { changed, goStaff, tell } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { Num, SaveRow, useTyped } from "./fields.tsx";
import { useLang } from "./parts.tsx";
import { amountTyped, dayPart, firstName, languagesOf, mayLead } from "./plan.ts";
import { GUIDED } from "./Program.tsx";

const PAYS = [["pay_tour", "guides.aTour"], ["pay_hour", "guides.anHour"], ["pay_guest", "guides.aGuest"]] as const;
/** Whoever is not on file in Earnings yet is put there with the save. */
const NEW = "new";
const orNull = (v: string): string | null => (v.trim() === "" ? null : v.trim());

export function GuideForm({ port, plan, guide }: { port: StaffPort; plan: Plan; guide: Row | null }) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const lang = useLang();
  const saving = useSaving();
  const me = port.me();
  const owner = me.roles.includes("owner");
  const person = me.can("guides", "create");
  const pay = guide === null ? owner : guide["pay_tour"] !== undefined && (owner || me.roles.includes("money"));
  const accounts = useAsync(() => (owner ? port.signIns() : Promise.resolve(null)), [port, owner]);
  const filed = useAsync(() => (pay ? payees(port) : Promise.resolve(null)), [port, pay]);
  const onFile = filed.status === "ready" ? filed.value ?? [] : [];
  const programs = plan.programs.filter((p) => p["state"] !== "ended");
  const company = useAsync(async () => yes((await port.rows("settings", { limit: 1 }))[0]?.["guides_accept"]), [port]);
  const [v, set] = useTyped({
    name: str(guide?.["name"]) ?? "", email: str(guide?.["email"]) ?? "", phone: str(guide?.["phone"]) ?? "", languages: languagesOf(guide ?? undefined),
    leads: programs.filter((p) => mayLead(guide?.["id"] ?? null, p["id"], plan.leads)).map((p) => String(p["id"])),
    no: str(guide?.["licence_no"]) ?? "", by: str(guide?.["licence_by"]) ?? "", until: dayPart(guide?.["licence_until"]),
    asks: guide === null ? null as boolean | null : yes(guide["asks"]), freelance: yes(guide?.["freelance"]), active: guide === null || yes(guide["active"]), account: str(guide?.["user_id"]) ?? "", payee: str(guide?.["payee_code"]) ?? "",
    pay_tour: typed(num(guide?.["pay_tour"]) ?? 0, locale), pay_hour: typed(num(guide?.["pay_hour"]) ?? 0, locale), pay_guest: typed(num(guide?.["pay_guest"]) ?? 0, locale),
  });
  const [tried, setTried] = useState(false);
  // The row that was made stays the one: a second try after a broken save goes on with it.
  const [made, setMade] = useState<string | null>(guide === null ? null : String(guide["id"]));
  const mailOk = v.email.trim() === "" || /^\S+@\S+\.\S+$/.test(v.email.trim());
  const all = { programs, guides: plan.guides, leads: plan.leads };
  const last = person ? lastToLead(made, v.leads, all) : [];
  const badPay = pay && PAYS.some(([c]) => amountTyped(v[c]) === null);
  const ok = (!person || (v.name.trim() !== "" && mailOk && last.length === 0)) && !badPay;
  const asks = v.asks ?? (company.status === "ready" && company.value);
  const back = () => (made === null ? goStaff("guides") : goStaff("guides", made));
  const save = () => {
    setTried(true);
    if (!ok) return;
    void saving.run(async () => {
      const values: Row = {
        ...(person ? { name: v.name.trim(), email: orNull(v.email), phone: orNull(v.phone), languages: v.languages, licence_no: orNull(v.no), licence_by: orNull(v.by), licence_until: orNull(v.until), freelance: v.freelance, active: v.active, ...(v.asks === null ? {} : { asks: v.asks }) } : {}),
        ...(pay ? Object.fromEntries(PAYS.map(([c]) => [c, amountTyped(v[c])])) : {}),
      };
      const row = made === null ? await port.save("guides", values) : await port.update("guides", made, values);
      const id = String(row["id"]);
      setMade(id);
      if (pay && v.payee !== (str(guide?.["payee_code"]) ?? "")) {
        const one = v.payee === NEW ? await newPayee(port, id, v.name.trim()) : onFile.find((x) => x["code"] === v.payee);
        await port.update("guides", id, { payee_id: one === undefined ? null : String(one["id"]), payee_code: one === undefined ? null : one["code"] });
      }
      if (person) await setLeads(port, id, v.leads, all);
      if (owner && v.account !== (str(guide?.["user_id"]) ?? "")) await tieSignIn(port, id, v.account === "" ? null : v.account);
      tell(t(guide === null ? "guides.added" : "programs.saved", { who: firstName(v.name.trim()) }));
      changed();
      goStaff("guides", id);
    });
  };
  const taken = new Set(plan.guides.filter((g) => g["id"] !== made).map((g) => str(g["user_id"])));
  const list = accounts.status === "ready" ? accounts.value : null;
  return (
    <form className="col o-narrow" onSubmit={(e) => { e.preventDefault(); save(); }}>
      {!person ? <p className="o-17"><b><bdi>{v.name}</bdi></b></p> : (
        <>
          <TextField label={t("guides.name")} maxLength={120} autoComplete="off" value={v.name} error={tried && v.name.trim() === "" ? t("programs.needsName") : undefined} onChange={(e) => set({ name: e.target.value })} />
          <div className="o-pair">
            <TextField label={t("guides.mail")} type="email" hint={t("guides.mailHint")} maxLength={254} autoComplete="off" value={v.email} error={tried && !mailOk ? t("guides.mailBad") : undefined} onChange={(e) => set({ email: e.target.value })} />
            <TextField label={t("guides.phone")} type="tel" maxLength={40} autoComplete="off" value={v.phone} onChange={(e) => set({ phone: e.target.value })} />
          </div>
          <fieldset><legend className="lbl">{t("guides.speaks")}</legend><div className="o-pills">{GUIDED.map((l) => <Btn key={l} className={v.languages.includes(l) ? "pill on" : "pill"} aria-pressed={v.languages.includes(l)} onClick={() => set({ languages: v.languages.includes(l) ? v.languages.filter((x) => x !== l) : [...v.languages, l] })}>{lang(l)}</Btn>)}</div></fieldset>
          {programs.length === 0 ? null : <fieldset><legend className="lbl">{t("guides.mayLead")}</legend><div className="col">{programs.map((p) => { const id = String(p["id"]); return <Tick key={id} on={v.leads.includes(id)} onChange={(on) => set({ leads: on ? [...v.leads, id] : v.leads.filter((x) => x !== id) })} label={<bdi>{str(p["name"])}</bdi>} />; })}</div>{last.length === 0 ? null : <p className="bad" role="alert">{t("guides.lastOne", { tours: last.map((p) => str(p["name"])).join(", ") })}</p>}</fieldset>}
          <div className="o-pair">
            <TextField label={t("guides.licenceNo")} hint={t("guides.licenceHint")} maxLength={60} value={v.no} onChange={(e) => set({ no: e.target.value })} />
            <TextField label={t("guides.licenceBy")} maxLength={120} value={v.by} onChange={(e) => set({ by: e.target.value })} />
            <Field label={t("guides.licenceUntil")} hint={t("guides.untilHint")}>{(p) => <input type="date" {...p} value={v.until} onChange={(e) => set({ until: e.target.value })} />}</Field>
          </div>
          <Tick on={asks} onChange={(on) => set({ asks: on })} label={t("guides.asksTick")} sub={t("guides.asksSub")} />
          <Tick on={v.freelance} onChange={(freelance) => set({ freelance })} label={t("guides.freelance")} sub={t("guides.freelanceSub")} />
          {guide === null ? null : <Tick on={v.active} onChange={(active) => set({ active })} label={t("guides.worksHere")} sub={t("guides.worksHereSub")} />}
        </>
      )}
      {pay ? (
        <fieldset><legend className="lbl">{t("guides.pay")}</legend><div className="row wrap o-gap">{PAYS.map(([c, w]) => <Num key={c} wide label={`${t("guides.pay")}: ${t(w)}`} value={v[c]} onChange={(x) => set({ [c]: x })} after={`${f.money(0).replace(/[\d.,\s]/g, "")} ${t(w)}`} bad={amountTyped(v[c]) === null} />)}</div><p className="mut sm">{t("guides.paySub")}</p></fieldset>
      ) : null}
      {filed.status !== "ready" || filed.value === null ? null : (
        <SelectField label={t("guides.payee")} hint={t("guides.payeeHint")} value={v.payee} onChange={(e) => set({ payee: e.target.value })}
          options={[{ value: "", label: t("guides.payeeNone") }, ...onFile.map((x) => ({ value: String(x["code"]), label: str(x["name"]) ?? String(x["code"]) })), ...(guide !== null && onFile.some((x) => x["code"] === `GUIDE-${String(guide["id"])}`) ? [] : [{ value: NEW, label: t("guides.payeeNew") }])]} />
      )}
      {!person ? null : owner ? (
        list === null ? (accounts.status === "loading" ? null : <p className="mut">{t("guides.accountsHidden")}</p>) : <SelectField label={t("guides.signIn")} hint={t("guides.signInHint")} value={v.account} onChange={(e) => set({ account: e.target.value })} options={[{ value: "", label: t("guides.noAccount") }, ...list.filter((a) => !taken.has(a.id)).map((a) => ({ value: a.id, label: a.name }))]} />
      ) : <p className="mut">{t("guides.ownerTies")}</p>}
      <SaveRow saving={saving} can={!tried || ok} why={t("programs.lookAbove")} label={guide === null ? t("guides.add") : undefined} onSave={save} onClose={back} />
    </form>
  );
}
