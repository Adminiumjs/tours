/** Which of the app's roles somebody works in, of those they hold. Somebody with two has the menu of both. */
import { APP_KEY } from "../surface-nav.ts";
import { STAFF_ROLES, type StaffMe, type StaffRole } from "./port.ts";

/** The roles by the names Adminium gives them (`tours-desk`), or by their keys. */
export function rolesOf(slugs: readonly string[], ownsAll: boolean): StaffRole[] {
  const held = new Set(slugs.map((s) => (s.startsWith(`${APP_KEY}-`) ? s.slice(APP_KEY.length + 1) : s)));
  const roles = STAFF_ROLES.filter((r) => held.has(r));
  return roles.length === 0 && ownsAll ? ["owner"] : roles;
}
/** Every role they hold waits for a second factor: Adminium answers nothing. With another role beside it, that one's pages open. */
export const isShutOut = (me: Pick<StaffMe, "secondFactorNeeded" | "can">): boolean => me.secondFactorNeeded && !me.can("settings", "read");
/** Said wherever a role of theirs waits for it, whatever another one still opens. */
export const asksSecondFactor = (me: Pick<StaffMe, "secondFactorNeeded">): boolean => me.secondFactorNeeded;
