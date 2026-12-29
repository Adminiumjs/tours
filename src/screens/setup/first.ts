/**
 * The first evening: who the company is, one tour, its days, and how guests pay. Nothing is ticked off by hand: each step is
 * done when what it makes is there, so somebody can stop anywhere, go on weeks later, or do a step on its own page.
 */
import { emptied, isMadeUp } from "../../data/sample/made-up.ts";
import { readSample } from "../../staff/ports/paper.ts";
import { pageDocument } from "../../staff/ports/online.ts";
import { idOf, num, str, yes, type Row } from "../../data/rows.ts";
import { addDays } from "../../i18n/format.ts";
import { refusalOf, type CustomerPage, type Money, type OwnText, type StaffPort } from "../../staff/port.ts";
import { readSettings } from "../../staff/ports/figures.ts";
import { hhmm, lackingIn, makeWeekly, saveUnderSlug, today, type Lacking } from "../../staff/ports/office.ts";

/** How things stand in Adminium itself; null where this person is not told. */
export interface Paying {
  /** Guests can pay online now. */
  online: boolean;
  /** Someone let this app take payments. */
  on: boolean;
  /** The connected services by name; null for whoever may not see them. */
  services: readonly string[] | null;
  /** This person may let the app take payments. */
  maySwitch: boolean;
}
export interface First {
  settings: Row | null;
  program: Row | null;
  price: number | null;
  lacking: readonly Lacking[];
  slots: readonly Row[];
  /** A tour of it still to come. */
  ahead: Row | null;
  page: CustomerPage;
  paying: Paying;
  money: Money;
  mails: boolean | null;
  texts: readonly OwnText[];
  /** The made-up company is loaded; null when nobody says. */
  sample: boolean | null;
}
export const FIRST_STEPS = ["company", "tour", "days", "pay"] as const;
export type FirstStep = (typeof FIRST_STEPS)[number];

/** The three tours of the made-up company: nobody's first tour. */
export const SAMPLE_SLUGS: readonly string[] = ["harbour-walk", "fjord-trip", "cheese-and-juice"];
/** The evening with cheese had another address up to 0.1.1, and a company that added the sample then still has it. */
export const isSampleTour = (slug: string): boolean => SAMPLE_SLUGS.includes(slug) || /^cheese-and-[a-z]+$/.test(slug);
const APP = "tours";
const told = <V,>(work: Promise<V>): Promise<V | null> => work.catch(() => null);

interface Service { name: string; status: string; stopped?: boolean; readersOnly?: boolean; checklist?: unknown; test?: { check?: { ok?: boolean } | null }; live?: { check?: { ok?: boolean } | null } }
export async function readPaying(port: StaffPort, pathname = window.location.pathname): Promise<Paying> {
  if (port.source === "sample") return { online: true, on: true, services: ["Stripe"], maySwitch: false };
  const [doc, setup] = await Promise.all([
    pageDocument(port, pathname),
    told(port.call<{ data: { canManage: boolean; services: Service[] } }>("GET", "/api/v1/payments/setup")),
  ]);
  return {
    online: doc?.payments?.online === true, on: doc?.payments?.on === true, maySwitch: setup?.data.canManage === true,
    services: setup === null ? null : setup.data.services.filter((s) => s.readersOnly !== true && s.stopped !== true && (s.live?.check?.ok === true || s.test?.check?.ok === true)).map((s) => s.name),
  };
}
/** Lets this app take payments through what is connected. */
export async function switchPaying(port: StaffPort): Promise<void> {
  const { connectionId } = await port.place("bookings");
  await port.call("POST", "/api/v1/payments/apps/switch", { connectionId, appKey: APP, enabled: true });
}
/** Takes the made-up rows out again; what somebody changed in them stays. */
/** A busy Adminium takes longer than a page waits for an answer: then the page looks until the sample is gone. */
export async function removeSample(port: StaffPort, every = 2_000): Promise<void> {
  try {
    await port.call("POST", `/api/v1/apps/${APP}/sample-data/remove`, { keepChanged: true });
  } catch (error) {
    if (refusalOf(error) !== null) throw error;
    for (let n = 0; n < 60; n += 1) {
      await new Promise((r) => setTimeout(r, every));
      const there = await readSample(port);
      if (there === false) return;
      if (there === null) break;
    }
    throw error;
  }
}

export async function readFirst(port: StaffPort): Promise<First> {
  const [company, all, page, paying, money, mails, texts, sample] = await Promise.all([
    readSettings(port), port.rows("programs", { where: [{ column: "state", op: "neq", value: "ended" }], order: "id.asc" }), port.customerPage(), readPaying(port), port.money(), port.mails(), port.published(), readSample(port),
  ]);
  // The made-up company is nobody's "Who you are": what is still its own is asked for, the country too. Its tours are nobody's first.
  const madeUp = port.source !== "sample" && company !== null && isMadeUp(company);
  const settings = madeUp ? { ...company, ...emptied(company), country: null } : company;
  const own = sample === true || madeUp ? all.filter((p) => !isSampleTour(String(p["slug"]))) : all;
  // The one that is furthest: a draft made later on is no step back.
  const program = own.find((p) => p["state"] === "on_sale") ?? own[0] ?? null;
  if (program === null) return { settings, program, price: null, lacking: [], slots: [], ahead: null, page, paying, money, mails, texts, sample };
  const mine = { column: "program_id", op: "eq" as const, value: program["id"] };
  const [prices, slots, [ahead]] = await Promise.all([
    port.rows("program_prices", { where: [mine], order: "position.asc" }), port.rows("departure_slots", { where: [mine] }),
    port.rows("departures", { where: [mine, { column: "starts_at", op: "gt", value: new Date(port.now()).toISOString() }, { column: "state", op: "in", value: ["planned", "to_decide", "going"] }], order: "starts_at.asc", limit: 1 }),
  ]);
  const live = slots.filter((s) => yes(s["active"]) && (str(s["until_on"]) === null || String(s["until_on"]).slice(0, 10) >= today(port)));
  return { settings, program, price: num(prices.find((p) => yes(p["active"]) && yes(p["is_adult"]))?.["price"]), lacking: lackingIn(program), slots: live, ahead: ahead ?? null, page, paying, money, mails, texts, sample };
}
export function doneIn(f: First): Record<FirstStep, boolean> {
  return {
    company: str(f.settings?.["name"]) !== null && str(f.settings?.["city"]) !== null && str(f.settings?.["country"]) !== null && str(f.settings?.["email"]) !== null,
    tour: f.program !== null && f.lacking.length === 0,
    days: f.slots.length > 0 || f.ahead !== null,
    pay: f.program?.["state"] === "on_sale",
  };
}

