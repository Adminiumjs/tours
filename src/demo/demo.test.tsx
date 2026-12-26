// @vitest-environment happy-dom
/** The demo: its days, its stories, the bar, the website's card and a new start. Played with a real mouse in `e2e/visual`. */
import { demoJsonIssues } from "@adminiumjs/app-kit/demo";
import { demoTypesMatch } from "@adminiumjs/app-kit/testing";
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { memoryRows } from "../data/sample/index.ts";
import { idOf, num, str, yes, type Row } from "../data/rows.ts";
import { TEAM } from "../data/sample/team.ts";
import { addDays, dayIn, timeIn } from "../i18n/format.ts";
import { LANGUAGES } from "../i18n/languages.ts";
import { languageStore } from "../i18n/locale.ts";
import { staff } from "../staff/state.ts";
import { customer } from "../state/customer.ts";
import { clean, control, dialog, draw, press, settle, textOf } from "../testing/render.tsx";
import { DemoRoot } from "./boot.tsx";
import { answer, shownPersona, shownScreen } from "./bridge.ts";
import { dayNow, fridayFor } from "./calendar.ts";
import { CARD_MESSAGES, DEMO_CARD, DEMO_DIR, PERSONAS } from "./card.ts";
import { DemoCompany } from "./company.ts";
import { isDone, lookAs, personOf, scene, stage, startOver, takeStep, tellStory, theCompany } from "./stage.ts";
import { marksOf, STORIES, type Eyes, type Scene } from "./stories.ts";
import { DEMO_WORDS, demoWord, type DemoWord } from "./words.ts";

const TODAY = "2027-06-08";
/** The first and the last day of a month and of a year, a leap day, and the days the clocks change. */
const DAYS = ["2026-12-19", "2026-12-29", "2027-01-01", "2027-02-26", "2027-03-25", "2027-03-28", "2027-04-30", "2027-06-11", "2027-07-01", "2027-10-29", "2027-10-31", "2028-02-29"];
const weekday = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();
const out = vi.fn(() => Promise.reject(new Error("the demo asked another machine")));
const complained = vi.spyOn(console, "error");
beforeEach(async () => {
  vi.stubGlobal("fetch", out);
  sessionStorage.clear();
  localStorage.clear();
  complained.mockClear();
  languageStore.set({ language: "en-US" });
  await startOver(TODAY);
});
afterEach(async () => {
  await clean();
  vi.unstubAllGlobals();
  expect(out).not.toHaveBeenCalled();
  expect(complained).not.toHaveBeenCalled();
});

