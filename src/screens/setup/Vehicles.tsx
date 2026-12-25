/** The company's own boats and buses, so that none is on two tours at once, and no tour sells more places than it has. */
import { useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { useKept, useSaving } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Btn, Empty, Icon, Say, TextArea, TextField, Tick, type IconName } from "../../components/ui.tsx";
import { idOf, num, str, yes, type Row } from "../../data/rows.ts";
import { Run, useI18n } from "../../i18n/index.tsx";
import { Page } from "../../staff/Frame.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { changed, tell, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { SaveRow, useTyped, whole } from "../office/fields.tsx";
import { Pills } from "../office/parts.tsx";
import { Rows } from "./parts.tsx";

const KINDS = ["boat", "bus", "other"] as const;
const LOOK: Record<(typeof KINDS)[number], IconName> = { boat: "ship", bus: "bus", other: "truck" };
const kindOf = (v: unknown) => KINDS.find((k) => k === v) ?? "other";
/** Tours of today and later with this boat: somebody who takes it out of use has to know. */
const aheadWith = (port: StaffPort, id: string): Promise<Row[]> =>
  port.rows("departures", { where: [{ column: "vehicle_id", op: "eq", value: id }, { column: "starts_at", op: "gt", value: new Date(port.now()).toISOString() }, { column: "state", op: "in", value: ["planned", "to_decide", "going"] }], order: "starts_at.asc" });

export default function Vehicles({ port }: ScreenProps) {
  const { t, stop } = useI18n();
  const version = useStaff((s) => s.version);
  const read = useKept(useAsync(async () => [...(await port.rows("vehicles", { order: "name.asc" }))].sort((a, b) => Number(yes(b["active"])) - Number(yes(a["active"]))), [port, version]));
  const [open, setOpen] = useState<Row | "new" | null>(null);
  const may = port.me().can("vehicles", "create");
  if (open !== null) return <Vehicle key={open === "new" ? "new" : String(open["id"])} port={port} vehicle={open === "new" ? null : open} onClose={() => setOpen(null)} />;
  return (
    <Page title={t("nav.vehicles")} actions={may ? <Btn kind="main" icon="plus" onClick={() => setOpen("new")}>{t("set.newVehicle")}</Btn> : undefined} className="o-list">
      {read.status === "loading" ? <Loading /> : read.status === "error" ? <NotRead error={read.error} onRetry={read.reload} /> : read.value.length === 0 ? <Empty act={may ? <Btn onClick={() => setOpen("new")}>{t("set.firstVehicle")}</Btn> : undefined}>{t("set.noVehicles")}</Empty> : (
        <Rows rows={read.value.map((v) => ({ key: String(v["id"]), title: <span className="row"><Icon name={LOOK[kindOf(v["kind"])]} size={20} /><bdi>{str(v["name"])}</bdi></span>, sub: <Run>{[t("set.placesN", { n: num(v["places"]) ?? 0 }), yes(v["active"]) ? null : t("set.notUsed"), str(v["note"])].filter((x) => x !== null).map((x, k, all) => <bdi key={k}>{k < all.length - 1 ? stop(x) : x}</bdi>)}</Run>, pale: !yes(v["active"]), onOpen: () => setOpen(v) }))} />
      )}
    </Page>
  );
}
function Vehicle({ port, vehicle, onClose }: { port: StaffPort; vehicle: Row | null; onClose: () => void }) {
  const { t } = useI18n();
  const saving = useSaving();
  const id = idOf(vehicle?.["id"]);
  const ahead = useAsync(async () => (id === null ? [] : aheadWith(port, id)), [port, id]);
  const [v, set] = useTyped({ name: str(vehicle?.["name"]) ?? "", kind: kindOf(vehicle?.["kind"] ?? "boat") as (typeof KINDS)[number], places: vehicle === null ? "" : String(num(vehicle["places"]) ?? ""), note: str(vehicle?.["note"]) ?? "", active: vehicle === null || yes(vehicle["active"]) });
  const [tried, setTried] = useState(false);
  const places = whole(v.places, 1, 2000);
  const tours = ahead.status === "ready" ? ahead.value : [];
  const many = places === null ? 0 : tours.filter((x) => (num(x["places"]) ?? 0) > places).length;
  const save = () => {
    setTried(true);
    if (v.name.trim() === "" || places === null) return;
    const values: Row = { name: v.name.trim(), kind: v.kind, places, note: v.note.trim() === "" ? null : v.note.trim(), active: v.active };
    void saving.run(async () => { await (id === null ? port.save("vehicles", values) : port.update("vehicles", id, values)); }).then((ok) => {
      if (!ok) return;
      tell(t("programs.saved"));
      changed();
      onClose();
    });
  };
  return (
    <Page title={vehicle === null ? t("set.newVehicle") : <bdi>{str(vehicle["name"])}</bdi>} onBack={onClose}>
      <form className="col set-narrow" noValidate onSubmit={(e) => { e.preventDefault(); save(); }}>
        <TextField label={t("set.vehicleName")} maxLength={120} value={v.name} error={tried && v.name.trim() === "" ? t("setup.needed") : undefined} onChange={(e) => set({ name: e.target.value })} />
        <Pills label={t("set.vehicleKind")} list={KINDS.map((k) => ({ value: k, label: t(`set.kinds.${k}`), icon: LOOK[k] }))} value={v.kind} onPick={(kind) => set({ kind })} />
        <TextField label={t("set.vehiclePlaces")} hint={t("set.vehiclePlacesHint")} inputMode="numeric" autoComplete="off" value={v.places} error={tried && places === null ? t("set.wholeNumber", { a: 1, b: 2000 }) : undefined} onChange={(e) => set({ places: e.target.value })} />
        <TextArea label={t("set.note")} hint={t("common.optional")} rows={2} maxLength={2000} value={v.note} onChange={(e) => set({ note: e.target.value })} />
        {vehicle === null ? null : <Tick on={v.active} onChange={(active) => set({ active })} label={t("set.vehicleActive")} sub={t("set.vehicleActiveSub")} />}
        {many > 0 ? <Say tone="warn" icon="triangle-alert">{t("set.toursTooLarge", { n: many })}</Say> : !v.active && tours.length > 0 ? <Say tone="warn" icon="triangle-alert">{t("set.toursWithIt", { n: tours.length })}</Say> : null}
        <SaveRow saving={saving} onSave={save} onClose={onClose} />
      </form>
    </Page>
  );
}
