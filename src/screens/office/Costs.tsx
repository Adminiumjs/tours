/** What a tour is made of, what each part costs, and what is left of the price at few, some and many guests. */
import { useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { Failed, useSaving } from "../../components/saving.tsx";
import { Btn, IconBtn, Say, Table, TextArea, TextField, Tick } from "../../components/ui.tsx";
import { idOf, num, str, yes, type Row } from "../../data/rows.ts";
import { Run, useI18n } from "../../i18n/index.tsx";
import { typed } from "../../i18n/format.ts";
import { useFormat } from "../../i18n/useFormat.tsx";
import { addAhead, costAhead, openTo, partsAhead, supplierAhead, type ProgramPage } from "../../staff/ports/office.ts";
import type { StaffPort } from "../../staff/port.ts";
import { changed, goStaff, tell, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { Num, SaveRow, useTyped, whole } from "./fields.tsx";
import { Amount, Pills, Sect } from "./parts.tsx";
import { amountTyped, mayLead } from "./plan.ts";
import { ProgramShell } from "./ProgramShell.tsx";

const KINDS = ["transport", "entry", "food", "guide", "other"] as const;
/** What a part costs with so many guests, counted as Adminium counts it. */
export const costWith = (part: Row, guests: number): number => {
  const cost = num(part["cost"]) ?? 0;
  return part["cost_basis"] === "tour" ? cost : part["cost_basis"] === "group" ? cost * Math.ceil(guests / Math.max(1, num(part["group_of"]) ?? 1)) : cost * guests;
};
/** What a guide gets for a tour of this length with so many guests; null where the pay may not be read. */
export const payWith = (guide: Row | undefined, minutes: number, guests: number): number | null =>
  guide === undefined || guide["pay_tour"] === undefined ? null : (num(guide["pay_tour"]) ?? 0) + ((num(guide["pay_hour"]) ?? 0) * minutes) / 60 + (num(guide["pay_guest"]) ?? 0) * guests;

/** After a part was saved: whether the departures to come follow. */
interface Ahead { part: Row; kind: "cost" | "new" | "who"; tours: Row[]; parts: Row[] }

function PartForm({ port, page, part, suppliers, onClose, onAhead }: { port: StaffPort; page: ProgramPage; part: Row | null; suppliers: readonly Row[]; onClose: () => void; onAhead: (a: Ahead) => void }) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const company = useStaff((s) => s.company);
  const program = page.program;
  const askHours = num(program["ask_hours"]) ?? num(company["ask_hours"]) ?? 168;
  const [v, set] = useTyped({
    title: str(part?.["title"]) ?? "", kind: str(part?.["kind"]) ?? "transport", who: part === null ? "" : part["source"] === "ours" ? "ours" : (idOf(part["supplier_id"]) ?? ""),
    cost: num(part?.["cost"]) === null ? "" : typed(num(part!["cost"])!, locale, f.digits), basis: str(part?.["cost_basis"]) ?? "person", group: String(num(part?.["group_of"]) ?? ""), confirm: part === null ? true : part["state"] === "to_ask", note: str(part?.["note"]) ?? "",
  });
  const [dropping, setDropping] = useState(false);
  // Somebody new is written here: what was typed about the part stays.
  const [fresh, setFresh] = useState<{ name: string; email: string } | null>(null);
  const freshOk = fresh === null || (fresh.name.trim() !== "" && (fresh.email.trim() === "" || /^\S+@\S+\.\S+$/.test(fresh.email.trim())));
  const mayAdd = port.me().can("suppliers", "create");
  const cost = v.cost.trim() === "" ? "0" : amountTyped(v.cost, f.digits);
  const group = whole(v.group, 1, 2000);
  const ok = freshOk && v.title.trim() !== "" && (v.who !== "" || fresh !== null) && cost !== null && (v.basis !== "group" || group !== null);
  const bought = fresh !== null || (v.who !== "ours" && v.who !== "");
  const id = String(program["id"]);
  const save = () =>
    void saving.run(async () => {
      let who = v.who;
      if (fresh !== null) {
        who = String((await port.save("suppliers", { name: fresh.name.trim(), kind: v.kind, email: fresh.email.trim() === "" ? null : fresh.email.trim(), language: locale, payment_days: 14, active: true }))["id"]);
        // Saved: a second try after a broken one does not make them twice.
        setFresh(null);
        set({ who });
      }
      const values: Row = { title: v.title.trim(), kind: v.kind, source: bought ? "supplier" : "ours", supplier_id: bought ? who : null, cost, cost_basis: v.basis, group_of: v.basis === "group" ? group : null, state: bought && v.confirm ? "to_ask" : "not_needed", note: v.note.trim() === "" ? null : v.note.trim() };
      const made = part === null ? await port.save("program_parts", { program_id: id, position: Math.max(-1, ...page.parts.map((p) => num(p["position"]) ?? 0)) + 1, ...values }) : await port.update("program_parts", String(part["id"]), values);
      const costs = part !== null && (num(part["cost"]) !== Number(cost) || part["cost_basis"] !== v.basis || num(part["group_of"]) !== (v.basis === "group" ? group : null));
      // Read by its old name: the parts of the departures still carry it.
      const other = part !== null && (idOf(part["supplier_id"]) !== (bought ? who : null) || (part["state"] === "to_ask") !== (bought && v.confirm));
      const ahead = part === null || costs || other ? await partsAhead(port, id, part ?? made) : null;
      tell(t("costs.saved"));
      changed();
      onClose();
      if (ahead === null) return;
      if (part === null) return ahead.tours.length > 0 ? onAhead({ part: made, kind: "new", ...ahead }) : undefined;
      const open = openTo(ahead.parts);
      if (other && open.length > 0) onAhead({ part: made, kind: "who", tours: ahead.tours, parts: open });
      else if (costs && ahead.parts.length > 0) onAhead({ part: made, kind: "cost", ...ahead });
    });
  return (
    <div className="o-box col">
      <h2>{t(part === null ? "costs.newPart" : "costs.change")}</h2>
      <Pills label={t("costs.what")} list={KINDS.map((k) => ({ value: k, label: t(`costs.kind.${k}`) }))} value={v.kind as "food"} onPick={(kind) => set({ kind })} />
      <TextField label={t("costs.title")} hint={t("costs.titleHint")} maxLength={160} value={v.title} onChange={(e) => set({ title: e.target.value })} />
      <Pills label={t("costs.who")} list={[{ value: "ours", label: t("costs.ours") }, ...suppliers.filter((s) => yes(s["active"]) || s["id"] === v.who).map((s) => ({ value: String(s["id"]), label: str(s["name"]) ?? "" }))]} value={fresh === null ? v.who : ""} onPick={(who) => { setFresh(null); set({ who }); }} />
      {!mayAdd ? null : fresh === null ? <div><Btn kind="quiet" icon="plus" onClick={() => setFresh({ name: "", email: "" })}>{t("suppliers.new")}</Btn></div> : (
        <div className="row wrap o-gap">
          <TextField label={t("suppliers.name")} maxLength={160} autoComplete="off" autoFocus value={fresh.name} onChange={(e) => setFresh({ ...fresh, name: e.target.value })} />
          <TextField label={t("guides.mail")} type="email" maxLength={254} autoComplete="off" value={fresh.email} onChange={(e) => setFresh({ ...fresh, email: e.target.value })} />
        </div>
      )}
      <div className="row wrap o-gap">
        <Num wide label={t("costs.cost")} before={t("costs.cost")} value={v.cost} onChange={(x) => set({ cost: x })} after={f.money(0).replace(/[\d.,\s]/g, "")} bad={cost === null} />
        <Pills hidden label={t("costs.basis")} list={[{ value: "tour", label: t("costs.forAll") }, { value: "person", label: t("costs.aPerson") }, { value: "group", label: t("costs.aGroup") }]} value={v.basis as "tour"} onPick={(basis) => set({ basis })} />
        {v.basis === "group" ? <Num label={t("costs.groupOf")} value={v.group} onChange={(x) => set({ group: x })} after={t("costs.guests")} bad={group === null} /> : null}
      </div>
      {v.basis === "group" && group !== null && (num(program["places"]) ?? 0) > 0 ? <Say tone="info" icon="info">{t("costs.groups", { of: group, n: Math.ceil((num(program["places"]) ?? 0) / group), all: num(program["places"]) ?? 0 })}</Say> : null}
      {bought ? <Tick on={v.confirm} onChange={(confirm) => set({ confirm })} label={t("costs.mustConfirm", { when: askHours % 24 === 0 && askHours > 0 ? t("costs.days", { n: askHours / 24 }) : t("costs.hours", { n: askHours }) })} /> : null}
      {bought ? <TextArea label={t("costs.note")} hint={t("costs.noteHint")} rows={2} maxLength={1000} value={v.note} onChange={(e) => set({ note: e.target.value })} /> : null}
      {dropping ? (
        <Say tone="warn" icon="trash-2" title={t("costs.dropAsk")} act={<span className="row wrap"><Btn busy={saving.busy} onClick={() => void saving.run(async () => { await port.remove("program_parts", String(part!["id"])); tell(t("costs.dropped")); changed(); onClose(); })}>{t("costs.drop")}</Btn><Btn kind="quiet" onClick={() => setDropping(false)}>{t("write.notNow")}</Btn></span>}>{t("costs.dropSub")}</Say>
      ) : null}
      <SaveRow saving={saving} can={ok} label={t("costs.savePart")} onSave={save} onClose={onClose} extra={part === null || dropping ? undefined : <Btn icon="trash-2" onClick={() => setDropping(true)}>{t("costs.drop")}</Btn>} />
    </div>
  );
}

function Parts({ port, page }: { port: StaffPort; page: ProgramPage }) {
  const { t, run } = useI18n();
  const f = useFormat();
  const version = useStaff((s) => s.version);
  const company = useStaff((s) => s.company);
  const { program, parts, prices } = page;
  const more = useAsync(async () => ({ suppliers: await port.rows("suppliers", { order: "name.asc" }), guides: await port.rows("guides") }), [port, version]);
  const [open, setOpen] = useState<string | null>(null);
  const [ahead, setAhead] = useState<Ahead | null>(null);
  const saving = useSaving();
  const suppliers = more.status === "ready" ? more.value.suppliers : [];
  const guides = more.status === "ready" ? more.value.guides.filter((g) => yes(g["active"])) : [];
  const may = port.me().can("program_parts", "create") && program["state"] !== "ended";
  const nameOf = (p: Row) => (p["source"] === "ours" ? t("costs.oursWord") : (str(suppliers.find((s) => s["id"] === idOf(p["supplier_id"]))?.["name"]) ?? ""));
  const per = (p: Row) => (p["cost_basis"] === "tour" ? t("costs.forAll") : p["cost_basis"] === "group" ? t("costs.forEach", { n: num(p["group_of"]) ?? 1 }) : t("costs.aPerson"));
  const askHours = num(program["ask_hours"]) ?? num(company["ask_hours"]) ?? 168;
  const before = askHours % 24 === 0 && askHours > 0 ? t("costs.askedDays", { n: askHours / 24 }) : t("costs.askedHours", { n: askHours });
  const noMail = parts.filter((p) => p["state"] === "to_ask").map((p) => suppliers.find((s) => s["id"] === idOf(p["supplier_id"]))).find((s) => s !== undefined && str(s["email"]) === null);
  const minutes = num(program["minutes"]) ?? 60;
  // Whoever usually leads it: the first who may, since each guide's pay is their own.
  const usual = page.slots.map((s) => idOf(s["guide_id"])).find((g) => g !== null);
  const guide = guides.find((g) => g["id"] === usual) ?? guides.find((g) => page.leads.length > 0 && mayLead(g["id"], program["id"], page.leads));
  const pay = payWith(guide, minutes, 0);
  const aGuest = num(guide?.["pay_guest"]) ?? 0;
  const adult = prices.find((p) => (num(p["is_adult"]) ?? 0) === 1) ?? prices.find((p) => (num(p["is_adult"]) ?? 0) > 0);
  const price = num(adult?.["price"]);
  const [places, least, kept] = [num(program["places"]) ?? 0, num(program["minimum"]), num(program["kept_back"]) ?? 0];
  const online = Math.max(1, places - kept);
  const counts = [...new Set([least ?? Math.max(1, Math.round(online / 10)), Math.round(((least ?? 0) + online) / 2 / 5) * 5 || Math.ceil(online / 2), online])].filter((n) => n > 0 && n <= online).sort((a, b) => a - b);
  const line = (n: number) => {
    const costs = parts.reduce((s, p) => s + costWith(p, n), 0) + (payWith(guide, minutes, n) ?? 0);
    return { sales: n * (price ?? 0), costs, left: n * (price ?? 0) - costs };
  };
  const editor = open === null ? null : <PartForm key={open} port={port} page={page} part={parts.find((p) => p["id"] === open) ?? null} suppliers={suppliers} onClose={() => setOpen(null)} onAhead={setAhead} />;
  return (
    <>
      {ahead === null ? null : (
        <Say tone="warn" icon="euro" title={ahead.kind === "who" ? t("costs.alsoWho", { part: str(ahead.part["title"]) ?? "", who: nameOf(ahead.part), n: ahead.parts.length }) : ahead.kind === "new" ? t("costs.alsoNew", { part: str(ahead.part["title"]) ?? "", n: ahead.tours.length }) : t("costs.alsoCost", { part: str(ahead.part["title"]) ?? "", m: f.money(num(ahead.part["cost"]) ?? 0), n: ahead.parts.length })} act={<span className="row wrap"><Btn kind="main" busy={saving.busy} onClick={() => void saving.run(async () => { await (ahead.kind === "who" ? supplierAhead(port, ahead.parts, ahead.part) : ahead.kind === "new" ? addAhead(port, ahead.tours, ahead.part) : costAhead(port, ahead.parts, { cost: ahead.part["cost"], cost_basis: ahead.part["cost_basis"], group_of: ahead.part["group_of"] ?? null })); tell(t("costs.alsoDone")); setAhead(null); changed(); })}>{t("costs.alsoThese", { n: ahead.kind === "new" ? ahead.tours.length : ahead.parts.length })}</Btn><Btn onClick={() => setAhead(null)}>{t("costs.onlyNew")}</Btn></span>}>
          {run(t("costs.laterToo"), ahead.kind === "cost" && t("costs.confirmedKeep"), ahead.kind === "who" && ahead.part["state"] === "to_ask" && t("costs.askedInTime"), ahead.kind === "who" && t("costs.saidKeep"))}
        </Say>
      )}
      <Failed saving={saving} />
      {noMail === undefined ? null : <Say tone="danger" icon="circle-x" title={t("costs.noMail", { who: str(noMail["name"]) ?? "" })} act={<Btn icon="mail" onClick={() => goStaff("suppliers", String(noMail["id"]))}>{t("costs.addMail")}</Btn>}>{t("costs.noMailSub")}</Say>}
      {parts.length === 0 && open === null ? <Say tone="n" icon="footprints" title={t("costs.allOurs")}>{t("costs.allOursSub")}</Say> : null}
      {open === "new" ? editor : null}
      <Sect title={t("costs.parts")} right={may && open !== "new" ? <Btn className="pill" icon="plus" onClick={() => setOpen("new")}>{t("costs.add")}</Btn> : undefined}>
        <ul className="o-costs">
          {parts.map((p) => (
            <li key={String(p["id"])} className={open === p["id"] ? "open" : undefined}>
              {open === p["id"] ? editor : (
                <>
                  <span><b className="o-17"><bdi>{str(p["title"])}</bdi></b><br /><bdi>{nameOf(p)}</bdi></span>
                  <span className="end"><Amount>{f.money(num(p["cost"]) ?? 0)}</Amount><br />{per(p)}</span>
                  <span className="mut">{p["state"] === "to_ask" ? <><span className="must">{t("costs.must")}</span><span>{before}</span></> : null}</span>
                  {may ? <IconBtn icon="pencil" quiet label={f.told(t("common.change"), str(p["title"]) ?? "")} onClick={() => setOpen(String(p["id"]))} /> : <span />}
                </>
              )}
            </li>
          ))}
          <li>
            <span><b className="o-17">{t("dep.guide")}</b><br />{guide === undefined ? t("costs.noGuide") : <bdi>{str(guide["name"])}</bdi>}</span>
            <span className="end">{guide === undefined ? null : pay === null ? <span className="mut">{t("costs.payHidden")}</span> : <><Amount>{f.money(pay)}</Amount>{aGuest === 0 ? null : <><br />{t("costs.andGuest", { m: f.money(aGuest) })}</>}</>}</span>
            <span /><span />
          </li>
        </ul>
      </Sect>
      <Sect title={t("costs.left")}>
        {price === null ? <p className="o-none"><Run>{t("costs.noPrice")}<button type="button" className="bare o-link" onClick={() => goStaff("program", `prices-${String(program["id"])}`)}>{t("programs.lack.price")}</button></Run></p> : (
          <Table
            label={t("costs.left")}
            heads={[{ label: t("dep.guests") }, { label: t("dep.sales"), end: true }, { label: t("costs.costs"), end: true }, { label: t("dep.left"), end: true }]}
            rows={counts.map((n) => { const x = line(n); return { key: String(n), cells: [<b>{n}</b>, <Amount>{f.money(x.sales)}</Amount>, <Amount>{f.money(-x.costs)}</Amount>, <b className={x.left < 0 ? "bad" : undefined}><Amount>{f.money(x.left)}</Amount></b>] }; })}
          />
        )}
        <p className="mut sm o-kept">{run(least === null ? t("costs.noLeast", { n: online }) : t("costs.leastIs", { n: least, of: online }), pay === null && t("costs.beforePay"))}</p>
      </Sect>
    </>
  );
}

export default function Costs({ port, rest }: ScreenProps) {
  return <ProgramShell port={port} id={rest ?? ""} tab="costs">{(page) => <Parts port={port} page={page} />}</ProgramShell>;
}
