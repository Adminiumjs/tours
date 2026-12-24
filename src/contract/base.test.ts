/** The app installs on each database, whole, and its first booking goes through. */
import { describe, expect, it } from "vitest";

import { companyOn, HOUR, ok, why } from "../testing/company.ts";
import { ENGINES } from "../testing/contract-harness.ts";

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = companyOn(engine, "base");
    it("lists its public doors", async () => {
      const DOORS = { customer: ["programs", "departures", "bookings_availability", "bookings_verified", "requests_verified", "waitlist_verified", "customers_claimed", "payments_verified"], link: ["bookings_claimed", "booking_people_verified_2"], supplier: ["departure_parts_claimed"], waiting: ["waitlist_claimed"] };
      for (const key of ["customer", "link", "supplier", "waiting"] as const) {
        const { data } = ok(await (await co.visitor(key)).ask<{ refs: Record<string, unknown> }>("GET", "config"));
        const refs = Object.keys(data.refs);
        expect(refs, key).toEqual(expect.arrayContaining(DOORS[key].map((d) => `tours_${d}`)));
        // A private link opens its own thing and nothing of the others.
        if (key !== "customer") expect(refs.filter((r) => /(programs|suppliers|guides|resellers|settings)$/.test(r)), key).toEqual([]);
      }
    });
    it("books a party at the desk, and is paid at the till", async () => {
      const tour = await co.departure(48);
      const booked = await co.booked(tour, { adults: 2, children: 1 });
      expect([booked["state"], booked["total"], booked["paid"], booked["seats_live"]].map((v) => (v === "booked" ? v : Number(v)))).toEqual(["booked", 95, 95, 3]);
      expect(Date.parse(String(tour["decide_at"])) - Date.parse(String(tour["starts_at"]))).toBe(-48 * HOUR);
      expect(Number((await co.row("departures", tour["id"]))["booked"])).toBe(3);
    });
  });
