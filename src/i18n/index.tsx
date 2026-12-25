/**
 * The words at run time: `t(key, params)` with `{name}` holes, the language and its direction, and `rich` for a sentence
 * whose dates, times and amounts are set in the figures' face. A language the app has no words for reads English, and a
 * key is never shown.
 */
import { Children, createContext, Fragment, isValidElement, useContext, useMemo, type ReactNode } from "react";

import { useLanguage } from "./locale.ts";
import shared from "../../translations/shared/en-US.json" with { type: "json" };
import type { MessageKey } from "./en.ts";
import { marksFor, type Marks, ownText } from "./format.ts";
import { formOf, type Word, type Words } from "./word.ts";

export type Params = Record<string, string | number>;
export type T = (key: MessageKey, params?: Params) => string;
/** The same sentence with each hole drawn: a string or number in the figures' face, a node as it is. */
export type Rich = (key: MessageKey, params?: Record<string, ReactNode>) => ReactNode;

const RTL = new Set(["ar", "he", "fa", "ur"]);
export const dirFor = (tag: string): "ltr" | "rtl" => (RTL.has(tag.split("-")[0]!.toLowerCase()) ? "rtl" : "ltr");

/** What a hole is filled with may end in a stop of its own ("13. Jan."): the sentence's own then falls away. */
function lastOf(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return lastOf(node.at(-1) as ReactNode);
  return isValidElement<{ children?: ReactNode }>(node) ? lastOf(node.props.children) : "";
}
/** How many `{n}` stands for, whether a number was given or a node that shows one. */
const manyOf = (n: ReactNode): number | null => {
  const shown = lastOf(n);
  return shown === "" || Number.isNaN(Number(shown)) ? null : Number(shown);
};
const figures = new Map<string, Intl.NumberFormat>();
/** A number as the language writes it: 2.5 is "2,5" in German. Whole ones stand as they are; a name keeps its own direction. */
function figure(locale: string, value: ReactNode): ReactNode {
  if (typeof value === "string") return ownText(locale, value);
  if (typeof value !== "number" || Number.isInteger(value)) return value;
  let f = figures.get(locale);
  if (f === undefined) figures.set(locale, (f = new Intl.NumberFormat(locale.startsWith("ar") ? `${locale}-u-nu-latn` : locale, { maximumFractionDigits: 3 })));
  return f.format(value);
}
const written = <V extends ReactNode>(locale: string, params: Record<string, V> | undefined): Record<string, V> | undefined =>
  params === undefined ? undefined : (Object.fromEntries(Object.entries(params).map(([k, v]) => [k, figure(locale, v)])) as Record<string, V>);

export function fill(raw: string, params?: Params): string {
  if (params === undefined) return raw;
  // A German day ends in a full stop of its own ("5. Jan."): the sentence does not put a second one behind it.
  return raw.replace(/\{(\w+)\}(\.(?!\.))?/g, (hole, name: string, stop = "") => {
    if (!(name in params)) return hole;
    const value = String(params[name]);
    return value.endsWith(".") ? value : value + stop;
  });
}

/** English, which every other language falls back to: the shared words, and those of the side that is open. */
const english: Record<string, Word> = { ...shared };
export const addEnglish = (words: Words): void => void Object.assign(english, words);

const loaded = new Map<string, Words>();
export const addWords = (locale: string, words: Words): void => void loaded.set(locale, words);
export const hasWords = (locale: string): boolean => loaded.has(locale);
const wordFor = (locale: string, key: MessageKey, n?: ReactNode): string => {
  const own = loaded.get(locale)?.[key];
  return own === undefined ? formOf(english[key] ?? "", "en-US", manyOf(n)) : formOf(own, locale, manyOf(n));
};

export function translator(locale: string): T {
  return (key, params) => fill(wordFor(locale, key, params?.["n"]), written(locale, params));
}

/**
 * A figure, code, date or time: the figures' face, never broken by the direction of the text around it. That face has no
 * Arabic letters, so a date written in Arabic keeps the text's own.
 */
export const Mono = ({ children }: { children: ReactNode }) => <bdi className={typeof children === "string" && /[\u0600-\u06ff]/.test(children) ? undefined : "m"}>{children}</bdi>;

