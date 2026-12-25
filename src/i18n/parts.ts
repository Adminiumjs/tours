/**
 * The words come in parts, one folder of `translations/` each, so everybody who builds a part of the app writes in a folder of
 * their own. A side carries `shared` and its own parts: a new one is named here, in `load.ts` and in `forGuests.ts` or `forStaff.ts`.
 */
export const GUEST_PARTS = ["guest", "supplier", "choose"] as const;
export const STAFF_PARTS = ["office", "guide", "calloff", "money", "figures"] as const;
export const PARTS = ["shared", ...GUEST_PARTS, ...STAFF_PARTS] as const;
export type Part = (typeof PARTS)[number];
