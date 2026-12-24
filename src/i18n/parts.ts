/** The words come in parts, one folder of `translations/` each, so everybody who builds a part of the app writes in a folder of their own. */
export const PARTS = ["shared", "guest", "office", "guide", "calloff", "money", "figures"] as const;
export type Part = (typeof PARTS)[number];
