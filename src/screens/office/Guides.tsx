/** The guides: who they are and what they lead, the tours before them, and the days they are away. */
import type { ReactNode } from "react";

import { hrefOf } from "../../app/address.ts";
import type { ScreenProps } from "../../app/staffScreens.ts";
import { useMedia } from "../../state/useMedia.ts";
import { Loading, NotRead } from "../../components/States.tsx";
import { useSaving, Failed } from "../../components/saving.tsx";
import { DepRow, StateChip, MailLink, PhoneLink } from "../../components/tour.tsx";
import { Btn, Chip, classes, Empty, Go, IconBtn, Say } from "../../components/ui.tsx";
import { idOf, num, str, yes, type Row } from "../../data/rows.ts";
import { addDays } from "../../i18n/format.ts";
import { Comma, useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { Page } from "../../staff/Frame.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { nameOfTour, readPlan, today, type Plan } from "../../staff/ports/office.ts";
import { changed, goStaff, tell, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { Away } from "./Away.tsx";
import { GuideForm } from "./GuideForm.tsx";
import { Amount, Day, Facts, Sect, useLang } from "./parts.tsx";
import { dayPart, firstName, isOn, languagesOf, mayLead } from "./plan.ts";

/** So far ahead the page looks for tours; a licence that ends within it is worth a word. */
const AHEAD = 42;
export const toursOf = (guide: unknown, plan: Plan, now: number): Row[] => plan.tours.filter((x) => idOf(x["guide_id"]) === guide && isOn(x) && Date.parse(String(x["starts_at"])) > now);
const licenceOf = (guide: Row): string | null => (str(guide["licence_until"]) === null ? null : dayPart(guide["licence_until"]));

export function useLeads(plan: Plan): (guide: Row) => string {
  const { t, list } = useI18n();
  return (guide) => {
    const open = plan.programs.filter((p) => p["state"] !== "ended");
    const may = open.filter((p) => mayLead(guide["id"], p["id"], plan.leads));
    return may.length === open.length ? t("guides.leadsAll") : may.length === 0 ? t("guides.leadsNone") : t("guides.leads", { tours: list(may.map((p) => str(p["name"]) ?? "")) });
  };
}

function List({ plan, on, port }: { plan: Plan; on: string | null; port: StaffPort }) {
  const { t, list } = useI18n();
  const f = useFormat();
  const lang = useLang();
  const leads = useLeads(plan);
  const now = today(port);
  const row = (g: Row): ReactNode => {
    const id = String(g["id"]);
    const off = plan.absences.filter((a) => idOf(a["guide_id"]) === id && dayPart(a["to_on"]) >= now).sort((a, b) => dayPart(a["from_on"]).localeCompare(dayPart(b["from_on"])))[0];
    const licence = licenceOf(g);
    const gone = off !== undefined && dayPart(off["from_on"]) <= now;
    return (
      <li key={id}>
        <Go className={classes("o-guide", on === id && "on")} href={hrefOf("guides", id)} aria-current={on === id ? "true" : undefined} onGo={() => goStaff("guides", id)}>
          <span className="row"><b className="grow o-17"><bdi>{str(g["name"])}</bdi></b>{gone ? <Chip tone="warn" icon="user">{t("guides.awayUntil", { day: f.day(dayPart(off["to_on"])) })}</Chip> : !yes(g["active"]) ? <Chip>{t("guides.gone")}</Chip> : null}</span>
          {languagesOf(g).length === 0 ? null : <span>{list(languagesOf(g).map(lang))}</span>}
          <span>{leads(g)}</span>
          {licence !== null && licence <= addDays(now, AHEAD) ? <b className={licence < now ? "bad" : "wrn"}>{t(licence < now ? "guides.licenceOver" : "guides.licenceEnds", { day: f.day(licence) })}</b> : null}
          {yes(g["freelance"]) ? <span className="mut">{t("guides.freelance")}</span> : null}
          {off !== undefined && !gone ? <span className="mut">{dayPart(off["from_on"]) === dayPart(off["to_on"]) ? t("guides.awayOn", { day: f.day(dayPart(off["from_on"])) }) : t("guides.awayFrom", { from: f.day(dayPart(off["from_on"])), to: f.day(dayPart(off["to_on"])) })}</span> : null}
        </Go>
      </li>
    );
  };
  return <ul className="rule o-guides">{[...plan.guides].sort((a, b) => Number(yes(b["active"])) - Number(yes(a["active"]))).map(row)}</ul>;
}

function Profile({ port, plan, guide, heading }: { port: StaffPort; plan: Plan; guide: Row; heading: boolean }) {
  const { t, list } = useI18n();
  const f = useFormat();
  const lang = useLang();
  const leads = useLeads(plan);
  const saving = useSaving();
  const now = today(port);
  const id = String(guide["id"]);
  const name = str(guide["name"]) ?? "";
  const tours = toursOf(id, plan, port.now());
  const licence = licenceOf(guide);
  const beyond = licence === null ? undefined : tours.find((x) => f.dayOf(String(x["starts_at"])) > licence);
  const off = plan.absences.filter((a) => idOf(a["guide_id"]) === id && dayPart(a["to_on"]) >= now).sort((a, b) => dayPart(a["from_on"]).localeCompare(dayPart(b["from_on"])));
  const stuck = tours.filter((x) => off.some((a) => dayPart(a["from_on"]) <= f.dayOf(String(x["starts_at"])) && f.dayOf(String(x["starts_at"])) <= dayPart(a["to_on"])));
  const may = port.me().can("guide_absences", "create");
  const pay = guide["pay_tour"] !== undefined;
  const [mail, phone] = [str(guide["email"]), str(guide["phone"])];
  return (
    <>
      <div className="row wrap">
        {heading ? <h2 className="o-guide-h grow"><bdi>{name}</bdi></h2> : null}
        {may ? <Btn kind="main" icon="calendar-days" onClick={() => goStaff("guides", `off-${id}`)}>{t("guides.isAway")}</Btn> : null}
        {port.me().can("guides", "update") ? <Btn icon="pencil" onClick={() => goStaff("guides", `edit-${id}`)}>{t("common.change")}</Btn> : null}
      </div>
      {stuck.length === 0 || !may ? null : <Say tone="warn" icon="triangle-alert" title={t("guides.stillTheirs", { who: firstName(name), n: stuck.length })} act={<Btn onClick={() => goStaff("guides", `away-${id}`)}>{t("today.handOver")}</Btn>}>{t("guides.stillSub")}</Say>}
      {beyond === undefined ? null : <Say tone="danger" icon="circle-x" title={t("guides.licenceBefore", { day: f.day(licence!), tour: f.day(String(beyond["starts_at"])) })}>{t("guides.licenceSub", { who: firstName(name), day: f.day(licence!) })}</Say>}
      {guide["user_id"] === null && yes(guide["active"]) ? <Say tone="info" icon="info" title={t("guides.noSignIn", { who: firstName(name) })} act={port.me().roles.includes("owner") && port.source === "live" ? <a className="btn" href="/settings/team" target="_blank" rel="noopener">{t("guides.toPeople")}</a> : undefined}>{t(port.me().roles.includes("owner") ? "guides.noSignInOwner" : "guides.noSignInSub")}</Say> : null}
      <Facts
        rows={[
          phone === null ? null : [t("guides.phone"), <PhoneLink phone={phone} />],
          mail === null ? null : [t("guides.mail"), <MailLink mail={mail} />],
          [t("guides.languages"), languagesOf(guide).length === 0 ? t("common.notSaid") : list(languagesOf(guide).map(lang))],
          [t("nav.programs"), leads(guide)],
          licence === null && str(guide["licence_no"]) === null ? null : [t("guides.licence"), <>{f.said(str(guide["licence_no"]), str(guide["licence_by"]))}{licence === null ? null : <> {t("guides.until", { day: f.dayYear(licence) })}</>}</>],
          pay ? [t("guides.pay"), <>{[["pay_tour", "guides.aTour"], ["pay_hour", "guides.anHour"], ["pay_guest", "guides.aGuest"]].flatMap(([c, w]) => ((num(guide[c!]) ?? 0) === 0 ? [] : [<span key={c} className="o-pay"><Amount>{f.money(num(guide[c!])!)}</Amount> {t(w as "guides.aTour")}</span>]))}{["pay_tour", "pay_hour", "pay_guest"].every((c) => (num(guide[c]) ?? 0) === 0) ? t("guides.noPay") : null}</>] : null,
          [t("guides.asked"), t(yes(guide["asks"]) ? "guides.asksYes" : "guides.asksNo")],
        ]}
      />
      {off.length === 0 ? null : (
        <Sect title={t("guides.away")}>
          <Failed saving={saving} />
          <ul className="o-who">
            {off.map((a) => (
              <li key={String(a["id"])}>
                <span className="grow"><b>{f.days(dayPart(a["from_on"]), dayPart(a["to_on"]))}</b><br />{t(a["reason"] === "holiday" ? "guides.holiday" : "guides.other")}</span>
                {may ? <><Btn onClick={() => goStaff("guides", `days-${String(a["id"])}-${id}`)}>{t("common.change")}</Btn><IconBtn icon="trash-2" quiet label={t("guides.isBack", { day: f.day(dayPart(a["from_on"])) })} onClick={() => void saving.run(async () => { await port.remove("guide_absences", String(a["id"])); tell(t("guides.backNow", { who: firstName(name) })); changed(); })} /></> : null}
              </li>
            ))}
          </ul>
        </Sect>
      )}
      <Sect title={t("guides.next")} right={tours.length === 0 ? undefined : <b className="o-count">{tours.length}</b>}>
        {tours.length === 0 ? <p className="o-none">{t("guides.noTours", { n: AHEAD / 7 })}</p> : (
          <ul className="o-deps">{tours.slice(0, 10).map((x) => <li key={String(x["id"])}><Go className="o-go" href={hrefOf("departure", String(x["id"]))} onGo={() => goStaff("departure", String(x["id"]))}><DepRow starts={String(x["starts_at"])} title={<bdi>{nameOfTour(x)}</bdi>} chip={<StateChip of="departures" state={String(x["state"])} />}><Day>{f.day(String(x["starts_at"]))}</Day><Comma />{t("office.nOf", { n: num(x["booked"]) ?? 0, of: num(x["places"]) ?? 0 })}</DepRow></Go></li>)}</ul>
        )}
        {tours.length > 10 ? <p className="mut">{t("programs.andMore", { n: tours.length - 10 })}</p> : null}
      </Sect>
    </>
  );
}

export default function Guides({ port, rest }: ScreenProps) {
  const { t } = useI18n();
  const wide = useMedia("(min-width: 900px)");
  const version = useStaff((s) => s.version);
  const now = today(port);
  const plan = useAsync(() => readPlan(port, now, addDays(now, AHEAD)), [port, now, version]);
  const may = port.me().can("guides", "create");
  const m = /^(?:(edit|off|away|days)-)?(\w+?)(?:-(\w+))?$/.exec(rest ?? "");
  const [what, absence, id] = m === null ? [null, null, null] : m[1] === "days" ? ["days", m[2]!, m[3] ?? null] : [m[1] ?? null, null, m[2]!];
  if (plan.status !== "ready") return <Page title={t("nav.guides")} onBack={rest === null ? undefined : () => goStaff("guides")}>{plan.status === "error" ? <NotRead error={plan.error} onRetry={plan.reload} /> : <Loading />}</Page>;
  const p = plan.value;
  if (rest === "new") return <Page title={t("guides.add")} onBack={() => goStaff("guides")} className="o-form">{may ? <GuideForm port={port} plan={p} guide={null} /> : null}</Page>;
  if (p.guides.length === 0)
    return (
      <Page title={t("nav.guides")}>
        <Empty act={may ? <Btn kind="main" icon="plus" onClick={() => goStaff("guides", "new")}>{t("guides.add")}</Btn> : undefined}><b>{t("guides.none")}</b><br />{t("guides.noneSub")}</Empty>
      </Page>
    );
  const guide = p.guides.find((g) => g["id"] === id) ?? (rest === null && wide ? (p.guides.find((g) => yes(g["active"])) ?? p.guides[0]) : undefined);
  const who = firstName(str(guide?.["name"]));
  const add = may ? <Btn icon="plus" onClick={() => goStaff("guides", "new")}>{t("guides.add")}</Btn> : undefined;
  const title = guide === undefined || wide ? t("nav.guides") : what === "off" || what === "away" || what === "days" ? t("guides.whoAway", { who }) : (str(guide["name"]) ?? "");
  const body =
    guide === undefined ? null
    : what === "edit" ? <GuideForm key={rest} port={port} plan={p} guide={guide} />
    : what === null ? <Profile key={String(guide["id"])} port={port} plan={p} guide={guide} heading={wide} />
    : <Away key={rest} port={port} plan={p} guide={guide} absence={absence} known={what === "away"} heading={wide} />;
  return (
    <Page title={title} onBack={guide === undefined || wide ? undefined : () => goStaff("guides", what === null ? undefined : String(guide["id"]))} actions={guide === undefined || wide ? add : undefined} className="o-list">
      {rest !== null && guide === undefined ? <Say tone="info" icon="info" title={t("guides.notThere")} /> : null}
      {wide ? <div className="o-two"><List plan={p} on={guide === undefined ? null : String(guide["id"])} port={port} /><div className="col">{body}</div></div> : guide === undefined ? <List plan={p} on={null} port={port} /> : <div className="col">{body}</div>}
    </Page>
  );
}
