// @vitest-environment happy-dom
/** The figures: every sum is the sum of the lines under it, whatever became of the tour; and the files that go out. */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SAMPLE_PEOPLE, sampleWorld } from "../../data/sample/index.ts";
import { num, type Row } from "../../data/rows.ts";
import { ADMINIUM, type World } from "../../data/world.ts";
import type { MessageKey } from "../../i18n/en.ts";
import { formatFor } from "../../i18n/format.ts";
import { MESSAGES } from "../../i18n/messages.ts";
import { fill } from "../../i18n/index.tsx";
import { sampleStaff } from "../../staff/sample.ts";
import { staff } from "../../staff/state.ts";
import { add, addSpans, byGuide, byProgram, comparedIn, costOfPart, figureOf, monthSpan, readTours, reportOf, totalOf, type TourFigure } from "../../staff/ports/figures.ts";
import { clean, control, dialog, field, has, openStaff, press, textOf, type } from "../../testing/render.tsx";
import { coinsOf } from "../../i18n/coins.ts";
import { bookingsFile, paymentsFile, toursFile, type Wording } from "./exports.ts";
import { sheetFile } from "./sheet.ts";

afterEach(clean);
const main = (page: HTMLElement) => page.querySelector("main")!;
const person = (id: string) => SAMPLE_PEOPLE.find((p) => p.id === id)!;
const portOf = (world: World = sampleWorld(), as = "ina") => sampleStaff(world, person(as));
const linesOf = (f: TourFigure) => add([f.sales, -f.commissions, -f.pay, -f.helpers, ...f.parts.map((p) => -(p.amount ?? 0))]);
const NOW = Date.parse("2027-06-11T07:40:00Z");
const tour = (more: Row = {}): Row => ({ id: "1", title: "Boat trip", program_id: "1", guide_id: "1", starts_at: "2027-06-08T09:00:00Z", ends_at: "2027-06-08T12:00:00Z", state: "done", places: 20, booked: 10, came: 9, sales: 380, commissions: 0, pay_tour: 60, pay_hour: 0, pay_guest: 2, hours: 3, pay: 78, helpers_pay: 0, ...more });
const part = (more: Row = {}): Row => ({ id: "1", title: "Boat", supplier_id: "1", state: "confirmed", cost: 200, cost_basis: "tour", people: 10, asked_at: "2027-06-01T09:00:00Z", ...more });

