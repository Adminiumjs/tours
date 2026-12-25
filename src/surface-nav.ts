/**
 * The app's screens as data: the one list the builds and the pages read. The kit keeps the address in step with it, and
 * a staff build writes it down for Adminium's sidebar.
 *
 * Icons are lucide names: the Vite config reads this module, so nothing here may touch the page.
 */
import type { SurfaceNavEntry, SurfaceParamEntry } from "@adminiumjs/app-kit/url";

import type { MessageKey } from "./i18n/en.ts";

/** The `/apps/<key>/` part of an address: the manifest's key. */
export const APP_KEY = "tours";
export const APP_LABEL_KEY: MessageKey = "app.name";

export type StaffView =
  // the office: the day, the plan, what is sold and what is offered
  | "today" | "week" | "departure" | "weekly" | "bookings" | "booking" | "programs" | "program" | "costs" | "suppliers" | "guides"
  // too few guests, a storm, a changed time, and whom to tell
  | "decide" | "calloff" | "change" | "waitlist" | "messages"
  // the guide's phone
  | "mytours" | "guestlist" | "scan" | "mypay"
  // the desk and the money
  | "desk" | "requests" | "payments" | "resellers" | "statements"
  // figures and set-up
  | "profit" | "reports" | "setup" | "settings" | "points" | "vehicles" | "closures";
export type CustomerView = "tours" | "tour" | "book" | "booking" | "move" | "cancel" | "choose" | "offer" | "request" | "part" | "waiting" | "mine" | "legal";
export type View = CustomerView | StaffView;

type Entry = SurfaceNavEntry<View> & { labelKey: MessageKey };

/** What somebody must hold to be offered a page in Adminium's sidebar: a right that only those roles have who use it. */
const FRONT = "table:@requests:update";
const SOLD = "table:@payments:create";
/** Who changes what a guide gets; a guide themself reads their own row and no more. */
const PAID = "table:@guides:update";
const PLAN = "table:@departures:create";
const LEAD = "table:@departure_notes:create";
const MONEY = "table:@resellers:create";
const OWNER = "table:@settings:update";

export const SURFACE_NAV = [
  // ── the guests' page: the tours take the empty path, so a company's own domain opens on them. A private link's key stands behind a # ──
  { id: "tours", path: "", view: "tours", side: "customer", labelKey: "guest.tours" },
  { id: "tour", path: "tour", view: "tour", side: "customer", labelKey: "guest.tour" },
  { id: "book", path: "book", view: "book", side: "customer", labelKey: "guest.book" },
  { id: "guest-booking", path: "b", view: "booking", side: "customer", labelKey: "guest.booking" },
  { id: "move", path: "b/move", view: "move", side: "customer", labelKey: "guest.move" },
  { id: "cancel", path: "b/cancel", view: "cancel", side: "customer", labelKey: "guest.cancel" },
  { id: "choose", path: "b/choose", view: "choose", side: "customer", labelKey: "guest.choose" },
  { id: "offer", path: "b/offer", view: "offer", side: "customer", labelKey: "guest.offer" },
  { id: "request", path: "request", view: "request", side: "customer", labelKey: "guest.request" },
  { id: "part", path: "part", view: "part", side: "customer", labelKey: "guest.part" },
  { id: "waiting", path: "waiting", view: "waiting", side: "customer", labelKey: "guest.waiting" },
  { id: "mine", path: "mine", view: "mine", side: "customer", labelKey: "guest.mine" },
  // Where the button of Adminium's sign-in mail leads; the page itself keeps the name above.
  { id: "signed-in", path: "c", view: "mine", side: "customer", labelKey: "guest.mine" },
  // ── the staff side: a row is offered in Adminium's sidebar to whoever holds its `requires` ──
  { id: "today", path: "today", view: "today", side: "staff", icon: "house", labelKey: "nav.today", requires: FRONT },
  { id: "week", path: "week", view: "week", side: "staff", icon: "calendar-days", labelKey: "nav.week", requires: FRONT },
  { id: "bookings", path: "bookings", view: "bookings", side: "staff", icon: "ticket", labelKey: "nav.bookings", requires: SOLD },
  { id: "requests", path: "requests", view: "requests", side: "staff", icon: "message-square", labelKey: "nav.requests", requires: FRONT },
  { id: "programs", path: "tours", view: "programs", side: "staff", icon: "map", labelKey: "nav.programs", requires: PLAN },
  { id: "suppliers", path: "suppliers", view: "suppliers", side: "staff", icon: "truck", labelKey: "nav.suppliers", requires: PLAN },
  { id: "guides", path: "guides", view: "guides", side: "staff", icon: "flag", labelKey: "nav.guides", requires: PAID },
  { id: "messages", path: "messages", view: "messages", side: "staff", icon: "mail", labelKey: "nav.messages", requires: FRONT },
  { id: "desk", path: "desk", view: "desk", side: "staff", icon: "store", labelKey: "nav.desk", requires: FRONT },
  { id: "decide", path: "to-decide", view: "decide", side: "staff", icon: "circle-help", labelKey: "nav.decide", requires: PLAN },
  { id: "waitlist", path: "waiting-list", view: "waitlist", side: "staff", icon: "hourglass", labelKey: "nav.waitlist", requires: FRONT },
  { id: "weekly", path: "weekly", view: "weekly", side: "staff", icon: "repeat", labelKey: "nav.weekly", requires: PLAN },
  { id: "mytours", path: "my-tours", view: "mytours", side: "staff", icon: "flag", labelKey: "nav.mytours", requires: LEAD },
  { id: "mypay", path: "my-pay", view: "mypay", side: "staff", icon: "wallet", labelKey: "nav.mypay", requires: LEAD },
  { id: "payments", path: "payments", view: "payments", side: "staff", icon: "credit-card", labelKey: "nav.payments", requires: MONEY },
  { id: "profit", path: "profit", view: "profit", side: "staff", icon: "chart-column", labelKey: "nav.profit", requires: MONEY },
  { id: "statements", path: "statements", view: "statements", side: "staff", icon: "file-text", labelKey: "nav.statements", requires: MONEY },
  { id: "resellers", path: "resellers", view: "resellers", side: "staff", icon: "handshake", labelKey: "nav.resellers", requires: MONEY },
  { id: "reports", path: "reports", view: "reports", side: "staff", icon: "receipt-text", labelKey: "nav.reports", requires: MONEY },
  { id: "points", path: "meeting-points", view: "points", side: "staff", icon: "map-pin", labelKey: "nav.points", requires: PLAN },
  { id: "vehicles", path: "boats-and-buses", view: "vehicles", side: "staff", icon: "ship", labelKey: "nav.vehicles", requires: PLAN },
  { id: "closures", path: "closed-days", view: "closures", side: "staff", icon: "calendar-x", labelKey: "nav.closures", requires: PLAN },
  { id: "setup", path: "set-up", view: "setup", side: "staff", icon: "list-checks", labelKey: "nav.setup", requires: OWNER },
  { id: "settings", path: "settings", view: "settings", side: "staff", icon: "settings", labelKey: "nav.settings", requires: OWNER },
] as const satisfies readonly Entry[];

