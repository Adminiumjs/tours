// @vitest-environment happy-dom
/** From an empty company to a tour on sale, stopped and taken up again on the way; and the pages an owner sets things on. */
import { afterEach, describe, expect, it } from "vitest";

import { yes } from "../../data/rows.ts";
import type { World } from "../../data/world.ts";
import { SAMPLE_PEOPLE, sampleWorld } from "../../data/sample/index.ts";
import type { StaffPort } from "../../staff/port.ts";
import { holidaysAhead } from "../../staff/ports/holidays.ts";
import { sampleStaff } from "../../staff/sample.ts";
import { clean, control, dialog, field, has, openStaff, press, textOf, type } from "../../testing/render.tsx";
import { doneIn, isSampleTour, readFirst, removeSample, SAMPLE_SLUGS, waysIn } from "./first.ts";
import { textsOf, textsToSave } from "./parts.tsx";
import { spotOf } from "./spot.ts";

afterEach(clean);
const empty = (world: World) => { for (const list of world.rows.values()) list.length = 0; };
const main = (page: HTMLElement) => page.querySelector("main")!;
const all = (world: World, table: string) => world.rows.get(table) ?? [];
const ina = SAMPLE_PEOPLE.find((p) => p.id === "ina")!;

describe("the first steps", () => {
  it("are where Today leads the owner of an empty company, and the office to its first tour", async () => {
    const { page } = await openStaff("today", { prepare: empty });
    await press(control(page, "Begin with the first steps"));
    expect(textOf(main(page))).toContain("0 of 4 done");
    expect(has((await openStaff("today", { as: "ole", prepare: empty })).page, "Make the first tour")).toBe(true);
  });
  it("lead from nothing to a tour on sale, one step at a time", async () => {
    const { page, world } = await openStaff("setup", { prepare: empty });
    expect(textOf(main(page))).toContain("0 of 4 done");
    await press(control(page, "Save and go on"));
    expect(all(world, "settings")).toHaveLength(0);
    await type(field(page, "Name of the company"), "Kai & Co");
    await type(field(page, "Town"), "Kiel");
    await type(field(page, "Mail for guests"), "no mail");
    await press(control(page, "Save and go on"));
    expect(textOf(main(page))).toContain("A mail address, please.");
    await type(field(page, "Mail for guests"), "hello@example.com");
    // Where they are is asked, never guessed: a sentence of the law hangs on it.
    await press(control(page, "Save and go on"));
    expect(all(world, "settings")).toHaveLength(0);
    await type(field(page, "Country"), "DE");
    await press(control(page, "Save and go on"));
    expect(all(world, "settings")).toMatchObject([{ name: "Kai & Co", city: "Kiel", email: "hello@example.com", country: "DE", no_withdrawal: "1" }]);

    expect(textOf(main(page))).toContain("1 of 4 done");
    await press(control(page, /^A boat trip/));
    // A name to begin with, that follows the choice until somebody types their own.
    expect(field(page, "Name").value).toBe("Boat trip");
    await press(control(page, /^A tasting/));
    expect(field(page, "Name").value).toBe("Tasting");
    await type(field(page, "Name"), "Round the lighthouse");
    await press(control(page, /^A boat trip/));
    await type(field(page, /^Price for an adult/), "38,50");
    await type(field(page, /^Meeting point|^Where/), "Pier 2");
    // So is the tax; none is an answer.
    await press(control(page, "Save and go on"));
    expect(all(world, "programs")).toHaveLength(0);
    await type(field(page, /^Tax in this price/), "0");
    await press(control(page, "Save and go on"));
    expect(all(world, "programs")).toMatchObject([{ tax_rate: 0, name: "Round the lighthouse", minutes: 180, places: 45, minimum: 8, state: "draft" }]);
    expect(Number(all(world, "program_prices")[0]!["price"])).toBe(38.5);
    expect(all(world, "meeting_points")).toMatchObject([{ name: "Pier 2" }]);

    expect(textOf(main(page))).toContain("2 of 4 done");
    const [mon, , , , , sat] = [...page.querySelectorAll<HTMLElement>(".o-weekdays button")];
    await press(mon!);
    await press(sat!);
    await type(page.querySelector(".set-time input"), "11:00");
    expect(textOf(main(page))).toMatch(/We make \d+ weeks ahead: \d+ departures\./);
    await press(control(page, "Save and go on"));
    expect(all(world, "departure_slots").map((s) => [s["weekday"], String(s["starts"]).slice(0, 5)])).toEqual([["mon", "11:00"], ["sat", "11:00"]]);

    expect(textOf(main(page))).toContain("3 of 4 done");
    await press(control(page, "Put it on sale"));
    expect(all(world, "programs")[0]!["state"]).toBe("on_sale");
    expect(textOf(main(page))).toContain("Your first tour is on sale.");
  });
  it("say where somebody stopped, and keep what was saved", async () => {
    const { page } = await openStaff("setup", { prepare: (w) => { for (const t of ["departure_slots", "departures"]) all(w, t).length = 0; for (const p of all(w, "programs")) p["state"] = "draft"; } });
    expect(textOf(main(page))).toContain("You stopped at the days.");
    expect(textOf(main(page))).toContain("2 of 4 done");
  });
  it("do not take the tours of the sample for the company's own", async () => {
    expect([...SAMPLE_SLUGS].sort()).toEqual(all(sampleWorld(), "programs").map((p) => String(p["slug"])).sort());
    // A sample added before 0.1.2 has another address for its evening with cheese.
    expect([...SAMPLE_SLUGS, "cheese-and-bread"].every(isSampleTour)).toBe(true);
    expect(["cheese", "harbour-walk-2", "cheese-and-", "old-town"].some(isSampleTour)).toBe(false);
  });
  it("count a step as done by what is there", async () => {
    const { world } = await openStaff("setup", { prepare: empty });
    expect(doneIn(await readFirst(sampleStaff(world, ina)))).toEqual({ company: false, tour: false, days: false, pay: false });
  });
  it("are nobody's but the owner's", async () => {
    for (const as of ["frauke", "ole", "mats", "jule"]) {
      const { page } = await openStaff("setup", { as });
      expect(textOf(main(page)), as).not.toContain("Who you are");
    }
  });
});

