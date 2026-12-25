/** One tour of the catalogue: closed rows that say what is set, and one that stands open to change it. `new` starts one. */
import { useState, type ReactNode } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { Photos } from "../../components/Photos.tsx";
import { Failed, useSaving } from "../../components/saving.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Btn, Icon, IconBtn, Say, SelectField, TextArea, TextField, Tick } from "../../components/ui.tsx";
import { idOf, num, str, wordsIn, yes, type Row } from "../../data/rows.ts";
import { Comma, Run, useI18n } from "../../i18n/index.tsx";
import { typed } from "../../i18n/format.ts";
import { useFormat } from "../../i18n/useFormat.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { includedFor, savePrices, saveText, type ProgramPage } from "../../staff/ports/office.ts";
import { changed, goStaff, tell, useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";
import { Num, SaveRow, useTyped, whole, type Saving } from "./fields.tsx";
import { NewProgram } from "./NewProgram.tsx";
import { Day, Pills, useLang } from "./parts.tsx";
import { amountTyped } from "./plan.ts";
import { ProgramDays } from "./ProgramDays.tsx";
import { languagesIn, linesOf, PHOTOS, ProgramShell, useLength } from "./ProgramShell.tsx";

/** The languages a tour is guided in and described in: those of the app, and a few more people guide in. */
export const GUIDED = ["de-DE", "en-US", "fr-FR", "es-ES", "it-IT", "nl-NL", "da-DK", "sv-SE", "pl-PL", "cs-CZ", "pt-PT", "tr-TR", "uk-UA", "ru-RU", "ar-EG", "zh-CN", "ja-JP"] as const;
export const KINDS = ["walk", "boat", "bus", "tasting", "workshop", "other"] as const;
const wordsMap = (v: unknown): Record<string, string> => {
  const w: unknown = typeof v === "string" && v.trimStart().startsWith("{") ? JSON.parse(v) : v;
  return typeof w === "object" && w !== null ? (w as Record<string, string>) : {};
};

interface FormProps { port: StaffPort; page: ProgramPage; saving: Saving; close: () => void; company: Row }
type Key = "texts" | "pictures" | "length" | "where" | "languages" | "who" | "prices" | "inside" | "places" | "least" | "cancel" | "booking" | "tax";
const KEYS: readonly Key[] = ["texts", "pictures", "length", "where", "languages", "who", "prices", "inside", "places", "least", "cancel", "booking", "tax"];
const say = (v: unknown): string => (num(v) === null ? "" : String(num(v)));

/** Saves what the open row holds; the numbers it showed are sent with it, so a change by somebody else is not lost under this one. */
function useSave({ port, page, saving, close }: FormProps): (patch: Row, before?: () => Promise<unknown>) => void {
  const { t } = useI18n();
  return (patch, before) =>
    void saving.run(async () => {
      if (before !== undefined) await before();
      if (Object.keys(patch).length > 0) {
        const seen = Object.fromEntries(Object.keys(patch).filter((k) => typeof page.program[k] === "number").map((k) => [k, page.program[k]]));
        await port.update("programs", String(page.program["id"]), patch, undefined, Object.keys(seen).length === 0 ? undefined : seen);
      }
      tell(t("programs.saved"));
      changed();
      close();
    });
}

function TextsForm(p: FormProps) {
  const { t } = useI18n();
  const lang = useLang();
  const save = useSave(p);
  const { program, texts } = p.page;
  const have = texts.map((x) => String(x["language"]));
  const [mine, setMine] = useState(have[0] ?? languagesIn(program["languages"])[0] ?? "de-DE");
  const [name, setName] = useState(str(program["name"]) ?? "");
  const [kind, setKind] = useState(str(program["kind"]) ?? "other");
  const [all, setAll] = useState<Record<string, Row>>(() => Object.fromEntries(texts.map((x) => [String(x["language"]), { title: x["title"], short: x["short"], long: x["long"], bring_text: x["bring_text"] }])));
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set());
  const now = all[mine] ?? {};
  const set = (patch: Row) => {
    setAll({ ...all, [mine]: { ...now, ...patch } });
    setTouched(new Set([...touched, mine]));
  };
  const offered = [...new Set([...have, ...languagesIn(program["languages"]), ...Object.keys(all), mine])];
  const nameless = [...touched].filter((l) => str(all[l]?.["title"]) === null);
  const can = name.trim() !== "" && nameless.length === 0;
  const area = (key: string, label: string, max: number, rows: number, hint?: string) => <TextArea label={label} hint={hint} rows={rows} maxLength={max} value={str(now[key]) ?? ""} onChange={(e) => set({ [key]: e.target.value })} />;
  return (
    <div className="col">
      <TextField label={t("programs.name")} hint={t("programs.nameHint")} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
      <Pills label={t("programs.kind")} list={KINDS.map((k) => ({ value: k, label: t(`programs.kinds.${k}`) }))} value={kind as "walk"} onPick={setKind} />
      <Pills label={t("programs.textIn")} list={offered.map((l) => ({ value: l, label: lang(l) }))} value={mine} onPick={setMine} />
      <SelectField label={t("programs.anotherLanguage")} value="" onChange={(e) => e.target.value !== "" && setMine(e.target.value)} options={[{ value: "", label: t("lead.pick") }, ...GUIDED.filter((l) => !offered.includes(l)).map((l) => ({ value: l, label: lang(l) }))]} />
      <TextField label={t("programs.nameIn", { language: lang(mine) })} hint={t("programs.longNames")} maxLength={160} value={str(now["title"]) ?? ""} error={nameless.includes(mine) ? t("programs.needsName") : undefined} onChange={(e) => set({ title: e.target.value })} />
      {area("short", t("programs.short"), 300, 2)}
      {area("long", t("programs.long"), 5000, 5)}
      {area("bring_text", t("programs.bring"), 1000, 2)}
      <SaveRow saving={p.saving} can={can} why={t("programs.needsName")} onClose={p.close} onSave={() => save({ name: name.trim(), kind }, async () => { for (const l of touched) await saveText(p.port, String(program["id"]), l, { ...Object.fromEntries(Object.entries(all[l]!).map(([k, v]) => [k, str(v)?.trim() ?? null])), included_text: includedFor(program["included"], l) }); })} />
    </div>
  );
}
function PicturesForm(p: FormProps) {
  const { t } = useI18n();
  const [kept, setKept] = useState(PHOTOS.map((c) => p.page.program[c]).filter((v) => str(v) !== null));
  const [files, setFiles] = useState<File[]>([]);
  // What went up already is not sent again when the row under it is refused.
  const [sent] = useState(() => new Map<File, string>());
  return (
    <div className="col">
      <p className="mut">{t("programs.picturesHint")}</p>
      {kept.length === 0 ? null : <div className="shots">{kept.map((ref, i) => <figure key={String(ref)}><img src={p.port.fileUrl(ref) ?? undefined} alt={t("photos.one", { n: i + 1 })} /><button type="button" className="btn sq" aria-label={t("photos.remove", { n: i + 1 })} onClick={() => setKept(kept.filter((x) => x !== ref))}><Icon name="x" size={20} /></button></figure>)}</div>}
      <Photos files={files} onChange={setFiles} max={4 - kept.length} />
      <SaveRow saving={p.saving} onClose={p.close} onSave={() => void p.saving.run(async () => {
        const id = String(p.page.program["id"]);
        for (const file of files) if (!sent.has(file)) sent.set(file, await p.port.upload("programs", PHOTOS[Math.min(3, kept.length + files.indexOf(file))]!, file, file.name, id));
        const refs = [...kept, ...files.map((f) => sent.get(f)!)];
        await p.port.update("programs", id, Object.fromEntries(PHOTOS.map((c, i) => [c, refs[i] ?? null])));
        tell(t("programs.saved"));
        changed();
        p.close();
      })} />
    </div>
  );
}
function LengthForm(p: FormProps) {
  const { t } = useI18n();
  const save = useSave(p);
  const length = useLength();
  const was = num(p.page.program["minutes"]) ?? 60;
  const [v, set] = useTyped({ h: String(Math.floor(was / 60)), m: String(was % 60) });
  const [h, m] = [whole(v.h, 0, 99), whole(v.m, 0, 59)];
  const all = h === null || m === null ? null : h * 60 + m;
  const night = all !== null && all >= 1440;
  const can = all !== null && all > 0 && !night;
  return (
    <div className="col">
      <div className="row wrap"><Num label={t("programs.hoursWord")} value={v.h} onChange={(x) => set({ h: x })} after={t("programs.hoursWord")} bad={h === null || night} /><Num label={t("programs.minutesWord")} value={v.m} onChange={(x) => set({ m: x })} after={t("programs.minutesWord")} bad={m === null} /></div>
      {night ? <Say tone="danger" icon="circle-x" title={t("programs.night")}>{t("programs.nightSub")}</Say> : null}
      <SaveRow saving={p.saving} can={can} why={night ? undefined : t("programs.lengthBad")} onClose={p.close} onSave={() => save({ minutes: all })} extra={all === was ? undefined : <Btn onClick={() => set({ h: String(Math.floor(was / 60)), m: String(was % 60) })}>{t("programs.backTo", { length: length(was) })}</Btn>} />
      <p className="mut sm">{t("programs.lengthNew")}</p>
    </div>
  );
}
function WhereForm(p: FormProps) {
  const { t, locale } = useI18n();
  const save = useSave(p);
  const points = useAsync(() => p.port.rows("meeting_points", { order: "name.asc" }), [p.port]);
  const [id, setId] = useState(idOf(p.page.program["meeting_point_id"]) ?? "");
  const [name, setName] = useState("");
  const list = points.status === "ready" ? points.value.filter((x) => yes(x["active"]) || x["id"] === id) : [];
  const how = wordsIn(list.find((x) => x["id"] === id)?.["how_to_find"], locale);
  const fresh = points.status === "ready" && (list.length === 0 || id === "+");
  return (
    <div className="col">
      {list.length === 0 ? null : <SelectField label={t("programs.where")} value={id} onChange={(e) => setId(e.target.value)} options={[...(id === "" ? [{ value: "", label: t("lead.pick") }] : []), ...list.map((x) => ({ value: String(x["id"]), label: str(x["name"]) ?? "" })), { value: "+", label: t("programs.newPoint") }]} />}
      {how === "" ? null : <p className="mut">{how}</p>}
      {fresh ? <TextField label={t("programs.pointName")} hint={t("programs.pointHint")} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /> : null}
      <SaveRow saving={p.saving} can={fresh ? name.trim() !== "" : id !== ""} onClose={p.close} onSave={() => (fresh ? void p.saving.run(async () => { const made = await p.port.save("meeting_points", { name: name.trim() }); await p.port.update("programs", String(p.page.program["id"]), { meeting_point_id: made["id"] }); tell(t("programs.saved")); changed(); p.close(); }) : save({ meeting_point_id: id }))} />
    </div>
  );
}
function LanguagesForm(p: FormProps) {
  const { t } = useI18n();
  const lang = useLang();
  const save = useSave(p);
  const [list, setList] = useState(languagesIn(p.page.program["languages"]));
  return (
    <div className="col">
      <fieldset><legend className="lbl">{t("programs.guidedIn")}</legend><div className="o-pills">{GUIDED.map((l) => <Btn key={l} className={list.includes(l) ? "pill on" : "pill"} aria-pressed={list.includes(l)} onClick={() => setList(list.includes(l) ? list.filter((x) => x !== l) : [...list, l])}>{lang(l)}</Btn>)}</div></fieldset>
      <SaveRow saving={p.saving} can={list.length > 0} why={t("programs.oneLanguage")} onClose={p.close} onSave={() => save({ languages: list })} />
    </div>
  );
}
function WhoForm(p: FormProps) {
  const { t } = useI18n();
  const save = useSave(p);
  const [age, setAge] = useState(say(p.page.program["age_from"]));
  const can = age.trim() === "" || whole(age, 0, 99) !== null;
  return (
    <div className="col">
      <Num label={t("programs.ageFrom")} before={t("programs.ageFrom")} value={age} onChange={setAge} after={t("programs.years")} bad={!can} />
      <p className="mut">{t("programs.ageHint")}</p>
      <SaveRow saving={p.saving} can={can} why={t("programs.numberBad")} onClose={p.close} onSave={() => save({ age_from: age.trim() === "" ? null : whole(age, 0, 99) })} />
    </div>
  );
}

