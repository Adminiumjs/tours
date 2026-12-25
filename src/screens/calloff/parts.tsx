/** What the pages about a call-off or a change share: what is typed and kept, a text in each of the guests' languages, a line of what happens. */
import { useCallback, useEffect, useState, type ReactNode } from "react";

import "../office/office.css";
import "./calloff.css";

import { hrefOf } from "../../app/address.ts";
import type { IconName } from "../../components/icons.ts";
import { Btn, classes, Go, Icon, Say, TextArea } from "../../components/ui.tsx";
import { str, type Row } from "../../data/rows.ts";
import { Comma, type Params, translator, useI18n } from "../../i18n/index.tsx";
import type { MessageKey } from "../../i18n/en.ts";
import { loadWords } from "../../i18n/load.ts";
import type { Language } from "../../i18n/locale.ts";
import { LANGUAGES } from "../../i18n/languages.ts";
import { useFormat } from "../../i18n/useFormat.tsx";
import { nameOfTour } from "../../staff/ports/office.ts";
import type { StaffPort } from "../../staff/port.ts";
import { goStaff } from "../../staff/state.ts";
import { callTo } from "../office/TourParts.tsx";
import { Day, Dot, Time, useLang } from "../office/parts.tsx";

/** What somebody picked and typed stays on this device until it is done, also when the page is closed in between. */
export function useDraft<V>(name: string, first: V): [V, (next: Partial<V>) => void, () => void] {
  const key = `tours.draft.${name}`;
  const kept = (): V => {
    try {
      const there = sessionStorage.getItem(key);
      return there === null ? first : { ...first, ...(JSON.parse(there) as V) };
    } catch {
      return first;
    }
  };
  const [value, setValue] = useState<V>(kept);
  const change = useCallback((next: Partial<V>) => setValue((was) => {
    const now = { ...was, ...next };
    try {
      sessionStorage.setItem(key, JSON.stringify(now));
    } catch {
      // It stays on the page at least.
    }
    return now;
  }), [key]);
  const drop = useCallback(() => {
    try {
      sessionStorage.removeItem(key);
    } catch {
      // Nothing was kept.
    }
  }, [key]);
  return [value, change, drop];
}

const known = (tag: string): Language | null => LANGUAGES.find((l) => l === tag) ?? LANGUAGES.find((l) => l.split("-")[0] === tag.split("-")[0]) ?? null;
/** The languages the guests booked in, the tour's own first. */
export const languagesOf = (parties: readonly Row[], tours: readonly Row[]): string[] => {
  const main = str(tours[0]?.["language"]) ?? "en-US";
  const all = [...new Set([...parties.map((b) => str(b["language"]) ?? main), ...(parties.length === 0 ? [main] : [])].map((l) => known(l) ?? l))];
  return all.sort((a, b) => Number(b === main) - Number(a === main) || a.localeCompare(b));
};
/** A sentence of the app in the guests' languages; "" where the app has no words in one. */
export function useSentences(languages: readonly string[]): (key: MessageKey, params?: Params) => Record<string, string> {
  const [, setLoaded] = useState(0);
  const all = languages.join(" ");
  useEffect(() => {
    let here = true;
    for (const l of all.split(" ")) {
      const tag = known(l);
      if (tag !== null) void loadWords(tag).then(() => here && setLoaded((n) => n + 1), () => undefined);
    }
    return () => {
      here = false;
    };
  }, [all]);
  return (key, params) => Object.fromEntries(languages.map((l) => {
    const [said, plain] = [translator(l)(key, params), translator("en-US")(key, params)];
    return [l, said === plain && !l.startsWith("en") ? "" : said];
  }));
}
/** One text for everybody, each language under the one before it: a tour has one sentence, whoever reads it. */
export const joined = (languages: readonly string[], texts: Record<string, string>): string => languages.map((l) => (texts[l] ?? "").trim()).filter((x) => x !== "").join("\n\n");
/** One subject for everybody: each language once, one beside the other. */
export const subjectOf = (languages: readonly string[], of: (language: string) => string): string => [...new Set(languages.map(of))].filter((x) => x !== "").join(" / ").slice(0, 200);
export const lacking = (languages: readonly string[], texts: Record<string, string>): string[] => languages.filter((l) => (texts[l] ?? "").trim() === "");

/** A field for each language; one that is missing says who would read what instead. */
export function Texts({ languages, texts, label, max, rows = 2, tried = true, onChange }: { languages: readonly string[]; texts: Record<string, string>; label: string; max: number; rows?: number; /** Nothing typed yet is no mistake before the first press. */ tried?: boolean; onChange: (texts: Record<string, string>) => void }) {
  const { t, said } = useI18n();
  const lang = useLang();
  // Whoever finds nothing in their own language reads what is there.
  const read = languages.find((l) => (texts[l] ?? "").trim() !== "");
  const each = Math.floor((max - 2 * (languages.length - 1)) / Math.max(1, languages.length));
  return (
    <div className="c-stack">
      {languages.map((l) => (
        <TextArea key={l} label={languages.length > 1 ? said(label, lang(l)) : label} rows={rows} lang={l} dir="auto" maxLength={each} value={texts[l] ?? ""} error={(texts[l] ?? "").trim() === "" ? read === undefined ? (tried ? t("off.textNone") : undefined) : t("off.textMissing", { language: lang(read) }) : undefined} onChange={(e) => onChange({ ...texts, [l]: e.target.value })} />
      ))}
    </div>
  );
}
/** One thing that will happen, or has. */
export const Does = ({ icon, bad = false, children }: { icon: IconName; bad?: boolean; children: ReactNode }) => (
  <li className={classes("c-does", bad && "bad")}><Icon name={icon} size={20} /><span>{children}</span></li>
);
/** "Fjord trip, Sat 12 June, 11:00" */
export function TourName({ tour, time = true }: { tour: Row; time?: boolean }) {
  const f = useFormat();
  const at = String(tour["starts_at"]);
  return <><bdi>{nameOfTour(tour)}</bdi><Comma /><Day>{f.day(at)}</Day>{time ? <><Comma /><Time>{f.time(at)}</Time></> : null}</>;
}
export const TourLink = ({ tour, time }: { tour: Row; time?: boolean }) => <Go className="c-link" href={hrefOf("departure", String(tour["id"]))} onGo={() => goStaff("departure", String(tour["id"]))}><TourName tour={tour} time={time} /></Go>;
export interface Person { key: string; name: string; phone: string | null; sub?: ReactNode; right?: ReactNode }
/** Names with their numbers: whoever has none is said to have none. */
export function PhoneList({ people }: { people: readonly Person[] }) {
  const { t, said, told } = useI18n();
  return (
    <ul className="c-phones">
      {people.map((p) => (
        <li key={p.key}>
          <span className="grow"><b><bdi>{p.name === "" ? t("off.noName") : p.name}</bdi></b>{p.sub === undefined ? null : <><br />{p.sub}</>}</span>
          {p.right}
          {p.phone === null ? <span className="mut">{t("dep.noPhone")}</span> : <Btn icon="phone" aria-label={told(t("office.call"), said(p.name, p.phone))} onClick={() => callTo(p.phone!)}><bdi dir="ltr">{p.phone}</bdi></Btn>}
        </li>
      ))}
    </ul>
  );
}
/** May look, and is told who decides. */
export function OnlyLook({ port, children }: { port: StaffPort; children: ReactNode }) {
  return port.me().can("departures", "update") ? null : <Say tone="info" icon="eye">{children}</Say>;
}
export { Day, Dot, Time };
