/** When a tour runs: its weekly departures, one more on a day of its own, and the next that come of them. */
import { useState } from "react";

import { hrefOf } from "../../app/address.ts";
import { useSaving } from "../../components/saving.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { DepRow, StateChip } from "../../components/tour.tsx";
import { Btn, Field, Go, Icon, SelectField } from "../../components/ui.tsx";
import { groupBy, num, str, yes, type Row } from "../../data/rows.ts";
import { Comma, useI18n } from "../../i18n/index.tsx";
import { addDays, instantIn, weekdayText } from "../../i18n/format.ts";
import { useFormat } from "../../i18n/useFormat.tsx";
import { refusalOf, type StaffPort } from "../../staff/port.ts";
import { hhmm, readPlan, saveDeparture, today, type Plan, type ProgramPage } from "../../staff/ports/office.ts";
import { changed, goStaff, tell, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { Num, SaveRow, useTyped, whole } from "./fields.tsx";
import { Day, Sect, useLang } from "./parts.tsx";
import { firstName, mayLead, nameOf, optionsFor, timeTyped, WEEKDAYS } from "./plan.ts";
import { languagesIn } from "./ProgramShell.tsx";

export const liveSlots = (slots: readonly Row[], day: string): Row[] => slots.filter((s) => yes(s["active"]) && (str(s["until_on"]) === null || String(s["until_on"]).slice(0, 10) >= day));
/** Rows of the same time, guide and stretch are one line: "Mon, Tue, Wed 10:00". */
export function useSlotLines(guides: readonly Row[]): (slots: readonly Row[]) => { key: string; id: string; days: string; starts: string; guide: string; span: string }[] {
  const { t, locale, list } = useI18n();
  const f = useFormat();
  const name = (w: string) => weekdayText(locale, `2027-06-${String(7 + WEEKDAYS.indexOf(w as "mon")).padStart(2, "0")}`);
  return (slots) => {
    const same = groupBy(slots.map((s) => ({ ...s, same: [hhmm(s["starts"]), s["guide_id"], s["vehicle_id"], s["language"], s["from_on"], s["until_on"]].join("|") })), "same");
    return [...same].map(([key, rows]) => {
      const days = WEEKDAYS.filter((w) => rows.some((r) => r["weekday"] === w));
      const [from, until] = [String(rows[0]!["from_on"]).slice(0, 10), str(rows[0]!["until_on"])?.slice(0, 10) ?? null];
      return { key, id: String(rows[0]!["id"]), days: days.length === 7 ? t("programs.daily") : list(days.map(name)), starts: hhmm(rows[0]!["starts"]), guide: firstName(nameOf(guides, rows[0]!["guide_id"])), span: until === null ? t("weekly.since", { from: f.dayYear(from) }) : t("weekly.span", { from: f.day(from), to: f.dayYear(until) }) };
    }).sort((a, b) => a.starts.localeCompare(b.starts));
  };
}

/** One tour on one day, with no weekly departure behind it. */
function OneDay({ port, page, plan, onClose }: { port: StaffPort; page: ProgramPage; plan: Plan; onClose: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const lang = useLang();
  const saving = useSaving();
  const { program } = page;
  const spoken = languagesIn(program["languages"]);
  const [v, set] = useTyped({ day: addDays(today(port), 1), starts: "", guide: "", vehicle: "", language: spoken[0] ?? "de-DE", places: String(num(program["places"]) ?? 20) });
  const starts = timeTyped(v.starts);
  const places = whole(v.places, 1, 2000);
  const ok = starts !== null && /^\d{4}-\d{2}-\d{2}$/.test(v.day) && places !== null;
  const from = ok ? instantIn(v.day, starts, port.zone()) : null;
  const past = from !== null && Date.parse(from) <= port.now();
  const that = useAsync(() => (ok ? readPlan(port, v.day, v.day) : Promise.resolve(plan)), [port, ok, v.day]);
  const tour: Row = { id: null, program_id: program["id"], guide_id: null, language: v.language, starts_at: from, ends_at: from === null ? null : new Date(Date.parse(from) + (num(program["minutes"]) ?? 60) * 60_000).toISOString() };
  const free = from !== null && that.status === "ready" ? optionsFor(tour, that.value, f.dayOf).filter((o) => o.fit === "free").map((o) => o.guide) : plan.guides.filter((g) => yes(g["active"]) && mayLead(g["id"], program["id"], plan.leads));
  const guide = free.some((g) => g["id"] === v.guide) ? v.guide : "";
  const refused = refusalOf(saving.error);
  return (
    <Sheet title={t("programs.oneDay")} onClose={onClose}>
      <div className="o-pair">
        <Field label={t("weekly.day")}>{(p) => <input type="date" {...p} value={v.day} min={today(port)} onChange={(e) => set({ day: e.target.value })} />}</Field>
        <Field label={t("weekly.time")} error={v.starts !== "" && starts === null ? t("weekly.timeBad") : undefined}>{(p) => <input inputMode="numeric" placeholder="10:00" {...p} value={v.starts} onChange={(e) => set({ starts: e.target.value })} />}</Field>
      </div>
      <SelectField label={t("dep.guide")} value={guide} onChange={(e) => set({ guide: e.target.value })} options={[{ value: "", label: t("weekly.noGuideYet") }, ...free.map((g) => ({ value: String(g["id"]), label: str(g["name"]) ?? "" }))]} />
      {plan.vehicles.length === 0 ? null : <SelectField label={t("dep.boat")} value={v.vehicle} onChange={(e) => set({ vehicle: e.target.value })} options={[{ value: "", label: t("weekly.onFoot") }, ...plan.vehicles.filter((x) => yes(x["active"])).map((x) => ({ value: String(x["id"]), label: str(x["name"]) ?? "" }))]} />}
      <SelectField label={t("common.language")} value={v.language} onChange={(e) => set({ language: e.target.value })} options={(spoken.length === 0 ? [v.language] : spoken).map((l) => ({ value: l, label: lang(l) }))} />
      <Num label={t("programs.placesWord")} before={t("programs.placesWord")} value={v.places} onChange={(x) => set({ places: x })} bad={places === null} />
      {refused?.code === "BOOKING_TAKEN" ? <p className="bad" role="alert">{t("week.takenNow")}</p> : null}
      <SaveRow saving={saving} can={ok && !past} why={past ? t("week.past") : v.starts === "" ? undefined : t("programs.lookAbove")} label={t("programs.makeDay")} onClose={onClose} onSave={() => void saving.run(async () => { const made = await saveDeparture(port, { program, day: v.day, starts: starts!, language: v.language, places: places!, guide: guide === "" ? null : guide, vehicle: v.vehicle === "" ? null : v.vehicle }); tell(t("programs.dayMade")); changed(); goStaff("departure", String(made["id"])); })} />
    </Sheet>
  );
}

export function ProgramDays({ port, page }: { port: StaffPort; page: ProgramPage }) {
  const { t } = useI18n();
  const f = useFormat();
  const version = useStaff((s) => s.version);
  const now = today(port);
  const [one, setOne] = useState(false);
  const plan = useAsync(() => readPlan(port, now, addDays(now, 27)), [port, now, version]);
  const guides = plan.status === "ready" ? plan.value.guides : [];
  const lines = useSlotLines(guides)(liveSlots(page.slots, now));
  const id = String(page.program["id"]);
  const next = plan.status === "ready" ? plan.value.tours.filter((x) => x["program_id"] === id && Date.parse(String(x["starts_at"])) > port.now()) : [];
  const may = port.me().can("departure_slots", "create") && page.program["state"] !== "ended";
  return (
    <>
      <Sect title={t("programs.weekly")} right={may ? <Btn className="pill" icon="plus" onClick={() => goStaff("weekly", `new-${id}`)}>{t("week.new")}</Btn> : undefined}>
        {lines.length === 0 ? <p className="o-none">{t("programs.noWeeklySub")}</p> : (
          <ul className="o-lines">{lines.map((l) => <li key={l.key}><Go className="o-line" href={hrefOf("weekly", l.id)} onGo={() => goStaff("weekly", l.id)}><b className="t o-17">{l.starts}</b><span className="grow"><b>{l.days}</b><br /><span className="mut">{l.guide === "" ? t("weekly.noGuide") : l.guide}<Comma />{l.span}</span></span><Icon name="chevron-right" size={20} /></Go></li>)}</ul>
        )}
      </Sect>
      <Sect title={t("programs.next")} right={may ? <Btn className="pill" icon="calendar-plus" onClick={() => setOne(true)}>{t("programs.oneDay")}</Btn> : undefined}>
        {next.length === 0 ? <p className="o-none">{t("programs.noNext")}</p> : (
          <ul className="o-deps">{next.slice(0, 12).map((x) => <li key={String(x["id"])}><Go className="o-go" href={hrefOf("departure", String(x["id"]))} onGo={() => goStaff("departure", String(x["id"]))}><DepRow starts={String(x["starts_at"])} title={<Day>{f.day(String(x["starts_at"]))}</Day>} chip={<StateChip of="departures" state={String(x["state"])} />}>{firstName(nameOf(guides, x["guide_id"])) || t("plan.noGuideSmall")}<Comma />{t("office.nOf", { n: num(x["booked"]) ?? 0, of: num(x["places"]) ?? 0 })}</DepRow></Go></li>)}</ul>
        )}
        {next.length > 12 ? <p className="mut">{t("programs.andMore", { n: next.length - 12 })}</p> : null}
      </Sect>
      {one && plan.status === "ready" ? <OneDay port={port} page={page} plan={plan.value} onClose={() => setOne(false)} /> : null}
    </>
  );
}