describe("its days", () => {
  it("has a drawing for every tour and every meeting point, in each language", () => {
    for (const tag of ["en-US", "de-DE", "ar-EG", "zh-TW"])
      for (const table of ["programs", "meeting_points"]) for (const row of memoryRows(tag, undefined, { earlier: true }).get(table)!) expect(typeof row["photo"], `${tag} ${String(row["name"])}`).toBe("string");
  });
  it("plays on the Friday to come, away from Christmas and the new year, whichever day it is opened", () => {
    for (let day = "2026-12-01", i = 0; i < 1500; i += 1, day = addDays(day, 1)) {
      const friday = fridayFor(day);
      const ahead = (Date.parse(friday) - Date.parse(day)) / 86_400_000;
      expect(weekday(friday), day).toBe(5);
      expect(ahead, day).toBeGreaterThanOrEqual(0);
      expect(ahead, day).toBeLessThanOrEqual(20);
      for (const n of [-1, 0, 1, 2]) expect(["12-24", "12-25", "12-26", "12-31", "01-01"], day).not.toContain(addDays(friday, n).slice(5));
    }
  });
  it("is not over yet for a visitor on the other side of the date line, on either side of it", () => {
    const now = Date.parse("2027-06-11T11:00:00Z");
    expect([dayNow("Europe/Berlin", now, "Pacific/Kiritimati"), dayNow("Europe/Berlin", now, "Pacific/Pago_Pago"), dayNow("Europe/Berlin", now, "Europe/Berlin")]).toEqual(["2027-06-12", "2027-06-11", "2027-06-11"]);
  });
  it.each(DAYS)("has sums that add up, nothing that has happened still to come, and nothing to come in the past: %s", (today) => {
    const c = new DemoCompany("en-US", today);
    const rows = (ref: string) => c.rows.get(ref)!;
    const opened = c.opened!;
    expect(c.day >= today).toBe(true);
    expect(timeIn(new Date(opened).toISOString(), c.zone)).toBe("09:40");
    for (const [ref, column] of [["bookings", "created_at"], ["bookings", "cancelled_at"], ["payments", "created_at"], ["refunds", "created_at"], ["arrivals", "created_at"], ["departures", "settled_at"], ["requests", "created_at"], ["reseller_statements", "sent_at"], ["messages", "sent_at"], ["departure_notes", "created_at"]] as const)
      for (const r of rows(ref)) if (str(r[column] ?? null) !== null) expect(Date.parse(String(r[column])), `${ref}.${column} ${String(r["id"])}`).toBeLessThanOrEqual(opened);
    for (const t of rows("departures")) {
      const over = Date.parse(String(t["ends_at"])) <= opened;
      if (["planned", "going", "to_decide"].includes(String(t["state"]))) expect(over, `${String(t["starts_at"])} is over and still ${String(t["state"])}`).toBe(false);
      const booked = rows("bookings").filter((b) => idOf(b["departure_id"]) === String(t["id"]) && yes(b["holds"] ?? false));
      if (booked.length > 0) expect(num(t["booked"])).toBeLessThanOrEqual(num(t["places"])!);
    }
    for (const b of rows("bookings")) {
      const lines = rows("booking_lines").filter((l) => idOf(l["booking_id"]) === String(b["id"]));
      if (lines.length > 0) expect(num(b["seats"]), `seats of ${String(b["buyer_name"])}`).toBe(lines.reduce((n, l) => n + num(l["qty"])! * num(l["seats_each"])!, 0));
      if (b["state"] === "booked") expect(c.paidFor(b) - rows("refunds").filter((r) => idOf(r["booking_id"]) === String(b["id"]) && r["refund_state"] === "sent").reduce((n, r) => n + num(r["amount"])!, 0), `paid by ${String(b["buyer_name"])}`).toBeCloseTo(num(b["paid"])!, 2);
    }
    expect(rows("departure_slots").every((s) => String(s["from_on"]) < c.day)).toBe(true);
    // Each step of each story has a page to open, with the company as it was …
    const s: Scene = { c, marks: marksOf(c) };
    const say = () => STORIES.flatMap((story) => story.steps.map((step, i) => [step.at(s), step.who?.(s), step.done?.(s), `${story.id} ${String(i)}`]));
    for (const [, who, done, which] of say()) expect([who === undefined || String(who).length > 3, done ?? false], String(which)).toEqual([true, false]);
    // … and after both boats were called off.
    const guestsOf = (t: Row) => rows("bookings").filter((b) => idOf(b["departure_id"]) === String(t["id"]) && b["state"] === "booked");
    for (const [days, cause] of [[1, "weather"], [2, "too_few"]] as const) {
      const t = c.tour("fjord-trip", days);
      const guests = guestsOf(t);
      expect(guests.length).toBeGreaterThan(2);
      const told = rows("messages").length;
      c.update(personOf("ole"), "departures", String(t["id"]), { state: "called_off", off_cause: cause, off_text: "Not today." });
      expect(guests.map((b) => b["state"])).toEqual(guests.map(() => "to_choose"));
      expect(rows("messages").length - told).toBeGreaterThanOrEqual(guests.length);
    }
    for (const [place, who] of say()) expect([place === undefined, String(who ?? "somebody").length > 3]).toEqual([false, true]);
    expect(STORIES.find((x) => x.id === "storm")!.steps[0]!.done!(s) && STORIES.find((x) => x.id === "few")!.steps[0]!.done!(s)).toBe(true);
  }, 60_000);
  it("has legal texts that were published before today, whichever day that is", async () => {
    for (const today of ["2026-12-19", "2027-06-11", "2028-02-29"]) {
      await startOver(today);
      const { port } = customer.get();
      expect(Date.parse((await port!.legal()).publishedAt!), today).toBeLessThan(port!.now());
    }
  });
  it("stands still before the first tour of the day leaves, however long the page stays open", () => {
    vi.useFakeTimers({ now: Date.parse("2027-06-08T08:00:00Z"), toFake: ["Date"] });
    try {
      const c = new DemoCompany("en-US");
      vi.setSystemTime(Date.parse("2027-06-09T20:00:00Z"));
      expect([dayIn(new Date(c.now()).toISOString(), c.zone), timeIn(new Date(c.now()).toISOString(), c.zone)]).toEqual(["2027-06-11", "09:55"]);
    } finally {
      vi.useRealTimers();
    }
  });
});