/** `*so*` in a sentence is bold; `{name}` takes what was given. */
export function richly(raw: string, params: Record<string, ReactNode> = {}): ReactNode {
  const holes = (text: string, at: string) =>
    text.split(/(\{\w+\})/).map((part, i, all) => {
      const name = /^\{(\w+)\}$/.exec(part)?.[1];
      if (name === undefined || !(name in params)) {
        const before = /^\{(\w+)\}$/.exec(all[i - 1] ?? "")?.[1];
        return part.startsWith(".") && before !== undefined && lastOf(params[before]).endsWith(".") ? part.slice(1) : part;
      }
      const v = params[name];
      return <Fragment key={`${at}-${String(i)}`}>{typeof v === "string" || typeof v === "number" ? <Mono>{v}</Mono> : v}</Fragment>;
    });
  return raw.split(/(\*[^*]+\*)/).map((part, i) => (part.startsWith("*") && part.endsWith("*") && part.length > 2 ? <b key={i}>{holes(part.slice(1, -1), String(i))}</b> : <Fragment key={i}>{holes(part, String(i))}</Fragment>));
}

export interface I18n extends Marks {
  t: T;
  rich: Rich;
  locale: string;
  dir: "ltr" | "rtl";
  /** "Saddle, lock and pump": several things in one line. */
  list: (rows: readonly string[]) => string;
}
const lists = new Map<string, Intl.ListFormat>();
/** A list of short things as the language writes one. */
function listFormat(locale: string): Intl.ListFormat {
  let f = lists.get(locale);
  // Chinese has no mark at all in the short list, so it takes the one with 、 and 和.
  if (f === undefined) lists.set(locale, (f = new Intl.ListFormat(locale, locale.startsWith("zh") ? { type: "conjunction", style: "long" } : { type: "unit", style: "short" })));
  return f;
}
export const listText = (locale: string, rows: readonly string[]): string => listFormat(locale).format(rows);
/** What is written in somebody's own language says which, and runs its way. */
export const inTheirs = (locale: string): { lang: string; dir: "ltr" | "rtl" } => ({ lang: locale, dir: dirFor(locale) });
/** Everything said in one language, for a paper or a page that is not in this page's own. */
export const speak = (locale: string): I18n => ({ t: translator(locale), rich: (key, params) => richly(wordFor(locale, key, params?.["n"]), written(locale, params)), locale, dir: dirFor(locale), list: (rows) => listText(locale, rows.map((r) => ownText(locale, r))), ...marksFor(locale) });

const Ctx = createContext<I18n>(speak("en-US"));

export function I18nProvider({ locale = "en-US", children }: { locale?: string; children: ReactNode }) {
  const value = useMemo(() => speak(locale), [locale]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useI18n = (): I18n => useContext(Ctx);

/** The same marks between drawn things. `Run` is two or more sentences, `Stop` one that ends in what somebody wrote or a day. */
export const Comma = () => useI18n().comma;
export const Colon = () => useI18n().colon;
export const Inside = ({ children }: { children: ReactNode }) => <>{useI18n().inside("\n").split("\n").flatMap((mark, i) => (i === 0 ? [mark, <Fragment key="in">{children}</Fragment>] : [mark]))}</>;
export function Run({ children }: { children: ReactNode }) {
  const { gap } = useI18n();
  const said = Children.toArray(children).filter((x) => x !== "");
  return <>{said.map((x, i) => <Fragment key={i}>{i === 0 ? null : gap(lastOf(said[i - 1]))}{x}</Fragment>)}</>;
}
/** The same list out of what is drawn: days that must not break in the middle, names that lead somewhere. */
export function Each({ children }: { children: readonly ReactNode[] }) {
  const { locale } = useI18n();
  return <>{listFormat(locale).formatToParts(children.map((_, i) => String(i))).map((x, i) => <Fragment key={i}>{x.type === "element" ? children[Number(x.value)] : x.value}</Fragment>)}</>;
}
export function Stop({ children }: { children: ReactNode }) {
  const { stop } = useI18n();
  return <>{children}{stop(lastOf(children)).slice(lastOf(children).length)}</>;
}

/** The page's words in the language the page speaks now (`locale.ts`): the root of each side. */
export function LanguageRoot({ children }: { children: ReactNode }) {
  return <I18nProvider locale={useLanguage()}>{children}</I18nProvider>;
}