/** A row's id, a tour's own word in an address, a day or a week. */
const ID = /^[A-Za-z0-9_-]{1,120}$/;
const staff = <V extends StaffView>(view: V, path: string) => ({ id: `${view}-of`, path, view, side: "staff" as const, rest: ID });
const guest = <V extends CustomerView>(view: V, path: string) => ({ id: `${view}-of`, path, view, side: "customer" as const, rest: ID });

/** The screens an address with one more part reaches: the part says which row. Never in a menu. */
export const SURFACE_PARAMS = [
  guest("tour", "tour"),
  guest("book", "book"),
  guest("request", "request"),
  // One of several bookings, for whoever signed in; a private link opens its own without a word more. The pages under it are no
  // booking: `b/offer` read again after a reload would else look for one called "offer".
  { ...guest("booking", "b"), rest: /^(?!(?:move|cancel|choose|offer)$)[A-Za-z0-9_-]{1,120}$/ },
  guest("move", "b/move"),
  guest("cancel", "b/cancel"),
  guest("choose", "b/choose"),
  guest("offer", "b/offer"),
  guest("legal", "legal"),
  staff("departure", "departures"),
  staff("booking", "booking"),
  staff("program", "tour"),
  staff("costs", "parts-and-costs"),
  // A tour, or a tour and where it was dragged to: `<id>` or `<id>-<yyyy-mm-dd>T<hhmm>`.
  staff("change", "change-time-or-place"),
  // A tour, or all of a day: `<id>` or `day-<yyyy-mm-dd>`.
  staff("calloff", "call-off"),
  staff("guestlist", "guest-list"),
  staff("scan", "scan"),
  staff("week", "week"),
  staff("bookings", "bookings"),
  staff("requests", "requests"),
  staff("suppliers", "suppliers"),
  staff("guides", "guides"),
  staff("weekly", "weekly"),
  // The departure to book on.
  staff("desk", "desk"),
  staff("statements", "statements"),
  staff("resellers", "resellers"),
  staff("profit", "profit"),
  staff("programs", "tours"),
  staff("waitlist", "waiting-list"),
  staff("settings", "settings"),
  staff("decide", "to-decide"),
  // The booking whose money it is about.
  staff("payments", "payments"),
] as const satisfies readonly SurfaceParamEntry<View>[];
