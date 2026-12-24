/**
 * The first day of a company, on an Adminium where the app was just installed and nothing else was done: no name, no
 * program, nobody's sign-in tied to a guide. Everybody is signed in with their own role and does their part through the very
 * calls their pages make, from the first look at an empty screen to the guest who is counted in.
 *
 * The other files begin with a company that is set up. This one is here because that hides what a real first day trips over.
 */
import { parseStaffConfig } from "@adminiumjs/app-kit/staff";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { yes } from "../data/rows.ts";
import { addDays } from "../i18n/format.ts";
import { livePublic } from "../data/public/live.ts";
import { liveStaff } from "../staff/live.ts";
import { menuOf, mayOpen } from "../staff/nav.ts";
import { newKey, type StaffPort } from "../staff/port.ts";
import { callOff, goAhead, toDecide } from "../staff/ports/calloff.ts";
import { leftOver, readSettings, saveSettings, stepsDone } from "../staff/ports/figures.ts";
import { countIn, guestList, myTours, takeBack, ticketOf, writeNote } from "../staff/ports/guide.ts";
import { confirm, holdAtDesk, takeAtTill } from "../staff/ports/money.ts";
import { lackingIn, putOnSale, saveDeparture, saveProgram, saveWeekly, tieSignIn, today, toursBetween } from "../staff/ports/office.ts";
import { companyOn, HOUR, ok, why, type Row, type StaffKey } from "../testing/company.ts";
import { ENGINES } from "../testing/contract-harness.ts";

const ALL = ["owner", "office", "money", "desk", "guide"] as const satisfies readonly StaffKey[];
const refusal = (work: Promise<unknown>) => work.then(() => "taken", (error: { code?: string; details?: { requires?: string } }) => error.details?.requires ?? error.code ?? String(error));

