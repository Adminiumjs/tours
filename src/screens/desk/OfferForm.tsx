/** The offer for a private tour, built from top to bottom: the day, the groups and who leads them, the price for all, and until when. */
import { useMemo, useState } from "react";

import { Failed, useSaving } from "../../components/saving.tsx";
import { Loading, NotRead } from "../../components/States.tsx";
import { Amount, Day, Time } from "../../components/tour.tsx";
import { hrefOf } from "../../app/address.ts";
import { Btn, classes, Field, Go, Icon, SelectField, TextField, Tick } from "../../components/ui.tsx";
import { idOf, num, str } from "../../data/rows.ts";
import { addDays, tidy } from "../../i18n/format.ts";
import { Comma, useI18n } from "../../i18n/index.tsx";
import { LANGUAGES } from "../../i18n/languages.ts";
import { useFormat } from "../../i18n/useFormat.tsx";
import { refusalOf, type StaffPort } from "../../staff/port.ts";
import { paysOnline } from "../../staff/ports/online.ts";
import { costOf, lengthOf, sendOffer, type Group, type RequestPage } from "../../staff/ports/money.ts";
import { readPlan, today } from "../../staff/ports/office.ts";
import { changed, goStaff, tell, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { useCoins } from "../../i18n/coins.ts";
import { whole } from "../office/fields.tsx";
import { Pills, useLang } from "../office/parts.tsx";
import { firstName, timeTyped, type Option } from "../office/plan.ts";
import { boatOut, capped, daysOf, guidesFor, placesWord, plusMinutes, split, usualBoat, usualPrice, usualStart, type TypedGroup } from "./build.ts";

const HOUR = 3_600_000;
export function OfferForm({ port, page, onNo }: { port: StaffPort; page: RequestPage; onNo?: () => void }) {
  const { t, rich, list, colon, said } = useI18n();
  const f = useFormat();
  const lang = useLang();
  const coins = useCoins(port);
  const company = useStaff((s) => s.company);
  const saving = useSaving();
  const { request, slots, prices, parts } = page;
  const program = page.program!;
  const zone = port.zone();
  const people = num(request["people"]) ?? 0;
  const now = today(port);
  const places = placesWord(program);
  const minutes = num(program["minutes"]) ?? 60;

  const [extra, setExtra] = useState<string | null>(null);
  const days = useMemo(() => daysOf(request, now, extra), [request, now, extra]);
  const [day, setDay] = useState(() => days[0]!);
  const [groups, setGroups] = useState<TypedGroup[]>(() => split(people, places > 0 && people > places ? 2 : 1, usualStart(slots)).map((g) => ({ starts: g.starts, people: String(g.people), guide: "" })));
  const [open, setOpen] = useState<number | null>(null);
  const [language, setLanguage] = useState(str(request["language"]) ?? "en-US");
  const [picked, setBoat] = useState<string | null>(null);
  const usual = usualPrice(prices, people);
  const [price, setPrice] = useState(() => (usual > 0 ? coins.typed(usual) : ""));
  const [allowed, setTransfer] = useState(false);
  // Without an account nobody could transfer anything.
  const bank = num(company["transfer_ready"]) === 1;
  const pays = useAsync(() => paysOnline(port), [port]);
  // Where nobody can pay online the transfer is the only way, and without an account there is none.
  const offline = pays.status === "ready" && pays.value === false;
  const transfer = (allowed || offline) && bank;
  const noWay = offline && !bank;
  const [hours, setHours] = useState(num(company["offer_hours"]) ?? 48);
  const [pressed, setPressed] = useState(false);

  const [first, last] = [days[0]!, days.at(-1)!];
  const plan = useAsync(() => readPlan(port, first, last), [port, first, last, page]);
  if (plan.status === "error") return <NotRead error={plan.error} onRetry={plan.reload} />;
  if (plan.status !== "ready") return <Loading />;
  const p = plan.value;
  const boat = picked ?? usualBoat(slots, String(program["kind"]), p.vehicles) ?? "";

  const at = groups.map((g) => timeTyped(g.starts));
  const options = (d: string, i: number): Option[] => (at[i] == null ? [] : guidesFor(page, p, d, at[i], minutes, language, zone, f.dayOf));
  const can = (o: Option) => o.fit === "free" || o.fit === "now";
  /** Whoever is picked, or the first who is free, speaks the language and does not lead the other group. */
  const guideAt = (d: string): (Option | null)[] => {
    const taken = new Set<string>();
    return groups.map((g, i) => {
      const all = options(d, i);
      const hand = g.guide === "" || g.guide === "none" ? undefined : all.find((o) => o.guide["id"] === g.guide);
      const pick = g.guide === "none" ? null : (hand ?? all.find((o) => can(o) && !taken.has(String(o.guide["id"])) && o.speaks !== false) ?? all.find((o) => can(o) && !taken.has(String(o.guide["id"]))) ?? null);
      if (pick !== null) taken.add(String(pick.guide["id"]));
      return pick;
    });
  };
  const guides = guideAt(day);
  const done: Group[] = groups.map((g, i) => ({ starts: at[i] ?? "00:00", people: whole(g.people, 1, 200) ?? 0, guide: guides[i]?.guide ?? null }));
  const many = done.reduce((sum, g) => sum + g.people, 0);
  const sum = coins.above(price);
  const cost = costOf(parts, done, program);
  const starts = [...done].map((g) => g.starts).sort()[0]!;
  const close = num(company["close_hours"]) ?? 2;
  const untilOf = (h: number) => capped(port.now() + h * HOUR, day, starts, close, zone);
  const payBy = capped(port.now() + (num(company["transfer_days"]) ?? 7) * 24 * HOUR, day, starts, close, zone);
  const spans = [...new Set([num(company["offer_hours"]) ?? 48, 24, 48, 72, 168])].sort((a, b) => a - b).filter((h, i, all) => i === 0 || untilOf(h) !== untilOf(all[i - 1]!));
  const until = untilOf(hours);
  const blocked = boatOut(page, p, day, done, boat === "" ? null : boat, zone);
  const twice = guides.length === 2 && guides[0] !== null && guides[0]!.guide["id"] === guides[1]?.guide["id"];
  const shut = p.closures.find((c) => String(c["from_on"]).slice(0, 10) <= day && day <= String(c["to_on"]).slice(0, 10));
  const over = Date.parse(until) <= port.now() + 60_000;
  const wrong = at.some((x) => x === null) || done.some((g) => g.people === 0) || many > 200 || guides.some((g) => g !== null && !can(g)) || twice || blocked !== null || sum === null || over || noWay;

  const set = (i: number, patch: Partial<TypedGroup>) => setGroups(groups.map((g, x) => (x === i ? { ...g, ...patch } : g)));
  const out = (o: Option) => t(o.fit === "away" ? "req.isAway" : o.fit === "licence" ? "req.licence" : "req.isOut", { name: firstName(str(o.guide["name"])), when: o.other === null ? "" : f.time(String(o.other["ends_at"])) });
  const send = () => {
    setPressed(true);
    if (wrong) return;
    void saving.run(async () => {
      const second = done.length === 2 ? [...done].sort((a, b) => a.starts.localeCompare(b.starts))[1]! : null;
      try {
        await sendOffer(port, {
          page, day, groups: done, vehicle: boat === "" ? null : boat, language, price: sum!, label: t("req.groupOf", { n: many }), until, payBy: transfer ? payBy : null,
          note: second === null ? null : t(second.guide === null ? "req.noteAlone" : "req.note", { n: second.people, time: second.starts, name: str(second.guide?.["name"]) ?? "" }),
        });
      } catch (error) {
        changed();
        throw error;
      }
      tell(t("req.sent"));
      changed();
    });
  };
  const perHead = cost.lines.filter((l) => l.kind === "part" && l.people).reduce((s, l) => s + l.amount, 0) / Math.max(1, many);
  const paidGuides = cost.lines.filter((l) => l.kind === "guide");
  const costs = list([
    ...(paidGuides.length > 0 ? [t("req.costGuides", { n: paidGuides.length })] : []),
    ...cost.lines.filter((l) => l.kind === "part" && !l.people).map((l) => l.name),
    ...(perHead > 0 ? [t("req.costEach", { m: coins.text(coins.round(perHead)) })] : []),
  ]);
  const seesPay = p.guides.length === 0 || p.guides.some((g) => "pay_tour" in g);
  const stays = tidy((sum ?? 0) - cost.total);
  const refused = refusalOf(saving.error);
  return (
    <form className="col m-offer" noValidate onSubmit={(e) => { e.preventDefault(); send(); }}>
      <section>
        <h3 className="m-h">{t("req.whichDay")}</h3>
        <div className="rule" role="group" aria-label={t("req.whichDay")}>
          {days.map((d) => {
            const [on, all] = [d === day, options(d, 0)];
            const names = (x: Option[]) => (x.length === 0 ? t("req.nobody") : list(x.map((o) => firstName(str(o.guide["name"])))));
            const wish = d === String(request["wish_on"]).slice(0, 10) ? "req.theirWish" : d === String(request["wish_on_2"] ?? "").slice(0, 10) ? "req.theirSecond" : null;
            return (
              <button key={d} type="button" className={classes("bare m-fits", on && "on")} aria-pressed={on} onClick={() => setDay(d)}>
                <span><b><Day>{f.day(d)}</Day></b>{wish === null ? null : <><br />{t(wish)}</>}</span>
                <span><b>{t("req.free")}{colon}</b>{names(all.filter(can))}</span>
                <span>{t("req.out")}{colon}{names(all.filter((o) => !can(o)))}</span>
                <span className="m-tickmark">{on ? <Icon name="check" size={20} /> : null}</span>
              </button>
            );
          })}
        </div>
        <div className="m-another"><Field label={t("desk.otherDay")}>{(x) => <input type="date" {...x} min={now} max={addDays(now, 730)} value={extra ?? ""} onChange={(e) => { if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value) && e.target.value >= now) { setExtra(e.target.value); setDay(e.target.value); } }} />}</Field></div>
        {shut === undefined ? null : <p className="bad">{str(shut["reason"]) === null ? t("req.closedDay") : t("req.closedFor", { why: str(shut["reason"])! })}</p>}
      </section>
      <section>
        <div className="row m-groups"><h3 className="grow">{t("req.howManyGroups")}</h3><Pills hidden label={t("req.howManyGroups")} value={groups.length === 1 ? "one" : "two"} list={[{ value: "one", label: t("req.one") }, { value: "two", label: t("req.two") }]} onPick={(v) => { setOpen(null); setGroups(split(people, v === "one" ? 1 : 2, at[0] ?? usualStart(slots)).map((g, i) => ({ starts: g.starts, people: String(g.people), guide: groups[i]?.guide ?? "" }))); }} /></div>
        {groups.map((g, i) => {
          const guide = guides[i] ?? null;
          const bad = guide !== null && !can(guide);
          return (
            <div key={i} className="m-group">
              <Time>{at[i] ?? "–"}</Time>
              <span className="grow"><b>{groups.length === 1 ? t("req.group") : t("req.groupN", { n: i + 1 })}</b><Comma />{t("found.people", { n: done[i]!.people })}</span>
              <span className="row"><Icon name="user" size={18} />{guide === null ? t("weekly.noGuideYet") : <bdi>{firstName(str(guide.guide["name"]))}</bdi>}</span>
              <Btn className="pill" aria-expanded={open === i} aria-label={t("req.changeGroup", { n: i + 1 })} onClick={() => setOpen(open === i ? null : i)}>{t(open === i ? "common.close" : "common.change")}</Btn>
              {open !== i ? null : (
                <div className="m-edit">
                  <TextField label={t("weekly.time")} inputMode="numeric" value={g.starts} error={at[i] == null ? t("weekly.timeBad") : undefined} onChange={(e) => set(i, { starts: e.target.value })} />
                  <TextField label={t("req.howMany")} inputMode="numeric" value={g.people} error={done[i]!.people === 0 ? t("req.needPeople") : undefined} onChange={(e) => set(i, { people: e.target.value })} />
                  <SelectField label={t("dep.guide")} value={g.guide === "none" ? "none" : String(guide?.guide["id"] ?? "none")} options={[{ value: "none", label: t("weekly.noGuideYet") }, ...options(day, i).map((o) => ({ value: String(o.guide["id"]), label: can(o) ? said(str(o.guide["name"]), o.speaks === false && t("req.speaksNot", { language: lang(language) })) : out(o) }))]} onChange={(e) => set(i, { guide: e.target.value })} />
                </div>
              )}
              {bad ? <p className="bad" role="alert">{out(guide)}</p> : at[i] == null || done[i]!.people === 0 ? (open === i ? null : <p className="bad" role="alert">{t("req.lookGroup")}</p>) : null}
            </div>
          );
        })}
        {twice ? <p className="bad" role="alert">{t("req.sameGuide")}</p> : null}
        {many !== people && many > 0 ? <p className="mut">{t("req.otherCount", { a: many, b: people })}</p> : null}
        {many > 200 ? <p className="bad" role="alert">{t("req.tooMany")}</p> : null}
        {places > 0 && Math.max(...done.map((g) => g.people)) > places ? <p className="mut">{t("req.overPlaces", { tour: str(program["name"]) ?? "", n: places })}</p> : groups.length === 2 && people > places ? <p className="mut">{t("req.oneTooFew", { tour: str(program["name"]) ?? "", n: places })}</p> : null}
        <div className="m-two m-extra">
          <SelectField label={t("req.tourIn")} value={language} options={LANGUAGES.map((l) => ({ value: l, label: lang(l) }))} onChange={(e) => setLanguage(e.target.value)} />
          {p.vehicles.length === 0 ? null : <SelectField label={t("dep.boat")} value={boat} error={blocked === null ? undefined : t("req.boatOut", { tour: str(blocked["title"]) ?? str(blocked["tour"]) ?? "", from: f.time(String(blocked["starts_at"])), to: f.time(String(blocked["ends_at"])) })} options={[{ value: "", label: t("weekly.onFoot") }, ...p.vehicles.map((x) => ({ value: idOf(x["id"])!, label: str(x["name"]) ?? "" }))]} onChange={(e) => setBoat(e.target.value)} />}
        </div>
        {minutes < lengthOf(done, program) ? <p className="mut">{t("req.inPlan", { from: starts, to: plusMinutes(starts, lengthOf(done, program)) })}</p> : null}
      </section>
      <section className="m-price">
        <TextField label={t("req.priceAll")} hint={usual > 0 ? t("req.usual", { m: coins.text(usual) }) : undefined} mono inputMode="decimal" value={price} error={pressed && sum === null ? t("req.badAmount") : undefined} onChange={(e) => setPrice(e.target.value)} />
        <div>
          <p>{cost.total > 0 ? rich("req.costs", { m: <b><Amount>{coins.text(cost.total)}</Amount></b>, what: <>{costs}</> }) : t("req.noCosts")}</p>
          {seesPay ? null : <p className="mut">{t("req.noPay")}</p>}
          {sum === null || (cost.total === 0 && !seesPay) ? null : <p className="o-17"><b>{t(stays >= 0 ? "req.stay" : "req.less", { m: coins.text(Math.abs(stays)) })}</b></p>}
        </div>
      </section>
      {bank && offline ? <p>{t("req.onlyTransfer")} {t("req.moneyBy", { day: f.day(payBy) })}</p> : bank ? <Tick on={transfer} onChange={setTransfer} label={t("req.byTransfer")} sub={transfer ? t("req.moneyBy", { day: f.day(payBy) }) : undefined} /> : <p className={noWay ? "wrn" : "mut"}>{noWay ? <>{t("desk.noOnline")} </> : null}{t("req.noBank")}{port.me().can("settings", "update") ? <> <Go className="o-link" href={hrefOf("settings", "money")} onGo={() => goStaff("settings", "money")}>{t("req.toBank")}</Go></> : null}</p>}
      <Failed saving={saving}>{refused?.code === "ROW_CHANGED" ? t("req.quicker") : refused?.code === "BOOKING_TAKEN" ? t("week.takenNow") : undefined}</Failed>
      {over ? <p className="bad" role="alert">{t("req.tooSoon")}</p> : pressed && wrong ? <p className="bad" role="alert">{t("programs.lookAbove")}</p> : null}
      <div className="row wrap m-send">
        <Btn type="submit" kind="main" size="big" icon="send" busy={saving.busy} disabled={over || noWay}>{t("req.send")}</Btn>
        {onNo === undefined ? null : <Btn size="big" onClick={onNo}>{t("req.sayNo")}</Btn>}
        <span className="mut">{over ? null : rich("req.openForThem", { when: <Day>{f.when(until)}</Day> })}</span>
        {spans.length < 2 ? null : <div className="m-span"><SelectField label={t("req.howLong")} value={String(spans.includes(hours) ? hours : spans[0])} options={spans.map((h) => ({ value: String(h), label: f.when(untilOf(h)) }))} onChange={(e) => setHours(Number(e.target.value))} /></div>}
      </div>
    </form>
  );
}