describe("taking the sample away", () => {
  it("looks on when Adminium takes longer than the page waits, and says so when nothing answers", async () => {
    const answers = (told: (boolean | Error)[]) => ({
      ...sampleStaff(sampleWorld(), SAMPLE_PEOPLE[0]!), source: "live" as const,
      call: <T,>(method: string): Promise<T> => {
        const next = method === "POST" ? new Error("No answer") : told.shift()!;
        return next instanceof Error ? Promise.reject(next) : Promise.resolve({ loaded: next } as T);
      },
    });
    const left = [true, true, false];
    await removeSample(answers(left), 1);
    expect(left).toEqual([]);
    await expect(removeSample(answers([true, new Error("offline")]), 1)).rejects.toThrow("No answer");
  });
});
describe("the settings", () => {
  it("save only what was changed, and nothing impossible", async () => {
    const { page, world } = await openStaff("settings", { rest: "times" });
    const was = { ...all(world, "settings")[0]! };
    await type(field(page, "Weeks planned ahead"), "99");
    await press(control(page, "Save"));
    expect(all(world, "settings")[0]!["weeks_ahead"]).toEqual(was["weeks_ahead"]);
    expect(textOf(main(page))).toContain("A whole number from 1 to 52, please.");
    await type(field(page, "Weeks planned ahead"), "20");
    await press(control(page, "Save"));
    const { weeks_ahead, ...now } = all(world, "settings")[0]!;
    expect(Number(weeks_ahead)).toBe(20);
    for (const c of ["name", "hold_minutes", "ack_version", "transfer_iban"]) expect(now[c], c).toEqual(was[c]);
  });
  it("give a new acknowledgement a new version, and other texts none", async () => {
    const { page, world } = await openStaff("settings", { rest: "words" });
    const version = () => Number(all(world, "settings")[0]!["ack_version"]);
    const was = version();
    await type(field(page, "When the weather is bad"), "We always go.");
    await press(control(page, "Save"));
    expect(version()).toBe(was);
    await type(field(page, "What guests agree to"), "it can be wet.");
    await press(control(page, "Save"));
    expect(version()).toBe(was + 1);
    expect(textsOf(all(world, "settings")[0]!["ack_text"])["en-US"]).toBe("it can be wet.");
  });
  it("switch a mail off", async () => {
    const { page, world } = await openStaff("settings", { rest: "messages" });
    await press(field(page, /^Money back/));
    await press(control(page, "Save"));
    expect(yes(all(world, "settings")[0]!["money_back_on"])).toBe(false);
  });
  it("hold the ways from the company's website, with nothing in them that ends the tag", async () => {
    const ways = waysIn("https://a.example.com/apps/tours/customer/", 'Our "best" <b>tours</b>');
    expect(ways.link).toBe("https://a.example.com/apps/tours/customer/");
    for (const code of [ways.button, ways.frame]) expect(code).not.toMatch(/<b>|"best"/);
    expect(waysIn("https://a.example.com/apps/tours/second/customer/", "x").frame).toContain('data-adminium-app="tours~second"');
    const { page } = await openStaff("settings", { rest: "website" });
    expect(has(page, "Copy: A frame")).toBe(true);
  });
  it("keep a text per language, and none where nothing is written", () => {
    expect(textsToSave({ "en-US": " a ", "de-DE": "  " })).toEqual({ "en-US": "a" });
    expect(textsToSave({ "en-US": "" })).toBeNull();
    expect(textsOf('{"en-US":"a"}')).toEqual({ "en-US": "a" });
  });
});

