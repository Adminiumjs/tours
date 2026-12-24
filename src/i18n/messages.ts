/**
 * Every word in every language, for the build (Adminium's sidebar labels) and the tests, read from `translations/`. A page
 * never imports this file: it loads the one language it speaks (`load.ts`). A word is changed in the folder, never here.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { LANGUAGES } from "./languages.ts";
import { PARTS, type Part } from "./parts.ts";
import type { Word, Words as Forms } from "./word.ts";

type Words = Record<string, string>;
const FOLDER = join(import.meta.dirname, "..", "..", "translations");
const read = (part: string, tag: string): unknown => JSON.parse(readFileSync(join(FOLDER, part, `${tag}.json`), "utf8"));
export const wordsOf = (part: "demo" | "manifest" | "mail", tag: string): Words => read(part, tag) as Words;

/** Each part in each language. */
export const WORDS: Record<string, Record<Part, Forms>> = Object.fromEntries(LANGUAGES.map((tag) => [tag, Object.fromEntries(PARTS.map((part) => [part, read(part, tag)])) as Record<Part, Forms>]));
const all = (tag: string): Forms => Object.assign({}, ...PARTS.map((part) => WORDS[tag]![part])) as Forms;
/** Every language's words, flattened, a word that is still open in English. */
export const MESSAGES: Record<string, Forms> = Object.fromEntries(LANGUAGES.map((tag) => [tag, { ...all("en-US"), ...all(tag) }]));
/** What Adminium shows of the app itself, its name and its menu: plain texts only. */
const plain = (entry: [string, Word]): entry is [string, string] => typeof entry[1] === "string";
export const SURFACE_MESSAGES: Record<string, Words> = Object.fromEntries(Object.entries(MESSAGES).map(([tag, words]) => [tag, Object.fromEntries(Object.entries(words).filter(plain))]));
