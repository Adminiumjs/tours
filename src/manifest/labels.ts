/**
 * Every word the manifest shows a person.
 *
 * The manifest is written in English (`tables/`, `pages.ts` …) and each English label is looked up in `translations/manifest`,
 * one file a language, keyed by the English label. The write stops while a language that counts as written (`i18n/languages.ts`) lacks one.
 */
import { LANGUAGES, WRITTEN, type Language } from "../i18n/languages.ts";
import ar from "../../translations/manifest/ar-EG.json" with { type: "json" };
import cs from "../../translations/manifest/cs-CZ.json" with { type: "json" };
import da from "../../translations/manifest/da-DK.json" with { type: "json" };
import de from "../../translations/manifest/de-DE.json" with { type: "json" };
import en from "../../translations/manifest/en-US.json" with { type: "json" };
import fr from "../../translations/manifest/fr-FR.json" with { type: "json" };
import zhCn from "../../translations/manifest/zh-CN.json" with { type: "json" };
import zhTw from "../../translations/manifest/zh-TW.json" with { type: "json" };

export const LOCALES = LANGUAGES;
export type Tag = Language;
export type Labels = { "en-US": string } & Partial<Record<Tag, string>>;

type Words = Readonly<Record<string, string>>;
const WORDS: Readonly<Record<Tag, Words>> = { "en-US": en, "de-DE": de, "fr-FR": fr, "da-DK": da, "cs-CZ": cs, "ar-EG": ar, "zh-CN": zhCn, "zh-TW": zhTw };

/** Labels asked for while writing that a language lacks, so a missing one is reported with all the others. */
const missing = new Set<string>();
const all = new Set<string>();

export function l(label: string): Labels {
  const out: Labels = { "en-US": label };
  // Only values and marks, such as a number: the same in every language.
  if (!/\p{L}/u.test(label.replace(/\{\{.*?\}\}/g, ""))) return out;
  all.add(label);
  for (const tag of LOCALES) {
    const word = WORDS[tag][label];
    if (word !== undefined) out[tag] = word;
    else if (WRITTEN.includes(tag)) missing.add(`${label} (${tag})`);
  }
  return out;
}
/** A page's titles beside the English one, as `titles` wants them. */
export function titles(label: string): Partial<Record<Exclude<Tag, "en-US">, string>> {
  const { "en-US": _en, ...rest } = l(label);
  return rest;
}
/** Every label a language lacks, with the language: empty before `manifest.json` may be written. */
export const unwritten = (): string[] => [...missing].sort();
/** Every label the manifest shows, once it is built. */
export const asked = (): string[] => [...all].sort();
