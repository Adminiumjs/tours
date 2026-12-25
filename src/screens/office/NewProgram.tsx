/** The first few things a tour cannot do without. Everything else has a sensible start, and stands on its page to be changed. */
import { useState } from "react";

import { useSaving } from "../../components/saving.tsx";
import { SelectField, TextArea, TextField } from "../../components/ui.tsx";
import { str, yes } from "../../data/rows.ts";
import { Run, useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { Page } from "../../staff/Frame.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { saveUnderSlug } from "../../staff/ports/office.ts";
import { changed, goStaff, tell } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { Num, SaveRow, useTyped, whole } from "./fields.tsx";
import { Pills, useLang } from "./parts.tsx";
import { amountTyped } from "./plan.ts";
import { GUIDED, KINDS } from "./Program.tsx";

export function NewProgram({ port }: { port: StaffPort }) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const lang = useLang();
  const saving = useSaving();
  const points = useAsync(() => port.rows("meeting_points", { order: "name.asc" }), [port]);
  const list = points.status === "ready" ? points.value.filter((x) => yes(x["active"])) : [];
  const [v, set] = useTyped({ name: "", kind: "walk", short: "", h: "2", m: "0", places: "20", language: GUIDED.find((l) => l.split("-")[0] === locale.split("-")[0]) ?? "de-DE", price: "", tax: "", point: "", newPoint: "" });
  const [tried, setTried] = useState(false);
  const [h, m, places, price] = [whole(v.h, 0, 23), whole(v.m, 0, 59), whole(v.places, 1, 2000), amountTyped(v.price, f.digits)];
  const tax = amountTyped(v.tax, 2);
  const badTax = v.tax.trim() !== "" && (tax === null || Number(tax) > 50);
  const minutes = h === null || m === null ? 0 : h * 60 + m;
  const fresh = points.status === "ready" && (list.length === 0 || v.point === "+");
  const night = whole(v.h, 24, 9999) !== null;
  const ok = v.name.trim() !== "" && minutes > 0 && places !== null && (v.price.trim() === "" || price !== null) && !badTax;
  const make = () => {
    setTried(true);
    if (!ok) return;
    void saving.run(async () => {
      const point = fresh ? (v.newPoint.trim() === "" ? null : (await port.save("meeting_points", { name: v.newPoint.trim() }))["id"]) : v.point === "" ? null : v.point;
      // Made once, though the tour itself may be refused: the second try finds it in the list.
      if (fresh && point !== null) {
        points.reload();
        set({ point: String(point), newPoint: "" });
      }
      const name = v.name.trim();
      const made = await saveUnderSlug(port, {
        program: { name, kind: v.kind, minutes, places, languages: [v.language], ...(tax === null ? {} : { tax_rate: tax }), ...(point === null ? {} : { meeting_point_id: point }) },
        texts: [{ language: v.language, title: name, ...(v.short.trim() === "" ? {} : { short: v.short.trim() }) }],
        prices: price === null ? [] : [{ label: t("programs.adult"), price, seats: 1, is_adult: 1, position: 0 }],
      });
      tell(t("programs.made", { tour: name }));
      changed();
      goStaff("program", String(made["id"]));
    });
  };
  return (
    <Page title={t("programs.new")} onBack={() => goStaff("programs")} className="o-form">
      <form className="col o-narrow" onSubmit={(e) => { e.preventDefault(); make(); }}>
        <TextField label={t("programs.howCalled")} maxLength={120} value={v.name} error={tried && v.name.trim() === "" ? t("programs.needsName") : undefined} onChange={(e) => set({ name: e.target.value })} />
        <Pills label={t("programs.kind")} list={KINDS.map((k) => ({ value: k, label: t(`programs.kinds.${k}`) }))} value={v.kind as "walk"} onPick={(kind) => set({ kind })} />
        <TextArea label={t("programs.short")} hint={t("common.optional")} rows={2} maxLength={300} value={v.short} onChange={(e) => set({ short: e.target.value })} />
        <div><p className="lbl">{t("programs.row.length")}</p><div className="row wrap"><Num label={t("programs.hoursWord")} value={v.h} onChange={(x) => set({ h: x })} after={t("programs.hoursWord")} bad={h === null} /><Num label={t("programs.minutesWord")} value={v.m} onChange={(x) => set({ m: x })} after={t("programs.minutesWord")} bad={m === null || minutes === 0} /></div></div>
        {night ? <p className="bad"><Run>{t("programs.night")}{t("programs.nightSub")}</Run></p> : null}
        <div className="row wrap o-gap"><div><p className="lbl">{t("programs.placesWord")}</p><Num label={t("programs.placesOn")} value={v.places} onChange={(x) => set({ places: x })} bad={places === null} /></div><div><p className="lbl">{t("programs.adultPrice")}</p><Num wide label={t("programs.adultPrice")} value={v.price} onChange={(x) => set({ price: x })} after={f.money(0).replace(/[\d.,\s]/g, "")} bad={v.price !== "" && price === null} /></div><div><p className="lbl">{t("programs.taxIn")}</p><Num wide label={t("programs.taxIn")} value={v.tax} onChange={(x) => set({ tax: x })} after="%" bad={badTax} /></div></div>
        <p className="mut">{t("programs.taxHint")}</p>
        <SelectField label={t("programs.guidedIn")} value={v.language} onChange={(e) => set({ language: e.target.value as typeof v.language })} options={GUIDED.map((l) => ({ value: l, label: lang(l) }))} />
        {list.length === 0 ? null : <SelectField label={t("programs.where")} value={v.point} onChange={(e) => set({ point: e.target.value })} options={[{ value: "", label: t("lead.pick") }, ...list.map((x) => ({ value: String(x["id"]), label: str(x["name"]) ?? "" })), { value: "+", label: t("programs.newPoint") }]} />}
        {fresh ? <TextField label={t("programs.pointName")} hint={t("programs.pointHint")} maxLength={120} value={v.newPoint} onChange={(e) => set({ newPoint: e.target.value })} /> : null}
        <p className="mut">{t("programs.draftFirst")}</p>
        <SaveRow saving={saving} can={!tried || ok} why={t("programs.lookAbove")} label={t("programs.makeIt")} onSave={make} onClose={() => goStaff("programs")} />
      </form>
    </Page>
  );
}
