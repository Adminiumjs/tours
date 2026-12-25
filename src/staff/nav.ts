/** The staff menu by role, and which screens a role opens: `can` and Adminium decide what a screen may read and write. */
import type { IconName } from "../components/icons.ts";
import type { MessageKey } from "../i18n/en.ts";
import { SURFACE_NAV, type StaffView } from "../surface-nav.ts";
import { STAFF_ROLES, type StaffMe, type StaffRole } from "./port.ts";

export interface StaffItem {
  view: StaffView;
  label: MessageKey;
  icon: IconName;
}
const item = (view: StaffView): StaffItem => {
  const row = SURFACE_NAV.find((e) => e.view === view && e.side === "staff") as { icon?: string; labelKey: MessageKey } | undefined;
  if (row?.icon === undefined) throw new Error(`"${view}" has no row in the menu`);
  return { view, label: row.labelKey, icon: row.icon as IconName };
};
const ALL: readonly StaffRole[] = STAFF_ROLES;
const PLANS: readonly StaffRole[] = ["owner", "office"];
const FRONT: readonly StaffRole[] = ["owner", "office", "desk"];
const COUNTS: readonly StaffRole[] = ["owner", "money"];
/** Who may open each screen. */
export const OPENS: Record<StaffView, readonly StaffRole[]> = {
  today: FRONT, desk: FRONT, requests: FRONT, waitlist: FRONT, messages: FRONT, week: FRONT,
  departure: ALL.filter((r) => r !== "guide"), bookings: ALL.filter((r) => r !== "guide"), booking: ALL.filter((r) => r !== "guide"),
  decide: PLANS, calloff: PLANS, change: PLANS, weekly: PLANS, suppliers: PLANS, programs: PLANS, program: PLANS, costs: PLANS, points: PLANS, vehicles: PLANS, closures: PLANS,
  guides: ["owner", "office", "money"],
  guestlist: ALL.filter((r) => r !== "money"), scan: ALL.filter((r) => r !== "money"), mytours: ["guide"], mypay: ["guide"],
  payments: COUNTS, resellers: COUNTS, statements: COUNTS, profit: COUNTS, reports: COUNTS,
  setup: ["owner"], settings: ["owner"],
};
export type Group = "bar" | "within" | "money" | "more";
/**
 * The menu: a word of the bar for each page, and one word each for the money and for the set-up, whose pages share a strip
 * under their title. `within`: pages that stand under a word of the bar and are named in the whole menu alone. A phone has
 * the first four at its bottom and all of them behind the face.
 */
const MENU: Record<StaffRole, Partial<Record<Group, readonly StaffView[]>>> = {
  owner: { bar: ["today", "week", "bookings", "requests", "programs", "suppliers", "guides", "messages"], within: ["weekly", "waitlist"], money: ["profit", "statements", "reports", "payments", "resellers"], more: ["settings", "points", "vehicles", "closures", "setup"] },
  office: { bar: ["today", "week", "bookings", "requests", "programs", "suppliers", "guides", "messages"], within: ["weekly", "waitlist"], more: ["points", "vehicles", "closures"] },
  money: { bar: ["bookings", "payments", "profit", "statements", "resellers", "reports", "guides"] },
  desk: { bar: ["today", "desk", "week", "bookings", "requests", "waitlist", "messages"] },
  guide: { bar: ["mytours", "mypay"] },
};
/** The rows of somebody's menu; whoever holds two roles has the words of both, each once. */
export function menuOf(roles: readonly StaffRole[]): Record<Group, StaffItem[]> {
  const seen = new Set<StaffView>();
  const rows = (group: Group) => roles.flatMap((r) => MENU[r][group] ?? []).filter((v) => !seen.has(v) && seen.add(v)).map(item);
  return { bar: rows("bar"), within: rows("within"), money: rows("money"), more: rows("more") };
}
export const firstOf = (roles: readonly StaffRole[]): StaffView | undefined => menuOf(roles).bar[0]?.view;
export const mayOpen = (me: Pick<StaffMe, "roles">, view: StaffView): boolean => OPENS[view].some((r) => me.roles.includes(r));

/** The menu word a screen reached from another one stands under. */
const UNDER: Partial<Record<StaffView, StaffView>> = { departure: "week", weekly: "week", booking: "bookings", desk: "bookings", program: "programs", costs: "programs", decide: "today", calloff: "today", change: "week", guestlist: "mytours", scan: "mytours", waitlist: "bookings", setup: "settings" };
export function underOf(roles: readonly StaffRole[], view: StaffView): StaffView {
  const menu = menuOf(roles);
  const has = (v: StaffView) => [...menu.bar, ...menu.money, ...menu.more].some((i) => i.view === v);
  if (has(view)) return view;
  const above = UNDER[view];
  // The office counts guests in too: for it, that belongs to the day.
  return above === undefined ? view : has(above) ? above : view === "guestlist" || view === "scan" ? "today" : above;
}