const page = () => document.querySelector<HTMLElement>(".demo")!;
const main = () => textOf(document.querySelector(".demo main"));
const bar = () => textOf(document.querySelector(".dm-bar"));
const strip = () => textOf(document.querySelector(".dm-strip"));
const BROKEN = /[Dd]id not load|went wrong|not on your list|[Nn]othing here|undefined|NaN|Invalid Date|\{\w+\}/;
const word = (key: string, values?: Record<string, string>) => demoWord("en-US", key as DemoWord, values);

describe("the stories", () => {
  for (const story of STORIES)
    it(`${story.id}: each step opens a page that has something on it, and its last leads on`, async () => {
      await draw(<DemoRoot />);
      await act(() => tellStory(story.id));
      for (let n = 0; n < story.steps.length; n += 1) {
        await act(() => takeStep(n));
        await settle();
        const { eyes } = story.steps[n]!.at(scene());
        expect(stage.get().eyes).toEqual(eyes);
        expect(main().length, `step ${String(n + 1)}: ${main()}`).toBeGreaterThan(60);
        expect(main()).not.toMatch(BROKEN);
        expect(strip()).toContain(word(`demo.${story.id}.title`));
        expect(strip()).not.toMatch(BROKEN);
        const last = n === story.steps.length - 1;
        if (isDone(n)) expect(textOf(control(page(), last ? word("demo.other") : word("demo.next")))).not.toBe("");
      }
      await press(control(page(), word("demo.all")));
      expect(document.querySelectorAll(".dm-all button")).toHaveLength(story.steps.length);
    }, 30_000);
  it("the round opens with who the company is and what to press", async () => {
    await draw(<DemoRoot />);
    expect(strip()).toMatch(/Lotsenweg Touren leads day tours in Kiel\. Try it in five steps.*Book the fjord trip as a guest.*Show me/);
    await press(control(page(), word("demo.show")));
    expect(main()).toContain("Fjord trip with fish rolls");
  });
  it("begin again with the company as it was, whatever the last one left behind", async () => {
    await draw(<DemoRoot />);
    await act(() => tellStory("storm"));
    const boat = theCompany().tour("fjord-trip", 1);
    await act(async () => { theCompany().update(personOf("ole"), "departures", String(boat["id"]), { state: "called_off", off_cause: "weather", off_text: "Too much wind." }); });
    expect(isDone(0)).toBe(true);
    await act(() => tellStory("storm"));
    expect([isDone(0), theCompany().tour("fjord-trip", 1)["state"]]).toEqual([false, "planned"]);
  });
});

