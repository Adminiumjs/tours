/** The money, to the cent and as saves: what a cancel keeps, what a call-off gives back, what a reseller owes, what a part costs. */
import { beforeAll, describe, expect, it } from "vitest";

import { refOf } from "../data/public/doors.ts";
import { companyOn, HOUR, ok, why, type Row } from "../testing/company.ts";
import { ENGINES } from "../testing/contract-harness.ts";
import { waitsFor } from "../testing/waits.ts";

const OWN = refOf("own_booking");
const sums = (row: Row, ...columns: string[]) => columns.map((c) => Number(row[c] ?? 0));

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = companyOn(engine, "money");
    const of = (id: unknown) => co.row("bookings", id);
    let adult: Row = {};
    let child: Row = {};
    /** Two adults at €49 and a child at €29: €127.00 for three places. */
    const program = async (more: Row = {}) => {
      const made = await co.make("programs", { name: `Fjord trip ${String(Math.random()).slice(2, 8)}`, slug: `fjord-${String(Math.random()).slice(2, 10)}`, kind: "boat", minutes: 180, places: 45, minimum: 4, meeting_point_id: co.at.quay["id"], free_hours: 24, part_hours: 6, part_keep: 50, late_keep: 100, tax_rate: "19.00", ...more });
      await co.make("program_texts", { program_id: made["id"], language: "en-US", title: "Fjord trip", short: "Three hours on the water." });
      adult = await co.make("program_prices", { program_id: made["id"], label: "Adult", price: "49.00", seats: 1, is_adult: 1 });
      child = await co.make("program_prices", { program_id: made["id"], label: "Child", price: "29.00", seats: 1, is_adult: 0 });
      return co.set("programs", made["id"], { state: "on_sale" });
    };
    const lines = (adults = 2, children = 1): Row[] => [...(adults > 0 ? [{ price_id: adult["id"], qty: adults }] : []), ...(children > 0 ? [{ price_id: child["id"], qty: children }] : [])];
    let n = 0;
    const party = async (tour: Row, { more = {}, pays = true, book = true, with_ = lines() }: { more?: Row; pays?: boolean; book?: boolean; with_?: Row[] } = {}) => {
      n += 1;
      const seats = with_.reduce((sum, l) => sum + Number(l["qty"]), 0);
      const held = await co.make("bookings", { program_id: tour["program_id"], departure_id: tour["id"], buyer_name: `Party ${String(n)}`, email: `party.${String(n)}.${engine}@day-guests.dev`, language: "en-US", seats, acknowledged: true, ...more }, { booking_lines: with_ }, co.staff.desk.caller);
      if (pays) await co.pays(held);
      if (book) await co.set("bookings", held["id"], { state: "booked" }, co.staff.desk.caller);
      return of(held["id"]);
    };
    const page = async (booking: Row) => co.visitor("link", String((await of(booking["id"]))["link_token"]));
    /** What the office sends back by hand: against the payment it came by. */
    const back = async (booking: Row, amount: string) => {
      const [paid] = (await co.rows("payments")).filter((p) => String(p["booking_id"]) === String(booking["id"]));
      return co.save(co.staff.office.caller, "refunds", { payment_id: paid!["id"], amount, method: "bank", reason: "Cancelled" });
    };
    const callOff = async (tour: Row) => ok(await co.change(co.staff.office.caller, "departures", tour["id"], { state: "called_off", off_cause: "weather", off_text: "A storm.", called_off_at: co.iso(co.now()) }));
    const reaches = (id: unknown, state: string) => co.until(async () => { const r = await of(id); return r["state"] === state ? r : undefined; }, `the booking to be "${state}"`, 130_000, 1_000);
    let fjord: Row = {};
    beforeAll(async () => {
      fjord = await program();
    }, 120_000);
    const departure = (hours: number, more: Row = {}) => co.departure(hours, { program_id: fjord["id"], places: 45, ...more });

    it("two adults and a child: €127.00, three places, the tax inside", async () => {
      const booking = await party(await departure(100));
      expect(sums(booking, "total", "paid", "due", "seats", "adults", "minors")).toEqual([127, 127, 0, 3, 2, 1]);
      const kept = (await co.rows("booking_lines")).filter((l) => String(l["booking_id"]) === String(booking["id"]));
      expect(kept.map((l) => Number(l["amount"])).sort((a, b) => a - b)).toEqual([29, 98]);
      expect(kept.reduce((sum, l) => sum + Number(l["net"]) + Number(l["tax"]), 0)).toBeCloseTo(127, 2);
    });
    it("free until two days before, then 80 percent kept: five hours before, €40 of €200 come back, and no better share is reached", async () => {
      const strict = await program({ free_hours: 48, part_hours: null, late_keep: 80, minimum: 1 });
      const dear = await co.make("program_prices", { program_id: strict["id"], label: "Boat place", price: "200.00", seats: 1, is_adult: 1 });
      const tour = await co.departure(5, { program_id: strict["id"], places: 45 });
      const booking = await party(tour, { with_: [{ price_id: dear["id"], qty: 1 }] });
      const guest = await page(booking);
      for (const state of ["cancelled", "cancelled_part"]) expect((await guest.change(OWN, booking["id"], { state })).status, state).toBeGreaterThanOrEqual(400);
      ok(await guest.change(OWN, booking["id"], { state: "cancelled_late", cancelled_by: "guest" }));
      expect(sums(await of(booking["id"]), "give_back", "kept_total", "earned", "seats_live")).toEqual([40, 160, 160, 0]);
      fjord = await program();
    });
    it("in time everything comes back, later half of it, and what was sent is not owed again", async () => {
      const [early, near] = [await party(await departure(101)), await party(await departure(12))];
      ok(await (await page(early)).change(OWN, early["id"], { state: "cancelled", cancelled_by: "guest" }));
      expect(sums(await of(early["id"]), "give_back", "earned")).toEqual([127, 0]);
      ok(await back(early, "127.00"), 201);
      expect(sums(await of(early["id"]), "give_back", "due")).toEqual([0, 0]);
      const late = await page(near);
      expect((await late.change(OWN, near["id"], { state: "cancelled" })).status).toBeGreaterThanOrEqual(400);
      ok(await late.change(OWN, near["id"], { state: "cancelled_part", cancelled_by: "guest" }));
      expect(sums(await of(near["id"]), "give_back", "earned")).toEqual([63.5, 63.5]);
      ok(await back(near, "63.50"), 201);
      expect(sums(await of(near["id"]), "give_back")).toEqual([0]);
    });
    waitsFor("part-refund", it, "sends the half back by itself on the service it was paid with", async () => {
      const [refund] = await co.rows("refunds");
      expect(refund?.["method"]).toBe("online");
    });
    it("one child fewer: €29 come back; one adult more: €49 to pay", async () => {
      const booking = await party(await departure(102));
      const mine = (await co.rows("booking_lines")).filter((l) => String(l["booking_id"]) === String(booking["id"]));
      const childs = mine.find((l) => Number(l["amount"]) === 29)!;
      ok(await co.staff.desk.caller.delete(`${co.url("booking_lines")}/${String(childs["id"])}`));
      await co.set("bookings", booking["id"], { seats: 2 }, co.staff.desk.caller);
      expect(sums(await of(booking["id"]), "total", "give_back", "not_right")).toEqual([98, 29, 0]);
      ok(await back(booking, "29.00"), 201);
      ok(await co.save(co.staff.desk.caller, "booking_lines", { booking_id: booking["id"], price_id: adult["id"], qty: 1 }), 201);
      await co.set("bookings", booking["id"], { seats: 3 }, co.staff.desk.caller);
      expect(sums(await of(booking["id"]), "total", "due", "give_back", "not_right")).toEqual([147, 49, 0, 0]);
    });
    it("a tour called off earns nothing: the money or a voucher, and who says nothing gets the money", async () => {
      const tour = await departure(103);
      const [asks, silent] = [await party(tour), await party(tour)];
      expect(sums(await co.row("departures", tour["id"]), "booked", "sales")).toEqual([6, 254]);
      await callOff(tour);
      const choosing = await reaches(asks["id"], "to_choose");
      await reaches(silent["id"], "to_choose");
      expect(sums(choosing, "give_back", "voucher_amount", "earned")).toEqual([0, 127, 0]);
      expect(sums(await co.row("departures", tour["id"]), "sales", "booked")).toEqual([0, 0]);
      ok(await (await page(asks)).change(OWN, asks["id"], { state: "money_back" }));
      expect(sums(await of(asks["id"]), "give_back", "earned")).toEqual([127, 0]);
      ok(await back(asks, "127.00"), 201);
      expect(sums(await of(asks["id"]), "give_back")).toEqual([0]);
      await co.later(co.now() + 73 * HOUR);
      for (const who of ["desk", "office"] as const) await co.again(who);
      expect(sums(await reaches(silent["id"], "money_back"), "give_back", "earned")).toEqual([127, 0]);
    });
    it("nobody cancels a tour that is over, and the office can still give money back", async () => {
      const booking = await party(await departure(2));
      await co.later(co.now() + 6 * HOUR);
      for (const who of ["desk", "office"] as const) await co.again(who);
      const guest = await page(booking);
      for (const state of ["cancelled", "cancelled_part", "cancelled_late"]) expect((await guest.change(OWN, booking["id"], { state })).status, state).toBeGreaterThanOrEqual(400);
      ok(await back(booking, "20.00"), 201);
      expect(sums(await of(booking["id"]), "refunded")).toEqual([20]);
    });
    it("a reseller at 15 percent: what they collected, less their share, is ours; what we collected, their share is theirs", async () => {
      const them = await co.make("resellers", { name: "Hotel am Kai", kind: "hotel", code: `KAI${engine.toUpperCase()}`, collects: "them", percent: "15.00", email: "kai@day-guests.dev" });
      const us = await co.make("resellers", { name: "Tourist office", kind: "tourist_office", code: `INFO${engine.toUpperCase()}`, collects: "us", percent: "15.00", email: "info@day-guests.dev" });
      const tour = await departure(104);
      const sold = await party(tour, { more: { way: "reseller", reseller_code: them["code"], reseller_ref: "H-77" }, pays: false, book: false });
      await co.set("bookings", sold["id"], { state: "resold" }, co.staff.desk.caller);
      expect(sums(await of(sold["id"]), "earned", "commission", "to_settle", "give_back", "seats_live")).toEqual([127, 19.05, 107.95, 0, 3]);
      const ours = await party(tour, { more: { way: "reseller", reseller_code: us["code"] } });
      expect(sums(ours, "commission", "to_settle")).toEqual([19.05, 19.05]);
      expect(sums(await co.row("departures", tour["id"]), "sales", "commissions")).toEqual([254, 38.1]);
      // One of them is on a statement already: it is counted against the rest.
      const month = await co.make("reseller_statements", { reseller_id: them["id"], month: "2027-06-01" }, { statement_lines: [{ booking_id: sold["id"], kind: "sale", amount: "107.95" }] }, co.staff.money.caller);
      expect(sums(await of(sold["id"]), "to_settle")).toEqual([0]);
      const twice = await co.save(co.staff.money.caller, "statement_lines", { statement_id: month["id"], booking_id: sold["id"], amount: "1.00" });
      expect(twice.status).toBeGreaterThanOrEqual(400);
      expect((await co.change(co.staff.money.caller, "reseller_statements", month["id"], { state: "sent", total_sent: "100.00" })).status).toBeGreaterThanOrEqual(400);
      ok(await co.change(co.staff.money.caller, "reseller_statements", month["id"], { state: "sent", total_sent: "107.95" }));
      await callOff(tour);
      expect(sums(await of(sold["id"]), "earned", "commission", "to_settle")).toEqual([0, 0, -107.95]);
    });
    it("lunch for eight, a bus for each twenty, a boat at one price for all", async () => {
      const tour = await departure(105);
      // Asked for so many: that is the number they are paid for.
      const part = async ({ people = 8, ...values }: Row) => {
        const made = await co.make("departure_parts", { departure_id: tour["id"], state: "to_ask", ...values }, undefined, co.staff.office.caller);
        return co.set("departure_parts", made["id"], { state: "asked", people }, co.staff.office.caller);
      };
      const lunch = await part({ title: "Lunch", kind: "food", cost_basis: "person", cost: "14.00" });
      const bus = await part({ title: "Bus", kind: "transport", cost_basis: "group", group_of: 20, cost: "300.00", people: 45 });
      expect([...sums(lunch, "cost_now"), ...sums(bus, "cost_now")]).toEqual([112, 900]);
      const boat = await co.set("departure_parts", lunch["id"], { confirmed_cost: "450.00", confirmed_basis: "all" }, co.staff.office.caller);
      expect(sums(boat, "cost_now")).toEqual([450]);
      expect(sums(await co.row("departures", tour["id"]), "parts_cost")).toEqual([1350]);
    });
    it("a guide's €40, €15 an hour and €1 a guest: €95 for two hours and twenty-five guests", async () => {
      await co.set("guides", co.at.jule["id"], { pay_tour: "40.00", pay_hour: "15.00", pay_guest: "1.00" });
      const tour = await departure(1, { guide_id: co.at.jule["id"] });
      const group = await party(tour, { with_: [{ price_id: adult["id"], qty: 25 }] });
      ok(await co.save(co.staff.desk.caller, "arrivals", { booking_id: group["id"], people: 25 }), 201);
      const after = await co.row("departures", tour["id"]);
      expect(sums(after, "came", "hours", "pay", "sales", "profit")).toEqual([25, 2, 95, 1225, 1130]);
    });
    it("thirteen people are too many online, and no matter at the desk", async () => {
      const tour = await departure(106);
      const page_ = await co.visitor();
      const many = await page_.make(refOf("book"), { program_id: tour["program_id"], departure_id: tour["id"], buyer_name: "Large party", email: `large.${engine}@day-guests.dev`, language: "en-US", seats: 13, acknowledged: true }, { booking_lines: [{ price_id: adult["id"], qty: 13 }] });
      expect(many.status).toBeGreaterThanOrEqual(400);
      expect(sums(await party(tour, { with_: [{ price_id: adult["id"], qty: 13 }] }), "seats", "total")).toEqual([13, 637]);
    });
  });
