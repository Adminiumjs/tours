/** Around every page of one tour of the catalogue: its name, whether it is sold, its three pages, and what a guest sees of it. */
import type { ReactNode } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { Failed, useKept, useSaving } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Days, type DayFree } from "../../components/tour.tsx";
import { Btn, Chip, Icon, Say } from "../../components/ui.tsx";
import { groupBy, num, str, wordsIn, yes, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { addDays } from "../../i18n/format.ts";
import { useFormat } from "../../i18n/useFormat.tsx";
import { Page } from "../../staff/Frame.tsx";
import { copyProgram, lackingIn, putOnSale, readProgram, toursBetween, type Lacking, type ProgramPage } from "../../staff/ports/office.ts";
import type { StaffPort } from "../../staff/port.ts";
import { changed, goStaff, tell, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import type { Saving } from "./fields.tsx";
import { Tabs, useLang } from "./parts.tsx";

export type ProgramTab = "basics" | "costs" | "days";
export const PROGRAM_CHIPS = { draft: ["n", "pencil"], on_sale: ["pos", "check"], paused: ["warn", "pause"], ended: ["n", "flag"] } as const;
export function ProgramChip({ state }: { state: string }) {
  const { t } = useI18n();
  const [tone, icon] = PROGRAM_CHIPS[state as "draft"] ?? PROGRAM_CHIPS.draft;
  return <Chip tone={tone} icon={icon}>{t(`programs.${state}` as "programs.draft")}</Chip>;
}
/** "3 hours", "2 hours 30 minutes". */
export function useLength(): (minutes: number) => string {
  const { t } = useI18n();
  return (minutes) => {
    const [h, m] = [Math.floor(minutes / 60), minutes % 60];
    return [h > 0 ? t("programs.hours", { n: h }) : "", m > 0 ? t("programs.minutes", { n: m }) : ""].filter((x) => x !== "").join(" ");
  };
}
export const linesOf = (text: string): string[] => text.split("\n").map((x) => x.trim()).filter((x) => x !== "");
export const PHOTOS = ["photo", "photo_2", "photo_3", "photo_4"] as const;
export const languagesIn = (v: unknown): string[] => {
  const list: unknown = typeof v === "string" && v.startsWith("[") ? JSON.parse(v) : v;
  return Array.isArray(list) ? list.map(String) : [];
};
/** Its words in the page's language, else in the first it has. */
export const textOfProgram = (texts: readonly Row[], locale: string): Row => texts.find((x) => String(x["language"]).split("-")[0] === locale.split("-")[0]) ?? texts[0] ?? {};

/** What an adult pays, where it costs anything: "from" names what somebody can book at, and a child does not come alone. */
export const bookable = (prices: readonly Row[]): number[] => prices.filter((p) => (num(p["is_adult"]) ?? 0) > 0).map((p) => num(p["price"]) ?? 0).filter((x) => x > 0);

/** The guest's page, small, drawn from the same rows: what is missing shows as a gap in it. */
function Seen({ port, page, next }: { port: StaffPort; page: ProgramPage; next: Row[] | null }) {
  const { t, locale, list, comma } = useI18n();
  const f = useFormat();
  const lang = useLang();
  const length = useLength();
  const { program, texts, prices } = page;
  const text = textOfProgram(texts, locale);
  const real = bookable(prices);
  const photo = PHOTOS.map((c) => port.fileUrl(program[c])).find((u) => u !== null) ?? null;
  const included = linesOf(wordsIn(program["included"], locale));
  const not = linesOf(wordsIn(program["not_included"], locale));
  const state = String(program["state"]);
  const start = f.dayOf(new Date(port.now()).toISOString());
  const by = groupBy((next ?? []).filter((x) => ["planned", "going", "to_decide"].includes(String(x["state"])) && !yes(x["private"])).map((x) => ({ ...x, day: f.dayOf(String(x["starts_at"])) })), "day");
  const days = Array.from({ length: 14 }, (_, i): DayFree => {
    const day = addDays(start, i);
    const tours = by.get(day) ?? [];
    const open = tours.filter((x) => Date.parse(String(x["sales_close_at"] ?? x["starts_at"])) > port.now());
    if (tours.length > 0 && open.length === 0) return { day, state: "closed", left: null };
    const left = Math.max(-1, ...open.map((x) => (num(x["places"]) ?? 0) - (num(x["booked"]) ?? 0) - (num(x["kept_back"]) ?? 0)));
    return { day, state: left < 0 ? "none" : left === 0 ? "full" : "free", left: left > 0 && left <= 3 ? left : null };
  });
  return (
    <aside className="o-seen" aria-label={t("programs.seen")}>
      <p className="row"><Icon name="smartphone" size={19} /><b>{t("programs.seen")}</b></p>
      <div className="o-phone" inert>
        {photo === null ? <div className="gap">{t("programs.noPicture")}</div> : <img src={photo} alt="" />}
        <div className="in">
          <h3><bdi>{str(text["title"]) ?? str(program["name"])}</bdi></h3>
          {str(text["short"]) === null ? <p className="wrn">{t("programs.noShort")}</p> : <p><bdi>{str(text["short"])}</bdi></p>}
          <ul className="facts">
            <li>{length(num(program["minutes"]) ?? 0)}</li>
            <li>{prices.length === 0 ? <span className="bad">{t("programs.noPrice")}</span> : real.length === 0 ? t("programs.free") : t("programs.from", { m: f.money(Math.min(...real)) })}</li>
            {languagesIn(program["languages"]).length === 0 ? null : <li>{list(languagesIn(program["languages"]).map(lang))}</li>}
          </ul>
          {state === "paused" ? <Say tone="n" icon="calendar-x" title={t("programs.seenPaused")} /> : state === "ended" ? <Say tone="n" icon="calendar-x" title={t("programs.seenEnded")} /> : next === null ? null : next.length === 0 ? <p className="mut">{t("programs.seenNoDays")}</p> : <><h4>{t("days.pick")}</h4><Days days={days} picked={null} onPick={() => undefined} /></>}
          {included.length + not.length === 0 ? null : (
            <>
              <h4>{t("programs.inPrice")}</h4>
              <ul className="rule in-list">
                {included.map((x) => <li key={x}><Icon name="check" size={19} /><bdi>{x}</bdi></li>)}
                {not.length === 0 ? null : <li><Icon name="minus" size={19} />{t("programs.notIn", { what: not.join(comma) })}</li>}
              </ul>
            </>
          )}
        </div>
      </div>
    </aside>
  );
}

function Selling({ port, page, saving, lacking }: { port: StaffPort; page: ProgramPage; saving: Saving; lacking: readonly Lacking[] }) {
  const { t } = useI18n();
  const { program } = page;
  const id = String(program["id"]);
  const name = str(program["name"]) ?? "";
  const move = (work: () => Promise<unknown>, said: string) => void saving.run(async () => { await work(); tell(said); changed(); });
  const state = String(program["state"]);
  return (
    <>
      <ProgramChip state={state} />
      {state === "draft" ? <Btn kind="main" size="big" disabled={lacking.length > 0} busy={saving.busy} onClick={() => move(() => putOnSale(port, id), t("programs.nowOnSale", { tour: name }))}>{t("programs.putOnSale")}</Btn> : null}
      {state === "on_sale" ? <Btn icon="pause" busy={saving.busy} onClick={() => move(() => port.update("programs", id, { state: "paused" }), t("programs.nowPaused", { tour: name }))}>{t("programs.pause")}</Btn> : null}
      {state === "paused" ? <Btn kind="main" busy={saving.busy} onClick={() => move(() => putOnSale(port, id), t("programs.nowOnSale", { tour: name }))}>{t("programs.sellAgain")}</Btn> : null}
      {state === "ended" ? <Btn icon="copy" busy={saving.busy} onClick={() => void saving.run(async () => { const made = await copyProgram(port, page, t("programs.copyOf", { tour: name })); changed(); goStaff("program", String(made["id"])); })}>{t("programs.copy")}</Btn> : null}
    </>
  );
}

const LACKS: Record<Lacking, string> = { price: "prices", text: "texts", "meeting-point": "where", package: "tax" };
/** `rest` is the tour's own number; the page inside gets everything about it. `onLack` opens the row where something is missing. */
export function ProgramShell({ port, id, tab, children }: { port: ScreenProps["port"]; id: string; tab: ProgramTab; children: (page: ProgramPage, saving: Saving) => ReactNode }) {
  const { t } = useI18n();
  const version = useStaff((s) => s.version);
  const read = useKept(useAsync(() => readProgram(port, id), [port, id, version]));
  const f = useFormat();
  const start = f.dayOf(new Date(port.now()).toISOString());
  const next = useAsync(async () => (await toursBetween(port, start, addDays(start, 13))).filter((x) => String(x["program_id"]) === id), [port, id, version, start]);
  const saving = useSaving();
  const page = read.status === "ready" ? read.value : null;
  if (page === null)
    return (
      <Page title={t("nav.program")} onBack={() => goStaff("programs")}>
        {read.status === "loading" ? <Loading /> : read.status === "error" ? <NotRead error={read.error} onRetry={read.reload} /> : <Say tone="info" icon="info" title={t("programs.gone")} act={<Btn onClick={() => goStaff("programs")}>{t("nav.programs")}</Btn>} />}
      </Page>
    );
  const { program } = page;
  const lacking = lackingIn(program);
  const state = String(program["state"]);
  return (
    <Page title={<bdi>{str(program["name"])}</bdi>} onBack={() => goStaff("programs")} actions={<span className="row wrap o-selling"><Selling port={port} page={page} saving={saving} lacking={lacking} /></span>} className="o-program">
      <div className="o-with-seen">
        <div className="o-col">
          <Tabs label={t("programs.pages")} value={tab} list={[{ value: "basics", label: t("programs.basics") }, { value: "costs", label: t("nav.costs") }, { value: "days", label: t("programs.days") }]} onPick={(v) => (v === "costs" ? goStaff("costs", id) : goStaff("program", v === "days" ? `days-${id}` : id))} />
          <Failed saving={saving} />
          {state === "draft" && lacking.length > 0 ? (
            <Say tone="danger" icon="circle-alert" title={t("programs.lacking", { n: lacking.length })}>
              <ul className="o-lacks">{lacking.map((l) => <li key={l}><button type="button" className="bare o-link" onClick={() => goStaff("program", `${LACKS[l]}-${id}`)}>{t(`programs.lack.${l}`)}</button></li>)}</ul>
            </Say>
          ) : state === "paused" ? <Say tone="warn" icon="pause" title={t("programs.pausedNow")}>{t("programs.pausedSub")}</Say> : state === "ended" ? <Say tone="n" icon="flag" title={t("programs.endedNow")}>{t("programs.endedSub")}</Say> : null}
          {children(page, saving)}
        </div>
        <Seen port={port} page={page} next={next.status === "ready" ? next.value : null} />
      </div>
    </Page>
  );
}