describe("the bar", () => {
  it("opens the first page of everybody it names, and says whose it is", async () => {
    await draw(<DemoRoot />);
    await press(document.querySelector<HTMLElement>(".dm-who")!);
    const names = [...dialog().querySelectorAll(".dm-people button b")].map(textOf);
    expect(names).toEqual(["A visitor of the website", "Maja Lind", "Chiara Rossi", "Ines Falk", "Olga Petersen", ...TEAM.map((p) => p.name), "Silke Holm"]);
    for (const [i, name] of names.entries()) {
      if (i > 0) await press(document.querySelector<HTMLElement>(".dm-who")!);
      await press(dialog().querySelectorAll<HTMLElement>(".dm-people button")[i]!);
      await settle();
      expect(bar()).toContain(i === 0 ? "You" : name);
      expect(main().length, name).toBeGreaterThan(40);
      expect(main(), name).not.toMatch(BROKEN);
    }
  }, 60_000);
  it("still names everybody after both boats were called off", async () => {
    await draw(<DemoRoot />);
    await act(async () => { for (const days of [1, 2]) theCompany().update(personOf("ole"), "departures", String(theCompany().tour("fjord-trip", days)["id"]), { state: "called_off", off_cause: "weather", off_text: "Too much wind." }); });
    await press(document.querySelector<HTMLElement>(".dm-who")!);
    expect(dialog().querySelectorAll(".dm-people button")).toHaveLength(6 + TEAM.length);
  });
  it("whoever signs out picks whose eyes come next", async () => {
    await draw(<DemoRoot />);
    await act(() => lookAs({ side: "staff", id: "jule" }));
    await act(async () => { await staff.get().port!.signOut(); });
    expect(textOf(dialog())).toContain(word("demo.pick.title"));
  });
  it("a new start keeps nothing that was typed or done, but the language and the light", async () => {
    await draw(<DemoRoot />);
    const counts = () => JSON.stringify([...theCompany().rows].map(([ref, rows]) => [ref, rows.length]));
    const before = counts();
    for (const key of ["tours-somebody", "tours.draft.booking", "app-luggage"]) sessionStorage.setItem(key, "Robin Test");
    localStorage.setItem("tours.seen.1", "x");
    localStorage.setItem("tours-language", "en-US");
    await act(async () => { theCompany().update(personOf("ole"), "departures", String(theCompany().tour("fjord-trip", 2)["id"]), { state: "called_off", off_cause: "too_few", off_text: "Too few." }); });
    expect(counts()).not.toBe(before);
    await act(() => answer({ type: "adminium:demo:set", dv: 1, theme: "dark" }));
    await press(control(page(), word("demo.again")));
    await settle();
    expect([counts(), sessionStorage.length, Object.keys(localStorage), staff.get().theme, stage.get().story, stage.get().at]).toEqual([before, 0, ["tours-language"], "dark", "round", 0]);
    expect(main()).toContain("Our tours in Kiel");
  });
});