interface PriceLine { key: string; id: string | null; label: string; texts: Record<string, string>; from: string; to: string; price: string; seats: string; adults: string; open: boolean }
function PricesForm(p: FormProps) {
  const { t, locale, told } = useI18n();
  const f = useFormat();
  const lang = useLang();
  const { program, prices, texts } = p.page;
  const [list, setList] = useState<PriceLine[]>(() => {
    const there = prices.map((x): PriceLine => ({ key: String(x["id"]), id: String(x["id"]), label: str(x["label"]) ?? "", texts: wordsMap(x["label_texts"]), from: say(x["age_from"]), to: say(x["age_to"]), price: typed(num(x["price"]) ?? 0, locale, f.digits), seats: say(x["seats"]) || "1", adults: say(x["is_adult"]) || "0", open: false }));
    return there.length > 0 ? there : [{ key: "new-0", id: null, label: t("programs.adult"), texts: {}, from: "", to: "", price: "", seats: "1", adults: "1", open: true }];
  });
  const [made, setMade] = useState(1);
  const set = (key: string, patch: Partial<PriceLine>) => setList(list.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  const bad = (x: PriceLine) => ({ label: x.label.trim() === "", price: amountTyped(x.price, f.digits) === null, from: x.from.trim() !== "" && whole(x.from, 0, 99) === null, to: x.to.trim() !== "" && (whole(x.to, 0, 99) === null || Number(x.to) < Number(x.from || 0)), seats: whole(x.seats, 0, 20) === null, adults: whole(x.adults, 0, 20) === null });
  const can = list.length > 0 && !list.some((x) => Object.values(bad(x)).includes(true)) && list.some((x) => Number(x.adults) > 0);
  const others = [...new Set([...languagesIn(program["languages"]), ...texts.map((x) => String(x["language"]))])];
  const dearer = list.find((x) => x.id !== null && amountTyped(x.price, f.digits) !== null && Number(amountTyped(x.price, f.digits)) !== num(prices.find((y) => String(y["id"]) === x.id)?.["price"]));
  const sign = f.money(0).replace(/[\d.,\s]/g, "");
  const ages = (x: PriceLine) => (x.from === "" && x.to === "" ? t("programs.anyAge") : x.to === "" ? `${x.from}+` : `${x.from || "0"}–${x.to}`);
  return (
    <div className="col">
      <div className="o-prices" role="table" aria-label={t("programs.prices")}>
        <div role="row" className="head"><span role="columnheader">{t("programs.forWhom")}</span><span role="columnheader">{t("programs.ages")}</span><span role="columnheader">{t("dep.price")}</span><span role="columnheader">{t("programs.placesWord")}</span><span role="columnheader">{t("programs.adults")}</span><span role="columnheader"><span className="vh">{t("common.change")}</span></span></div>
        {list.map((x) => (
          <div key={x.key} role="row" className={x.open ? "one open" : "one"}>
            <span role="cell"><b>{x.label === "" ? t("programs.newPrice") : <bdi>{x.label}</bdi>}</b></span>
            <span role="cell"><bdi dir="ltr">{ages(x)}</bdi></span>
            <span role="cell"><Num wide label={told(t("dep.price"), x.label)} value={x.price} onChange={(price) => set(x.key, { price })} after={sign} bad={x.price !== "" && bad(x).price} /></span>
            <span role="cell">{x.seats}</span>
            <span role="cell">{Number(x.adults) > 0 ? Number(x.adults) > 1 ? x.adults : <><Icon name="check" size={20} /><span className="vh">{t("common.yes")}</span></> : t("common.no")}</span>
            <span role="cell"><IconBtn icon={x.open ? "chevron-up" : "pencil"} quiet label={told(t("common.change"), x.label)} aria-expanded={x.open} onClick={() => set(x.key, { open: !x.open })} /></span>
            {!x.open ? null : (
              <div role="cell" className="more">
                <TextField label={t("programs.forWhom")} hint={t("programs.forWhomHint")} maxLength={80} value={x.label} onChange={(e) => set(x.key, { label: e.target.value })} />
                {others.map((l) => <TextField key={l} label={t("programs.forWhomIn", { language: lang(l) })} maxLength={80} value={x.texts[l] ?? ""} onChange={(e) => set(x.key, { texts: { ...x.texts, [l]: e.target.value } })} />)}
                <div className="row wrap"><Num label={t("programs.ageFrom")} before={t("programs.ageFrom")} value={x.from} onChange={(from) => set(x.key, { from })} bad={bad(x).from} /><Num label={t("programs.ageTo")} before={t("programs.ageTo")} value={x.to} onChange={(to) => set(x.key, { to })} bad={bad(x).to} /></div>
                <div className="row wrap"><Num label={t("programs.takesPlaces")} before={t("programs.takesPlaces")} value={x.seats} onChange={(seats) => set(x.key, { seats })} bad={bad(x).seats} /><Num label={t("programs.adultsIn")} before={t("programs.adultsIn")} value={x.adults} onChange={(adults) => set(x.key, { adults })} bad={bad(x).adults} /></div>
                {Number(x.adults) > 0 ? null : <p className="mut">{t("programs.notAlone")}</p>}
                {list.length < 2 ? null : <div><Btn icon="trash-2" onClick={() => setList(list.filter((y) => y.key !== x.key))}>{t("programs.dropPrice")}</Btn></div>}
              </div>
            )}
          </div>
        ))}
      </div>
      {dearer === undefined || program["state"] === "draft" ? null : <Say tone="info" icon="users" title={t("programs.bookedKeep", { m: f.money(num(prices.find((y) => String(y["id"]) === dearer.id)!["price"]) ?? 0) })}>{t("programs.bookedKeepSub")}</Say>}
      <SaveRow
        saving={p.saving} can={can} why={list.some((x) => Number(x.adults) > 0) ? t("programs.priceBad") : t("programs.needsAdult")} onClose={p.close}
        extra={<Btn icon="plus" onClick={() => { setList([...list, { key: `new-${String(made)}`, id: null, label: "", texts: {}, from: "", to: "", price: "", seats: "1", adults: "1", open: true }]); setMade(made + 1); }}>{t("programs.anotherPrice")}</Btn>}
        onSave={() => void p.saving.run(async () => {
          await savePrices(p.port, String(program["id"]), list.map((x) => {
            const words = Object.fromEntries(Object.entries(x.texts).filter(([, v]) => v.trim() !== "").map(([k, v]) => [k, v.trim()]));
            return { id: x.id, label: x.label.trim(), label_texts: Object.keys(words).length === 0 ? null : words, age_from: x.from.trim() === "" ? null : Number(x.from), age_to: x.to.trim() === "" ? null : Number(x.to), price: amountTyped(x.price, f.digits), seats: Number(x.seats), is_adult: Number(x.adults) };
          }));
          tell(t("programs.saved"));
          changed();
          p.close();
        })}
      />
    </div>
  );
}
const INSIDE = ["included", "not_included", "served_text", "pay_on_site"] as const;
function InsideForm(p: FormProps) {
  const { t } = useI18n();
  const lang = useLang();
  const save = useSave(p);
  const { program, texts } = p.page;
  const [all, setAll] = useState(() => Object.fromEntries(INSIDE.map((c) => [c, wordsMap(program[c])])) as Record<(typeof INSIDE)[number], Record<string, string>>);
  const offered = [...new Set([...texts.map((x) => String(x["language"])), ...languagesIn(program["languages"]), ...INSIDE.flatMap((c) => Object.keys(all[c]))])];
  const [mine, setMine] = useState(offered[0] ?? "de-DE");
  const clean = (m: Record<string, string>) => {
    const kept = Object.fromEntries(Object.entries(m).filter(([, v]) => v.trim() !== "").map(([k, v]) => [k, v.trim()]));
    return Object.keys(kept).length === 0 ? null : kept;
  };
  return (
    <div className="col">
      <Pills label={t("programs.textIn")} list={(offered.length === 0 ? [mine] : offered).map((l) => ({ value: l, label: lang(l) }))} value={mine} onPick={setMine} />
      {INSIDE.map((c) => <TextArea key={c} label={t(`programs.inside.${c}`)} hint={t(`programs.insideHint.${c}`)} rows={3} maxLength={1000} value={all[c][mine] ?? ""} onChange={(e) => setAll({ ...all, [c]: { ...all[c], [mine]: e.target.value } })} />)}
      <SaveRow saving={p.saving} onClose={p.close} onSave={() => save(Object.fromEntries(INSIDE.map((c) => [c, clean(all[c])])), async () => { for (const x of texts) await saveText(p.port, String(program["id"]), String(x["language"]), { included_text: includedFor(clean(all.included), String(x["language"])) }); })} />
    </div>
  );
}
function PlacesForm(p: FormProps) {
  const { t } = useI18n();
  const save = useSave(p);
  const { program } = p.page;
  const [v, set] = useTyped({ places: say(program["places"]), kept: say(program["kept_back"]), until: say(program["kept_until_hours"]) || "24", party: say(program["max_party"]) });
  const [places, kept, until, party] = [whole(v.places, 1, 2000), whole(v.kept, 0, 200), whole(v.until, 0, 8760), whole(v.party, 1, 60)];
  const can = places !== null && kept !== null && until !== null && party !== null && kept < places;
  return (
    <div className="col">
      <div className="o-nums">
        <span aria-hidden="true">{t("programs.placesOn")}</span><Num label={t("programs.placesOn")} value={v.places} onChange={(x) => set({ places: x })} bad={places === null} />
        <span aria-hidden="true">{t("programs.keptFor")}</span><Num label={t("programs.keptFor")} value={v.kept} onChange={(x) => set({ kept: x })} bad={kept === null || (places !== null && kept >= places)} />
        {(kept ?? 0) > 0 ? <><span aria-hidden="true">{t("programs.keptUntil")}</span><Num label={t("programs.keptUntil")} value={v.until} onChange={(x) => set({ until: x })} bad={until === null} /></> : null}
        <span aria-hidden="true">{t("programs.largest")}</span><Num label={t("programs.largest")} value={v.party} onChange={(x) => set({ party: x })} bad={party === null} />
      </div>
      <p className="mut">{t("programs.largestHint")}</p>
      <SaveRow saving={p.saving} can={can} why={t("programs.numberBad")} onClose={p.close} onSave={() => save({ places, kept_back: kept, kept_until_hours: until, max_party: party })} />
    </div>
  );
}
function LeastForm(p: FormProps) {
  const { t } = useI18n();
  const save = useSave(p);
  const { program } = p.page;
  const [v, set] = useTyped({ n: say(program["minimum"]), h: say(program["decide_hours"]) || say(p.company["decide_hours"]) || "48", auto: num(program["auto_off_hours"]) !== null });
  const none = v.n.trim() === "";
  const [n, h] = [whole(v.n, 1, 2000), whole(v.h, 1, 8760)];
  const many = n !== null && n > (num(program["places"]) ?? 2000);
  return (
    <div className="col">
      <div className="row wrap"><Num label={t("programs.leastGuests")} value={v.n} onChange={(x) => set({ n: x })} after={t("programs.leastGuests")} bad={(!none && n === null) || many} /><Num label={t("programs.decideHours")} value={v.h} onChange={(x) => set({ h: x })} after={t("programs.decideHours")} bad={h === null} /></div>
      <Tick on={v.auto} onChange={(auto) => set({ auto })} label={<b>{t("programs.autoOff")}</b>} sub={t("programs.autoOffSub")} />
      <p className="mut">{t("programs.leastHint")}</p>
      <SaveRow saving={p.saving} can={(none || (n !== null && !many)) && h !== null} why={t(many ? "programs.leastMany" : "programs.numberBad")} onClose={p.close} onSave={() => save({ minimum: n, decide_hours: h, auto_off_hours: v.auto && !none ? h : null })} />
    </div>
  );
}
/** "Free until 24 hours before. Half is kept until 6 hours before. After that all is kept.": what guests read, from the four numbers. */
export function useCancelling(): (row: Row) => string {
  const { t } = useI18n();
  const share = (n: number) => (n >= 100 ? t("programs.keepAll") : n === 50 ? t("programs.keepHalf") : n === 0 ? t("programs.keepNone") : t("programs.keepShare", { n }));
  return (row) => {
    const [free, part, partKeep, late] = [num(row["free_hours"]) ?? 0, num(row["part_hours"]), num(row["part_keep"]) ?? 50, num(row["late_keep"]) ?? 100];
    const first = free === 0 ? t("programs.freeToStart") : t("programs.freeUntil", { n: free });
    if (free === 0) return first;
    return [first, part === null || part >= free ? null : t("programs.keptUntilHours", { share: share(partKeep), n: part }), t("programs.keptAfter", { share: share(late) })].filter((x) => x !== null).join(" ");
  };
}
function CancelForm(p: FormProps) {
  const { t } = useI18n();
  const save = useSave(p);
  const reads = useCancelling();
  const { program } = p.page;
  const [v, set] = useTyped({ free: say(program["free_hours"]) || "24", mid: num(program["part_hours"]) !== null, part: say(program["part_hours"]) || "6", keep: say(program["part_keep"]) || "50", late: say(program["late_keep"]) || "100" });
  const [free, part, keep, late] = [whole(v.free, 0, 8760), whole(v.part, 0, 8760), whole(v.keep, 0, 100), whole(v.late, 0, 100)];
  const order = !v.mid || free === null || part === null || part < free;
  const rising = !v.mid || keep === null || late === null || keep <= late;
  const can = free !== null && late !== null && (!v.mid || (part !== null && keep !== null)) && order && rising;
  const patch = { free_hours: free, part_hours: v.mid ? part : null, part_keep: v.mid ? keep : (num(program["part_keep"]) ?? 50), late_keep: late };
  return (
    <div className="col">
      <ol className="o-steps">
        <li><Num label={t("programs.stepFree")} value={v.free} onChange={(x) => set({ free: x })} after={t("programs.stepFree")} bad={free === null} /></li>
        <li>{v.mid ? <span className="row wrap"><Num label={t("programs.stepPart")} value={v.part} onChange={(x) => set({ part: x })} after={t("programs.stepPart")} bad={part === null || !order} /><Num label={t("programs.stepShare")} value={v.keep} onChange={(x) => set({ keep: x })} after={t("programs.stepShare")} bad={keep === null || !rising} /><IconBtn icon="x" quiet label={t("programs.dropStep")} onClick={() => set({ mid: false })} /></span> : <Btn icon="plus" onClick={() => set({ mid: true })}>{t("programs.addStep")}</Btn>}</li>
        <li><Num label={t("programs.stepLate")} before={t("programs.stepAfter")} value={v.late} onChange={(x) => set({ late: x })} after={t("programs.stepLate")} bad={late === null} /></li>
      </ol>
      {can ? <p><span className="mut">{t("programs.guestsRead")}</span><br /><b className="o-17">{reads(patch)}</b></p> : null}
      <SaveRow saving={p.saving} can={can} why={t(!order ? "programs.stepOrder" : !rising ? "programs.stepRising" : "programs.numberBad")} onClose={p.close} onSave={() => save(patch)} />
      <p className="mut sm">{t("programs.cancelBooked")}</p>
    </div>
  );
}
function BookingForm(p: FormProps) {
  const { t } = useI18n();
  const save = useSave(p);
  const { program } = p.page;
  const own = (c: string) => say(program[c]) || say(p.company[c]);
  const [v, set] = useTyped({ close: own("close_hours"), remind: own("remind_hours"), ask: own("ask_hours"), priv: yes(program["private_ok"]), names: yes(program["names_wanted"]) });
  const [close, remind, ask] = [whole(v.close, 0, 8760), whole(v.remind, 0, 8760), whole(v.ask, 0, 8760)];
  return (
    <div className="col">
      <div className="o-nums">
        <span aria-hidden="true">{t("programs.closes")}</span><Num label={t("programs.closes")} value={v.close} onChange={(x) => set({ close: x })} bad={close === null} />
        <span aria-hidden="true">{t("programs.reminds")}</span><Num label={t("programs.reminds")} value={v.remind} onChange={(x) => set({ remind: x })} bad={remind === null} />
        <span aria-hidden="true">{t("programs.asks")}</span><Num label={t("programs.asks")} value={v.ask} onChange={(x) => set({ ask: x })} bad={ask === null} />
      </div>
      <Tick on={v.names} onChange={(names) => set({ names })} label={t("programs.namesWanted")} sub={t("programs.namesWantedSub")} />
      <Tick on={v.priv} onChange={(priv) => set({ priv })} label={t("programs.privateOk")} sub={t("programs.privateOkSub")} />
      <SaveRow saving={p.saving} can={close !== null && remind !== null && ask !== null} why={t("programs.numberBad")} onClose={p.close} onSave={() => save({ close_hours: close, remind_hours: remind, ask_hours: ask, names_wanted: v.names, private_ok: v.priv })} />
    </div>
  );
}
function TaxForm(p: FormProps) {
  const { t } = useI18n();
  const f = useFormat();
  const save = useSave(p);
  const { program, prices } = p.page;
  const [v, set] = useTyped({ way: str(program["tax_way"]) ?? "normal", rate: num(program["tax_rate"]) === null ? "" : f.number(num(program["tax_rate"])!), two: (num(program["services"]) ?? 1) > 1, why: str(program["no_package_reason"]) ?? "" });
  const rate = amountTyped(v.rate, 2);
  const dear = Math.max(0, ...prices.map((x) => num(x["price"]) ?? 0));
  const law = v.two && dear > 500;
  return (
    <div className="col">
      <Pills label={t("programs.taxWay")} list={[{ value: "normal", label: t("programs.taxNormal") }, { value: "margin", label: t("programs.taxMargin") }]} value={v.way as "normal"} onPick={(way) => set({ way })} />
      {v.way === "normal" ? <Num wide label={t("programs.taxRate")} before={t("programs.taxRate")} value={v.rate} onChange={(x) => set({ rate: x })} after="%" bad={(v.rate.trim() !== "" && rate === null) || Number(rate) > 50} /> : null}
      {v.way === "normal" ? <p className="mut">{t("programs.taxHint")}</p> : null}
      <Tick on={v.two} onChange={(two) => set({ two })} label={t("programs.twoServices")} sub={t("programs.twoServicesSub")} />
      {law ? (
        <>
          <Say tone="warn" icon="triangle-alert" title={t("programs.packageAsk", { m: f.money(dear) })}>{t("programs.packageSub", { m: f.money(500) })}</Say>
          <TextArea label={t("programs.reason")} hint={t("programs.reasonHint")} rows={3} maxLength={2000} value={v.why} onChange={(e) => set({ why: e.target.value })} />
        </>
      ) : null}
      <SaveRow saving={p.saving} can={(v.way === "margin" || rate !== null) && Number(rate) <= 50 && (!law || v.why.trim() !== "" || program["state"] === "draft")} why={t(v.way === "normal" && v.rate.trim() === "" ? "programs.taxNeeded" : law ? "programs.reasonNeeded" : "programs.numberBad")} onClose={p.close} onSave={() => save({ tax_way: v.way, tax_rate: rate, services: v.two ? Math.max(2, num(program["services"]) ?? 2) : 1, no_package_reason: v.why.trim() === "" ? null : v.why.trim() })} />
    </div>
  );
}
const FORMS: Record<Key, (p: FormProps) => ReactNode> = { texts: TextsForm, pictures: PicturesForm, length: LengthForm, where: WhereForm, languages: LanguagesForm, who: WhoForm, prices: PricesForm, inside: InsideForm, places: PlacesForm, least: LeastForm, cancel: CancelForm, booking: BookingForm, tax: TaxForm };

/** What a closed row says. */
function useShort(port: StaffPort, page: ProgramPage, company: Row, place: string | null): Record<Key, ReactNode> {
  const { t, list, locale } = useI18n();
  const f = useFormat();
  const lang = useLang();
  const length = useLength();
  const cancelling = useCancelling();
  const { program: p, texts, prices } = page;
  const n = (c: string) => num(p[c]) ?? num(company[c]) ?? 0;
  const guided = languagesIn(p["languages"]);
  const ready = texts.filter((x) => str(x["short"]) !== null && str(x["long"]) !== null).map((x) => String(x["language"]));
  const short = [...new Set([...texts.map((x) => String(x["language"])), ...guided])].filter((l) => !ready.includes(l));
  const lack = (l: string) => (texts.some((x) => x["language"] === l && str(x["short"]) !== null) ? t("programs.longMissing", { language: lang(l) }) : t("programs.textMissing", { language: lang(l) }));
  const photos = PHOTOS.map((c) => port.fileUrl(p[c])).filter((u) => u !== null);
  const inside = linesOf(wordsIn(p["included"], locale));
  const kept = n("kept_back");
  return {
    texts: <><b><bdi>{str(p["name"])}</bdi></b><br /><Run>{ready.length === 0 ? null : t("programs.textsReady", { n: ready.length, languages: list(ready.map(lang)) })}{short.map((l) => <span key={l} className="wrn">{lack(l)}</span>)}</Run></>,
    pictures: photos.length === 0 ? <span className="wrn">{t("programs.noPicture")}</span> : <span className="row wrap"><img className="o-thumb" src={photos[0]!} alt="" />{t("programs.pictures", { n: photos.length })}</span>,
    length: length(n("minutes")),
    where: place ?? <span className="bad">{t("programs.noPoint")}</span>,
    languages: guided.length === 0 ? <span className="wrn">{t("programs.noLanguage")}</span> : list(guided.map(lang)),
    who: <Run>{num(p["age_from"]) === null ? t("programs.allAges") : t("programs.fromYears", { n: n("age_from") })}{t("programs.needsAnAdult")}</Run>,
    prices: prices.length === 0 ? <span className="bad">{t("programs.noPrice")}</span> : prices.map((x, i) => <span key={String(x["id"])}>{i > 0 ? <Comma /> : null}<bdi>{str(x["label"])}</bdi> <Day>{f.money(num(x["price"]) ?? 0)}</Day></span>),
    inside: inside.length === 0 ? <span className="mut">{t("programs.insideNone")}</span> : inside.join(f.comma),
    places: <Run>{kept === 0 ? t("programs.placesAre", { n: n("places") }) : t("programs.placesKept", { n: n("places"), kept })}{t("programs.party", { n: n("max_party") })}</Run>,
    least: num(p["minimum"]) === null ? t("programs.noLeast") : <Run>{t("programs.leastIs", { n: n("minimum"), h: f.count(n("decide_hours") || 48, "hour") })}{t(num(p["auto_off_hours"]) === null ? "programs.notByItself" : "programs.byItself")}</Run>,
    cancel: cancelling(p),
    booking: <Run>{t("programs.closesIs", { n: n("close_hours") })}{t("programs.remindIs", { n: n("remind_hours") })}</Run>,
    tax: <>{p["tax_way"] === "margin" ? t("programs.taxMarginIs") : num(p["tax_rate"]) === null ? <span className="wrn">{t("programs.taxOpen")}</span> : t("programs.taxNormalIs", { n: f.number(num(p["tax_rate"]) ?? 0) })}{num(p["package_open"]) === 1 ? <> <span className="bad">{t("programs.lack.package")}</span></> : null}</>,
  };
}
function Basics({ port, page, open }: { port: StaffPort; page: ProgramPage; open: Key | null }) {
  const { t, told } = useI18n();
  const company = useStaff((s) => s.company);
  const saving = useSaving();
  const end = useSaving();
  const [ending, setEnding] = useState(false);
  const { program } = page;
  const id = String(program["id"]);
  const place = useAsync(async () => (idOf(program["meeting_point_id"]) === null ? null : str((await port.row("meeting_points", String(program["meeting_point_id"])))?.["name"])), [port, program["meeting_point_id"]]);
  const short = useShort(port, page, company, place.status === "ready" ? place.value : idOf(program["meeting_point_id"]) === null ? null : "…");
  const may = port.me().can("programs", "update") && program["state"] !== "ended";
  const close = () => { saving.clear(); goStaff("program", id); };
  return (
    <>
      <div className="o-rows">
        {KEYS.map((k) => {
          const on = may && open === k;
          const Form = FORMS[k];
          return (
            <section key={k} className={on ? "open" : undefined}>
              <h2>{t(`programs.row.${k}`)}</h2>
              <div>{on ? <Form port={port} page={page} saving={saving} close={close} company={company} /> : short[k]}</div>
              {on || !may ? null : <Btn kind="quiet" aria-label={told(t("common.change"), t(`programs.row.${k}`))} onClick={() => { saving.clear(); goStaff("program", `${k}-${id}`); }}>{t("common.change")}</Btn>}
            </section>
          );
        })}
      </div>
      <p className="mut">{t("programs.taxNote")}</p>
      {may && ["on_sale", "paused"].includes(String(program["state"])) ? <div><Btn kind="quiet" icon="flag" onClick={() => setEnding(true)}>{t("programs.end")}</Btn></div> : null}
      {!ending ? null : (
        <Sheet title={t("programs.endAsk")} onClose={() => setEnding(false)} foot={<div className="row wrap"><Btn kind="main" busy={end.busy} onClick={() => void end.run(async () => { await port.update("programs", id, { state: "ended" }); tell(t("programs.endedNow")); changed(); setEnding(false); })}>{t("programs.endDo")}</Btn><Btn onClick={() => setEnding(false)}>{t("write.notNow")}</Btn></div>}>
          <Failed saving={end} />
          <p>{t("programs.endSub")}</p>
        </Sheet>
      )}
    </>
  );
}

export default function Program({ port, rest }: ScreenProps) {
  if (rest === null || rest === "new") return <NewProgram port={port} />;
  const m = /^([a-z]+)-(.+)$/.exec(rest);
  const [word, id] = m === null ? [null, rest] : [m[1]!, m[2]!];
  return (
    <ProgramShell port={port} id={id} tab={word === "days" ? "days" : "basics"}>
      {(page) => (word === "days" ? <ProgramDays port={port} page={page} /> : <Basics port={port} page={page} open={KEYS.find((k) => k === word) ?? null} />)}
    </ProgramShell>
  );
}
