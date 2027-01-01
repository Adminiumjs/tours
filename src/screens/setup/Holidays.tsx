/** The coming public holidays, to tick those to close on. A tour that is planned on one is named and stays. */
import { useState } from "react";

import { Failed, useSaving } from "../../components/saving.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Btn, SelectField, Tick } from "../../components/ui.tsx";
import { num, str, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { closedOn, closeOn, holidaysAhead, WHOLE } from "../../staff/ports/holidays.ts";
import { staysWhenClosed, today, toursBetween } from "../../staff/ports/office.ts";
import { changed, tell } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { countryName } from "../../i18n/countries.ts";

const AREAS = { "alsace-moselle": "set.area.alsace", "england-and-wales": "set.area.england" } as const;
async function readAhead(port: StaffPort) {
  const country = str((await port.rows("settings", { limit: 1 }))[0]?.["country"]);
  const areas = country === null ? new Map<string, never>() : await holidaysAhead(port, country, today(port));
  const days = [...areas.values()].flat().map((d) => d.day).sort();
  const tours = days.length === 0 ? [] : (await toursBetween(port, days[0]!, days.at(-1)!)).filter(staysWhenClosed);
  return { country, areas, tours };
}
export function Holidays({ port, closures, onClose }: { port: StaffPort; closures: readonly Row[]; onClose: () => void }) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const read = useAsync(() => readAhead(port), [port]);
  const [picked, setPicked] = useState<string | null>(null);
  const [on, setOn] = useState<ReadonlySet<string>>(new Set());
  const { country, areas, tours } = read.status === "ready" ? read.value : { country: null, areas: new Map<string, never>(), tours: [] };
  const area = picked ?? [...areas.keys()][0] ?? WHOLE;
  const days = areas.get(area) ?? [];
  const free = days.filter((d) => !closedOn(closures, d.day));
  const chosen = free.filter((d) => on.has(d.day));
  const land = country === null ? "" : countryName(locale, country);
  const areaName = (a: string) => (a === WHOLE ? land : a in AREAS ? t(AREAS[a as keyof typeof AREAS]) : a);
  const planned = (day: string) => {
    const there = tours.filter((x) => f.dayOf(String(x["starts_at"])) === day);
    return there.length === 0 ? undefined : t("set.toursStay", { n: there.length, g: there.reduce((s, x) => s + (num(x["booked"]) ?? 0), 0) });
  };
  const save = () => {
    let n = 0;
    // What was closed before an error stays closed, and the list then says so.
    void saving.run(async () => { n = await closeOn(port, chosen); }).then((done) => {
      changed();
      if (!done) return;
      tell(t("set.holidaysAdded", { n }));
      onClose();
    });
  };
  return (
    <Sheet title={t("set.holidays")} onClose={onClose} foot={<>{chosen.length === 0 ? null : <Btn kind="main" busy={saving.busy} onClick={save}>{t("set.holidaysAdd", { n: chosen.length })}</Btn>}<Btn kind="quiet" onClick={onClose}>{t("common.cancel")}</Btn></>}>
      {read.status === "loading" ? <Loading /> : read.status === "error" ? <NotRead error={read.error} onRetry={read.reload} /> : country === null ? <p>{t("set.holidaysNowhere")}</p> : areas.size === 0 ? <p>{t("set.holidaysNone", { where: land })}</p> : (
        <div className="col">
          <p className="mut">{t("set.holidaysFrom", { where: areaName(area) })}</p>
          {areas.size < 2 ? null : <SelectField label={t("set.holidaysArea")} value={area} options={[...areas.keys()].map((a) => ({ value: a, label: areaName(a) }))} onChange={(e) => setPicked(e.target.value)} />}
          {free.length < 2 ? null : <p><Btn onClick={() => setOn(new Set(chosen.length === free.length ? [] : free.map((d) => d.day)))}>{t(chosen.length === free.length ? "set.holidaysNoTick" : "set.holidaysAll")}</Btn></p>}
          <ul className="set-holidays">
            {days.map((d) => {
              const shut = !free.includes(d);
              return <li key={d.day}><Tick on={shut || on.has(d.day)} disabled={shut} onChange={(yes) => setOn((was) => new Set(yes ? [...was, d.day] : [...was].filter((x) => x !== d.day)))} label={<>{f.dayYear(d.day)}<br /><b><bdi>{d.name}</bdi></b></>} sub={shut ? t("set.holidaysShut") : planned(d.day)} /></li>;
            })}
          </ul>
          {area === WHOLE ? <p className="mut">{t("set.holidaysWhole")}</p> : null}
        </div>
      )}
      <Failed saving={saving} />
    </Sheet>
  );
}
