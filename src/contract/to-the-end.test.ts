/** Ways walked to their end: a transfer in two parts, an order to a supplier, a tour that fills at the last minute or empties after the last. */
import { parseStaffConfig } from "@adminiumjs/app-kit/staff";
import { beforeAll, describe, expect, it } from "vitest";
import { refOf } from "../data/public/doors.ts";
import { liveStaff } from "../staff/live.ts";
import type { StaffPort } from "../staff/port.ts";
import { readTours } from "../staff/ports/figures.ts";
import { moneyIsHere, newSale, readRequest, sellAtTill, sendOffer, writeRequest, type DeskParty } from "../staff/ports/money.ts";
import { changeWeekly, readToday, saveWeekly, today, toursOfSlots } from "../staff/ports/office.ts";
import { companyOn, DAY, HOUR, ok, why, ZONE, type Row, type StaffKey } from "../testing/company.ts";
import { ENGINES } from "../testing/contract-harness.ts";

const OWN = refOf("own_booking");
const MIN = 60_000;
const dayOf = (at: string) => new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(new Date(at));
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = companyOn(engine, "to-the-end", { online: true, addOns: ["invoices", "earnings"] });
    const ports = {} as Record<StaffKey, StaffPort>;
    let fjord: Row, adult: Row;
    let n = 0;
    const of = (id: unknown) => co.row("bookings", id);
    const family = (tour: Row, qty: number): DeskParty => ({ tour, name: `Party ${String((n += 1))}`, email: `we.${String(n)}.${engine}@day-guests.dev`, language: "en-US", prices: [{ price: adult, qty }] });
    const departure = (hours: number, more: Row = {}) => co.departure(hours, { program_id: fjord["id"], places: 45, ...more });
    const opens = async (who: StaffKey) => {
      const load = async () => parseStaffConfig(ok(await co.staff[who].caller.get("/apps/tours/staff/surface-config.json")));
      ports[who] = { ...liveStaff((await load())!, async () => (await load())?.csrfToken ?? null, co.staff[who].caller.fetcher()), now: co.now };
    };
    // A code is good once: the next one is half a minute later.
    const all = async () => { await co.later(co.now() + 31_000); for (const who of ["desk", "office", "money", "owner"] as const) { await co.again(who); await opens(who); } };
    beforeAll(async () => {
      for (const who of ["desk", "office", "money", "owner"] as const) await opens(who);
      const made = await co.make("programs", { name: "Fjord trip", slug: "fjord-trip", kind: "boat", minutes: 180, places: 45, minimum: 4, max_party: 12, meeting_point_id: co.at.quay["id"], free_hours: 24, part_hours: 6, tax_rate: "19.00" });
      await co.make("program_texts", { program_id: made["id"], language: "en-US", title: "Fjord trip", short: "Three hours on the water." });
      adult = await co.make("program_prices", { program_id: made["id"], label: "Adult", price: "49.00", seats: 1, is_adult: 1 });
      fjord = await co.set("programs", made["id"], { state: "on_sale" });
    }, 200_000);

    it("another hour for a weekly departure: whoever is booked keeps theirs, no day has two tours", async () => {
      const at = co.now() + 9 * DAY;
      const weekday = new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, weekday: "short" }).format(new Date(at)).toLowerCase().slice(0, 3);
      const from = dayOf(co.iso(at));
      const slot = await saveWeekly(ports.office, { program_id: String(fjord["id"]), weekday, starts: "11:00", from_on: today(ports.office), language: "en-US", guide_id: co.at.jule["id"], active: true });
      const day = await co.until(async () => (await toursOfSlots(ports.office, [String(slot["id"])], today(ports.office))).find((t) => dayOf(String(t["starts_at"])) === from), "the weekly tours", 150_000, 1_000);
      await sellAtTill(ports.desk, family(day, 2), `WE-${String((n += 1))}`, newSale());
      await changeWeekly(ports.office, slot, today(ports.office), { starts: "14:00" });
      await wait(75_000);
      const rows = (await co.rows("departures")).filter((t) => t["slot_id"] !== null && String(t["state"]) !== "called_off");
      const days = rows.map((t) => dayOf(String(t["starts_at"])));
      const hour = (t: Row) => new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, hour: "2-digit", minute: "2-digit" }).format(new Date(String(t["starts_at"])));
      expect(new Set(days).size).toBe(days.length);
      expect(hour(rows.find((t) => String(t["id"]) === String(day["id"]))!)).toBe("11:00");
      expect(rows.filter((t) => String(t["id"]) !== String(day["id"]) && dayOf(String(t["starts_at"])) >= from).every((t) => hour(t) === "14:00")).toBe(true);
    });

    it("a transfer that came in part waits past its day, Today names it, and the rest books it once", async () => {
      const request = await writeRequest(ports.desk, { program_id: fjord["id"], buyer_name: "Gerda Holz", email: `gerda.${engine}@day-guests.dev`, phone: null, language: "en-US", people: 10, wish_on: co.iso(co.now() + 30 * DAY).slice(0, 10), wish_on_2: null, note: null });
      const offer = await sendOffer(ports.office, {
        page: (await readRequest(ports.office, String(request["id"])))!, day: String(request["wish_on"]).slice(0, 10), vehicle: null, language: "en-US", price: 480, label: "Group of 10", note: null, until: co.iso(co.now() + 48 * HOUR), payBy: co.iso(co.now() + 5 * DAY),
        groups: [{ starts: "09:00", people: 10, guide: co.at.tarek }],
      });
      ok(await (await co.visitor("link", String((await of(offer["id"]))["link_token"]))).change(OWN, offer["id"], { state: "awaiting_transfer" }));
      await moneyIsHere(ports.money, (await ports.money.row("bookings", String(offer["id"])))!, 200, crypto.randomUUID());
      await co.later(co.now() + 6 * DAY);
      await wait(75_000);
      await all();
      const half = await of(offer["id"]);
      const short = (await readToday(ports.office)).short;
      expect([half["state"], Number(half["due"]), short.length]).toEqual(["awaiting_transfer", 280, 1]);
      await moneyIsHere(ports.money, (await ports.money.row("bookings", String(offer["id"])))!, 280, crypto.randomUUID());
      // Noted by somebody of Money: it stands with the same press.
      const whole = await of(offer["id"]);
      expect(whole["state"]).toBe("booked");
      await co.later(co.now() + 6 * MIN);
      await wait(20_000);
      const told = await co.told("booked", { booking_id: offer["id"] });
      const lapsed = await co.told("lapsed", { booking_id: offer["id"] });
      expect([Number(whole["paid"]), Number(whole["due"]), told.length, lapsed.length]).toEqual([480, 0, 1, 0]);
    });

    it("suppliers are asked once, however often the clock looks", async () => {
      const boats = await co.make("suppliers", { name: "Kiel Boats", kind: "transport", email: `boats.${engine}@day-guests.dev`, language: "en-US" });
      const tour = await departure(30);
      const part = await co.make("departure_parts", { departure_id: tour["id"], title: "Boat with skipper", kind: "transport", source: "supplier", supplier_id: boats["id"], cost_basis: "person", cost: "4.00", needs_confirming: true, state: "to_ask" });
      await co.later(co.now() + 20 * MIN);
      await wait(20_000);
      const before = (await co.told("part_ask", { departure_part_id: part["id"] })).length;
      await sellAtTill(ports.desk, family(tour, 5), `WE-${String((n += 1))}`, newSale());
      const asked = async () => (await co.row("departure_parts", part["id"]))["state"] === "asked" ? true : undefined;
      for (let i = 0; i < 6 && !(await asked()); i += 1) { await co.later(co.now() + 6 * MIN); await wait(20_000); }
      expect(await asked()).toBe(true);
      await sellAtTill(ports.desk, family(tour, 2), `WE-${String((n += 1))}`, newSale());
      for (let i = 0; i < 5; i += 1) { await co.later(co.now() + 6 * MIN); await wait(15_000); }
      const [p, d] = [await co.row("departure_parts", part["id"]), await co.row("departures", tour["id"])];
      const asks = await co.told("part_ask", { departure_part_id: part["id"] });
      const changed = await co.told("part_changed", { departure_part_id: part["id"] });
      expect([before, asks.length, changed.length]).toEqual([0, 1, 0]);
      expect([Number(p["booked_now"]), Number(d["heads"])]).toEqual([7, 7]);
    });

    it("somebody comes at the last minute to a tour nobody had booked: it runs, is closed and the guide is paid", async () => {
      await all();
      const payee = await co.make("earnings/payees", { name: "Nele Late", kind: "other", code: "LATE" });
      const guide = await co.make("guides", { name: "Nele Late", email: `nele.${engine}@day-guests.dev`, languages: ["en-US"], pay_tour: "60.00", payee_id: payee["id"], payee_code: "LATE" });
      const tour = await departure(28, { guide_id: guide["id"] });
      const none = await departure(28, {});
      await co.later(Date.parse(String(tour["starts_at"])) - 10 * MIN);
      await wait(60_000);
      const early = await sellAtTill(ports.desk, family(tour, 2), "WE-early", newSale()).then((b) => String(b["state"]));
      await co.later(Date.parse(String(tour["starts_at"])) + 10 * MIN);
      await wait(60_000);
      for (const at of [6 * MIN, 25 * HOUR, 26 * HOUR]) { await co.later(Date.parse(String(tour["ends_at"])) + at); await wait(65_000); }
      const end = await co.until(async () => { const r = await co.row("departures", tour["id"]); return r["state"] === "settled" || r["state"] === "not_run" ? r : undefined; }, "the tour to be closed", 300_000, 2_000);
      const nobody = await co.row("departures", none["id"]);
      await all();
      const gone = await sellAtTill(ports.desk, family(none, 1), "WE-gone", newSale()).then((b) => String(b["state"]), () => "refused");
      expect([early, end["state"], Number(end["pay"]), nobody["state"], gone]).toEqual(["booked", "settled", 60, "not_run", "refused"]);
    }, 700_000);

    it("everybody cancelled late and the boat was ordered: the bill still counts", async () => {
      await all();
      const boats = await co.make("suppliers", { name: "Bay Boats", kind: "transport", email: `bay.${engine}@day-guests.dev`, language: "en-US" });
      const tour = await departure(50);
      const part = await co.make("departure_parts", { departure_id: tour["id"], title: "Boat", kind: "transport", source: "supplier", supplier_id: boats["id"], cost_basis: "tour", cost: "300.00", needs_confirming: true, state: "to_ask" });
      const sold = await sellAtTill(ports.desk, family(tour, 4), "WE-boat", newSale());
      await co.set("departure_parts", part["id"], { state: "asked", people: 4 });
      await co.set("departure_parts", part["id"], { state: "confirmed", confirmed_cost: "300.00", confirmed_basis: "all" });
      // One with a price that nobody said yes to: nobody bills it.
      await co.make("departure_parts", { departure_id: tour["id"], title: "Fish rolls", kind: "food", source: "ours", cost_basis: "tour", cost: "80.00" });
      await co.later(Date.parse(String(tour["starts_at"])) - 2 * HOUR);
      ok(await (await co.visitor("link", String((await of(sold["id"]))["link_token"]))).change(OWN, sold["id"], { state: "cancelled_late", cancelled_by: "guest" }));
      for (const at of [6 * MIN, 25 * HOUR]) { await co.later(Date.parse(String(tour["ends_at"])) + at); await wait(65_000); }
      await all();
      const end = await co.until(async () => { const r = await co.row("departures", tour["id"]); return r["state"] === "not_run" || r["state"] === "settled" ? r : undefined; }, "the tour to end", 300_000, 2_000);
      const day = dayOf(String(tour["starts_at"]));
      const seen = await readTours(ports.owner, { from: day, to: day });
      const f = [...seen.shown, ...seen.empty].find((x) => x.id === String(tour["id"]));
      expect(end["state"]).toBe("not_run");
      expect([Number(end["sales"]), Number(end["parts_cost"]), Number(end["pay"]), Number(end["profit"]), f?.left]).toEqual([196, 300, 0, -104, -104]);
      expect(seen.shown.map((x) => x.id)).toContain(String(tour["id"]));
    });
  });
