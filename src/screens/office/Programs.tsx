/** The tours the company offers: how each stands, what it costs, and when it runs. */
import { hrefOf } from "../../app/address.ts";
import type { ScreenProps } from "../../app/staffScreens.ts";
import { useKept } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Btn, Go, Icon } from "../../components/ui.tsx";
import { groupBy, num, str, yes, type Row } from "../../data/rows.ts";
import { Comma, useI18n } from "../../i18n/index.tsx";
import { weekdayText } from "../../i18n/format.ts";
import { useFormat } from "../../i18n/useFormat.tsx";
import { Page } from "../../staff/Frame.tsx";
import { hhmm, today } from "../../staff/ports/office.ts";
import { goStaff, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { WEEKDAYS } from "./plan.ts";
import { ProgramChip, useLength } from "./ProgramShell.tsx";

const ORDER = ["on_sale", "draft", "paused", "ended"];
/** "Mon–Sun 10:00, 14:00": the days by their times, one line for all that run alike. */
export function useRhythm(): (slots: readonly Row[], day: string) => string[] {
  const { t, locale, list, comma } = useI18n();
  return (slots, day) => {
    const live = slots.filter((s) => yes(s["active"]) && (str(s["until_on"]) === null || String(s["until_on"]).slice(0, 10) >= day));
    const times = new Map<string, Set<string>>();
    for (const w of WEEKDAYS) {
      const at = [...new Set(live.filter((s) => s["weekday"] === w).map((s) => hhmm(s["starts"])))].sort().join(comma);
      if (at !== "") times.set(at, (times.get(at) ?? new Set()).add(w));
    }
    // 7 June 2027 was a Monday: the name of a day is read from any that was one.
    const name = (w: string) => weekdayText(locale, `2027-06-${String(7 + WEEKDAYS.indexOf(w as "mon")).padStart(2, "0")}`);
    return [...times].map(([at, days]) => (days.size === 7 ? t("programs.everyDay", { times: at }) : t("programs.onDays", { days: list([...days].map(name)), times: at })));
  };
}

export default function Programs({ port }: ScreenProps) {
  const { t } = useI18n();
  const f = useFormat();
  const length = useLength();
  const rhythm = useRhythm();
  const version = useStaff((s) => s.version);
  const read = useKept(useAsync(async () => {
    const [programs, prices, slots] = await Promise.all([port.rows("programs", { order: "name.asc" }), port.rows("program_prices"), port.rows("departure_slots")]);
    return { programs: [...programs].sort((a, b) => ORDER.indexOf(String(a["state"])) - ORDER.indexOf(String(b["state"]))), prices: groupBy(prices.filter((p) => yes(p["active"])), "program_id"), slots: groupBy(slots, "program_id") };
  }, [port, version]));
  const may = port.me().can("programs", "create");
  return (
    <Page title={t("nav.programs")} actions={may ? <Btn kind="main" icon="plus" onClick={() => goStaff("program", "new")}>{t("programs.new")}</Btn> : undefined} className="o-list">
      {read.status === "loading" ? <Loading /> : read.status === "error" ? <NotRead error={read.error} onRetry={read.reload} /> : read.value.programs.length === 0 ? (
        <div className="o-first"><p><b>{t("today.noTours")}</b></p><p>{t("programs.noneSub")}</p>{may ? <Btn kind="main" onClick={() => goStaff("program", "new")}>{t("today.firstTour")}</Btn> : null}</div>
      ) : (
        <ul className="rule o-lines">
          {read.value.programs.map((p) => {
            const id = String(p["id"]);
            const real = (read.value.prices.get(id) ?? []).map((x) => num(x["price"]) ?? 0).filter((x) => x > 0);
            const runs = rhythm(read.value.slots.get(id) ?? [], today(port));
            const photo = port.fileUrl(p["photo"]);
            return (
              <li key={id}>
                <Go href={hrefOf("program", id)} onGo={() => goStaff("program", id)} className={p["state"] === "ended" ? "o-line past-one" : "o-line"}>
                  <span className="o-pic">{photo === null ? <Icon name="image" size={22} /> : <img src={photo} alt="" />}</span>
                  <span className="grow"><b><bdi>{str(p["name"])}</bdi></b><br />{length(num(p["minutes"]) ?? 0)}<Comma />{t("programs.places", { n: num(p["places"]) ?? 0 })}{real.length === 0 ? null : <><Comma />{t("programs.from", { m: f.money(Math.min(...real)) })}</>}</span>
                  <span className="o-when-runs">{runs.length === 0 ? (p["state"] === "ended" ? null : <span className="mut">{t("programs.noWeekly")}</span>) : runs.map((r) => <span key={r}>{r}<br /></span>)}</span>
                  <ProgramChip state={String(p["state"])} />
                  <Icon name="chevron-right" size={20} />
                </Go>
              </li>
            );
          })}
        </ul>
      )}
    </Page>
  );
}
