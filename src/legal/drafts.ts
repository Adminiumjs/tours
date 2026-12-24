/**
 * DRAFTS OF THE LEGAL TEXTS A COMPANY HAS TO WRITE. NOT LEGAL ADVICE. The owner copies one into
 * Admin, Legal texts, changes it to what the company really does, and has it read before it is published. The app never
 * publishes one, and no guest sees one. `{hole}` is filled from the company's settings; a bracket `[…]` is for the owner.
 */
export type DraftKind = "legal_notice" | "privacy" | "terms" | "accessibility";
export interface Draft {
  kind: DraftKind;
  /** The one language it is written in: a legal text is not translated by a machine. */
  language: string;
  body: string;
}
export const DRAFTS: readonly Draft[] = [];