for (const [engine, there] of ENGINES)
  // Each step stands on the one before it, as the day does.
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = companyOn(engine, "first-day", { bare: true });
    const ports = {} as Record<(typeof ALL)[number], StaffPort>;
    const portOf = async (who: StaffKey): Promise<StaffPort> => {
      const { caller } = co.staff[who];
      const load = async () => parseStaffConfig(ok(await caller.get("/apps/tours/staff/surface-config.json")));
      return liveStaff((await load())!, async () => (await load())?.csrfToken ?? null, caller.fetcher());
    };
    const made: Record<"point" | "program" | "adult" | "child" | "guide" | "boat" | "tour" | "booking", Row> = {} as never;
    beforeAll(async () => {
      for (const who of ALL) ports[who] = await portOf(who);
    }, 200_000);

    it("knows everybody by their own role, and each has a page to begin on", () => {
      for (const who of ALL) {
        expect(ports[who].me().roles, who).toEqual([who]);
        const [first] = menuOf(ports[who].me().roles).bar;
        expect(first !== undefined && mayOpen(ports[who].me(), first.view), who).toBe(true);
      }
    });
    it("answers every read of an empty company", async () => {
      expect(Object.values(await stepsDone(ports.owner))).toEqual([false, false, false, false, false, false]);
      for (const who of ["owner", "office", "desk"] as const) expect(await toursBetween(ports[who], today(ports[who]), addDays(today(ports[who]), 7)), who).toEqual([]);
      expect(await myTours(ports.guide)).toEqual([]);
      expect(await toDecide(ports.office)).toEqual([]);
    });
    it("the owner says who they are; nobody else may", async () => {
      expect(await refusal(saveSettings(ports.desk, { name: "Somebody else" }))).not.toBe("taken");
      await saveSettings(ports.owner, { name: "Lotsenweg Touren", street: "Seegartenweg 4", city: "24103 Kiel", country: "DE", currency: "EUR", email: "hallo@day-guests.dev" });
      await saveSettings(ports.owner, { phone: "0431 0000 42", decide_hours: 24 });
      expect(await readSettings(ports.office)).toMatchObject({ name: "Lotsenweg Touren", phone: "0431 0000 42" });
      expect(await co.rows("settings")).toHaveLength(1);
    });
    it("the office makes a program: not on sale before it has a price, a text and a place to meet", async () => {
      const bare = await saveProgram(ports.office, { program: { name: "Fjord trip", slug: "fjord-trip", kind: "boat", minutes: 180, places: 12, minimum: 4 } });
      expect(lackingIn(bare)).toEqual(["price", "text", "meeting-point"]);
      expect(await refusal(putOnSale(ports.office, String(bare["id"])))).toMatch(/prices|texts|meeting_point_id/);
      made.point = await ports.office.save("meeting_points", { name: "Seegarten pier 2", street: "Seegartenweg", postcode: "24103", town: "Kiel" });
      made.boat = await ports.office.save("vehicles", { name: "Lotte", kind: "boat", places: 12 });
      const supplier = await ports.office.save("suppliers", { name: "Holm", kind: "food", email: `holm.${engine}@day-guests.dev`, language: "en-US" });
      made.program = await saveProgram(ports.office, {
        program: { name: "Fjord trip with fish rolls", slug: "fjord-trip-with-fish-rolls", kind: "boat", minutes: 180, places: 12, minimum: 4, meeting_point_id: made.point["id"], tax_rate: "19.00", kept_back: 0 },
        texts: [{ language: "en-US", title: "Fjord trip with fish rolls", short: "Three hours on the water." }],
        prices: [{ label: "Adult", price: "49.00", seats: 1, is_adult: true }, { label: "Child", price: "29.00", seats: 1, is_adult: false }],
        parts: [{ title: "Boat", kind: "transport", cost_basis: "tour", cost: "120.00" }, { title: "Fish rolls", kind: "food", source: "supplier", supplier_id: supplier["id"], cost_basis: "person", cost: "4.50", needs_confirming: true }],
      });
      const prices = await ports.office.rows("program_prices", { where: [{ column: "program_id", op: "eq", value: made.program["id"] }], order: "id.asc" });
      [made.adult, made.child] = [prices[0]!, prices[1]!];
      expect(lackingIn((await ports.office.row("programs", String(made.program["id"])))!)).toEqual([]);
      expect(await putOnSale(ports.office, String(made.program["id"]))).toMatchObject({ state: "on_sale" });
    });
    it("a guide is tied to the account they sign in with, by the owner", async () => {
      made.guide = await ports.office.save("guides", { name: "Jule Harms", phone: "0431 0000 43" });
      expect(await refusal(tieSignIn(ports.office, String(made.guide["id"]), co.staff.guide.id))).not.toBe("taken");
      await tieSignIn(ports.owner, String(made.guide["id"]), co.staff.guide.id);
      expect((await ports.guide.rows("guides")).map((g) => g["name"])).toEqual(["Jule Harms"]);
    });
    it("a weekly departure fills the weeks ahead", async () => {
      await saveWeekly(ports.office, { program_id: String(made.program["id"]), weekday: "sat", starts: "11:00", from_on: today(ports.office), language: "en-US", guide_id: made.guide["id"], vehicle_id: made.boat["id"] });
      const tours = await co.until(async () => {
        const list = await toursBetween(ports.office, today(ports.office), addDays(today(ports.office), 28));
        return list.length >= 4 ? list : undefined;
      }, "the weekly departures", 120_000, 1_000);
      expect(tours.slice(0, 4).map((t) => [t["state"], Number(t["places"]), String(t["guide_id"])])).toEqual(Array.from({ length: 4 }, () => ["planned", 12, String(made.guide["id"])]));
    });
    it("a tour made by hand for this afternoon carries the program's parts", async () => {
      made.tour = await saveDeparture(ports.office, { program: made.program, day: today(ports.office), starts: "15:00", language: "en-US", guide: String(made.guide["id"]), vehicle: String(made.boat["id"]) });
      const parts = await ports.office.rows("departure_parts", { where: [{ column: "departure_id", op: "eq", value: made.tour["id"] }], order: "position.asc" });
      expect(parts.map((p) => [p["title"], p["state"]])).toEqual([["Boat", "not_needed"], ["Fish rolls", "to_ask"]]);
      expect(Object.values(await stepsDone(ports.owner))).toEqual([true, true, true, true, true, true]);
    });
    it("the desk sells two adults and a child, paid at the till", async () => {
      const held = await holdAtDesk(ports.desk, { tour: made.tour, name: "Lena Krause", phone: "0170 0000 11", language: "en-US", prices: [{ price: made.adult, qty: 2 }, { price: made.child, qty: 1 }], note: "One of us uses a stick." });
      expect(await refusal(confirm(ports.desk, String(held["id"])))).toBe("due");
      const fresh = (await ports.desk.row("bookings", String(held["id"])))!;
      expect([Number(fresh["total"]), Number(fresh["due"]), Number(fresh["seats"])]).toEqual([127, 127, 3]);
      const key = newKey();
      const [once, twice] = [await takeAtTill(ports.desk, fresh, "K-1001", key), await takeAtTill(ports.desk, fresh, "K-1001", key)];
      expect(twice["id"]).toBe(once["id"]);
      made.booking = await confirm(ports.desk, String(held["id"]));
      expect(made.booking).toMatchObject({ state: "booked" });
    });
    it("too few so far: the office lets it go ahead", async () => {
      const [waits] = await co.until(async () => {
        const list = await toDecide(ports.office);
        return list.length > 0 ? list : undefined;
      }, "the tour to be decided", 130_000, 1_000);
      expect(String(waits!["id"])).toBe(String(made.tour["id"]));
      expect(await refusal(goAhead(ports.guide, String(made.tour["id"])))).not.toBe("taken");
      expect(await goAhead(ports.office, String(made.tour["id"]))).toMatchObject({ state: "going" });
    });
    it("the guide finds the tour, the party without its mail address, and counts them in", async () => {
      expect((await myTours(ports.guide)).map((t) => String(t["id"]))).toContain(String(made.tour["id"]));
      const [party] = await guestList(ports.guide, String(made.tour["id"]));
      expect(party).toMatchObject({ here: 0 });
      expect(party!.booking).toMatchObject({ buyer_name: "Lena Krause", note: "One of us uses a stick." });
      for (const column of ["email", "total", "paid", "address"]) expect(party!.booking, column).not.toHaveProperty(column);
      const code = String((await co.row("bookings", made.booking["id"]))["code"]);
      expect(ticketOf([party!], code)?.booking["id"]).toBe(party!.booking["id"]);
      expect(ticketOf([party!], "")).toBeNull();
      const [key, id] = [newKey(), String(party!.booking["id"])];
      const [tick, again] = [await countIn(ports.guide, id, 2, key), await countIn(ports.guide, id, 2, key)];
      expect(again["id"]).toBe(tick["id"]);
      await countIn(ports.guide, id, 1, newKey());
      expect((await guestList(ports.guide, String(made.tour["id"])))[0]!.here).toBe(3);
      expect(yes((await takeBack(ports.guide, id))?.["taken_back"])).toBe(true);
      expect((await guestList(ports.guide, String(made.tour["id"])))[0]!.here).toBe(2);
      await writeNote(ports.guide, String(made.tour["id"]), "One guest was late.", true);
    });
    it("the tour goes there and back, and says what it left over", async () => {
      await co.later(Date.parse(String(made.tour["ends_at"])) + 0.1 * HOUR);
      const over = await co.until(async () => {
        const row = await co.row("departures", made.tour["id"]);
        return row["state"] === "done" ? row : undefined;
      }, "the tour to be over", 130_000, 1_000);
      expect(leftOver(over)).toMatchObject({ sales: 127, commissions: 0, profit: 127 - Number(over["parts_cost"]) - Number(over["pay"]) });
      for (const who of ["money", "owner"] as const) {
        await co.again(who);
        ports[who] = await portOf(who);
        expect(leftOver((await ports[who].row("departures", String(made.tour["id"])))!).sales, who).toBe(127);
      }
    });
    it("the page for guests opens on the same day, with what is on sale", async () => {
      ok(await co.root.put("/api/v1/public-api", { enabled: true }));
      const doc = ok(await co.root.get<{ baseUrl?: string; publishableKey: string; publicKeys?: Record<string, string> }>("/apps/tours/customer/surface-config.json"));
      // The page keeps an opened link in its tab; here there is no tab.
      const tab = new Map<string, string>();
      const store = { getItem: (k: string) => tab.get(k) ?? null, setItem: (k: string, v: string) => void tab.set(k, v), removeItem: (k: string) => void tab.delete(k) };
      vi.stubGlobal("window", { sessionStorage: store, localStorage: store, location: new URL(co.base) });
      const page = (await livePublic({ baseUrl: co.base, publishableKey: doc.publishableKey, publicKeys: doc.publicKeys ?? {} }, { fetchImpl: (input, init) => fetch(input, { ...init, headers: { ...Object.fromEntries(new Headers(init?.headers)), origin: co.base } }) }))!;
      expect(page.company()).toMatchObject({ name: "Lotsenweg Touren" });
      expect((await page.rows("programs")).map((p) => p["slug"])).toEqual(["fjord-trip-with-fish-rolls"]);
      const days = await page.rows("departures", { order: "starts_at.asc" });
      expect(days.length).toBeGreaterThanOrEqual(3);
      const room = await page.room([String(made.program["id"])]);
      expect(room.get(String(days[0]!["id"]))).toEqual({ state: "on", left: null });
      const quote = await page.quote("book", { program_id: made.program["id"], departure_id: days[0]!["id"], buyer_name: "Lee Tan", email: "lee@day-guests.dev", seats: 2, acknowledged: true }, { booking_lines: [{ price_id: made.adult["id"], qty: 2 }] });
      expect([Number(quote.row["total"]), quote.room]).toEqual([98, true]);
      expect(await page.open("link", "AAAA2222BBBB3333")).toBe(false);
      vi.unstubAllGlobals();
    });
    it("a day that cannot be sailed is called off by the office", async () => {
      await co.again("office");
      ports.office = await portOf("office");
      const [next] = await toursBetween(ports.office, addDays(today(ports.office), 1), addDays(today(ports.office), 9));
      expect(await callOff(ports.office, String(next!["id"]), "weather", "A storm is on its way.")).toMatchObject({ state: "called_off" });
    });
  });
