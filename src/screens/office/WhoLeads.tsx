/** Who leads a tour: every guide with the reason for or against, one press that hands it over, two who change places, and who helps. */
import { useState } from "react";

import { Failed, useSaving } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Btn, Empty, Icon, SelectField } from "../../components/ui.tsx";
import { idOf, str, type Row } from "../../data/rows.ts";
import { useI18n, type Params } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { addHelper, giveTo, nameOfTour, readPlan, removeHelper, swapGuides, type Plan } from "../../staff/ports/office.ts";
import { changed, goStaff, tell } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { refusalOf } from "../../staff/port.ts";
import { firstName, optionsFor, type Option } from "./plan.ts";
import { useLang } from "./parts.tsx";

function useWhy(tour: Row): (o: Option) => string {
  const { t } = useI18n();
  const f = useFormat();
  const lang = useLang();
  return (o) => {
    const other: Params = o.other === null ? {} : { tour: nameOfTour(o.other), time: f.time(String(o.other["starts_at"])) };
    const reason = t(`lead.fit.${o.fit}` as "lead.fit.free", other);
    return o.fit === "free" && o.speaks !== null ? t(o.speaks ? "lead.freeSpeaks" : "lead.freeSilent", { language: lang(tour["language"]) }) : reason;
  };
}

function Body({ port, tour, plan, onDone }: { port: StaffPort; tour: Row; plan: Plan; onDone: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const saving = useSaving();
  const why = useWhy(tour);
  const [helper, setHelper] = useState("");
  const [swap, setSwap] = useState<Option | null>(null);
  const list = optionsFor(tour, plan, f.dayOf);
  const id = String(tour["id"]);
  const mine = idOf(tour["guide_id"]);
  const helping = plan.helpers.filter((h) => idOf(h["departure_id"]) === id);
  const done = (said: string) => {
    tell(said);
    changed();
    onDone();
  };
  const take = (o: Option) =>
    void saving.run(async () => {
      await giveTo(port, id, String(o.guide["id"]), { guide_id: tour["guide_id"] });
      done(t("lead.given", { who: firstName(str(o.guide["name"])) }));
    });
  const refused = refusalOf(saving.error);
  if (plan.guides.length === 0) return <Empty act={<Btn kind="main" icon="plus" onClick={() => goStaff("guides", "new")}>{t("guides.add")}</Btn>}>{t("guides.none")}</Empty>;
  if (swap !== null && swap.other !== null)
    return (
      <div className="col">
        <p>{t("lead.swapAsk", { who: firstName(str(swap.guide["name"])), time: f.time(String(tour["starts_at"])), mine: firstName(str(plan.guides.find((g) => g["id"] === mine)?.["name"])), other: nameOfTour(swap.other), otherTime: f.time(String(swap.other["starts_at"])) })}</p>
        <Failed saving={saving} />
        <div className="row wrap">
          <Btn kind="main" busy={saving.busy} onClick={() => void saving.run(async () => { await swapGuides(port, tour, swap.other!); done(t("lead.swapped")); })}>{t("lead.swapDo")}</Btn>
          <Btn kind="quiet" onClick={() => setSwap(null)}>{t("common.back")}</Btn>
        </div>
      </div>
    );
  const spare = list.filter((o) => o.fit === "free" && !helping.some((h) => idOf(h["guide_id"]) === o.guide["id"]));
  return (
    <>
      <Failed saving={saving}>{refused?.code === "BOOKING_TAKEN" ? t("lead.taken") : refused?.code === "ROW_CHANGED" ? t("lead.quicker") : undefined}</Failed>
      <ul className="rule o-who">
        {list.map((o) => {
          const name = str(o.guide["name"]) ?? "";
          const can = o.fit === "free";
          return (
            <li key={String(o.guide["id"])}>
              <span className="grow"><b><bdi>{name}</bdi></b><br /><span className={can || o.fit === "now" ? undefined : "mut"}>{why(o)}</span></span>
              {can ? <Btn kind="main" busy={saving.busy} onClick={() => take(o)}>{t("lead.take", { who: firstName(name) })}</Btn> : o.fit === "now" ? <Icon name="check" size={22} /> : o.swap ? <Btn icon="arrow-right-left" onClick={() => setSwap(o)}>{t("lead.swap")}</Btn> : null}
            </li>
          );
        })}
      </ul>
      <p className="mut">{t(mine === null ? "lead.oneTapFirst" : "lead.oneTap")}</p>
      {port.me().can("departure_guides", "create") ? (
        <div className="col">
          <h3>{t("lead.helpers")}</h3>
          {helping.length === 0 ? <p className="mut">{t("lead.nobodyHelps")}</p> : (
            <ul className="o-who rule">
              {helping.map((h) => {
                const who = str(plan.guides.find((g) => g["id"] === h["guide_id"])?.["name"]) ?? "";
                return (
                  <li key={String(h["id"])}>
                    <span className="grow"><b><bdi>{who}</bdi></b><br />{t(`lead.${String(h["state"])}` as "lead.planned")}</span>
                    <Btn busy={saving.busy} aria-label={t("lead.unhelp", { who })} onClick={() => void saving.run(async () => { await removeHelper(port, String(h["id"])); done(t("lead.unhelped", { who: firstName(who) })); })}>{t("lead.takeOff")}</Btn>
                  </li>
                );
              })}
            </ul>
          )}
          {spare.length === 0 ? null : (
            <div className="o-inline">
              <SelectField label={t("lead.helperWho")} value={helper} onChange={(e) => setHelper(e.target.value)} options={[{ value: "", label: t("lead.pick") }, ...spare.map((o) => ({ value: String(o.guide["id"]), label: str(o.guide["name"]) ?? "" }))]} />
              <Btn icon="user-plus" disabled={helper === ""} busy={saving.busy} onClick={() => void saving.run(async () => { const who = spare.find((o) => o.guide["id"] === helper)!.guide; await addHelper(port, id, who); done(t("lead.helped", { who: firstName(str(who["name"])) })); })}>{t("lead.helperAdd")}</Btn>
            </div>
          )}
        </div>
      ) : null}
    </>
  );
}

export function WhoLeads({ port, tour, onClose }: { port: StaffPort; tour: Row; onClose: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const day = f.dayOf(String(tour["starts_at"]));
  const plan = useAsync(() => readPlan(port, day, day), [port, tour["id"]]);
  // The row of the plan is the newest one: whoever opened the list a while ago still hands over what is there now.
  const now = plan.status === "ready" ? (plan.value.tours.find((x) => x["id"] === tour["id"]) ?? tour) : tour;
  return (
    <Sheet title={t("lead.title")} onClose={onClose}>
      <p><b>{nameOfTour(now)}</b><br />{f.slot(String(now["starts_at"]), String(now["ends_at"]))}</p>
      {plan.status === "loading" ? <Loading /> : plan.status === "error" ? <NotRead error={plan.error} onRetry={plan.reload} /> : <Body port={port} tour={now} plan={plan.value} onDone={onClose} />}
    </Sheet>
  );
}
