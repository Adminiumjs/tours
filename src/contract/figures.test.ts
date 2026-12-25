/**
 * Profit, reports, files and the set-up on a real Adminium, through the calls the pages make: as the owner, as whoever keeps the
 * money, and as the office and the desk, who may see less. Every sum is held against the rows behind it.
 */
import { parseStaffConfig } from "@adminiumjs/app-kit/staff";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { refOf } from "../data/public/doors.ts";
import { num } from "../data/rows.ts";
import { addDays, dayIn, instantIn, timeIn } from "../i18n/format.ts";
import { digitsOf } from "../i18n/format.ts";
import { exportOf, type Wording } from "../screens/figures/exports.ts";
import { closuresAhead, doneIn, makeFirstDays, makeFirstTour, PRESETS, readFirst, switchPaying } from "../screens/setup/first.ts";
import { liveStaff } from "../staff/live.ts";
import type { StaffPort } from "../staff/port.ts";
import { add, addCost, byProgram, comparedIn, manyRows, monthSpan, readMore, readReports, readTourFigure, readTours, reportOf, saveBill, saveHelpersPay, saveSettings, totalOf, type TourFigure } from "../staff/ports/figures.ts";
import { putOnSale, toursBetween } from "../staff/ports/office.ts";
import { companyOn, DAY, HOUR, ok, why, type Company, type Row, type StaffKey } from "../testing/company.ts";
import { ENGINES } from "../testing/contract-harness.ts";

const YEAR = Number(process.env["CONTRACT_YEAR"] ?? 20_000);
const ZONE = "Europe/Berlin";
const OWN = refOf("own_booking");
const portOf = async (co: Company, who: StaffKey): Promise<StaffPort> => {
  const { caller } = co.staff[who];
  const load = async () => parseStaffConfig(ok(await caller.get("/apps/tours/staff/surface-config.json")));
  return liveStaff((await load())!, async () => (await load())?.csrfToken ?? null, caller.fetcher());
};
const refusal = (work: Promise<unknown>) => work.then(() => "taken", (error: { status?: number; code?: string }) => `${String(error.status)} ${String(error.code)}`);
const linesOf = (f: TourFigure) => add([f.sales, -f.commissions, -f.pay, -f.helpers, ...f.parts.map((p) => -(p.amount ?? 0))]);
/** The words by their keys: what a file says is another test's. */
const words: Wording = { t: ((key: string) => key) as Wording["t"], day: (at) => dayIn(at, ZONE), time: (at) => timeIn(at, ZONE) };
const numbers = (row: Row, ...columns: string[]) => columns.map((c) => Number(row[c]));

