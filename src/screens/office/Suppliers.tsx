/** The firms whose boats, meals and entries the tours stand on: how to reach each, and what is still ahead of them. */
import { useState } from "react";

import { hrefOf } from "../../app/address.ts";
import type { ScreenProps } from "../../app/staffScreens.ts";
import { useSaving } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { DepRow, StateChip } from "../../components/tour.tsx";
import { Btn, Chip, classes, Empty, Go, Say, SelectField, TextArea, TextField, Tick } from "../../components/ui.tsx";
import { idOf, num, str, yes, type Row } from "../../data/rows.ts";
import { Comma, useI18n } from "../../i18n/index.tsx";
import { LANGUAGES } from "../../i18n/languages.ts";
import { useFormat } from "../../i18n/useFormat.tsx";
import { Page } from "../../staff/Frame.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { nameOfTour, ordersOf, type Orders } from "../../staff/ports/office.ts";
import { changed, goStaff, tell, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { useMedia } from "../../state/useMedia.ts";
import { Num, SaveRow, useTyped, whole } from "./fields.tsx";
import { Day, Facts, Pills, Sect, useLang } from "./parts.tsx";
import { isSilent } from "./plan.ts";
import { callTo } from "./TourParts.tsx";

const KINDS = ["transport", "food", "entry", "guide", "other"] as const;
interface World { suppliers: Row[]; orders: Orders[]; parts: Row[]; programs: Row[] }
const mine = (orders: readonly Orders[], id: unknown): Orders[] => orders.filter((o) => idOf(o.part["supplier_id"]) === id);

function List({ port, world, on }: { port: StaffPort; world: World; on: string | null }) {
  const { t, list } = useI18n();
  return (
    <ul className="rule o-guides">
      {[...world.suppliers].sort((a, b) => Number(yes(b["active"])) - Number(yes(a["active"]))).map((s) => {
        const id = String(s["id"]);
        const own = mine(world.orders, id);
        const silent = own.filter((o) => isSilent(o.part, port.now())).length;
        const no = own.filter((o) => o.part["state"] === "declined").length;
        const brings = [...new Set(world.parts.filter((p) => idOf(p["supplier_id"]) === id).map((p) => str(p["title"]) ?? ""))];
        return (
          <li key={id}>
            <Go className={classes("o-guide", on === id && "on")} href={hrefOf("suppliers", id)} aria-current={on === id ? "true" : undefined} onGo={() => goStaff("suppliers", id)}>
              <span className="row"><b className="grow o-17"><bdi>{str(s["name"])}</bdi></b>{!yes(s["active"]) ? <Chip>{t("suppliers.gone")}</Chip> : no > 0 ? <Chip tone="danger" icon="x">{t("suppliers.saidNo", { n: no })}</Chip> : silent > 0 ? <Chip tone="warn" icon="hourglass">{t("suppliers.silent", { n: silent })}</Chip> : null}</span>
              <span>{brings.length === 0 ? t(`suppliers.kind.${String(s["kind"])}` as "suppliers.kind.other") : list(brings)}</span>
              {str(s["email"]) === null && yes(s["active"]) ? <b className="wrn">{t("suppliers.noMail")}</b> : null}
              <span className="mut">{own.length === 0 ? t("suppliers.nothing") : t("suppliers.ahead", { n: own.length })}</span>
            </Go>
          </li>
        );
      })}
    </ul>
  );
}

function Profile({ port, world, one, heading }: { port: StaffPort; world: World; one: Row; heading: boolean }) {
  const { t } = useI18n();
  const f = useFormat();
  const lang = useLang();
  const id = String(one["id"]);
  const own = mine(world.orders, id);
  const [mail, phone] = [str(one["email"]), str(one["phone"])];
  const brings = world.parts.filter((p) => idOf(p["supplier_id"]) === id);
  const basis = (p: Row) => (p["cost_basis"] === "tour" ? t("costs.forAll") : p["cost_basis"] === "group" ? t("costs.forEach", { n: num(p["group_of"]) ?? 1 }) : t("costs.aPerson"));
  return (
    <>
      <div className="row wrap">
        {heading ? <h2 className="o-guide-h grow"><bdi>{str(one["name"])}</bdi></h2> : null}
        {phone === null ? null : <Btn icon="phone" onClick={() => callTo(phone)}>{t("office.call")}</Btn>}
        {port.me().can("suppliers", "update") ? <Btn icon="pencil" onClick={() => goStaff("suppliers", `edit-${id}`)}>{t("common.change")}</Btn> : null}
      </div>
      {mail === null && yes(one["active"]) ? <Say tone="danger" icon="circle-x" title={t("costs.noMail", { who: str(one["name"]) ?? "" })}>{t("costs.noMailSub")}</Say> : null}
      <Facts
        rows={[
          str(one["contact_name"]) === null ? null : [t("suppliers.contact"), <bdi>{str(one["contact_name"])}</bdi>],
          phone === null ? null : [t("guides.phone"), <a href={`tel:${phone.replace(/[^\d+]/g, "")}`}><bdi dir="ltr">{phone}</bdi></a>],
          mail === null ? null : [t("guides.mail"), <a href={`mailto:${mail}`}><bdi>{mail}</bdi></a>],
          [t("suppliers.writeIn"), str(one["language"]) === null ? t("common.notSaid") : lang(one["language"])],
          [t("suppliers.paid"), t("suppliers.paidIn", { n: num(one["payment_days"]) ?? 14 })],
          str(one["note"]) === null ? null : [t("suppliers.note"), <bdi className="o-pre">{str(one["note"])}</bdi>],
        ]}
      />
      <Sect title={t("suppliers.brings")}>
        {brings.length === 0 ? <p className="o-none">{t("suppliers.bringsNothing")}</p> : (
          <ul className="o-lines">{brings.map((p) => { const tour = world.programs.find((x) => x["id"] === idOf(p["program_id"])); return <li key={String(p["id"])}><Go className="o-line o-bring" href={hrefOf("costs", String(p["program_id"]))} onGo={() => goStaff("costs", String(p["program_id"]))}><span><b><bdi>{str(p["title"])}</bdi></b><br /><bdi>{str(tour?.["name"])}</bdi></span><span className="end">{num(p["cost"]) === null ? null : <>{f.money(num(p["cost"])!)}<br /><span className="mut">{basis(p)}</span></>}</span></Go></li>; })}</ul>
        )}
      </Sect>
      <Sect title={t("suppliers.orders")} right={own.length === 0 ? undefined : <b className="o-count">{own.length}</b>}>
        {own.length === 0 ? <p className="o-none">{t("suppliers.noOrders")}</p> : (
          <ul className="o-deps">
            {own.slice(0, 30).map(({ part, tour }) => (
              <li key={String(part["id"])}>
                <Go className="o-go" href={hrefOf("departure", String(part["departure_id"]))} onGo={() => goStaff("departure", String(part["departure_id"]))}>
                  <DepRow starts={String(part["starts_at"])} title={<bdi>{str(part["title"])}</bdi>} chip={isSilent(part, port.now()) ? <Chip tone="warn" icon="hourglass">{t("dep.silent")}</Chip> : part["state"] === "not_needed" ? <Chip>{t("parts.not_needed")}</Chip> : <StateChip of="parts" state={String(part["state"])} />}>
                    <Day>{f.day(String(part["starts_at"]))}</Day>{tour === null ? null : <><Comma /><bdi>{nameOfTour(tour)}</bdi></>}{num(part["people"]) === null ? null : <><Comma />{t("suppliers.people", { n: num(part["people"])! })}</>}
                  </DepRow>
                </Go>
              </li>
            ))}
          </ul>
        )}
        {own.length > 30 ? <p className="mut">{t("programs.andMore", { n: own.length - 30 })}</p> : null}
      </Sect>
    </>
  );
}

function Form({ port, one }: { port: StaffPort; one: Row | null }) {
  const { t } = useI18n();
  const lang = useLang();
  const saving = useSaving();
  const [v, set] = useTyped({ name: str(one?.["name"]) ?? "", kind: str(one?.["kind"]) ?? "transport", contact: str(one?.["contact_name"]) ?? "", email: str(one?.["email"]) ?? "", phone: str(one?.["phone"]) ?? "", language: str(one?.["language"]) ?? "de-DE", days: String(num(one?.["payment_days"]) ?? 14), note: str(one?.["note"]) ?? "", active: one === null || yes(one["active"]) });
  const [tried, setTried] = useState(false);
  const mailOk = v.email.trim() === "" || /^\S+@\S+\.\S+$/.test(v.email.trim());
  const days = whole(v.days, 0, 365);
  const ok = v.name.trim() !== "" && mailOk && days !== null;
  const orNull = (x: string) => (x.trim() === "" ? null : x.trim());
  const save = () => {
    setTried(true);
    if (!ok) return;
    void saving.run(async () => {
      const values: Row = { name: v.name.trim(), kind: v.kind, contact_name: orNull(v.contact), email: orNull(v.email), phone: orNull(v.phone), language: v.language, payment_days: days, note: orNull(v.note), active: v.active };
      const row = one === null ? await port.save("suppliers", values) : await port.update("suppliers", String(one["id"]), values);
      tell(t(one === null ? "suppliers.added" : "programs.saved", { who: v.name.trim() }));
      changed();
      goStaff("suppliers", String(row["id"]));
    });
  };
  return (
    <form className="col o-narrow" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <TextField label={t("suppliers.name")} maxLength={160} autoComplete="off" value={v.name} error={tried && v.name.trim() === "" ? t("programs.needsName") : undefined} onChange={(e) => set({ name: e.target.value })} />
      <Pills label={t("suppliers.what")} list={KINDS.map((k) => ({ value: k, label: t(`suppliers.kind.${k}`) }))} value={v.kind as "food"} onPick={(kind) => set({ kind })} />
      <div className="o-pair">
        <TextField label={t("guides.mail")} type="email" hint={t("suppliers.mailHint")} maxLength={254} autoComplete="off" value={v.email} error={tried && !mailOk ? t("guides.mailBad") : undefined} onChange={(e) => set({ email: e.target.value })} />
        <TextField label={t("guides.phone")} type="tel" maxLength={40} autoComplete="off" value={v.phone} onChange={(e) => set({ phone: e.target.value })} />
        <TextField label={t("suppliers.contact")} maxLength={120} autoComplete="off" value={v.contact} onChange={(e) => set({ contact: e.target.value })} />
        <SelectField label={t("suppliers.writeIn")} value={v.language} onChange={(e) => set({ language: e.target.value })} options={LANGUAGES.map((l) => ({ value: l, label: lang(l) }))} />
      </div>
      <div><p className="lbl">{t("suppliers.paid")}</p><Num label={t("suppliers.paid")} value={v.days} onChange={(x) => set({ days: x })} after={t("suppliers.daysAfter")} bad={days === null} /></div>
      <TextArea label={t("suppliers.note")} hint={t("suppliers.noteHint")} rows={3} maxLength={2000} value={v.note} onChange={(e) => set({ note: e.target.value })} />
      {one === null ? null : <Tick on={v.active} onChange={(active) => set({ active })} label={t("suppliers.workWith")} sub={t("suppliers.workWithSub")} />}
      <SaveRow saving={saving} can={!tried || ok} why={t("programs.lookAbove")} label={one === null ? t("suppliers.add") : undefined} onSave={save} onClose={() => (one === null ? goStaff("suppliers") : goStaff("suppliers", String(one["id"])))} />
    </form>
  );
}

export default function Suppliers({ port, rest }: ScreenProps) {
  const { t } = useI18n();
  const wide = useMedia("(min-width: 900px)");
  const version = useStaff((s) => s.version);
  const read = useAsync(async (): Promise<World> => {
    const [suppliers, orders, parts, programs] = await Promise.all([port.rows("suppliers", { order: "name.asc" }), ordersOf(port), port.rows("program_parts"), port.rows("programs")]);
    return { suppliers, orders, parts: parts.filter((p) => programs.some((x) => x["id"] === idOf(p["program_id"]) && x["state"] !== "ended")), programs };
  }, [port, version]);
  const may = port.me().can("suppliers", "create");
  if (read.status !== "ready") return <Page title={t("nav.suppliers")} onBack={rest === null ? undefined : () => goStaff("suppliers")}>{read.status === "error" ? <NotRead error={read.error} onRetry={read.reload} /> : <Loading />}</Page>;
  const world = read.value;
  if (rest === "new") return <Page title={t("suppliers.new")} onBack={() => goStaff("suppliers")} className="o-form">{may ? <Form port={port} one={null} /> : null}</Page>;
  const add = may ? <Btn icon="plus" onClick={() => goStaff("suppliers", "new")}>{t("suppliers.new")}</Btn> : undefined;
  if (world.suppliers.length === 0)
    return <Page title={t("nav.suppliers")}><Empty act={may ? <Btn kind="main" icon="plus" onClick={() => goStaff("suppliers", "new")}>{t("suppliers.new")}</Btn> : undefined}><b>{t("suppliers.none")}</b><br />{t("suppliers.noneSub")}</Empty></Page>;
  const edit = rest?.startsWith("edit-") === true && may;
  const id = rest?.replace(/^edit-/, "") ?? null;
  const one = world.suppliers.find((s) => s["id"] === id) ?? (rest === null && wide ? (world.suppliers.find((s) => yes(s["active"])) ?? world.suppliers[0]) : undefined);
  const body = one === undefined ? null : edit ? <Form key={rest} port={port} one={one} /> : <Profile key={String(one["id"])} port={port} world={world} one={one} heading={wide} />;
  return (
    <Page title={one === undefined || wide ? t("nav.suppliers") : (str(one["name"]) ?? "")} onBack={one === undefined || wide ? undefined : () => goStaff("suppliers", edit ? String(one["id"]) : undefined)} actions={one === undefined || wide ? add : undefined} className="o-list">
      {rest !== null && one === undefined ? <Say tone="info" icon="info" title={t("suppliers.notThere")} /> : null}
      {wide ? <div className="o-two"><List port={port} world={world} on={one === undefined ? null : String(one["id"])} /><div className="col">{body}</div></div> : one === undefined ? <List port={port} world={world} on={null} /> : <div className="col">{body}</div>}
    </Page>
  );
}
