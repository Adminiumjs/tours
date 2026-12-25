/**
 * Who is looking, at what, and in which story: somebody of the company or somebody outside, over the one company in
 * `company.ts`. Everything goes through the ports the real app uses.
 *
 * Demo build only.
 */
import { samplePublic } from "../data/public/sample.ts";
import type { PublicPort } from "../data/public/port.ts";
import { str, type Row } from "../data/rows.ts";
import { SAMPLE_CALLS } from "../data/sample/calls.ts";
import { SAMPLE_PEOPLE, SAMPLE_ZONE } from "../data/sample/index.ts";
import type { StaffKey } from "../data/sample/team.ts";
import { formatFor } from "../i18n/format.ts";
import { languageStore } from "../i18n/locale.ts";
import { customer } from "../state/customer.ts";
import { createStore, useStore } from "../state/store.ts";
import { staff } from "../staff/state.ts";
import type { CustomerView, StaffView } from "../surface-nav.ts";
import { DemoCompany } from "./company.ts";
import { marksOf, ownBooking, storyOf, type Eyes, type Marks, type Place, type Scene, type Step } from "./stories.ts";

export type Look = "line" | "soft" | "poster" | "harbour";
export interface Stage {
  eyes: Eyes;
  /** The story on show and its step; null when it was closed. */
  story: string | null;
  at: number;
  /** Steps of this story that were opened. */
  seen: readonly number[];
  /** The sheet on top of the page. */
  open: "who" | "stories" | "look" | null;
  look: Look;
  /** Moves on when a page is to be drawn afresh, and when a row was written. */
  turn: number;
  saved: number;
  /** How often a link led out of the page and was not followed; 0 when that has been said long enough. */
  out: number;
}
const VISITOR = { name: "Robin Becker", email: "robin.becker@example.com" };
const SITE: Eyes = { side: "guest", as: "site" };
const FIRST: Stage = { eyes: SITE, story: "round", at: 0, seen: [], open: null, look: "line", turn: 0, saved: 0, out: 0 };
export const stage = createStore<Stage>(FIRST);
export const useStage = <T,>(pick: (s: Stage) => T): T => useStore(stage, pick);

let company: DemoCompany | null = null;
let marks: Marks = new Map();
export const theCompany = (): DemoCompany => company!;
export const scene = (): Scene => ({ c: theCompany(), marks });

// ── whose eyes ──
export const personOf = (id: StaffKey) => SAMPLE_PEOPLE.find((p) => p.id === id)!;
const rowOf = (ref: string, id: string): Row => theCompany().seek(ref, (r) => String(r["id"]) === id, `${ref} ${id}`);
const OPENED = { link: "bookings", waiting: "waitlist", supplier: "departure_parts" } as const;
/** The name of whoever is looking; null for somebody on the website. */
export function nameOf(eyes: Eyes): string | null {
  if (eyes.side === "staff") return personOf(eyes.id).name;
  if (eyes.as === "site") return null;
  if (eyes.as === "mine") return str(rowOf("customers", eyes.id)["name"]);
  const row = rowOf(OPENED[eyes.as], eyes.id);
  if (eyes.as === "supplier") return str(theCompany().rows.get("suppliers")!.find((s) => String(s["id"]) === String(row["supplier_id"]))?.["contact_name"]);
  return str(row[eyes.as === "link" ? "buyer_name" : "name"]);
}
export const isOwnBooking = (eyes: Eyes): boolean => eyes.side === "guest" && eyes.as === "link" && Number(eyes.id) > (marks.get("bookings") ?? 0);