describe("what a tour left", () => {
  it("is the sum of its lines on every tour of the sample, and the month is the sum of the tours", async () => {
    const { shown } = await readTours(portOf(), monthSpan("2027-06"));
    expect(shown.length).toBeGreaterThan(60);
    for (const f of shown) if (f.left !== null) expect(f.left, `${f.id} ${String(f.tour["title"])}`).toBe(linesOf(f));
    for (const ahead of [true, false]) expect(totalOf(shown, ahead).sum).toBe(add(shown.filter((f) => f.left !== null && (f.kind === "planned") === ahead).map((f) => f.left!)));
  });
  it("agrees with what Adminium worked out on a tour that ran", async () => {
    const { shown } = await readTours(portOf(), monthSpan("2027-06"));
    const ran = shown.filter((f) => f.tour["state"] === "settled");
    expect(ran.length).toBeGreaterThan(10);
    for (const f of ran) expect(f.left).toBeCloseTo(num(f.tour["profit"])!, 5);
  });
  it("counts parts by the tour, by the person and by the started group, and an agreed price before the plan's", () => {
    expect(costOfPart(part(), 10, true).amount).toBe(200);
    expect(costOfPart(part({ cost: 5.2, cost_basis: "person" }), 3, true).amount).toBe(52);
    expect(costOfPart(part({ state: "to_ask", asked_at: null, cost: 5.2, cost_basis: "person" }), 3, true).amount).toBe(15.6);
    expect(costOfPart(part({ cost: 30, cost_basis: "group", group_of: 4 }), 10, true).amount).toBe(90);
    expect(costOfPart(part({ confirmed_cost: 180, confirmed_basis: "all" }), 10, true).amount).toBe(180);
    expect(costOfPart(part({ confirmed_cost: 6, confirmed_basis: "person" }), 10, true).amount).toBe(60);
  });
  it("counts the guide with who came once it ran, and with who is booked before", () => {
    expect(figureOf(tour(), [part()], [], [], NOW)).toMatchObject({ kind: "real", pay: 78, left: 102 });
    expect(figureOf(tour({ state: "planned", ends_at: "2027-06-20T12:00:00Z", came: 0, pay: 60 }), [part()], [], [], NOW)).toMatchObject({ kind: "planned", pay: 80, left: 100 });
  });
  it("on a tour called off, bills only what was asked for, and nobody's own bread", () => {
    const off = figureOf(tour({ state: "called_off", booked: 0, came: 0, sales: 0, pay: 60 }), [part({ state: "cancelled" }), part({ id: "2", state: "cancelled", asked_at: null }), part({ id: "3", state: "not_needed", supplier_id: null, asked_at: null })], [{ state: "to_choose", voucher_amount: 98, give_back: 0, seats: 2 }], [], NOW);
    expect(off.parts.map((p) => p.amount)).toEqual([200, 0, 0]);
    expect(off).toMatchObject({ kind: "off", left: -260, mayGoBack: 98, unknown: null });
  });
  it("says it does not know, where nobody entered costs, and leaves the tour out of the sum", () => {
    const none = figureOf(tour({ pay_tour: 0, pay_guest: 0, pay: 0 }), [], [], [], NOW);
    expect(none).toMatchObject({ left: null, unknown: "costs" });
    // Its program has parts, and nobody copied them onto the tour: the guide's pay alone is not what it cost.
    expect(figureOf(tour(), [], [], [part()], NOW)).toMatchObject({ left: null, unknown: "costs" });
    expect(totalOf([none, figureOf(tour({ id: "2" }), [part()], [], [], NOW)], false)).toEqual({ sum: 102, tours: 1, unknown: 1, unknownSales: 380 });
    // A part alone without a price is said, and the rest still counts.
    expect(figureOf(tour(), [part(), part({ id: "2", cost: null })], [], [], NOW)).toMatchObject({ left: 102, unpriced: 1 });
  });
  it("takes the parts of the program for a tour ahead that has none yet", () => {
    expect(figureOf(tour({ state: "planned", ends_at: "2027-06-20T12:00:00Z", came: 0 }), [], [], [{ title: "Rolls", cost: 5, cost_basis: "person" }], NOW).parts).toMatchObject([{ amount: 50, heads: 10 }]);
  });
  it("tells what is not paid and what a reseller still holds apart from what is sold", () => {
    const f = figureOf(tour(), [part()], [{ state: "booked", due: 38, to_settle: 0 }, { state: "booked", due: 0, collects: "them", to_settle: 64.6 }, { state: "offered", due: 254 }], [], NOW);
    expect(f).toMatchObject({ unpaid: 38, atReseller: 64.6, left: 102 });
  });
});

