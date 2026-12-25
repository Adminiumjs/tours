/** Where tours meet: a name, how to find it, an address and a picture. Guests see all of it. */
import { useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { useKept, useSaving } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Btn, Empty, TextField, Tick } from "../../components/ui.tsx";
import { idOf, str, yes, type Row } from "../../data/rows.ts";
import { Run, Stop, useI18n } from "../../i18n/index.tsx";
import { Page } from "../../staff/Frame.tsx";
import { refusalOf, type StaffPort } from "../../staff/port.ts";
import { changed, tell, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { SaveRow, useTyped } from "../office/fields.tsx";
import { PictureField, pictureToSave, Rows, TextsField, textsOf, textsToSave, type Picture, type Texts } from "./parts.tsx";
import { spotOf } from "./spot.ts";

export default function MeetingPoints({ port }: ScreenProps) {
  const { t, comma } = useI18n();
  const version = useStaff((s) => s.version);
  const read = useKept(useAsync(async () => {
    const [points, programs] = await Promise.all([port.rows("meeting_points", { order: "name.asc" }), port.rows("programs", { where: [{ column: "state", op: "neq", value: "ended" }] })]);
    return { points: [...points].sort((a, b) => Number(yes(b["active"])) - Number(yes(a["active"]))), programs };
  }, [port, version]));
  const [open, setOpen] = useState<Row | "new" | null>(null);
  const may = port.me().can("meeting_points", "create");
  if (open !== null) return <Point key={open === "new" ? "new" : String(open["id"])} port={port} point={open === "new" ? null : open} onClose={() => setOpen(null)} />;
  return (
    <Page title={t("nav.points")} actions={may ? <Btn kind="main" icon="plus" onClick={() => setOpen("new")}>{t("set.newPoint")}</Btn> : undefined} className="o-list">
      {read.status === "loading" ? <Loading /> : read.status === "error" ? <NotRead error={read.error} onRetry={read.reload} /> : read.value.points.length === 0 ? <Empty act={may ? <Btn onClick={() => setOpen("new")}>{t("set.firstPoint")}</Btn> : undefined}>{t("set.noPoints")}</Empty> : (
        <Rows rows={read.value.points.map((p) => {
          const at = read.value.programs.filter((x) => idOf(x["meeting_point_id"]) === String(p["id"])).length;
          const address = [str(p["street"]), [str(p["postcode"]), str(p["town"])].filter((x) => x !== null).join(" ")].filter((x) => x !== null && x !== "").join(comma);
          return { key: String(p["id"]), title: <bdi>{str(p["name"])}</bdi>, sub: <Run><Stop><bdi>{address === "" ? t("set.noAddress") : address}</bdi></Stop>{!yes(p["active"]) ? t("set.notUsed") : at === 0 ? t("set.noTourHere") : t("set.toursHere", { n: at })}</Run>, pale: !yes(p["active"]), onOpen: () => setOpen(p) };
        })} />
      )}
    </Page>
  );
}
function Point({ port, point, onClose }: { port: StaffPort; point: Row | null; onClose: () => void }) {
  const { t } = useI18n();
  const saving = useSaving();
  const was = (c: string) => str(point?.[c]) ?? "";
  const [v, set] = useTyped({ name: was("name"), street: was("street"), postcode: was("postcode"), town: was("town"), spot: spotOf(point?.["place"]), active: point === null || yes(point["active"]) });
  const [how, setHow] = useState<Texts>(() => textsOf(point?.["how_to_find"]));
  const [photo, setPhoto] = useState<Picture>({ kept: point?.["photo"] ?? null, files: [] });
  const [tried, setTried] = useState(false);
  const may = port.me().can("meeting_points", "update");
  const badSpot = refusalOf(saving.error)?.column === "place";
  const noName = v.name.trim() === "";
  const plain = (text: string) => (text.trim() === "" ? null : text.trim());
  const save = () => {
    setTried(true);
    if (noName) return;
    void saving.run(async () => {
      const values: Row = {
        name: v.name.trim(), street: plain(v.street), postcode: plain(v.postcode), town: plain(v.town), how_to_find: textsToSave(how), active: v.active,
        // The spot is sent only when it was changed: Adminium looks up a town by itself, and that stays.
        ...(v.spot.trim() === spotOf(point?.["place"]) ? {} : { place: plain(v.spot) }), ...(await pictureToSave(port, "meeting_points", "photo", point?.["photo"], photo, point === null ? undefined : String(point["id"]))),
      };
      if (point === null) await port.save("meeting_points", values);
      else await port.update("meeting_points", String(point["id"]), values);
    }).then((ok) => {
      if (!ok) return;
      tell(t("programs.saved"));
      changed();
      onClose();
    });
  };
  return (
    <Page title={point === null ? t("set.newPoint") : <bdi>{was("name")}</bdi>} onBack={onClose}>
      <form className="col set-narrow" noValidate onSubmit={(e) => { e.preventDefault(); if (may) save(); }}>
        <TextField label={t("set.pointName")} hint={t("set.pointNameHint")} maxLength={120} value={v.name} error={tried && noName ? t("setup.needed") : undefined} onChange={(e) => set({ name: e.target.value })} />
        <TextsField label={t("set.how")} hint={t("set.howHint")} value={how} onChange={setHow} />
        <TextField label={t("set.street")} autoComplete="off" maxLength={160} value={v.street} onChange={(e) => set({ street: e.target.value })} />
        <div className="set-pair short">
          <TextField label={t("set.postcode")} autoComplete="off" maxLength={16} value={v.postcode} onChange={(e) => set({ postcode: e.target.value })} />
          <TextField label={t("setup.town")} autoComplete="off" maxLength={120} value={v.town} onChange={(e) => set({ town: e.target.value })} />
        </div>
        <TextField label={t("set.spot")} hint={t("set.spotHint")} autoComplete="off" maxLength={2000} placeholder="54.3277, 10.1489" value={v.spot} error={badSpot ? t("set.badSpot") : undefined} onChange={(e) => set({ spot: e.target.value })} />
        <PictureField port={port} label={t("set.pointPhoto")} value={photo} onChange={setPhoto} />
        {point === null ? null : <Tick on={v.active} onChange={(active) => set({ active })} label={t("set.pointActive")} sub={t("set.pointActiveSub")} />}
        {may ? <SaveRow saving={saving} onSave={save} onClose={onClose} /> : null}
      </form>
    </Page>
  );
}
