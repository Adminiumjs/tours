/**
 * DRAFTS OF THE LEGAL TEXTS A COMPANY HAS TO WRITE. NOT LEGAL ADVICE, AND CHECKED BY NOBODY: each says so in its first line.
 * The owner copies one into Admin, Legal texts, changes it to what the company really does, and has it read before it is published. The app never
 * publishes one, and no guest sees one. `{hole}` is filled from the company's settings; a bracket `[…]` is for the owner.
 */
import { CZECH } from "./drafts/cs.ts";
import { DANISH } from "./drafts/da.ts";
import { GERMAN } from "./drafts/de.ts";
import { FRENCH } from "./drafts/fr.ts";
import { ARABIC } from "./drafts/ar.ts";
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
  ...GERMAN,
  ...DANISH,
  ...FRENCH,
  ...CZECH,
  ...ARABIC,
  ...SIMPLIFIED_CHINESE,
  ...TRADITIONAL_CHINESE,
];