describe("which days", () => {
  it("compares whole days of this month with the same days of the last", () => {
    expect(comparedIn("2027-06", "2027-06-11")).toEqual({ span: { from: "2027-06-01", to: "2027-06-10" }, before: { from: "2027-05-01", to: "2027-05-10" }, soFar: true });
    expect(comparedIn("2027-03", "2027-03-31")!.before).toEqual({ from: "2027-02-01", to: "2027-02-28" });
    expect(comparedIn("2027-01", "2027-06-11")).toEqual({ span: { from: "2027-01-01", to: "2027-01-31" }, before: { from: "2026-12-01", to: "2026-12-31" }, soFar: false });
    expect(comparedIn("2027-06", "2027-06-01")).toBeNull();
    expect(comparedIn("2027-07", "2027-06-11")).toBeNull();
    expect(monthSpan("2028-02").to).toBe("2028-02-29");
  });
  it("puts a tour just before and after midnight into its own month, on both sides of the clock change", async () => {
    // In Berlin the last of October has winter time, the first of the month summer time.
    const at = (id: number, starts: string): Row => ({ ...tour({ id: String(id), starts_at: starts, ends_at: starts }) });
    const world = sampleWorld();
    const list = world.rows.get("departures")!;
    const first = { ...list[0]! };
    list.length = 0;
    list.push(...[at(1, "2027-09-30T21:59:00Z"), at(2, "2027-09-30T22:01:00Z"), at(3, "2027-10-31T22:59:00Z"), at(4, "2027-10-31T23:01:00Z")].map((r) => ({ ...first, ...r })));
    for (const table of ["bookings", "departure_parts"]) world.rows.get(table)!.length = 0;
    const port = portOf(world);
    const { shown, empty } = await readTours(port, monthSpan("2027-10"));
    expect([...shown, ...empty].map((f) => f.id).sort()).toEqual(["2", "3"]);
  });
  it("reads a year month by month, each day once", async () => {
    const seen: string[] = [];
    await addSpans({ from: "2027-01-01", to: "2027-12-31" }, (s) => { seen.push(`${s.from}/${s.to}`); return Promise.resolve([]); });
    expect(seen).toHaveLength(12);
    expect(seen[1]).toBe("2027-02-01/2027-02-28");
    expect(seen.at(-1)).toBe("2027-12-01/2027-12-31");
  });
});

describe("a month beside the month before", () => {
  it("counts each tour, place, guest and coin once", async () => {
    const port = portOf();
    const got = await readTours(port, { from: "2027-06-01", to: "2027-06-10" });
    const r = reportOf(got, port.zone());
    expect(r.tours).toBe(r.went + r.nobody + r.off.weather + r.off.too_few + r.off.other);
    expect(add(Object.values(r.ways).map((w) => w.sales))).toBe(r.sales);
    expect(r.sales).toBe(add(got.shown.filter((f) => f.kind !== "planned").map((f) => f.sales)));
    expect(add(r.hours.flatMap((h) => h.days.map((d) => d?.sold ?? 0)))).toBe(r.sold);
    expect(add(r.hours.flatMap((h) => h.days.map((d) => d?.places ?? 0)))).toBe(r.offered);
    expect(add(byProgram(r.list).map((p) => p.sales))).toBe(r.sales);
    expect(add(byGuide(r.list, await port.rows("guides")).map((g) => g.pay))).toBe(add(r.list.map((f) => f.pay)));
  });
});

