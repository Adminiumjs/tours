/** What the office's screens share: a section under its thick line, one of several as pills, a tour's trouble in words, a line of facts. */
import { useMemo, type ReactNode } from "react";

import "./office.css";

import { classes, Icon, IconBtn, Btn, useInSight, type Choice } from "../../components/ui.tsx";
import { Amount, Day, Time } from "../../components/tour.tsx";
import type { Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { firstName, nameOf, type Trouble } from "./plan.ts";

/** Everything one page is about: its heading, what is done from it, and its own thick line. */
export const Sect = ({ title, right, children, className, level = 2 }: { title: ReactNode; right?: ReactNode; children: ReactNode; className?: string; level?: 2 | 3 }) => {
  const H = level === 2 ? "h2" : "h3";
  return (
    <section className={classes("o-sect", className)}>
      <div className="o-h"><H className="grow">{title}</H>{right}</div>
      <div className="rule">{children}</div>
    </section>
  );
};
/** One of a few, as pills beside each other. */
export function Pills<V extends string>({ label, list, value, onPick, hidden = false }: { label: string; list: readonly Choice<V>[]; value: V | null; onPick: (v: V) => void; hidden?: boolean }) {
  return (
    <fieldset>
      <legend className={hidden ? "vh" : "lbl"}>{label}</legend>
      <div className="o-pills">
        {list.map((c) => <Btn key={c.value} className={classes("pill", c.value === value && "on")} aria-pressed={c.value === value} icon={c.icon} onClick={() => onPick(c.value)}>{c.label}</Btn>)}
      </div>
    </fieldset>
  );
}
export function Tabs<V extends string>({ label, list, value, onPick }: { label: string; list: readonly { value: V; label: string }[]; value: V; onPick: (v: V) => void }) {
  const row = useInSight(value);
  return (
    <nav className="o-tabs" aria-label={label} ref={row}>
      {list.map((x) => <button key={x.value} type="button" aria-current={x.value === value ? "page" : undefined} onClick={() => onPick(x.value)}>{x.label}</button>)}
    </nav>
  );
}
export const Facts = ({ rows }: { rows: readonly (readonly [ReactNode, ReactNode] | null)[] }) => (
  <dl className="o-facts">
    {rows.filter((r) => r !== null).map(([k, v], i) => <div key={i}><dt>{k}</dt><dd>{v}</dd></div>)}
  </dl>
);
/** "German": a language by its name in the page's own. */
export function useLang(): (tag: unknown) => string {
  const { locale } = useI18n();
  return useMemo(() => {
    const names = new Intl.DisplayNames([locale], { type: "language", languageDisplay: "standard" });
    return (tag) => {
      const base = tag === "zh-TW" ? "zh-Hant" : String(tag ?? "").split("-")[0]!;
      try {
        return base === "" ? "" : (names.of(base) ?? base);
      } catch {
        return base;
      }
    };
  }, [locale]);
}
/** What stands in a tour's way, in a few red words: an entry of a list. */
export function useTrouble(guides: readonly Row[]): (x: Trouble) => string {
  const { t } = useI18n();
  const f = useFormat();
  return (x) => {
    const who = "guide" in x ? firstName(nameOf(guides, x.guide)) : "";
    switch (x.kind) {
      case "noGuide": return t("plan.noGuide");
      case "declined": return t("plan.declined", { who });
      case "away": return t("plan.away", { who });
      case "licence": return t("plan.licence", { who });
      case "twice": return t("plan.twice", { who, time: f.time(String(x.other.tour["starts_at"])) });
      case "few": return t("plan.few", { n: x.booked });
    }
  };
}
export const Dot = () => <span aria-hidden="true"> · </span>;
export { Amount, Day, Time };
/** A row that opens something: what, a line under it, an arrow. */
export const Open = ({ onOpen, children, right }: { onOpen: () => void; children: ReactNode; right?: ReactNode }) => (
  <button type="button" className="bare o-open" onClick={onOpen}>
    <span className="grow">{children}</span>
    {right}
    <Icon name="chevron-right" size={20} />
  </button>
);
export const Step = ({ back, on, label, onStep }: { back: boolean; on?: boolean; label: string; onStep: () => void }) => <IconBtn icon={back ? "chevron-left" : "chevron-right"} label={label} className="pill" disabled={on === false} onClick={onStep} />;
