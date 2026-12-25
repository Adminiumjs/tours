/** Every language has every word and none English lacks; none says what the app must not. */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { addWords, fill, speak, translator } from "./index.tsx";
import { LANGUAGES } from "./locale.ts";
import { MESSAGES, WORDS, wordsOf } from "./messages.ts";
import { GUEST_PARTS, PARTS, STAFF_PARTS } from "./parts.ts";
import { formsOf, type Form, type Word } from "./word.ts";

const holes = (s: string) => [...s.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort();
const stars = (s: string) => s.match(/\*/g)?.length ?? 0;
const textsOf = (word: Word): string[] => (typeof word === "string" ? [word] : Object.values(word));
/** What is wrong with a word beside the English one; nothing, when all is well. */
function faultOf(word: Word, english: Word, tag: string): string | null {
  const like = typeof english === "string" ? english : english.other!;
  const said = (text: string, spare: boolean): string | null => {
    const [mine, theirs] = [holes(text), holes(like)];
    if (text.trim() === "") return "empty";
    if (stars(text) !== stars(like)) return "bold marks";
    // "One line has no price yet." says its number itself.
    return mine.join() === theirs.join() || (spare && mine.join() === theirs.filter((h) => h !== "{n}").join()) ? null : `holes ${mine.join()}`;
  };
  const forms = formsOf(tag);
  if (typeof english === "string" || forms.size === 1) return typeof word === "string" ? said(word, false) : "forms nobody asks for";
  if (typeof word === "string") return `one text for ${[...forms.keys()].join(", ")}`;
  const lacking = [...forms.keys()].filter((form) => word[form] === undefined);
  if (lacking.length > 0) return `no ${lacking.join(", ")}`;
  const known = new Intl.PluralRules(tag).resolvedOptions().pluralCategories;
  for (const [form, text] of Object.entries(word) as [Form, string][]) {
    if (!known.includes(form)) return `this language has no ${form}`;
    const wrong = said(text, forms.get(form)?.length === 1);
    if (wrong !== null) return `${form}: ${wrong}`;
  }
  return null;
}

/** Every language is whole: a word added to English is added to all of them. */
const WHOLE = true;
describe("the words", () => {
  for (const tag of LANGUAGES)
    it(`${tag}: every word and none English lacks, each with its holes, its bold marks and the forms its numbers need`, () => {
      const wrong: string[] = [];
      for (const part of PARTS) {
        const en = WORDS["en-US"]![part];
        const words = WORDS[tag]![part];
        for (const key of new Set([...Object.keys(en), ...Object.keys(words)])) {
          const fault = en[key] === undefined ? "not in English" : words[key] === undefined ? (WHOLE ? "missing" : null) : faultOf(words[key], en[key], tag);
          if (fault !== null) wrong.push(`${key}: ${fault}`);
        }
      }
      expect(wrong).toEqual([]);
    });
  it("a count beside what is counted has its forms", () => {
    const plain = PARTS.flatMap((part) => Object.entries(WORDS["en-US"]![part]).flatMap(([key, word]) => (typeof word === "string" && /\{[a-z]+\} (?:guest|people|person|part(?:y|ies)|place|tour|departure|booking|second|minute|hour|day|week|month|year|line|message)/.test(word) ? [key] : [])));
    // The 72 hours after a change, the first 50 lines and the least a figure is read from are never another number.
    expect(plain.filter((key) => !["chg.bigSub", "stat.firstLines", "fig.earlySub"].includes(key))).toEqual([]);
  });
  it("a number picks the form its language has for it", () => {
    addWords("cs-CZ", { "state.ticksWait": { one: "{n} jízda", few: "{n} jízdy", many: "{n} jízdy", other: "{n} jízd" } });
    const cs = translator("cs-CZ");
    expect([1, 3, 5, 1.5].map((n) => cs("state.ticksWait", { n }))).toEqual(["1 jízda", "3 jízdy", "5 jízd", "1,5 jízdy"]);
    expect([1, 2].map((n) => translator("en-US")("state.ticksWait", { n }))).toEqual(["1 tick waits on this phone.", "2 ticks wait on this phone."]);
    // Whatever shows the number: a word, or a mark-up around it.
    expect(renderToStaticMarkup(<>{speak("en-US").rich("state.ticksWait", { n: <b>{1}</b> })}</>)).toBe("<b>1</b> tick waits on this phone.");
    expect([...formsOf("ar-EG").keys()].sort()).toEqual(["few", "many", "one", "other", "two", "zero"]);
  });
  it.each(["mail", "manifest"] as const)("%s: each language has every text, with its marks", (part) => {
    const marks = (s: string) => [...s.matchAll(/\{\{.*?\}\}|\{\w+\}/g)].map((m) => m[0]).sort().join();
    const en = wordsOf(part, "en-US");
    for (const tag of LANGUAGES) {
      const words = wordsOf(part, tag);
      expect(Object.keys(en).filter((k) => (words[k] === undefined ? WHOLE : !words[k].trim() || marks(words[k]) !== marks(en[k]!))), tag).toEqual([]);
      expect(Object.keys(words).filter((k) => !(k in en)), tag).toEqual([]);
    }
  });
  it("each key sits in one part", () => {
    const seen = new Map<string, string>();
    for (const part of PARTS)
      for (const key of Object.keys(WORDS["en-US"]![part])) {
        expect(seen.get(key), key).toBeUndefined();
        seen.set(key, part);
      }
  });
  it("a side says only words it carries", () => {
    const root = join(import.meta.dirname, "..");
    const files = (folder: string) => (readdirSync(join(root, folder), { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f) && !f.includes(".test.")).map((f) => join(folder, f));
    const keys = (parts: readonly (typeof PARTS)[number][]) => new Set(parts.flatMap((part) => Object.keys(WORDS["en-US"]![part])));
    const wrong = (folders: string[], theirs: ReadonlySet<string>) => folders.flatMap(files).flatMap((f) => [...readFileSync(join(root, f), "utf8").matchAll(/"([a-z]\w*(?:\.\w+)+)"/gi)].filter((m) => theirs.has(m[1]!)).map((m) => `${f}: ${m[1]!}`));
    expect(wrong(["screens/guest", "screens/supplier", "screens/choose", "skin", "components", "data/public"], keys(STAFF_PARTS))).toEqual([]);
    expect(wrong(["staff", "screens/office", "screens/guide", "screens/desk", "screens/calloff", "screens/money", "screens/reseller", "screens/figures", "screens/setup", "components"], keys(GUEST_PARTS))).toEqual([]);
  });
  it("never offers what the company's own till does, and has no dash for a comma in English", () => {
    const banned = /\bcash\b|bargeld|espèces|kontant|hotovost|نقد(?:ا|ً|ي)|现金|現金/i;
    for (const [tag, words] of Object.entries(MESSAGES)) for (const [k, word] of Object.entries(words)) for (const v of textsOf(word)) expect(banned.test(v), `${tag} ${k}: ${v}`).toBe(false);
    for (const [k, word] of Object.entries(MESSAGES["en-US"]!)) for (const v of textsOf(word)) expect(/ — /.test(v), k).toBe(false);
  });
  it("a language with no words reads English, never a key", () => {
    expect(translator("pt-PT")("app.name")).toBe("Tours");
    expect(fill("{a} {b}", { a: 1 })).toBe("1 {b}");
  });
});