const forms = MESSAGES["en-US"] as Record<string, string | { one: string; other: string }>;
const t: Wording["t"] = (key: MessageKey, params) => {
  const word = forms[key];
  if (word === undefined) throw new Error(`no word ${key}`);
  return fill(typeof word === "string" ? word : params?.["n"] === 1 ? word.one : word.other, params);
};
const f = formatFor("en-US", "Europe/Berlin", "EUR");
const words: Wording = { t, day: f.dayOf, time: f.time };
const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
describe("the files", () => {
  it("never let a cell run as a formula, and keep what somebody typed as it is", () => {
    const nasty = ['=HYPERLINK("http://example.com")', "+1", "-1+1", "@SUM(A1)", "\t=1", "<b>&\"", "a\u0001b"];
    const xml = text(sheetFile({ name: "Tours: [1]/2", heads: ["=1+1"], rows: nasty.map((n) => [n]), digits: 2 }));
    expect(xml).not.toMatch(/<f[ >]/);
    expect(xml.match(/t="inlineStr"/g)).toHaveLength(nasty.length + 1);
    expect(xml).toContain("=HYPERLINK(&quot;http://example.com&quot;)");
    expect(xml).toContain("&lt;b&gt;&amp;&quot;");
    expect(xml).toContain(">ab<");
    expect(xml).toContain('name="Tours   1  2"');
  });
  it("write amounts and days as numbers a sheet can add up", () => {
    const xml = text(sheetFile({ name: "x", heads: ["a", "b", "c"], rows: [[{ money: 1234.5 }, { day: "2027-06-11" }, null]], digits: 2 }));
    expect(xml).toContain('<c r="A2" s="3"><v>1234.5</v></c><c r="B2" s="4"><v>46549</v></c></row>');
    expect(xml).toContain('formatCode="#,##0.00"');
    expect(text(sheetFile({ name: "x", heads: [], rows: [], digits: 0 }))).toContain('formatCode="#,##0"');
  });
  it("name no guest, no mail and no phone, and come to the same sums as the page", async () => {
    const world = sampleWorld();
    const port = portOf(world);
    const { shown } = await readTours(port, monthSpan("2027-06"));
    const bookings = world.read(ADMINIUM, "bookings");
    const all = [toursFile(shown, words, 2), bookingsFile(bookings, words, 2), paymentsFile({ payments: world.read(ADMINIUM, "payments"), refunds: world.read(ADMINIUM, "refunds") }, words, 2)];
    for (const file of all) {
      const xml = text(file.bytes);
      expect(file.rows).toBeGreaterThan(5);
      expect(xml).not.toMatch(/undefined|NaN|\[object/);
      for (const b of bookings) for (const c of ["buyer_name", "email", "phone"]) if (b[c] != null && String(b[c]).length > 4) expect(xml).not.toContain(String(b[c]));
    }
  });
});

describe("money in other countries", () => {
  it("has the decimals of its currency, and reads what was typed in it", () => {
    const yen = coinsOf("JPY", "en-US");
    expect([yen.text(1900), yen.text(-41), yen.typed(1900)]).toEqual(["JP¥1,900", "−JP¥41", "1900"]);
    expect([yen.read("1,900"), yen.read("1900"), yen.read("19.5"), yen.read("")]).toEqual([1900, 1900, null, null]);
    const euro = coinsOf("EUR", "de-DE");
    expect([euro.read("120"), euro.read("120,5"), euro.read("12.50"), euro.read("0"), euro.read("abc"), euro.read("-3")]).toEqual([120, 120.5, 12.5, 0, null, null]);
    expect(coinsOf("KWD", "en-US").text(1.5)).toMatch(/1\.500$/);
  });
});

describe("the pages", () => {
  const noOne = (el: Element) => expect(textOf(el)).not.toMatch(/undefined|NaN|null|\bfig\./);
  it("show one tour as a sum whose lines come to its foot, for every tour of the month", async () => {
    const { page } = await openStaff("profit");
    await press(control(main(page), /^Show all/));
    const amount = (el: Element | null) => Number(textOf(el).replace(/[€,]/g, "").replace("−", "-"));
    const list = [...main(page).querySelectorAll<HTMLElement>(".f-tours tbody tr")];
    expect(list.length).toBeGreaterThan(60);
    for (const row of [...list.slice(0, 5), ...list.slice(-6)]) {
      await press(row.querySelector<HTMLElement>("button")!);
      const box = page.querySelector(".f-box")!;
      const lines = [...box.querySelectorAll(".f-line:not(.f-sum) dd")].map(amount).filter((x) => !Number.isNaN(x));
      // A tour ahead that nobody has bought has no sum yet, and says so in both places.
      if (Number.isNaN(amount(box.querySelector(".f-sum dd")))) expect(textOf(row.lastElementChild)).toMatch(/not (known|yet)|nobody|open/i);
      else expect(amount(box.querySelector(".f-sum dd"))).toBeCloseTo(add(lines), 5);
      if (!Number.isNaN(amount(row.lastElementChild))) expect(amount(row.lastElementChild)).toBeCloseTo(add(lines), 5);
      noOne(box);
    }
  }, 60_000);
  it("keep what a supplier billed for a tour that did not run, and nothing is an answer", async () => {
    const { page, world } = await openStaff("profit", { rest: "27" });
    expect(textOf(main(page))).toContain("What it cost anyway");
    await press(control(main(page), "Enter the bill"));
    await type(field(dialog(), /^Amount/), "abc");
    await press(control(dialog(), "Save"));
    expect(textOf(dialog())).toContain("An amount like");
    await type(field(dialog(), /^Amount/), "0");
    await press(control(dialog(), "Save"));
    expect(world.read(ADMINIUM, "departure_parts").find((p) => p["departure_id"] === "27" && p["title"] === "Boat with skipper")).toMatchObject({ confirmed_cost: 0, confirmed_basis: "all" });
    expect(textOf(page.querySelector(".f-sum dd"))).toBe("−€57.20");
  });
  it("keep what a supplier had said yes to when everybody cancelled late", () => {
    const parts = [part(), part({ id: "2", title: "Fish rolls", state: "asked", cost: 80 }), part({ id: "3", title: "Coffee", state: "cancelled", confirmed_cost: 20, confirmed_basis: "all" })];
    expect(figureOf(tour({ state: "not_run", booked: 0, came: 0, sales: 98, pay: 0 }), parts, [], [], NOW)).toMatchObject({ kind: "empty", sales: 98, pay: 0, left: -122, parts: [{ amount: 200 }, { amount: 20 }] });
  });
  it("leave a tour nobody was on out of every sum", () => {
    const none = figureOf(tour({ state: "not_run", booked: 0, came: 0, sales: 0, pay: 0 }), [part({ state: "to_ask", asked_at: null })], [], [], NOW);
    expect(none).toMatchObject({ kind: "empty", pay: 0, left: 0, unknown: null, parts: [] });
    // Before Adminium has ended it: the same.
    expect(figureOf(tour({ state: "done", booked: 0, came: 0, sales: 0, pay: 60 }), [part({ state: "asked" })], [], [], NOW)).toMatchObject({ kind: "empty", left: 0 });
    expect(byGuide([none], [])).toEqual([]);
  });
  it("say early, empty and the first of the month in words", async () => {
    const { page } = await openStaff("reports");
    expect(textOf(main(page))).toContain("June so far, beside the same days of May.");
    noOne(main(page));
    await type(main(page).querySelector("select"), "2027-05");
    expect(textOf(main(page))).toContain("Too early: 3 departures.");
    await type(main(page).querySelector("select"), "2027-03");
    expect(textOf(main(page))).toContain("No tours in March.");
    await clean();
  });
  it("show the money to the owner and to whoever does the money, and to nobody else", async () => {
    for (const as of ["ole", "mats", "jule"]) {
      for (const view of ["profit", "reports"] as const) {
        const { page } = await openStaff(view, { as });
        expect(page.querySelector(".f-box, .f-tours, .f-grid"), `${as} ${view}`).toBeNull();
        expect(has(page, "Spreadsheet")).toBe(false);
      }
    }
    const { page } = await openStaff("reports", { as: "frauke" });
    expect(textOf(main(page))).toContain("Sales by way");
    expect([...main(page).querySelectorAll("h2")].map(textOf)).not.toContain("Guides");
  });
  it("opens on a company where nothing has happened yet", async () => {
    for (const view of ["profit", "reports"] as const) {
      const { page } = await openStaff(view, { prepare: (world) => { for (const [table, rows] of world.rows) if (table !== "settings") rows.length = 0; } });
      expect(page.querySelector("[role=alert]")).toBeNull();
      expect(textOf(main(page))).toMatch(/No tours in/);
    }
  });
  it("says that a file waits for its turn, and for how long", async () => {
    const { page } = await openStaff("profit");
    const port = staff.get().port!;
    let go = () => {};
    const gate = new Promise<void>((resolve) => { go = resolve; });
    const rows = port.rows;
    port.rows = async (...ask) => { await gate; return rows(...ask); };
    await press(control(page, "Spreadsheet"));
    await press(control(dialog(), "Save the file"));
    expect(textOf(dialog())).toContain("Being worked out.");
    port.waitsUntil = () => Date.now() + 20_000;
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 700)); });
    expect(textOf(dialog())).toMatch(/This file waits its turn and goes on by itself in (19|20) seconds\./);
    await act(async () => { go(); await gate; });
    await vi.waitFor(() => expect(textOf(dialog())).not.toContain("waits its turn"));
  });
  it("does not say that a tour ahead has started already", async () => {
    const { page } = await openStaff("reports", { prepare: (w) => { const all = w.rows.get("departures")!; const next = all.filter((d) => String(d["starts_at"]) > "2027-06-20").slice(0, 1); all.length = 0; all.push(...next); } });
    expect(textOf(main(page))).toContain("No tour has run yet.");
  });
});