// ── three beginnings ──
export interface Preset {
  key: "walk" | "boat" | "tasting";
  minutes: number;
  places: number;
  minimum: number | null;
  /** What it is made of, so the costs are asked for in time: nobody knows yet what each of them is. */
  part: { word: "setup.partBoat" | "setup.partFood"; kind: string; basis: "tour" | "person" } | null;
}
export const PRESETS: readonly Preset[] = [
  { key: "walk", minutes: 120, places: 20, minimum: null, part: null },
  { key: "boat", minutes: 180, places: 45, minimum: 8, part: { word: "setup.partBoat", kind: "transport", basis: "tour" } },
  { key: "tasting", minutes: 150, places: 14, minimum: null, part: { word: "setup.partFood", kind: "food", basis: "person" } },
];
export interface FirstTour {
  preset: Preset;
  name: string;
  price: number;
  /** Percent of tax in the price; 0 is an answer, and nobody guesses it. */
  tax: number;
  /** A meeting point that is there, or the name of a new one. */
  point: { id: string } | { name: string };
  language: string;
  words: { adult: string; part: string };
}
/** The tour with all it needs to go on sale. A second try after a broken one finds the meeting point of the first. */
export async function makeFirstTour(port: StaffPort, { preset, name, price, tax, point, language, words }: FirstTour): Promise<Row> {
  let at = "id" in point ? point.id : null;
  if ("name" in point) {
    const there = (await port.rows("meeting_points", { order: "id.asc" })).find((p) => str(p["name"])?.trim().toLowerCase() === point.name.trim().toLowerCase());
    at = idOf(there?.["id"]) ?? String((await port.save("meeting_points", { name: point.name.trim() }))["id"]);
  }
  return saveUnderSlug(port, {
    program: { name: name.trim(), kind: preset.key, minutes: preset.minutes, places: preset.places, languages: [language], meeting_point_id: at, tax_rate: tax, ...(preset.minimum === null ? {} : { minimum: preset.minimum }) },
    texts: [{ language, title: name.trim() }],
    prices: [{ label: words.adult, price, seats: 1, is_adult: 1, position: 0 }],
    parts: preset.part === null ? [] : [{ title: words.part, kind: preset.part.kind, source: "ours", cost_basis: preset.part.basis, position: 0 }],
  });
}
/** The weekly departures; those that are there already are not made again. */
export async function makeFirstDays(port: StaffPort, program: Row, weekdays: readonly string[], times: readonly string[]): Promise<void> {
  const there = await port.rows("departure_slots", { where: [{ column: "program_id", op: "eq", value: program["id"] }] });
  const languages: unknown = typeof program["languages"] === "string" ? JSON.parse(program["languages"]) : program["languages"];
  await makeWeekly(
    port,
    { program, weekdays, times: times.map((starts) => ({ starts, guide: null })), from: today(port), until: null, vehicle: null, places: num(program["places"]) ?? 1, language: Array.isArray(languages) && languages.length > 0 ? String(languages[0]) : "en-US" },
    new Set(there.filter((s) => yes(s["active"])).map((s) => `${String(s["weekday"])}/${hhmm(s["starts"])}`)),
  );
}
export const closuresAhead = (port: StaffPort, weeks: number): Promise<Row[]> => port.rows("closures", { where: [{ column: "to_on", op: "gte", value: today(port) }, { column: "from_on", op: "lte", value: addDays(today(port), weeks * 7) }] });
export const pageAddress = (page: CustomerPage): string | null => page.url;

// ── what a company copies into its own website ──
const escaped = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
/** The three ways to the tours, written as Adminium's own page for websites writes them. */
export function waysIn(url: string, words: string): { link: string; button: string; frame: string } {
  const at = new URL(url);
  const copy = /^\/apps\/([^/]+)\/([^/]+)\/customer\//.exec(at.pathname);
  const data = `data-adminium-app="${escaped(copy === null ? APP : `${APP}~${copy[2]!}`)}" data-path="/"`;
  const loader = `<script src="${escaped(at.origin)}/x/embed.js" async></script>`;
  const [w, href] = [escaped(words.trim().slice(0, 28)), escaped(url)];
  return { link: url, button: `${loader}\n<a ${data} data-mode="button" data-label="${w}" href="${href}">${w}</a>`, frame: `${loader}\n<div ${data} data-mode="inline"><a href="${href}">${w}</a></div>` };
}