for (const [engine, there] of ENGINES) {
  describe.skipIf(why !== null || !there)(`${engine}: the figures`, () => {
    const co = companyOn(engine, "figures");
    const ports = {} as Record<"owner" | "money" | "office" | "desk", StaffPort>;
    const renew = async () => {
      // The code of a second factor is good for one sign-in.
      await co.later(co.now() + 31_000);
      for (const who of ["owner", "money", "office", "desk"] as const) {
        await co.again(who);
        ports[who] = await portOf(co, who);
      }
    };
    const tours: Record<string, Row> = {};
    const bookings: Record<string, Row> = {};
    const of = (id: unknown) => co.row("bookings", id);
    const figure = async (name: string, who: "owner" | "money" = "owner") => (await readTourFigure(ports[who], String(tours[name]!["id"])))!;
    const cancel = async (b: Row, state: string) => ok(await (await co.visitor("link", String((await of(b["id"]))["link_token"]))).change(OWN, b["id"], { state, cancelled_by: "guest" }));
    beforeAll(async () => {
      for (const who of ["owner", "money", "office", "desk"] as const) ports[who] = await portOf(co, who);
    });

    it("a tour that ran: tickets, money kept, a share, the parts, the guide and who helped", async () => {
      const hotel = await co.make("resellers", { name: "Hotel am Kai", kind: "hotel", code: `KAI${engine.toUpperCase()}`, collects: "them", percent: "15.00", email: "kai@day-guests.dev" });
      const tour = (tours["ran"] = await co.departure(14, { guide_id: co.at.jule["id"] }));
      const family = (bookings["family"] = await co.booked(tour, { adults: 2, children: 1 }));
      const late = (bookings["late"] = await co.booked(tour, { adults: 1 }));
      const sold = await co.booking(tour, { adults: 2, more: { way: "reseller", reseller_code: hotel["code"], reseller_ref: "H-77" } });
      await co.set("bookings", sold["id"], { state: "resold" }, co.staff.desk.caller);
      // Another adult comes along and has not paid yet.
      ok(await co.save(co.staff.desk.caller, "booking_lines", { booking_id: family["id"], price_id: co.at.adult["id"], qty: 1 }), 201);
      await co.set("bookings", family["id"], { seats: 4 }, co.staff.desk.caller);
      await cancel(late, "cancelled_part");
      const kept = numbers(await of(late["id"]), "earned", "give_back");
      expect(kept[0]! + kept[1]!).toBe(38);
      expect(kept[0]).toBeGreaterThan(0);
      const boat = await co.make("departure_parts", { departure_id: tour["id"], title: "Skipper", kind: "transport", cost_basis: "tour", cost: "80.00", state: "not_needed" }, undefined, co.staff.office.caller);
      const rolls = await co.make("departure_parts", { departure_id: tour["id"], title: "Fish rolls", kind: "food", cost_basis: "person", cost: "4.50", state: "to_ask" }, undefined, co.staff.office.caller);
      await co.set("departure_parts", rolls["id"], { state: "asked", people: 8 }, co.staff.office.caller);
      const [paid] = (await co.rows("payments")).filter((p) => String(p["booking_id"]) === String(family["id"]));
      expect((await co.save(co.staff.office.caller, "refunds", { payment_id: paid!["id"], amount: "5.00", method: "bank", reason: "Cold rolls" })).status).toBe(201);
      const seen = await figure("ran");
      expect(seen).toMatchObject({ kind: "planned", commissions: 11.4 });
      expect(seen.sales).toBe(add([133, 76, kept[0]!]));
      expect(seen.parts.map((p) => p.amount)).toEqual(expect.arrayContaining([80, 36]));
      expect(boat["state"]).toBe("not_needed");
      expect(seen.unpaid).toBe(Number((await of(family["id"]))["due"]));
      expect(seen.atReseller).toBe(64.6);
      expect(seen.left).toBe(linesOf(seen));
      const more = await readMore(ports.owner, seen);
      expect(more.kept.map((b) => String(b["id"]))).toEqual([String(late["id"])]);
      expect(more).toMatchObject({ guide: "Jule Harms", resellers: [{ name: "Hotel am Kai", percent: 15, of: 76, amount: 11.4 }] });
    });
    it("a tour called off: who took another day, who the money, who has not said; and the bill that still comes", async () => {
      const off = (tours["off"] = await co.departure(60, { guide_id: co.at.tarek["id"] }));
      const next = (tours["next"] = await co.departure(84));
      const [moves, back, silent] = [await co.booked(off, { adults: 3 }), await co.booked(off, { adults: 2 }), await co.booked(off, { adults: 1 })];
      const asked = await co.make("departure_parts", { departure_id: off["id"], title: "Boat", kind: "transport", supplier_id: (await co.make("suppliers", { name: "Holm", kind: "transport", email: `holm.${engine}@day-guests.dev`, language: "en-US" }))["id"], cost_basis: "tour", cost: "120.00", state: "to_ask" }, undefined, co.staff.office.caller);
      await co.set("departure_parts", asked["id"], { state: "asked", people: 6 }, co.staff.office.caller);
      await co.make("departure_parts", { departure_id: off["id"], title: "Rolls", kind: "food", cost_basis: "person", cost: "4.50", state: "to_ask" }, undefined, co.staff.office.caller);
      ok(await co.change(co.staff.office.caller, "departures", off["id"], { state: "called_off", off_cause: "weather", off_text: "A storm.", called_off_at: co.iso(co.now()) }));
      const reaches = (b: Row, state: string) => co.until(async () => ((await of(b["id"]))["state"] === state ? true : undefined), `a booking to be "${state}"`, 130_000, 1_000);
      for (const b of [moves, back, silent]) await reaches(b, "to_choose");
      const page = await co.visitor("link", String((await of(moves["id"]))["link_token"]));
      for (const step of [{ state: "moving" }, { departure_id: next["id"] }, { state: "booked" }]) ok(await page.change(OWN, moves["id"], step));
      ok(await (await co.visitor("link", String((await of(back["id"]))["link_token"]))).change(OWN, back["id"], { state: "money_back" }));
      await co.until(async () => ((await co.rows("departure_parts")).filter((p) => String(p["departure_id"]) === String(off["id"])).every((p) => p["state"] === "cancelled") ? true : undefined), "the parts to be cancelled", 130_000, 1_000);
      const seen = await figure("off");
      // The guide's pay for a tour that did not run is the app's own rule, and stands on the tour.
      const pay = Number((await co.row("departures", off["id"]))["pay"]);
      expect(seen).toMatchObject({ kind: "off", sales: 0, guests: 0, pay, mayGoBack: 76 + 38, unknown: null });
      expect(seen.parts.map((p) => p.amount).sort((a, b) => a! - b!)).toEqual([0, 120]);
      expect(seen.left).toBe(add([-120, -pay]));
      expect(await figure("next")).toMatchObject({ kind: "planned", sales: 114, guests: 3 });
      // Holm bills only half of it.
      await saveBill(ports.money, String(asked["id"]), 60);
      // Whoever keeps the books writes what it cost, and nothing of what was agreed.
      for (const patch of [{ people: 9 }, { state: "confirmed" }, { title: "Ship" }, { cost_basis: "person" }]) expect((await co.change(co.staff.money.caller, "departure_parts", asked["id"], patch)).status, JSON.stringify(patch)).toBe(403);
      expect((await figure("off", "money")).left).toBe(add([-60, -pay]));
      const { shown, moved } = await readTours(ports.owner, monthSpan("2027-06"));
      expect(moved.map((m) => [String(m["moving_from_id"]), Number(m["seats"])])).toEqual([[String(off["id"]), 3]]);
      expect(reportOf({ shown, empty: [], moved }, ZONE).chose).toEqual({ day: 3, voucher: 0, money: 2, none: 1, reseller: 0 });
    });
    it("comes to what Adminium itself works out once the tour is over", async () => {
      ok(await co.save(co.staff.desk.caller, "arrivals", { booking_id: bookings["family"]!["id"], people: 4 }), 201);
      await co.later(Date.parse(String(tours["ran"]!["ends_at"])) + 0.1 * HOUR);
      await renew();
      const row = await co.until(async () => { const r = await co.row("departures", tours["ran"]!["id"]); return r["state"] === "done" ? r : undefined; }, "the tour to be over", 130_000, 1_000);
      const seen = await figure("ran");
      expect(seen).toMatchObject({ kind: "real", unknown: null });
      expect(seen.left).toBe(linesOf(seen));
      expect(seen.left).toBeCloseTo(Number(row["profit"]), 5);
      await saveHelpersPay(ports.money, seen.id, 25);
      expect((await figure("ran")).left).toBe(add([seen.left!, -25]));
    });
    it("costs nobody entered are said, not taken for nought; one sum puts it right", async () => {
      const plain = (tours["plain"] = await co.departure(2));
      await co.booked(plain, { adults: 1 });
      await co.later(co.now() + 5 * HOUR);
      await renew();
      expect(await figure("plain")).toMatchObject({ sales: 38, left: null, unknown: "costs" });
      const { shown } = await readTours(ports.owner, monthSpan("2027-06"));
      const total = totalOf(shown, false);
      expect(total).toMatchObject({ unknown: 1, unknownSales: 38 });
      expect(total.sum).toBe(add(shown.filter((f) => f.kind !== "planned" && f.left !== null).map((f) => f.left!)));
      await addCost(ports.money, String(plain["id"]), "Costs of this tour", 12.5);
      expect(await figure("plain")).toMatchObject({ left: 25.5, unknown: null });
    });
    it("a month begins and ends at the company's own midnight, in the month the clocks change too", async () => {
      const at = async (day: string, time: string) => co.departure((Date.parse(instantIn(day, time, ZONE)) - co.now()) / HOUR);
      const four = { sep: await at("2027-09-30", "23:30"), first: await at("2027-10-01", "00:30"), last: await at("2027-10-31", "23:30"), nov: await at("2027-11-01", "00:30") };
      // Between two and three at night the clock stands at the same time twice: both are tours of that Sunday.
      const twice = [await co.departure((Date.parse("2027-10-31T00:30:00Z") - co.now()) / HOUR), await co.departure((Date.parse("2027-10-31T01:30:00Z") - co.now()) / HOUR)];
      for (const t of [...Object.values(four), ...twice]) await co.booked(t, { adults: 1 });
      const ids = async (month: string) => (await readTours(ports.owner, monthSpan(month))).shown.map((f) => f.id).sort();
      const mine = (...rows: Row[]) => rows.map((r) => String(r["id"])).sort();
      expect([await ids("2027-09"), await ids("2027-10"), await ids("2027-11")]).toEqual([mine(four.sep), mine(four.first, four.last, ...twice), mine(four.nov)]);
      expect(twice.map((t) => timeIn(String(t["starts_at"]), ZONE))).toEqual(["02:30", "02:30"]);
    });
    it("the report is the sum of the same tours, and its ways of booking come to the sales", async () => {
      const read = await readReports(ports.owner, { ...comparedIn("2027-06", "2027-07-02")!, soFar: false });
      const { now } = read;
      expect(now.sales).toBe(add(now.list.map((f) => f.sales)));
      expect(add(Object.values(now.ways).map((w) => w.sales))).toBe(now.sales);
      expect(add(Object.values(now.ways).map((w) => w.cost))).toBe(add(now.list.map((f) => f.commissions)));
      expect(add(byProgram(now.list).map((p) => p.sales))).toBe(now.sales);
      expect(now.off).toEqual({ weather: 1, too_few: 0, other: 0 });
    });
    it("whoever may not see money sees none, and takes none away in a file", async () => {
      for (const who of ["office", "desk"] as const) {
        const port = ports[who];
        const [tour] = await port.rows("departures", { where: [{ column: "id", op: "eq", value: tours["ran"]!["id"] }] });
        // The office plans with sales and with what the parts cost; pay and what is left are not its to know.
        for (const c of ["pay", "helpers_pay", "profit", ...(who === "desk" ? ["sales", "commissions", "parts_cost"] : [])]) {
          expect(tour, `${who}: ${c}`).not.toHaveProperty(c);
          expect(await refusal(manyRows(port, "departures", ["title", c], [])), `${who}: ${c}`).toMatch(/^4/);
        }
        expect(await refusal(readTours(port, monthSpan("2027-06"))), who).toMatch(/^4/);
        expect(await refusal(exportOf(port, "tours", monthSpan("2027-06"), words)), who).toMatch(/^4/);
      }
      expect(await refusal(exportOf(ports.desk, "bookings", monthSpan("2027-06"), words))).toMatch(/^4/);
      expect(await refusal(saveHelpersPay(ports.desk, String(tours["ran"]!["id"]), 1))).toMatch(/^4/);
    });
    it("the files hold a line for each row, for the owner and for whoever keeps the money", async () => {
      for (const who of ["owner", "money"] as const) {
        const made = await Promise.all((["tours", "bookings", "payments"] as const).map((what) => exportOf(ports[who], what, monthSpan("2027-06"), words)));
        const { shown } = await readTours(ports[who], monthSpan("2027-06"));
        const theirs = (await co.rows("bookings")).filter((b) => String(b["starts_at"]) < "2027-06-30T22:00");
        const paid = [...(await co.rows("payments")), ...(await co.rows("refunds"))];
        expect(made.map((m) => m.rows), who).toEqual([shown.length, theirs.length, paid.length]);
        // A name and an address are in none of them.
        for (const { bytes } of made) expect(new TextDecoder().decode(bytes)).not.toMatch(/day-guests|Guest A/);
      }
    });
    it("a currency without cents: no line and no sum has a part of one", async () => {
      ok(await co.root.patch(`/api/v1/connections/${co.connection()}`, { currency: "JPY" }));
      await saveSettings(ports.owner, { currency: "JPY" });
      await renew();
      const made = await co.make("programs", { name: "Evening walk", slug: "evening-walk", kind: "walk", minutes: 90, places: 12, meeting_point_id: co.at.quay["id"], free_hours: 24, part_hours: 6, part_keep: 50, late_keep: 100, tax_rate: "10.00" });
      await co.make("program_texts", { program_id: made["id"], language: "en-US", title: "Evening walk", short: "By the water." });
      const price = await co.make("program_prices", { program_id: made["id"], label: "Adult", price: "4801", seats: 1, is_adult: 1 });
      await co.set("programs", made["id"], { state: "on_sale" });
      const tour = (tours["yen"] = await co.departure(12, { program_id: made["id"], guide_id: co.at.jule["id"] }));
      const booking = async () => {
        const b = await co.make("bookings", { program_id: made["id"], departure_id: tour["id"], buyer_name: "Yuki Mori", email: `yen.${engine}@day-guests.dev`, language: "en-US", seats: 1, acknowledged: true }, { booking_lines: [{ price_id: price["id"], qty: 1 }] }, co.staff.desk.caller);
        await co.pays(b);
        return co.set("bookings", b["id"], { state: "booked" }, co.staff.desk.caller);
      };
      await booking();
      const gone = await booking();
      await cancel(gone, "cancelled_part");
      const seen = await figure("yen");
      expect(ports.owner.currency()).toBe("JPY");
      expect(digitsOf(ports.owner.currency())).toBe(0);
      expect(seen.left).toBe(linesOf(seen));
      // Half of an odd sum: the half yen is the guest's.
      expect(num((await of(gone["id"]))["earned"])).toBe(2400);
    });
  });

  describe.skipIf(why !== null || !there || YEAR === 0)(`${engine}: a large company`, () => {
    const co = companyOn(engine, "figures");
    let owner: StaffPort;
    /** Three thousand bookings in June, as many in May, and the rest over the other months. */
    const months = Array.from({ length: 12 }, (_, i) => `2027-${String(i + 1).padStart(2, "0")}`);
    const countOf = async (ref: string) => (await co.root.get<{ page: { total: number } }>(`${co.url(ref)}?limit=1&count=exact`).then((r) => r.body.page.total, () => 0));
    const file = async (ref: string, columns: string[], rows: unknown[][]) => {
      for (let from = 0; from < rows.length; from += 5_000) {
        const part = rows.slice(from, from + 5_000);
        const done = await co.root.bringIn(co.connection(), co.ids()[ref]!, [columns.join(","), ...part.map((r) => r.join(","))].join("\n")).catch(() => null);
        // A server that is busy with so many rows may drop the line that asks how far it is: then the rows are counted.
        if (done === null) await co.until(async () => ((await countOf(ref)) >= from + part.length ? true : undefined), "the rest of the file", 1_800_000, 5_000);
        else expect(done.inserted, JSON.stringify(done)).toBe(part.length);
      }
    };
    const timed = async <V,>(what: string, most: number, work: () => Promise<V>): Promise<V> => {
      const from = performance.now();
      const value = await work();
      const ms = performance.now() - from;
      process.stderr.write(`[figures] ${engine}: ${what} in ${(ms / 1000).toFixed(2)} s\n`);
      expect(ms, what).toBeLessThan(most);
      return value;
    };
    beforeAll(async () => {
      const share = (i: number) => (i === 4 || i === 5 ? 0.15 : 0.07);
      const starts = months.flatMap((m, i) => {
        const n = Math.ceil((YEAR * share(i)) / 10);
        return Array.from({ length: n }, (_, k) => new Date(Date.parse(`${m}-02T08:00:00Z`) + (k % 26) * DAY + Math.floor(k / 26) * 10 * 60_000).toISOString());
      });
      await file("departures", ["program_id", "starts_at", "ends_at", "language", "places"], starts.map((s) => [co.at.harbour["id"], s, new Date(Date.parse(s) + 2 * HOUR).toISOString(), "en-US", 40]));
      const ids: string[] = [];
      for (;;) {
        const page = ok(await co.root.get<{ data: Row[] }>(`${co.url("departures")}?limit=200&offset=${String(ids.length)}`)).data;
        ids.push(...page.map((d) => String(d["id"])));
        if (page.length < 200) break;
      }
      expect(ids).toHaveLength(starts.length);
      await file("departure_parts", ["departure_id", "title", "kind", "cost_basis", "cost", "state"], ids.flatMap((id) => [[id, "Boat", "transport", "tour", "120.00", "to_ask"], [id, "Rolls", "food", "person", "4.50", "to_ask"]]));
      // Without an address: twenty thousand offers would go out by mail first.
      await file("bookings", ["program_id", "departure_id", "buyer_name", "language", "seats", "state", "offer_until"], Array.from({ length: ids.length * 10 }, (_, i) => [co.at.harbour["id"], ids[i % ids.length], `Party ${String(i)}`, "en-US", 2, "offered", "2028-06-01T00:00:00Z"]));
      await co.again("owner");
      owner = await portOf(co, "owner");
    }, 3_600_000);

    it(`shows a month of ${String(YEAR)} bookings a year within two seconds, every one of them counted`, async () => {
      await readTours(owner, monthSpan("2027-02"));
      const june = await timed("Profit for June", 2_000, () => readTours(owner, monthSpan("2027-06")));
      const all = [...june.shown, ...june.empty];
      expect(all).toHaveLength(Math.ceil((YEAR * 0.15) / 10));
      expect(all.reduce((s, f) => s + f.bookings.length, 0)).toBe(all.length * 10);
      await timed("Reports for June beside May", 2_000, () => readReports(owner, { span: monthSpan("2027-06"), before: monthSpan("2027-05"), soFar: false }));
    });
    it("writes the files of the whole year, one after the other, and waits its turn where it must", async () => {
      const year = { from: "2027-01-01", to: "2027-12-31" };
      const sizes: number[] = [];
      for (const what of ["tours", "bookings", "payments"] as const) sizes.push((await timed(`The year's ${what} as a file`, 150_000, () => exportOf(owner, what, year, words))).rows);
      expect(sizes[1]).toBe(Math.floor((await co.rows("departures")).length) * 10);
    });
  });

  describe.skipIf(why !== null || !there)(`${engine}: the first evening`, () => {
    const co = companyOn(engine, "figures", { bare: true });
    let owner: StaffPort;
    beforeAll(async () => {
      // The page asks where it stands: at the staff side's own address.
      vi.stubGlobal("window", { location: new URL("/apps/tours/staff/", co.base) });
      owner = await portOf(co, "owner");
    });
    afterAll(() => void vi.unstubAllGlobals());
    it("goes from nothing to a tour on sale, in four steps, each kept when somebody stops", async () => {
      expect(doneIn(await readFirst(owner))).toEqual({ company: false, tour: false, days: false, pay: false });
      const money = await owner.money();
      expect([money.currency, money.mayChange]).toEqual(["EUR", expect.any(Boolean)]);
      await saveSettings(owner, { name: "Kai & Co", city: "Kiel", country: "DE", email: "hello@day-guests.dev", phone: null });
      expect(doneIn(await readFirst(owner))).toMatchObject({ company: true, tour: false });
      const boat = PRESETS.find((p) => p.key === "boat")!;
      const make = () => makeFirstTour(owner, { preset: boat, name: "Round the lighthouse", price: 38.5, tax: 0, point: { name: "Pier 2" }, language: "en-US", words: { adult: "Adult", part: "Boat with skipper" } });
      const program = await make();
      expect(program).toMatchObject({ state: "draft", slug: "round-the-lighthouse" });
      const after = await readFirst(owner);
      expect(doneIn(after)).toMatchObject({ tour: true, days: false });
      expect([after.price, after.lacking]).toEqual([38.5, []]);
      // Pressed twice: another tour under another address, and one meeting point.
      expect(await make()).toMatchObject({ slug: "round-the-lighthouse-2" });
      expect(await co.rows("meeting_points")).toHaveLength(1);
      expect(await closuresAhead(owner, 3)).toEqual([]);
      await makeFirstDays(owner, program, ["sat", "sun"], ["11:00", "15:00"]);
      await makeFirstDays(owner, program, ["sat", "sun"], ["11:00", "15:00"]);
      expect((await co.rows("departure_slots")).length).toBe(4);
      await putOnSale(owner, String(program["id"]));
      expect(doneIn(await readFirst(owner))).toEqual({ company: true, tour: true, days: true, pay: true });
    });
    it("makes the days by itself, knows that nobody can pay online yet, and is there for guests once the page is open", async () => {
      await co.until(async () => ((await readFirst(owner)).ahead !== null ? true : undefined), "the weekly departures", 130_000, 1_000);
      const shut = await readFirst(owner);
      expect(shut.paying).toMatchObject({ online: false, on: false });
      await co.until(async () => ((await toursBetween(owner, "2027-06-12", addDays("2027-06-12", 1))).length === 4 ? true : undefined), "both times on both days", 130_000, 1_000);
      ok(await co.root.put("/api/v1/public-api", { enabled: true }));
      await co.inBrowser(async (page) => {
        expect((await page.rows("programs")).map((p) => p["slug"])).toEqual(["round-the-lighthouse"]);
        expect((await page.rows("departures")).length).toBeGreaterThan(0);
      });
    });
    it("knows until when it waits for its turn, while a question is asked again", async () => {
      const { caller } = co.staff.owner;
      let refused = 0;
      const busy: typeof fetch = (input, init) => (String(input).includes("/data/") && (refused += 1) === 1 ? Promise.resolve(new Response("{}", { status: 429, headers: { "retry-after": "3" } })) : caller.fetcher()(input, init));
      const load = async () => parseStaffConfig(ok(await caller.get("/apps/tours/staff/surface-config.json")));
      const port = liveStaff((await load())!, async () => (await load())?.csrfToken ?? null, busy);
      expect(port.waitsUntil()).toBeNull();
      const asked = port.rows("programs");
      await vi.waitFor(() => expect(port.waitsUntil()).toBeGreaterThan(Date.now() + 1_000));
      expect((await asked).length).toBeGreaterThan(0);
    });
    it("lets only whoever may do so switch the payments", async () => {
      expect(await refusal(switchPaying(await portOf(co, "office")))).toMatch(/^4/);
      expect((await readFirst(await portOf(co, "owner"))).paying.maySwitch).toBe(false);
    });
  });
}
