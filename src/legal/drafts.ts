/**
 * DRAFTS OF THE LEGAL TEXTS A SHOP HAS TO WRITE. NOT LEGAL ADVICE, AND READ BY NO LAWYER YET. The owner copies one into
 * Admin, Legal texts, changes it to what the shop really does, and has it read before it is published. The app never
 * publishes one, and no customer sees one. `{hole}` is filled from the shop's settings; a bracket `[…]` is for the owner.
 */
export type DraftKind = "legal_notice" | "privacy" | "terms" | "accessibility";
export interface Draft {
  kind: DraftKind;
  /** The one language it is written in: a legal text is not translated by a machine. */
  language: string;
  body: string;
}
export const DRAFTS: readonly Draft[] = [];