/** What a guest's own link or their sign-in opens. */
async function guestPort(eyes: Extract<Eyes, { side: "guest" }>): Promise<PublicPort> {
  const port = samplePublic(theCompany(), { signedIn: eyes.as === "mine" ? eyes.id : null });
  if (eyes.as !== "site" && eyes.as !== "mine") await port.open(eyes.as, String(rowOf(OPENED[eyes.as], eyes.id)["link_token"]));
  // The legal texts stand in no row, so they do not move with the days: published in the spring before, whatever today is.
  return { ...port, legal: async () => ({ ...(await port.legal()), publishedAt: new Date(port.now() - 102 * 86_400_000).toISOString() }) };
}
const files = new Map<string, string>();
/** The sample's port, with what several people at one company need: a picture one of them put in is seen by the others. */
async function staffPort(id: StaffKey) {
  const { sampleStaff } = await import("../staff/sample.ts");
  const port = sampleStaff(theCompany(), personOf(id), { calls: SAMPLE_CALLS });
  return {
    ...port,
    upload: async (table: string, column: string, file: File, name: string) => {
      const ref = await port.upload(table, column, file, name);
      const own = `${ref}#${String(files.size + 1)}`;
      files.set(own, port.fileUrl(ref) ?? "");
      return own;
    },
    fileUrl: (ref: unknown) => files.get(String(ref)) ?? port.fileUrl(ref),
    // Nobody signs in here: whoever leaves picks whose eyes come next.
    signOut: async () => stage.set({ open: "who" }),
  };
}
const onTop = (): void => {
  if (typeof window !== "undefined") window.scrollTo?.(0, 0);
};
/** Opens a page as somebody. What is pressed meanwhile wins over what is still being opened. */
let opening = 0;
export async function go({ eyes, view, rest = null }: Place): Promise<void> {
  const mine = (opening += 1);
  if (eyes.side === "staff") {
    const [port, { enter }] = await Promise.all([staffPort(eyes.id), import("../staff/enter.ts")]);
    if (mine !== opening) return;
    staff.set({ port, toast: null, menuOpen: false, word: "", view: view as StaffView, rest });
    await enter(port);
  } else {
    const [port, trip] = await Promise.all([guestPort(eyes), import("../screens/guest/trip.ts")]);
    if (mine !== opening) return;
    // Which of several bookings, and a party half put together, belong to whoever looked before.
    trip.pick(null);
    trip.forget();
    // "You are booked" was said when it was; the link in the mail opens the page itself.
    trip.made(null);
    // Whoever books on the website has a name already: there is less to type on a phone, and nobody types their own.
    trip.trip.set((s) => ({ who: { ...s.who, name: VISITOR.name, email: VISITOR.email } }));
    customer.set({ port, view: view as CustomerView, rest });
  }
  if (mine !== opening) return;
  stage.set((s) => ({ eyes, open: null, turn: s.turn + 1 }));
  onTop();
}
const FIRST_VIEW: Record<Exclude<Extract<Eyes, { side: "guest" }>["as"], "link">, CustomerView> = { site: "tours", mine: "mine", waiting: "waiting", supplier: "part" };
/** Somebody's own first page. */
export async function lookAs(eyes: Eyes): Promise<void> {
  if (eyes.side === "staff") {
    const [{ firstOf }, port] = await Promise.all([import("../staff/nav.ts"), staffPort(eyes.id)]);
    return go({ eyes, view: firstOf(port.me().roles)! });
  }
  const asked = eyes.as === "link" && rowOf("bookings", eyes.id)["state"] === "to_choose";
  return go({ eyes, view: eyes.as === "link" ? (asked ? "choose" : "booking") : FIRST_VIEW[eyes.as] });
}
/** The visitor, who booked something: their page. */
export const ownEyes = (): Eyes | null => {
  const own = ownBooking(scene());
  return own === null ? null : { side: "guest", as: "link", id: String(own["id"]) };
};

