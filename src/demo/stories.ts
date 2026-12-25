/**
 * The stories: a few steps each, seen through the eyes of whoever does them. A step is an open page and one thing to do or to
 * see there. Whether it is done is read from the company's own rows, so it counts however somebody got there.
 *
 * Demo build only.
 */
import type { IconName } from "../components/icons.ts";
import { idOf, num, str, type Row } from "../data/rows.ts";
import type { StaffKey } from "../data/sample/team.ts";
import { addDays } from "../i18n/format.ts";
import type { CustomerView, StaffView } from "../surface-nav.ts";
import type { DemoCompany } from "./company.ts";

/** Whose eyes: somebody who works there, or somebody outside, known by the one thing that opens their page. */
export type Eyes =
  | { side: "staff"; id: StaffKey }
  | { side: "guest"; as: "site" }
  | { side: "guest"; as: "mine" | "link" | "waiting" | "supplier"; id: string };
export interface Place { eyes: Eyes; view: StaffView | CustomerView; rest?: string | null }
/** The highest id of each table when a story began: what is above it, the visitor made. */
export type Marks = ReadonlyMap<string, number>;
export interface Scene { c: DemoCompany; marks: Marks }
export interface Step {
  at: (s: Scene) => Place;
  /** Without it, there is only something to see. */
  done?: (s: Scene) => boolean;
  /** Another wording, where the company is no longer as the story found it. */
  else?: (s: Scene) => boolean;
  /** Whom the words name. */
  who?: (s: Scene) => string;
}
export interface Story { id: string; icon: IconName; steps: readonly Step[] }

export const marksOf = (c: DemoCompany): Marks => new Map([...c.rows].map(([ref, rows]) => [ref, rows.reduce((top, r) => Math.max(top, Number(r["id"])), 0)]));
const made = ({ c, marks }: Scene, ref: string): Row[] => c.rows.get(ref)!.filter((r) => Number(r["id"]) > (marks.get(ref) ?? 0));
const id = (row: Row): string => String(row["id"]);
const nameOf = (row: Row): string => str(row["buyer_name"]) ?? "";
const staff = (who: StaffKey, view: StaffView, rest: string | null = null): Place => ({ eyes: { side: "staff", id: who }, view, rest });
const link = (booking: Row, view: CustomerView): Place => ({ eyes: { side: "guest", as: "link", id: id(booking) }, view, rest: null });
const site = (view: CustomerView, rest: string | null = null): Place => ({ eyes: { side: "guest", as: "site" }, view, rest });

// ── what the visitor made ──
/** Their own booking, as somebody on the website. */
export const ownBooking = (s: Scene): Row | null => made(s, "bookings").filter((b) => b["way"] === "own_page" && ["booked", "moving", "to_choose", "voucher_wanted", "voucher", "money_back"].includes(String(b["state"]))).at(-1) ?? null;
const sold = (s: Scene): Row | null => made(s, "bookings").filter((b) => b["way"] === "desk" && ["booked", "offered", "awaiting_transfer"].includes(String(b["state"]))).at(-1) ?? null;
const here = ({ c }: Scene, booking: Row): number => c.rows.get("arrivals")!.filter((a) => idOf(a["booking_id"]) === id(booking)).reduce((n, a) => n + (num(a["people"]) ?? 0), 0);
const allHere = (s: Scene, name: string): boolean => ((b) => here(s, b) >= Number(b["seats"]))(s.c.bookingOf(name, walk(s)));
const waits = (booking: Row): boolean => ["booked", "to_choose", "moving"].includes(String(booking["state"]));
/** Whether whoever was on a tour called off has said what they want. */
const chose = (booking: Row, off: Row): boolean => (String(booking["departure_id"]) === id(off) ? !waits(booking) : booking["state"] === "booked");