describe("its words", () => {
  const keys = Object.keys(DEMO_WORDS["en-US"]!);
  const written = (tag: string) => JSON.parse(readFileSync(join(import.meta.dirname, "..", "..", "translations", "demo", `${tag}.json`), "utf8")) as Record<string, string>;
  const marks = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
  it.each([...LANGUAGES])("are whole, with the same marks: %s", (tag) => {
    const words = written(tag);
    expect(Object.keys(words).sort()).toEqual([...keys].sort());
    for (const key of keys) expect([key, marks(words[key]!), words[key]!.trim() !== ""]).toEqual([key, marks(written("en-US")[key]!), true]);
  });
  it("are all said somewhere, and every step has its own", () => {
    const sources = readdirSync(import.meta.dirname).filter((f) => /^(Bar|card)\.tsx?$/.test(f)).map((f) => readFileSync(join(import.meta.dirname, f), "utf8")).join("\n");
    const made = new Set([
      ...STORIES.flatMap((s) => ["title", "sub", ...s.steps.flatMap((x, i) => [String(i + 1), ...(x.else === undefined ? [] : [`${String(i + 1)}b`])])].map((k) => `demo.${s.id}.${k}`)),
      ...TEAM.map((p) => `demo.do.${p.key}`), ...["line", "soft", "poster", "harbour"].flatMap((l) => [`demo.look.${l}`, `demo.look.${l}Sub`]),
      ...Object.keys(PERSONAS).flatMap((p) => [`demo.persona.${p}`, `demo.persona.${p}.who`]), ...DEMO_CARD.screens.map((s) => s.labelKey),
    ]);
    for (const key of made) expect(keys).toContain(key);
    expect(keys.filter((key) => !made.has(key) && !sources.includes(`"${key}"`))).toEqual([]);
  });
  it("and the company's own follow the page's language, and what a visitor typed stays", () => {
    const c = theCompany();
    const id = String(c.tour("fjord-trip", 2)["id"]);
    c.save(personOf("ole"), "departure_notes", { departure_id: id, text: "Typed by a visitor." });
    c.speak("de-DE");
    expect(c.tour("fjord-trip", 2)["title"]).toBe("Fördefahrt mit Fischbrötchen");
    expect(c.rows.get("departure_notes")!.at(-1)!["text"]).toBe("Typed by a visitor.");
    c.speak("en-US");
    expect(c.tour("fjord-trip", 2)["title"]).toBe("Fjord trip with fish rolls");
  });
});

describe("the website's card", () => {
  const document_ = () => {
    const labels = (key: string) => Object.fromEntries(Object.entries(CARD_MESSAGES).map(([tag, words]) => [tag, words[key]]));
    const { screens, personas, clock } = DEMO_CARD;
    return {
      v: 1, appKey: DEMO_CARD.appKey, base: `/demo/${DEMO_DIR}/app/`, frames: DEMO_CARD.frames,
      screens: screens.map(({ labelKey, shortcuts, ...s }) => ({ ...s, labels: labels(labelKey), ...(shortcuts === undefined ? {} : { shortcuts: shortcuts.map((c) => ({ id: c.id, icon: c.icon, labels: labels(c.labelKey) })) }) })),
      personas: personas.map((p) => ({ id: p.id, icon: p.icon, labels: labels(p.labelKey) })), clock: { advance: [], reset: { labels: labels(clock.reset.labelKey) } },
    };
  };
  it("is one the website can show, and every shortcut is a story", () => {
    expect(demoJsonIssues(document_(), { appKey: "tours", dir: DEMO_DIR })).toEqual([]);
    // The website holds this file against its own before it shows the demo.
    expect(demoTypesMatch(pathToFileURL(resolve("src/demo-types.ts")))).toBe(true);
    const all = DEMO_CARD.screens.flatMap((s) => (s.shortcuts ?? []).map((c) => c.id));
    expect([...all].sort()).toEqual(STORIES.map((s) => s.id).filter((id) => id !== "round").sort());
  });
  it("opens each of its screens and stories, and says what is on show", async () => {
    await draw(<DemoRoot />);
    for (const screen of DEMO_CARD.screens) {
      await act(() => answer({ type: "adminium:demo:go", dv: 1, screen: screen.id }));
      await settle();
      expect([shownScreen(), shownPersona(), stage.get().story]).toEqual([screen.id, screen.persona, null]);
      for (const shortcut of screen.shortcuts ?? []) {
        await act(() => answer({ type: "adminium:demo:do", dv: 1, shortcut: shortcut.id }));
        expect(stage.get().story).toBe(shortcut.id);
      }
    }
    for (const persona of Object.keys(PERSONAS)) {
      await act(() => answer({ type: "adminium:demo:set", dv: 1, persona }));
      expect(shownPersona()).toBe(persona);
    }
    await act(() => answer({ type: "adminium:demo:reset", dv: 1 }));
    expect([shownScreen(), stage.get().story, (stage.get().eyes as Eyes).side]).toEqual(["tours", "round", "guest"]);
  }, 60_000);
});