// ── stories ──
export function stepNow(): { step: Step; n: number; of: number; done: boolean; opened: boolean; /** Through the eyes the step is seen with, on whichever page. */ there: boolean } | null {
  const { story, at, seen, eyes } = stage.get();
  const steps = storyOf(story)?.steps;
  const step = steps?.[at];
  if (steps === undefined || step === undefined) return null;
  const place = step.at(scene());
  return { step, n: at, of: steps.length, done: isDone(at), opened: seen.includes(at), there: JSON.stringify(place.eyes) === JSON.stringify(eyes) };
}
export function isDone(n: number): boolean {
  const { story, seen } = stage.get();
  const step = storyOf(story)?.steps[n];
  return step !== undefined && (step.done === undefined ? seen.includes(n) : step.done(scene()));
}
export async function takeStep(n: number): Promise<void> {
  const step = storyOf(stage.get().story)?.steps[n];
  if (step === undefined) return;
  stage.set((s) => ({ at: n, seen: s.seen.includes(n) ? s.seen : [...s.seen, n], open: null }));
  await go(step.at(scene()));
}
/** A story begins with the company as it was, and with its first page open. */
export async function tellStory(id: string): Promise<void> {
  if (storyOf(id) === null) return;
  await fresh();
  stage.set({ story: id, at: 0, seen: [] });
  await (id === "round" ? go({ eyes: SITE, view: "tours" }) : takeStep(0));
}

// ── the look, the light, the clock, a new start ──
export const themeNow = (): "light" | "dark" => staff.get().theme;
export function setTheme(theme: "light" | "dark"): void {
  staff.set({ theme });
  customer.set({ theme });
}
/** One of the company's own looks for its guests, or the example skin over them. */
export async function setLook(look: Look): Promise<void> {
  const { wear } = await import("./wear.ts");
  await wear(look === "harbour");
  theCompany().rows.get("settings")![0]!["page_look"] = look === "harbour" ? "line" : look;
  stage.set({ look });
  // The page reads the look from the company's row: asked again.
  customer.set({ theme: themeNow() });
}
export const clockLabel = (): string => formatFor(languageStore.get().language, SAMPLE_ZONE, "EUR").when(new Date(theCompany().now()).toISOString());

/** What a visitor typed goes with the company they typed it into: nothing of it stays on the device but the language. */
async function forget(): Promise<void> {
  try {
    for (const key of Object.keys(sessionStorage)) if (key.startsWith("tours") || key === "app-luggage") sessionStorage.removeItem(key);
    for (const key of Object.keys(localStorage)) if (key.startsWith("tours.")) localStorage.removeItem(key);
  } catch {
    // No storage: nothing was kept.
  }
  for (const url of files.values()) if (url.startsWith("blob:")) URL.revokeObjectURL(url);
  files.clear();
  const { pick, made } = await import("../screens/guest/trip.ts");
  pick(null);
  made(null);
  // One after the other: the second needs the first while it is read.
  const { newSale } = await import("../staff/ports/money.ts");
  const { desk, EMPTY } = await import("../screens/desk/sell.ts");
  desk.set({ typed: EMPTY, sale: newSale(), done: null });
}
/** The day the page was asked to play; none for today. */
let asked: string | undefined;
async function fresh(): Promise<void> {
  await forget();
  const next = new DemoCompany(languageStore.get().language, asked);
  next.rows.get("settings")![0]!["page_look"] = ((look) => (look === "harbour" ? "line" : look))(stage.get().look);
  let told = false;
  next.onSaved = () => {
    if (told || company !== next) return;
    told = true;
    queueMicrotask(() => {
      told = false;
      stage.set((s) => ({ saved: s.saved + 1 }));
    });
  };
  company = next;
  marks = marksOf(next);
  (window as unknown as { world?: DemoCompany }).world = next;
}
/** The first state again. The language and the light stay. */
export async function startOver(today = asked): Promise<void> {
  asked = today;
  if (stage.get().look !== "line" && company !== null) await setLook("line");
  await tellStory("round");
}
/** The company's own words follow the page's language. */
export async function speak(): Promise<void> {
  if (company === null) return;
  company.speak(languageStore.get().language);
  const { port } = staff.get();
  if (stage.get().eyes.side === "staff" && port !== null) await (await import("../staff/enter.ts")).enter(port);
  stage.set((s) => ({ turn: s.turn + 1 }));
}
