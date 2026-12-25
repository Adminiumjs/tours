/** The made-up company: sums that add up, places that are kept to, a file that is up to date, and nothing real in it. */
import { parseManifest, sampleBundleIssues, sampleBundleSchema } from "@adminiumjs/manifest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { addDays, dayIn, instantIn } from "../../i18n/format.ts";
import { LANGUAGES } from "../../i18n/languages.ts";
import { TABLES } from "../../manifest/tables.ts";
import { num, type Row } from "../rows.ts";
import { World } from "../world.ts";
import { tour } from "./company.ts";
import { buildSample, memoryRows, SAMPLE_FILE, SAMPLE_MOMENT, SAMPLE_ZONE, sampleRows, sampleWorld } from "./index.ts";
import { LINES, PAGES, PARTS, PLACES, PRICES, Said, TOURS } from "./words.ts";

const root = join(import.meta.dirname, "..", "..", "..");
const world = sampleWorld();
const rows = (ref: string): Row[] => world.rows.get(ref)!;
const labels = sampleRows().tables;
const at = (ref: string, label: string): Row => rows(ref)[labels.get(ref)!.findIndex((r) => r.label === label)]!;

describe("the made-up company", () => {
  it("holds no row Adminium would refuse", () => expect(world.refused()).toEqual([]));
  it("holds numbers where a number goes, within its bounds", () => {
    const wrong: string[] = [];
    for (const t of TABLES) for (const c of t.columns) {
      if (!["int", "decimal", "money"].includes(String(c.type))) continue;
      const { min = -Infinity, max = Infinity } = (c.rules?.["validation"] ?? {}) as { min?: number; max?: number };
      for (const row of rows(t.ref) ?? []) if (row[c.ref] !== null && row[c.ref] !== undefined && !(Number(row[c.ref]) >= min && Number(row[c.ref]) <= max)) wrong.push(`${t.ref}.${c.ref}: ${String(row[c.ref])}`);
    }
    expect(wrong).toEqual([]);
  });
  it("has five weeks of tours, no more guests than places, and no guide on two at once", () => {
    const tours = rows("departures");
    expect(tours.length).toBeGreaterThan(80);
    for (const t of tours) expect(num(t["booked"])!, String(t["id"])).toBeLessThanOrEqual(num(t["places"])!);
    for (const a of tours) for (const b of tours) if (a !== b && a["guide_id"] !== null && a["guide_id"] === b["guide_id"]) expect(String(a["ends_at"]) <= String(b["starts_at"]) || String(b["ends_at"]) <= String(a["starts_at"]), `${String(a["id"])} and ${String(b["id"])}`).toBe(true);
  });
  it("has paid what each booking cost, and every line says its program's price", () => {
    for (const b of rows("bookings").filter((x) => x["state"] === "booked")) expect(num(b["due"]), String(b["id"])).toBe(0);
    for (const l of rows("booking_lines")) expect(num(l["price"])).toBe(num(rows("program_prices").find((p) => p["id"] === l["price_id"])!["price"]));
  });
  it("has six of eight on Sunday's fjord trip, a supplier who is silent, and a party of four of whom three are here", () => {
    expect([at("departures", tour("fjord", "2027-06-13", "11:00").to)].map((t) => [t["state"], num(t["booked"]), num(t["minimum"]), num(t["open_parts"])])).toEqual([["to_decide", 6, 8, 1]]);
    expect([num(at("bookings", "booking:marino")["came"]), num(at("bookings", "booking:marino")["seats"])]).toEqual([3, 4]);
  });
  it("stays as it is while nobody touches it: the clock alone changes no story", () => {
    const calm = sampleWorld(SAMPLE_MOMENT + 60_000);
    calm.tick();
    const states = (w: typeof calm) => w.rows.get("bookings")!.map((b) => b["state"]).join();
    expect(states(calm)).toBe(states(world));
    expect(calm.rows.get("departures")!.length).toBe(rows("departures").length);
  });
});
describe("the made-up company on another day", () => {
  const span = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
  it.each(["2027-01-01", "2027-02-05", "2027-03-12", "2027-12-31", "2028-02-25"])("keeps its statement in the month before, and nothing of it is still to come: %s", (friday) => {
    const now = Date.parse(instantIn(friday, "09:40", SAMPLE_ZONE));
    const there = new World(memoryRows("en-US", (day) => addDays(day, span("2027-06-11", friday))), { now, zone: SAMPLE_ZONE });
    const [statement] = there.rows.get("reseller_statements")!;
    const month = `${addDays(`${friday.slice(0, 7)}-01`, -1).slice(0, 7)}-01`;
    expect(statement!["month"]).toBe(month);
    expect(Date.parse(String(statement!["sent_at"]))).toBeLessThanOrEqual(now);
    const lines = there.rows.get("statement_lines")!;
    expect(num(statement!["total_sent"])).toBe(lines.reduce((n, l) => n + num(l["amount"])!, 0));
    for (const l of lines) {
      const sold = there.rows.get("bookings")!.find((b) => b["id"] === l["booking_id"])!;
      expect(dayIn(String(sold["starts_at"]), SAMPLE_ZONE).slice(0, 7)).toBe(month.slice(0, 7));
      expect(Date.parse(String(sold["created_at"]))).toBeLessThan(Date.parse(String(sold["starts_at"])));
      if (sold["cancelled_at"] !== null) expect(Date.parse(String(sold["cancelled_at"]))).toBeLessThanOrEqual(now);
    }
  });
  it("says everything it wrote itself in each of the eight languages, and nothing empty", () => {
    const names = LANGUAGES.map((tag) => memoryRows(tag).get("programs")!.map((p) => String(p["name"])).join());
    expect(new Set(names).size).toBe(LANGUAGES.length);
    for (const words of [TOURS, PRICES, PARTS, PLACES, PAGES, LINES].flatMap((part) => Object.values(part).flatMap((x: Said | Record<string, Said>) => (x instanceof Said ? [x] : Object.values(x))))) {
      expect(Object.values(words.texts).every((x) => x.trim() !== ""), words.texts["en-US"]).toBe(true);
      expect(new Set(Object.values(words.texts).map((x) => x.split("\n").length)).size, words.texts["en-US"]).toBe(1);
    }
  });
});
describe("the file an operator adds", () => {
  const text = `${JSON.stringify(buildSample())}\n`;
  it("is up to date (npm run sample)", () => expect(readFileSync(join(root, SAMPLE_FILE), "utf8") === text).toBe(true));
  it("passes the checks Adminium runs before it adds it", () => expect(sampleBundleIssues(sampleBundleSchema.parse(JSON.parse(text)), parseManifest(JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"))))).toEqual([]));
  it("is small, and has no address outside example.com", () => {
    expect([...memoryRows().values()].reduce((n, list) => n + list.length, 0)).toBeLessThanOrEqual(1_600);
    for (const [mail] of text.matchAll(/[\w.+-]+@[\w-]+\.[\w.]+/g)) expect(mail.endsWith("example.com"), mail).toBe(true);
  });
});