describe("meeting points, boats and closed days", () => {
  it("make a meeting point and take it out of use", async () => {
    const { page, world } = await openStaff("points");
    await press(control(page, "New meeting point"));
    await press(control(page, "Save"));
    expect(textOf(main(page))).toContain("Please fill this in.");
    await type(field(page, "Name of the place"), "Old crane");
    await press(control(page, "Save"));
    expect(all(world, "meeting_points").at(-1)).toMatchObject({ name: "Old crane" });
    await press(control(page, /^Old crane/));
    await press(field(page, /^In use/));
    await press(control(page, "Save"));
    expect(yes(all(world, "meeting_points").at(-1)!["active"])).toBe(false);
  });
  it("show an exact spot to be corrected, and a town's middle as none", () => {
    expect(spotOf({ lat: 54.3277, lng: 10.1489, by: "exact" })).toBe("54.3277, 10.1489");
    expect(spotOf('{"lat":54.3,"lng":10.1,"by":"town"}')).toBe("");
    expect(spotOf(null)).toBe("");
  });
  it("say which planned tours are larger than the boat", async () => {
    const { page } = await openStaff("vehicles", {
      prepare: (w) => {
        all(w, "vehicles").push({ id: "900", name: "Lotte", kind: "boat", places: 45, note: null, active: 1 });
        all(w, "departures").find((d) => String(d["starts_at"]) > "2027-06-20" && d["state"] === "planned")!["vehicle_id"] = "900";
      },
    });
    await press(control(page, /^Lotte/));
    await type(field(page, "Places for guests"), "0");
    await press(control(page, "Save"));
    expect(textOf(main(page))).toContain("A whole number from 1 to 2000, please.");
    await type(field(page, "Places for guests"), "1");
    expect(textOf(main(page))).toContain("1 planned tour offers more places than this.");
  });
  it("close days, say which tours stay, and open them again", async () => {
    const { page, world } = await openStaff("closures");
    await press(control(page, "New closed day"));
    await type(field(page, "From"), "2027-06-13");
    await type(field(page, "To"), "2027-06-12");
    expect(textOf(main(page))).toContain("The end has to be after the start");
    await type(field(page, "To"), "2027-06-14");
    expect(textOf(main(page))).toMatch(/planned in this time\. They stay/);
    await type(field(page, "Reason"), "Regatta");
    await press(control(page, "Save"));
    expect(all(world, "closures")).toMatchObject([{ from_on: "2027-06-13", to_on: "2027-06-14", reason: "Regatta" }]);
    await press(control(page, /June 13|Jun 13|13/, ".set-rows button"));
    await press(control(page, "Open again"));
    await press(control(dialog(), "Open again"));
    expect(all(world, "closures")).toHaveLength(0);
  });
  it("take over the public holidays that are ticked: none twice, and a tour planned on one stays", async () => {
    const { page, world } = await openStaff("closures", { prepare: (w) => {
      w.rows.get("closures")!.push({ id: "900", from_on: "2027-12-24", to_on: "2027-12-25", reason: "Christmas", active: true, holiday_id: null });
      Object.assign(w.rows.get("departures")!.find((d) => d["state"] === "planned")!, { starts_at: "2027-10-03T08:00:00Z", slot_id: null });
    } });
    await press(control(page, "Add public holidays"));
    expect(textOf(dialog())).not.toContain("Pfingstmontag");
    expect(textOf(dialog())).toMatch(/Erster Weihnachtstag\s*Already closed/);
    expect(textOf(dialog())).toMatch(/Tag der Deutschen Einheit\s*1 tour with \d+ guests? is planned in this time\. It stays until you call it off\./);
    expect(has(dialog(), /^Add days/)).toBe(false);
    await press(control(dialog(), "Tick all"));
    await press(control(dialog(), "Add days: 2"));
    expect(all(world, "closures").filter((c) => c["id"] !== "900")).toMatchObject([
      { from_on: "2027-10-03", to_on: "2027-10-03", reason: "Tag der Deutschen Einheit", holiday_id: 2 },
      { from_on: "2027-12-26", to_on: "2027-12-26", reason: "Zweiter Weihnachtstag", holiday_id: 4 },
    ]);
    expect(all(world, "departures").find((d) => String(d["starts_at"]).startsWith("2027-10-03"))!["state"]).toBe("planned");
    await press(control(page, "Add public holidays"));
    expect(has(dialog(), "Tick all")).toBe(false);
  });
  it("know nothing of public holidays without that add-on", async () => {
    expect(has((await openStaff("closures", { addOns: [] })).page, "Add public holidays")).toBe(false);
  });
  it("list a country by its areas, the whole country first", async () => {
    const rows = [["1", "alsace-moselle", "2027-12-25"], ["2", "alsace-moselle", "2027-12-26"], ["3", null, "2027-12-25"], ["4", null, "2027-12-25"]].map(([id, region, day]) => ({ id, region, day, name: "x" }));
    const areas = await holidaysAhead({ rows: async () => rows } as unknown as StaffPort, "fr", "2027-01-01");
    expect([...areas].map(([area, days]) => [area, days.map((d) => d.id)])).toEqual([["", ["3"]], ["alsace-moselle", ["1", "2"]]]);
  });
  it("are nobody's who has no part in them", async () => {
    for (const view of ["points", "vehicles", "closures", "settings"] as const) {
      const { page } = await openStaff(view, { as: "jule" });
      expect(has(page, /^New |^Save$/), view).toBe(false);
    }
  });
});
