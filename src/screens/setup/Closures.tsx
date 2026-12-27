/** Days on which nothing runs: the timetable makes no tours then. What is planned already stays, and the page says so. */
import { useState } from "react";

import { hrefOf } from "../../app/address.ts";
import type { ScreenProps } from "../../app/staffScreens.ts";
import { useKept, useSaving } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Btn, Empty, Go, Say, TextField } from "../../components/ui.tsx";
import { idOf, num, str, yes, type Row } from "../../data/rows.ts";
import { Run, Stop, useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { Page } from "../../staff/Frame.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { hasCalendar } from "../../staff/ports/holidays.ts";
import { staysWhenClosed, today, toursBetween } from "../../staff/ports/office.ts";
import { changed, goStaff, tell, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { SaveRow, useTyped } from "../office/fields.tsx";
import { dayPart } from "../office/plan.ts";
import { Holidays } from "./Holidays.tsx";
import { Ask, DateField, Rows } from "./parts.tsx";

const YEAR = 366;
export default function Closures({ port }: ScreenProps) {
  const { t } = useI18n();
  const f = useFormat();
  const version = useStaff((s) => s.version);
  const now = today(port);
  const read = useKept(useAsync(() => port.rows("closures", { order: "from_on.asc" }), [port, version]));
  const [open, setOpen] = useState<Row | "new" | null>(null);
  const [past, setPast] = useState(false);
  const [holidays, setHolidays] = useState(false);
  const may = port.me().can("closures", "create");
  if (open !== null) return <Closure key={open === "new" ? "new" : String(open["id"])} port={port} closure={open === "new" ? null : open} onClose={() => setOpen(null)} />;
  const all = read.status === "ready" ? read.value : [];
  const ahead = all.filter((c) => dayPart(c["to_on"]) >= now);
  const gone = all.filter((c) => dayPart(c["to_on"]) < now).reverse();
  const row = (c: Row) => {
    const [from, to] = [dayPart(c["from_on"]), dayPart(c["to_on"])];
    return { key: String(c["id"]), title: f.days(from, to), sub: yes(c["active"]) ? <bdi>{str(c["reason"])}</bdi> : <Run><Stop><bdi>{str(c["reason"])}</bdi></Stop>{t("set.openAnyway")}</Run>, pale: !yes(c["active"]), onOpen: () => setOpen(c) };
  };
  return (
    <Page title={t("nav.closures")} actions={may ? <>{hasCalendar(port) ? <Btn icon="calendar-plus" onClick={() => setHolidays(true)}>{t("set.holidays")}</Btn> : null}<Btn kind="main" icon="plus" onClick={() => setOpen("new")}>{t("set.newClosure")}</Btn></> : undefined} className="o-list">
      {read.status === "loading" ? <Loading /> : read.status === "error" ? <NotRead error={read.error} onRetry={read.reload} /> : (
        <>
          <p className="mut">{t("set.closuresSub")}</p>
          {ahead.length === 0 ? <Empty act={may ? <Btn onClick={() => setOpen("new")}>{t("set.firstClosure")}</Btn> : undefined}>{t("set.noClosures")}</Empty> : <Rows rows={ahead.map(row)} />}
          {gone.length === 0 ? null : past ? <><h2 className="set-h">{t("set.pastClosures")}</h2><Rows rows={gone.map(row)} /></> : <p><Btn kind="quiet" icon="chevron-down" onClick={() => setPast(true)}>{t("set.showPast", { n: gone.length })}</Btn></p>}
        </>
      )}
      {holidays && read.status === "ready" ? <Holidays port={port} closures={all} onClose={() => setHolidays(false)} /> : null}
    </Page>
  );
}
function Closure({ port, closure, onClose }: { port: StaffPort; closure: Row | null; onClose: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const id = idOf(closure?.["id"]);
  const [v, set] = useTyped({ from: closure === null ? "" : dayPart(closure["from_on"]), to: closure === null ? "" : dayPart(closure["to_on"]), reason: str(closure?.["reason"]) ?? "" });
  const [tried, setTried] = useState(false);
  const [ask, setAsk] = useState(false);
  const to = v.to === "" ? v.from : v.to;
  const badTo = v.from !== "" && (to < v.from || (Date.parse(to) - Date.parse(v.from)) / 86_400_000 > YEAR);
  const ok = v.from !== "" && !badTo;
  const now = today(port);
  const tours = useAsync(async () => (ok && to >= now ? (await toursBetween(port, v.from < now ? now : v.from, to)).filter(staysWhenClosed) : []), [port, v.from, to, ok, now]);
  const there = tours.status === "ready" ? tours.value : [];
  const guests = there.reduce((s, x) => s + (num(x["booked"]) ?? 0), 0);
  const save = () => {
    setTried(true);
    if (!ok || v.reason.trim() === "") return;
    const values: Row = { from_on: v.from, to_on: to, reason: v.reason.trim(), active: true };
    void saving.run(async () => { await (id === null ? port.save("closures", values) : port.update("closures", id, values)); }).then((done) => {
      if (!done) return;
      tell(t("programs.saved"));
      changed();
      onClose();
    });
  };
  return (
    <Page title={closure === null ? t("set.newClosure") : f.dayYear(dayPart(closure["from_on"]))} onBack={onClose}>
      <form className="col set-narrow" noValidate onSubmit={(e) => { e.preventDefault(); save(); }}>
        <div className="set-pair">
          <DateField label={t("set.from")} value={v.from} error={tried && v.from === "" ? t("setup.needed") : undefined} onChange={(from) => set({ from })} />
          <DateField label={t("set.to")} hint={t("set.toHint")} min={v.from === "" ? undefined : v.from} value={v.to} error={badTo ? t("set.badTo") : undefined} onChange={(x) => set({ to: x })} />
        </div>
        <TextField label={t("set.reason")} hint={t("set.reasonHint")} maxLength={120} value={v.reason} error={tried && v.reason.trim() === "" ? t("setup.needed") : undefined} onChange={(e) => set({ reason: e.target.value })} />
        {there.length === 0 ? null : <Say tone="warn" icon="triangle-alert" act={<Go className="btn" href={hrefOf("calloff", `day-${dayPart(f.dayOf(String(there[0]!["starts_at"])))}`)} onGo={() => goStaff("calloff", `day-${f.dayOf(String(there[0]!["starts_at"]))}`)}>{t("nav.calloff")}</Go>}>{t("set.toursStay", { n: there.length, g: guests })}</Say>}
        <SaveRow saving={saving} onSave={save} onClose={onClose} extra={id !== null && port.me().can("closures", "delete") ? <Btn icon="trash-2" onClick={() => setAsk(true)}>{t("set.openAgain")}</Btn> : undefined} />
      </form>
      {ask && id !== null ? <Ask title={t("set.openAsk")} text={t("set.openAskSub")} label={t("set.openAgain")} saving={saving} onClose={() => setAsk(false)} onYes={() => void saving.run(() => port.remove("closures", id)).then((done) => { if (done) { changed(); onClose(); } })} /> : null}
    </Page>
  );
}
