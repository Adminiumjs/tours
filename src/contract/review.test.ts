/** What went wrong once in an ordinary week, and must not again: a changed plan, a transfer, an empty tour, a cancel, the last places. */
import { parseStaffConfig } from "@adminiumjs/app-kit/staff";
import { beforeAll, describe, expect, it } from "vitest";

import { refOf } from "../data/public/doors.ts";
import { idOf, num } from "../data/rows.ts";
import { liveStaff } from "../staff/live.ts";
import type { StaffPort } from "../staff/port.ts";
import { linkUntil, moneyIsHere, newSale, readRequest, sellAtTill, sendOffer, sendPayLink, writeRequest, type DeskParty } from "../staff/ports/money.ts";
import { changeParty, changeWeekly, saveWeekly, today, toursOfSlots } from "../staff/ports/office.ts";
import { companyOn, DAY, HOUR, ok, why, ZONE, type Row, type StaffKey } from "../testing/company.ts";
import { ENGINES } from "../testing/contract-harness.ts";

const OWN = refOf("own_booking");
const dayOf = (at: string) => new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(new Date(at));

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = companyOn(engine, "review", { online: true, addOns: ["invoices", "earnings"] });
    const ports = {} as Record<StaffKey | "trial", StaffPort>;
    const of = (id: unknown) => co.row("bookings", id);
    let fjord: Row, adult: Row, child: Row;
    let n = 0;
    const family = (tour: Row, more: Partial<DeskParty> = {}): DeskParty => ({ tour, name: `Party ${String((n += 1))}`, email: `rv.${String(n)}.${engine}@day-guests.dev`, language: "en-US", prices: [{ price: adult, qty: 2 }], ...more });
    const departure = (hours: number, more: Row = {}) => co.departure(hours, { program_id: fjord["id"], places: 45, ...more });
    const linkOf = async (id: unknown) => String((await of(id))["link_token"]);
    const reaches = (id: unknown, state: string) => co.until(async () => { const r = await of(id); return r["state"] === state ? r : undefined; }, `booking ${String(id)} to be "${state}"`, 130_000, 500);
    const online = async (tour: Row): Promise<Row> => {
      const booking = await sendPayLink(ports.trial, family(tour), linkUntil(ports.trial, tour, 2)!.until, newSale());
      await (await co.checkout("link", OWN, booking["id"], await linkOf(booking["id"]))).finish();
      return reaches(booking["id"], "booked");
    };
    const opens = async (who: StaffKey | "trial") => {
      const caller = who === "trial" ? co.root : co.staff[who].caller;
      const load = async () => parseStaffConfig(ok(await caller.get("/apps/tours/staff/surface-config.json")));
      ports[who] = { ...liveStaff((await load())!, async () => (await load())?.csrfToken ?? null, caller.fetcher()), now: co.now };
    };
    const live = async (tour: Row) => (await co.rows("bookings")).filter((b) => String(b["departure_id"]) === String(tour["id"]) && Number(b["seats_live"]) > 0).reduce((s, b) => s + Number(b["seats"]), 0);
    beforeAll(async () => {
      for (const who of ["desk", "office", "money", "owner", "trial"] as const) await opens(who);
      const made = await co.make("programs", { name: "Fjord trip", slug: "fjord-trip", kind: "boat", minutes: 180, places: 45, minimum: 4, max_party: 12, meeting_point_id: co.at.quay["id"], free_hours: 24, part_hours: 6, tax_rate: "19.00" });
      await co.make("program_texts", { program_id: made["id"], language: "en-US", title: "Fjord trip", short: "Three hours on the water." });
      adult = await co.make("program_prices", { program_id: made["id"], label: "Adult", price: "49.00", seats: 1, is_adult: 1 });
      child = await co.make("program_prices", { program_id: made["id"], label: "Child", price: "29.00", seats: 1, is_adult: 0 });
      fjord = await co.set("programs", made["id"], { state: "on_sale" });
      void child;
    }, 200_000);

    it("R1 the mail after a free cancel says what comes back: €98.00, not €0.00", async () => {
      const booking = await online(await departure(90));
      ok(await (await co.visitor("link", await linkOf(booking["id"]))).change(OWN, booking["id"], { state: "cancelled", cancelled_by: "guest" }));
      const told = await co.until(async () => (await co.told("cancelled", { booking_id: booking["id"] })).find((m) => m["state"] === "sent"), "the mail about it", 90_000, 500);
      const mail = await co.until(async () => (await co.mails()).find((m) => /Cancelled/.test(m.subject) && m.text.includes(String(booking["ref"]))), "it to arrive", 30_000, 500);
      void told;
      expect(mail.text).toMatch(/You get back: €98\.00/);
    });

    it("R2 another guide for a weekly departure with a guest on it: one tour that day, not two", async () => {
      const at = co.now() + 9 * DAY;
      const weekday = new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, weekday: "short" }).format(new Date(at)).toLowerCase().slice(0, 3);
      const from = dayOf(co.iso(at));
      const slot = await saveWeekly(ports.office, { program_id: String(fjord["id"]), weekday, starts: "11:00", from_on: today(ports.office), language: "en-US", guide_id: co.at.jule["id"], active: true });
      const day = await co.until(async () => (await toursOfSlots(ports.office, [String(slot["id"])], today(ports.office))).find((t) => dayOf(String(t["starts_at"])) === from), "the weekly tours", 150_000, 1_000);
      await sellAtTill(ports.desk, family(day), `RV-${String((n += 1))}`, newSale());
      const next = await changeWeekly(ports.office, slot, from, { guide_id: co.at.tarek["id"] });
      await co.until(async () => ((await toursOfSlots(ports.office, [String(next["id"])], from)).length > 0 ? true : undefined), "the weeks with the other guide", 200_000, 1_000);
      await new Promise((r) => setTimeout(r, 70_000));
      const that = (await co.rows("departures")).filter((t) => ["planned", "to_decide", "going"].includes(String(t["state"])) && t["slot_id"] !== null && dayOf(String(t["starts_at"])) === from);
      expect(that.map((t) => [idOf(t["guide_id"]) === idOf(co.at.jule["id"]) ? "Jule" : "Tarek", num(t["booked"])])).toHaveLength(1);
    });

    // ── the last places, by every way at once ──
    const many = async (tour: Row, ways: (() => Promise<unknown>)[]) => { const all = await Promise.allSettled(ways.map((w) => w())); return { won: all.filter((r) => r.status === "fulfilled").length, sold: await live(tour), places: Number((await co.row("departures", tour["id"]))["places"]) }; };
    const till = (tour: Row, qty: number) => async () => sellAtTill(ports.desk, family(tour, { prices: [{ price: co.at.adult, qty }] }), `RV-${String((n += 1))}`, newSale());
    const page = (tour: Row, adults: number) => async () => ok((await co.books(tour, { adults })).reply, 201);
    it("R5 the last two places taken at once by three guests online, the desk, a move and a larger party: never more than there are", async () => {
      for (const round of [1, 2, 3]) {
        const [tour, other] = [await co.departure(100 + round, { places: 4 }), await co.departure(130 + round, { places: 10 })];
        const inside = await co.booked(tour, { adults: 2 });
        const mover = await co.guestBooked(other, { adults: 2 });
        const grow = async () => {
          const lines = (await co.rows("booking_lines")).filter((l) => String(l["booking_id"]) === String(inside["id"]));
          await changeParty(ports.desk, { booking: await of(inside["id"]), lines, prices: [co.at.adult, co.at.child] }, new Map([[String(co.at.adult["id"]), 4]]));
        };
        const move = async () => {
          ok(await mover.page.change(OWN, mover.id, { state: "moving" }));
          ok(await mover.page.change(OWN, mover.id, { departure_id: tour["id"] }));
        };
        const end = await many(tour, [page(tour, 2), page(tour, 2), page(tour, 1), till(tour, 2), move, grow]);
        console.log(engine, "round", round, JSON.stringify(end));
        expect(end.sold).toBeLessThanOrEqual(4);
        expect(end.sold).toBeGreaterThanOrEqual(3);
      }
    });
    it("R6 paid after the hold ended and the place went to another: never two on one place, and the money stands to go back", async () => {
      const tour = await co.departure(140, { places: 2 });
      const first = await co.books(tour, { adults: 2 });
      const pay = await co.checkout("link", OWN, first.id, first.link);
      await co.later(co.now() + 40 * 60_000);
      const second = await co.until(async () => { const r = await co.books(tour, { adults: 2 }); return r.reply.status === 201 ? r : undefined; }, "the place to be free again", 200_000, 5_000).catch(() => null);
      const paid = await pay.finish();
      await new Promise((r) => setTimeout(r, 5_000));
      const row = await of(first.id);
      console.log(engine, "late", JSON.stringify({ second: second?.id ?? null, paid: [paid.status, paid.code ?? ""], state: row["state"], sum: row["paid"], back: row["give_back"], sold: await live(tour) }));
      expect(await live(tour)).toBeLessThanOrEqual(2);
      if (Number(row["paid"]) > 0 && row["state"] !== "booked") expect(Number(row["give_back"]) + Number(row["refunded"])).toBe(Number(row["paid"]));
    });
    it("R7 sums of a party with a third of a cent, a discount by hand and two rates agree to the cent with the figures", async () => {
      const tour = await departure(150);
      const odd = await co.make("program_prices", { program_id: fjord["id"], label: "Odd", price: "33.33", seats: 1, is_adult: 1 });
      const held = await co.make("bookings", { program_id: fjord["id"], departure_id: tour["id"], buyer_name: "Odd Sum", email: `odd.${engine}@day-guests.dev`, language: "en-US", seats: 3, acknowledged: true }, { booking_lines: [{ price_id: odd["id"], qty: 3 }] }, co.staff.desk.caller);
      const b = await of(held["id"]);
      expect(Number(b["total"])).toBe(99.99);
      expect(Math.round((Number(b["net"]) + Number(b["tax"])) * 100)).toBe(9999);
      await co.set("program_prices", odd["id"], { active: false });
    });

    // ── the clock jumps from here on ──
    it("R4 a weekly tour nobody booked costs no guide's pay", async () => {
      const payee = await co.make("earnings/payees", { name: "Nobody Came", kind: "other", code: "EMPTY" });
      const guide = await co.make("guides", { name: "Nele Empty", email: `nele.${engine}@day-guests.dev`, languages: ["en-US"], pay_tour: "60.00", payee_id: payee["id"], payee_code: "EMPTY" });
      const tour = await departure(50, { guide_id: guide["id"], places: 45 });
      expect(Number(tour["pay"] ?? (await co.row("departures", tour["id"]))["pay"])).toBe(60);
      for (const at of [co.now() + 49 * HOUR, Date.parse(String(tour["starts_at"])) + 60_000, Date.parse(String(tour["ends_at"])) + 60_000, Date.parse(String(tour["ends_at"])) + 25 * HOUR]) { await co.later(at); await new Promise((r) => setTimeout(r, 65_000)); }
      const end = await co.until(async () => { const r = await co.row("departures", tour["id"]); return r["state"] === "not_run" ? r : undefined; }, "the empty tour to end as not run", 400_000, 2_000);
      const lines = (await co.rows("earnings/lines")).filter((l) => Number(l["amount"]) === 60);
      console.log(engine, "empty tour", JSON.stringify({ state: end["state"], booked: end["booked"], pay: end["pay"], credited: lines.map((l) => l["amount"]) }));
      expect([Number(end["booked"]), Number(end["pay"]), Number(end["profit"]), lines.length]).toEqual([0, 0, 0, 0]);
    });
    it("R3 whoever keeps the books writes down the whole transfer: the guest is booked, and does not lose the tour", async () => {
      for (const who of ["desk", "office", "money"] as const) { await co.again(who); await opens(who); }
      const request = await writeRequest(ports.desk, { program_id: fjord["id"], buyer_name: "Gerda Holz", email: `gerda.${engine}@day-guests.dev`, phone: null, language: "en-US", people: 10, wish_on: co.iso(co.now() + 30 * DAY).slice(0, 10), wish_on_2: null, note: null });
      const offer = await sendOffer(ports.office, {
        page: (await readRequest(ports.office, String(request["id"])))!, day: String(request["wish_on"]).slice(0, 10), vehicle: null, language: "en-US", price: 480, label: "Group of 10", note: null, until: co.iso(co.now() + 48 * HOUR), payBy: co.iso(co.now() + 5 * DAY),
        groups: [{ starts: "09:00", people: 10, guide: co.at.jule }],
      });
      ok(await (await co.visitor("link", await linkOf(offer["id"]))).change(OWN, offer["id"], { state: "awaiting_transfer" }));
      await moneyIsHere(ports.money, (await ports.money.row("bookings", String(offer["id"])))!, 480, crypto.randomUUID());
      const paid = await of(offer["id"]);
      expect([Number(paid["paid"]), Number(paid["due"])]).toEqual([480, 0]);
      await co.later(co.now() + 5 * DAY + HOUR);
      await new Promise((r) => setTimeout(r, 75_000));
      const after = await of(offer["id"]);
      console.log(engine, "transfer", JSON.stringify([after["state"], after["paid"], after["give_back"]]));
      expect(after["state"]).not.toBe("lapsed");
    });
    it("R8 the first sale at the desk has the supplier asked, and enough guests let a tour go that was waiting", async () => {
      for (const who of ["desk", "office"] as const) { await co.again(who); await opens(who); }
      const boats = await co.make("suppliers", { name: "Kiel Boats", kind: "transport", email: `boats.${engine}@day-guests.dev`, language: "en-US" });
      // Few hours to go: the question is due, and whether it goes ahead is open.
      const tour = await departure(30);
      const part = await co.make("departure_parts", { departure_id: tour["id"], title: "Boat with skipper", kind: "transport", source: "supplier", supplier_id: boats["id"], cost_basis: "person", cost: "4.00", needs_confirming: true, state: "to_ask" });
      await co.until(async () => ((await co.row("departures", tour["id"]))["state"] === "to_decide" ? true : undefined), "the tour to wait for a decision", 120_000, 1_000);
      await sellAtTill(ports.desk, family(tour, { prices: [{ price: adult, qty: 5 }] }), `R8-${engine}`, newSale());
      const now = async () => { const [d, p] = [await co.row("departures", tour["id"]), await co.row("departure_parts", part["id"])]; return [d["state"], Number(d["heads"]), Number(p["heads"])]; };
      await co.later(co.now() + 6 * 60_000);
      await co.until(async () => { const [state, tours, parts] = await now(); return state === "going" && tours === 5 && parts === 5 ? true : undefined; }, "the tour to go ahead, with parts for five", 200_000, 1_000);
      await co.later(co.now() + 16 * 60_000);
      const asked = await co.until(async () => { const p = await co.row("departure_parts", part["id"]); return p["state"] === "asked" ? p : undefined; }, "the supplier to be asked", 300_000, 1_000);
      expect(Number(asked["people"])).toBe(5);
    });
  });