// ── the tours the stories are about, counted from the Friday ──
const walk = ({ c }: Scene): Row => c.tour("harbour-walk", 0, "10:00");
const afternoon = ({ c }: Scene): Row => c.tour("harbour-walk", 0, "14:00");
const few = ({ c }: Scene): Row => c.tour("fjord-trip", 2);
const boat = ({ c }: Scene): Row => c.tour("fjord-trip", 1);
const yesterday = ({ c }: Scene): Row => c.tour("fjord-trip", -1);
const cheese = ({ c }: Scene): Row => c.tour("cheese-and-cider", -7);
const off = (tour: Row): boolean => tour["state"] === "called_off";
/** Who leads a tour; whoever leads the walk at ten where nobody does. */
const leads = ({ c }: Scene, tour: Row): StaffKey => {
  const person = c.rows.get("guides")!.find((g) => id(g) === idOf(tour["guide_id"]))?.["user_id"];
  return person === undefined ? "jule" : (String(person) as StaffKey);
};
const tourOf = ({ c }: Scene, booking: Row): Row | undefined => c.rows.get("departures")!.find((d) => id(d) === idOf(booking["departure_id"]));

/** The guest who chooses in the round: the visitor, if it is their own tour that was called off; else a guest of that tour. */
const chooser = (s: Scene): { booking: Row; off: Row } => {
  const tour = few(s);
  if (!off(tour)) return { booking: s.c.bookingOf("Ines Falk"), off: yesterday(s) };
  const own = ownBooking(s);
  const mine = own !== null && [own["departure_id"], own["moving_from_id"]].some((d) => idOf(d) === id(tour));
  return { booking: mine ? own : s.c.bookingOf("Chiara Rossi", tour), off: tour };
};
/** Whoever booked a tour first, also after they left it for another day. */
const firstOn = ({ c }: Scene, tour: Row): Row => c.seek("bookings", (b) => [b["departure_id"], b["moving_from_id"]].some((d) => idOf(d) === id(tour)) && (num(b["paid"]) ?? 0) > 0, "guest on that tour");
/** A guest of the boat that was called off for the storm; of yesterday's while it is not. */
const stormy = (s: Scene): { booking: Row; off: Row } => {
  const tour = boat(s);
  return off(tour) ? { booking: firstOn(s, tour), off: tour } : { booking: s.c.bookingOf("Ines Falk"), off: yesterday(s) };
};
/** The tour whose guests were told: yesterday's, while this one still stands. */
const told = (s: Scene, tour: Row): Row => (off(tour) ? tour : yesterday(s));
const refund = (s: Scene, name: string): boolean => {
  const booking = id(s.c.bookingOf(name));
  return made(s, "refunds").some((r) => idOf(r["booking_id"]) === booking);
};

