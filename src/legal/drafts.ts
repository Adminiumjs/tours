/**
 * DRAFTS OF THE LEGAL TEXTS A COMPANY HAS TO WRITE. NOT LEGAL ADVICE, AND CHECKED BY NOBODY: each says so in its first line.
 * The owner copies one into Admin, Legal texts, changes it to what the company really does, and has it read before it is published. The app never
 * publishes one, and no guest sees one. `{hole}` is filled from the company's settings; a bracket `[…]` is for the owner.
 */
import { str, type Row } from "../data/rows.ts";
import { marksFor } from "../i18n/format.ts";
import { ARABIC } from "./drafts/ar.ts";
import { CZECH } from "./drafts/cs.ts";
import { DANISH } from "./drafts/da.ts";
import { GERMAN } from "./drafts/de.ts";
import { ENGLISH } from "./drafts/en.ts";
import { FRENCH } from "./drafts/fr.ts";
import { SIMPLIFIED_CHINESE } from "./drafts/zh-cn.ts";
import { TRADITIONAL_CHINESE } from "./drafts/zh-tw.ts";

export type DraftKind = "legal_notice" | "privacy" | "terms" | "accessibility";
export interface Draft {
  kind: DraftKind;
  /** The one language it is written in: a legal text is not translated by a machine. */
  language: string;
  body: string;
}
/** `{company}`, `{address}`, `{phone}` and `{email}` are the only holes. One line a language, one file each in `drafts/`. */
export const DRAFTS: readonly Draft[] = [
  ...ENGLISH,
  ...GERMAN,
  ...DANISH,
  ...FRENCH,
  ...CZECH,
  ...ARABIC,
  ...SIMPLIFIED_CHINESE,
  ...TRADITIONAL_CHINESE,
];
/** One draft in one language with the company's own details; what is not on file stays a bracket for the owner. */
export function draftFor(kind: DraftKind, language: string, company: Row): string {
  const has: Record<string, string | null> = { company: str(company["name"]), address: [str(company["street"]), str(company["city"])].filter((x) => x !== null).join("\n"), phone: str(company["phone"]), email: str(company["email"]) };
  const body = DRAFTS.find((d) => d.kind === kind && d.language === language)?.body ?? "";
  // In its own block the address has two lines; within a sentence it has one.
  return body.replace(/^\{(\w+)\}$|\{(\w+)\}/gm, (hole, alone: string | undefined, within: string | undefined) => {
    const value = has[alone ?? within ?? ""];
    if (value === undefined) return hole;
    if (value === null || value === "") return "[…]";
    return alone !== undefined ? value : value.replace("\n", marksFor(language).comma);
  });
}
