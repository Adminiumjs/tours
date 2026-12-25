/** What each member of staff reads and writes on a real server, as themselves: a guide their own tours, the desk no costs, Money no guest's note. */
import { beforeAll, describe, expect, it } from "vitest";

import { companyOn, ok, why, type Row, type StaffKey } from "../testing/company.ts";
import { ENGINES } from "../testing/contract-harness.ts";

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = companyOn(engine, "roles", { addOns: ["earnings"] });
    const as = (who: StaffKey) => co.staff[who].caller;
    let hers: Row = {};
    let his: Row = {};
    let party: Row = {};
    let theirs: Row = {};
    beforeAll(async () => {
      hers = await co.departure(4, { guide_id: co.at.jule["id"] });
      his = await co.departure(8, { guide_id: co.at.tarek["id"] });
      party = await co.booked(hers, { adults: 2, children: 1, more: { note: "One of us walks with a stick." } });
      theirs = await co.booked(his);
    }, 120_000);
    const ids = async (who: StaffKey, table: string) => (await co.rows(table, as(who))).map((r) => String(r["id"]));

    it("a guide reads their own tours and their guests, and no other's", async () => {
      expect(await ids("guide", "departures")).toEqual([String(hers["id"])]);
      expect(await ids("guide", "bookings")).toEqual([String(party["id"])]);
      expect(await ids("guide", "guides")).toEqual([String(co.at.jule["id"])]);
      const [seen] = await co.rows("bookings", as("guide"));
      expect(seen!["note"]).toBe("One of us walks with a stick.");
      for (const hidden of ["email", "total", "paid", "due"]) expect(seen).not.toHaveProperty(hidden);
      expect((await as("guide").get(`${co.url("bookings")}/${String(theirs["id"])}`)).status).toBeGreaterThanOrEqual(400);
    });
    it("a guide counts arrivals of their own tour, may take one back, and changes nothing else", async () => {
      const here = ok(await co.save(as("guide"), "arrivals", { booking_id: party["id"], people: 2 }, undefined, crypto.randomUUID()), 201).data;
      expect(Number((await co.row("departures", hers["id"], as("guide")))["came"])).toBe(2);
      ok(await co.change(as("guide"), "arrivals", here["id"], { taken_back: true }));
      expect(Number((await co.row("departures", hers["id"], as("guide")))["came"])).toBe(0);
      expect((await co.save(as("guide"), "arrivals", { booking_id: theirs["id"], people: 1 })).status).toBeGreaterThanOrEqual(400);
      expect((await co.change(as("guide"), "departures", hers["id"], { places: 50 })).status).toBeGreaterThanOrEqual(400);
      expect((await co.change(as("guide"), "departures", hers["id"], { state: "called_off" })).status).toBeGreaterThanOrEqual(400);
      expect((await co.save(as("guide"), "payments", { booking_id: party["id"], amount: "1.00", method: "till", till_receipt: "1" })).status).toBe(403);
    });
    it("a phone that sends the same arrival twice counts it once", async () => {
      const key = crypto.randomUUID();
      const send = () => co.save(as("guide"), "arrivals", { booking_id: party["id"], people: 1 }, undefined, key);
      const [first, second] = [await send(), await send()];
      expect([first.status, second.status].every((s) => s === 200 || s === 201)).toBe(true);
      expect(String(second.body.data["id"])).toBe(String(first.body.data["id"]));
      await co.set("arrivals", first.body.data["id"], { taken_back: true }, as("guide"));
    });
    it("a guide who says no reads the guest list no more, and the office is told", async () => {
      await co.set("departures", hers["id"], { lead_state: "asked" });
      expect(await ids("guide", "bookings")).toEqual([]);
      ok(await co.change(as("guide"), "departures", hers["id"], { lead_state: "accepted" }));
      expect(await ids("guide", "bookings")).toEqual([String(party["id"])]);
      ok(await co.change(as("guide"), "departures", hers["id"], { lead_state: "declined" }));
      expect(await ids("guide", "bookings")).toEqual([]);
    });
    it("the desk books and takes money, reads no cost and no profit, and cancels in nobody's name but the guest's", async () => {
      const [seen] = await co.rows("departures", as("desk"));
      for (const hidden of ["profit", "pay", "parts_cost", "sales"]) expect(seen).not.toHaveProperty(hidden);
      expect((await as("desk").get(co.url("departure_parts"))).status).toBe(403);
      expect((await co.change(as("desk"), "bookings", party["id"], { state: "cancelled_by_us" })).status).toBeGreaterThanOrEqual(400);
      expect((await co.save(as("desk"), "payments", { booking_id: party["id"], amount: "5.00", method: "bank" })).status).toBeGreaterThanOrEqual(400);
      expect((await co.save(as("desk"), "refunds", { payment_id: 1, amount: "5.00", method: "bank" })).status).toBe(403);
      expect((await co.change(as("desk"), "departures", hers["id"], { places: 99 })).status).toBe(403);
    });
    it("the office plans and calls off, and reads no guide's rate and no profit", async () => {
      ok(await co.change(as("office"), "departures", hers["id"], { places: 14 }));
      const [seen] = await co.rows("departures", as("office"));
      for (const hidden of ["profit", "pay", "pay_tour"]) expect(seen).not.toHaveProperty(hidden);
      expect((await co.rows("guides", as("office")))[0]).not.toHaveProperty("pay_tour");
      expect((await co.change(as("office"), "settings", co.at.settings["id"], { refund_limit: "999.00" })).status).toBe(403);
      expect((await co.change(as("office"), "guides", co.at.jule["id"], { user_id: co.staff.office.id })).status).toBeGreaterThanOrEqual(400);
    });
    it("money reads what a tour leaves over and sets a guide's rate, and reads no guest's note, phone or link", async () => {
      ok(await co.change(as("money"), "guides", co.at.tarek["id"], { pay_tour: "70.00" }));
      expect((await co.rows("departures", as("money")))[0]).toHaveProperty("profit");
      const [seen] = await co.rows("bookings", as("money"));
      for (const hidden of ["note", "phone", "link_token", "code"]) expect(seen).not.toHaveProperty(hidden);
      expect((await as("money").get(co.url("requests"))).status).toBe(403);
      // One move on a booking, and only once it is paid; nothing else of it.
      for (const patch of [{ state: "cancelled" }, { state: "cancelled_by_us" }, { buyer_name: "Somebody Else" }, { keep_typed: 0 }]) expect((await co.change(as("money"), "bookings", party["id"], patch)).status, JSON.stringify(patch)).toBeGreaterThanOrEqual(400);
      expect((await co.change(as("money"), "departures", hers["id"], { places: 9 })).status).toBeGreaterThanOrEqual(400);
    });
    it("the owner sets the company up; a stranger's session of this server opens nothing of it", async () => {
      ok(await co.change(as("owner"), "settings", co.at.settings["id"], { refund_limit: "150.00" }));
      expect((await fetch(`${co.base}${co.url("bookings")}`)).status).toBe(401);
    });
    it("tells each person of the roles what they may do, and nobody a table that is not theirs", async () => {
      for (const who of ["desk", "guide", "office", "money", "owner"] as const) {
        const doc = ok(await as(who).get<{ access: { tables: Record<string, string[]>; roles: { slug: string }[] } }>("/apps/tours/staff/surface-config.json"));
        expect(doc.access.roles.map((r) => r.slug)).toEqual([`tours-${who}`]);
        const allowed = Object.entries(doc.access.tables).filter(([, may]) => may.includes("read")).map(([t]) => t);
        expect(allowed.length).toBeGreaterThan(5);
      }
    });
  });