/** What the page opens with: one round through the company, five steps. */
export const ROUND: Story = {
  id: "round", icon: "list-checks",
  steps: [
    { at: () => site("tour", "fjord-trip"), done: (s) => ownBooking(s) !== null },
    {
      at: (s) => {
        const own = ownBooking(s);
        const tour = own === null ? undefined : tourOf(s, own);
        return tour === undefined || off(tour) ? staff(leads(s, walk(s)), "guestlist", id(walk(s))) : staff(leads(s, tour), "guestlist", id(tour));
      },
      done: (s) => made(s, "arrivals").length > 0,
    },
    { at: (s) => (few(s)["state"] === "to_decide" ? staff("ole", "decide") : staff("ole", "calloff", id(few(s)))), else: (s) => few(s)["state"] === "going", done: (s) => off(few(s)) },
    { at: (s) => link(chooser(s).booking, "choose"), who: (s) => nameOf(chooser(s).booking), done: (s) => ((x) => chose(x.booking, x.off))(chooser(s)) },
    { at: (s) => staff("frauke", "profit", id(cheese(s))) },
  ],
};
export const STORIES: readonly Story[] = [
  ROUND,
  {
    id: "book", icon: "ticket",
    steps: [
      { at: () => site("tour", "fjord-trip"), done: (s) => ownBooking(s) !== null },
      { at: (s) => link(ownBooking(s) ?? s.c.bookingOf("Maja Lind"), "booking") },
      { at: (s) => staff("ole", "booking", id(ownBooking(s) ?? s.c.bookingOf("Maja Lind"))) },
    ],
  },
  {
    id: "tick", icon: "circle-check",
    steps: [
      { at: (s) => staff(leads(s, walk(s)), "guestlist", id(walk(s))), done: (s) => allHere(s, "Luca Marino") },
      { at: (s) => staff(leads(s, walk(s)), "guestlist", id(walk(s))), done: (s) => allHere(s, "Dora Lindqvist") },
      { at: (s) => staff("ole", "departure", id(walk(s))) },
    ],
  },
  {
    id: "desk", icon: "store",
    steps: [
      { at: (s) => staff("mats", "desk", id(afternoon(s))), done: (s) => sold(s) !== null },
      { at: (s) => ((tour) => staff(leads(s, tour), "guestlist", id(tour)))(((b) => (b === null ? undefined : tourOf(s, b)))(sold(s)) ?? afternoon(s)) },
    ],
  },
  {
    id: "few", icon: "calendar-x",
    steps: [
      { at: (s) => (few(s)["state"] === "to_decide" ? staff("ole", "decide") : staff("ole", "calloff", id(few(s)))), done: (s) => off(few(s)) },
      { at: (s) => link(chooser(s).booking, "choose"), who: (s) => nameOf(chooser(s).booking), done: (s) => ((x) => chose(x.booking, x.off))(chooser(s)) },
      { at: (s) => staff("ole", "calloff", id(told(s, few(s)))) },
    ],
  },
  {
    id: "storm", icon: "wind",
    steps: [
      { at: ({ c }) => staff("ole", "calloff", `day-${c.day}`), done: (s) => off(boat(s)) },
      { at: (s) => link(stormy(s).booking, "choose"), who: (s) => nameOf(stormy(s).booking), done: (s) => ((x) => chose(x.booking, x.off))(stormy(s)) },
      { at: (s) => staff("ole", "calloff", id(told(s, boat(s)))) },
    ],
  },
  {
    id: "choose", icon: "repeat",
    steps: [
      { at: (s) => link(s.c.bookingOf("Ines Falk"), "choose"), done: (s) => chose(s.c.bookingOf("Ines Falk"), yesterday(s)) },
      { at: (s) => staff("ole", "calloff", id(yesterday(s))) },
    ],
  },
  {
    id: "supplier", icon: "truck",
    steps: [
      { at: (s) => ({ eyes: { side: "guest", as: "supplier", id: id(rolls(s)) }, view: "part", rest: null }), done: (s) => ["confirmed", "declined"].includes(String(rolls(s)["state"])) },
      { at: (s) => staff("ole", "departure", id(few(s))) },
    ],
  },
  {
    id: "money", icon: "hand-coins",
    steps: [
      { at: (s) => staff("frauke", "payments", id(s.c.bookingOf("Greta Holm"))), done: (s) => refund(s, "Greta Holm") },
      { at: (s) => staff("frauke", "payments", id(s.c.bookingOf("Nele Brandt"))), done: (s) => refund(s, "Nele Brandt") },
      { at: () => staff("frauke", "statements") },
    ],
  },
  {
    id: "cheese", icon: "chart-column",
    steps: [
      { at: (s) => staff("frauke", "profit", id(cheese(s))) },
      { at: () => staff("frauke", "profit") },
      { at: ({ c }) => staff("frauke", "reports", telling(c.day)) },
    ],
  },
  {
    id: "owner", icon: "calendar-plus",
    steps: [
      { at: () => staff("ina", "weekly"), done: (s) => made(s, "departure_slots").length > 0 },
      { at: (s) => staff("ina", "week", mondayOf(addDays(s.c.day, 7))) },
      { at: (s) => site("tour", slugOf(s)) },
    ],
  },
];
function rolls(s: Scene): Row {
  return s.c.seek("departure_parts", (p) => idOf(p["departure_id"]) === id(few(s)) && p["kind"] === "food", "rolls on Sunday");
}
/** The month whose figures say something: in its first days that is the one before. */
const telling = (day: string): string => (Number(day.slice(8)) > 9 ? day : addDays(day, -Number(day.slice(8)))).slice(0, 7);
function mondayOf(day: string): string {
  return addDays(day, -((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7));
}
/** The tour the owner planned another day for. */
function slugOf(s: Scene): string {
  const slot = made(s, "departure_slots").at(-1);
  return String(slot === undefined ? "harbour-walk" : s.c.seek("programs", (p) => id(p) === idOf(slot["program_id"]), "tour of the new day")["slug"]);
}
export const storyOf = (which: string | null): Story | null => STORIES.find((s) => s.id === which) ?? null;
