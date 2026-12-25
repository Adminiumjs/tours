/**
 * Whoever a booking is written for is on file, whichever way it was written: on the desk's page, or by hand in Adminium's
 * own pages. A message to a whole tour, "my data" and "forget me" all go by the file, so each of them reaches everybody.
 */
import { parseStaffConfig } from "@adminiumjs/app-kit/staff";
import { beforeAll, describe, expect, it } from "vitest";

import { refOf } from "../data/public/doors.ts";
import { idOf } from "../data/rows.ts";
import { liveStaff } from "../staff/live.ts";
import type { StaffPort } from "../staff/port.ts";
import { confirm, holdAtDesk, takeAtTill } from "../staff/ports/money.ts";
import { tellAll } from "../staff/ports/calloff.ts";
import { companyOn, DAY, ok, why, type Row } from "../testing/company.ts";
import { ENGINES } from "../testing/contract-harness.ts";

interface Found { data: { found: boolean; sources: { table?: string | null; count: number }[] } }

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = companyOn(engine, "on-file");
    const ports = {} as Record<"desk" | "office", StaffPort>;
    const at = (who: string) => `${who}.${engine}@day-guests.dev`;
    let tour: Row;
    let named = 0;
    const phones = { desk: "+49 431 5550101", hand: "+49 431 5550102" };
    const fresh = (b: Row) => co.row("bookings", b["id"]);
    /** The booking with its guest: a rule ties the two, once the minute is over in which Adminium lets a save be taken back. */
    const tied = (b: Row): Promise<Row> => co.until(async () => (idOf((await fresh(b))["customer_id"]) === null ? undefined : fresh(b)), `the guest of booking ${String(b["id"])}`, 150_000, 500);
    const guestOf = async (b: Row): Promise<Row> => co.row("customers", (await tied(b))["customer_id"]);
    /** At the desk, through the call its page makes. */
    const atDesk = async (who: { email?: string; phone?: string }): Promise<Row> => {
      const held = await holdAtDesk(ports.desk, { tour, name: "Desk Party", language: "en-US", prices: [{ price: co.at.adult, qty: 1 }], note: "A window seat", ...who });
      await takeAtTill(ports.desk, held, `D-${String((named += 1))}`, crypto.randomUUID(), 38);
      return confirm(ports.desk, String(held["id"]));
    };
    /** By hand: the row alone, as Adminium's own form saves it. */
    const byHand = (more: Row): Promise<Row> => co.booked(tour, { adults: 1, more: { note: "A window seat", ...more } });
    const made = {} as Record<"desk" | "deskPhone" | "hand" | "handKnown" | "handPhone", Row>;
    beforeAll(async () => {
      for (const who of ["desk", "office"] as const) {
        const { caller } = co.staff[who];
        const load = async () => parseStaffConfig(ok(await caller.get("/apps/tours/staff/surface-config.json")));
        ports[who] = liveStaff((await load())!, async () => (await load())?.csrfToken ?? null, caller.fetcher());
      }
      tour = await co.departure(4 * 24);
    }, 200_000);

    it("a party booked at the desk is on file from the first save", async () => {
      made.desk = await atDesk({ email: at("Lena"), phone: "0170 0000 11" });
      expect(idOf(made.desk["customer_id"])).not.toBeNull();
      expect(await guestOf(made.desk)).toMatchObject({ email: at("lena"), name: "Desk Party", language: "en-US" });
      made.deskPhone = await atDesk({ phone: phones.desk });
      expect(await guestOf(made.deskPhone)).toMatchObject({ email: null });
      const again = await holdAtDesk(ports.desk, { tour, name: "Lena Again", email: at("lena"), language: "en-US", prices: [{ price: co.at.adult, qty: 1 }] });
      expect(idOf(again["customer_id"])).toBe(idOf(made.desk["customer_id"]));
      await ports.desk.update("bookings", String(again["id"]), { state: "lapsed" }).catch(() => undefined);
    });

    it("so is one written by hand: somebody new, somebody known, and somebody with a phone alone", async () => {
      made.hand = await byHand({ email: at("hanna") });
      expect(await guestOf(made.hand)).toMatchObject({ email: at("hanna") });
      made.handKnown = await byHand({ email: at("lena") });
      expect(idOf((await tied(made.handKnown))["customer_id"])).toBe(idOf(made.desk["customer_id"]));
      made.handPhone = await byHand({ email: null, phone: phones.hand });
      expect(await guestOf(made.handPhone)).toMatchObject({ email: null });
      expect((await co.rows("customers")).filter((c) => c["email"] === at("hanna") || c["email"] === at("lena"))).toHaveLength(2);
    });

    it("money taken before the rule had tied them is the guest's too", async () => {
      const payments = await co.until(async () => {
        const list = (await co.rows("payments")).filter((p) => Object.values(made).some((b) => String(b["id"]) === String(p["booking_id"])));
        return list.every((p) => idOf(p["customer_id"]) !== null) ? list : undefined;
      }, "the guests of the payments", 30_000, 250);
      expect(payments).toHaveLength(5);
      for (const p of payments) expect(String(p["customer_id"])).toBe(String((await fresh({ id: p["booking_id"] }))["customer_id"]));
    });

    it("a message to the whole tour reaches every one of them", async () => {
      await tellAll(ports.office, String(tour["id"]), { kind: "message", subject: "Bring a jacket", body: "It is windy on the water.", byText: false });
      for (const who of ["lena", "hanna"]) await co.until(async () => ((await co.mails(at(who))).some((m) => m.subject.includes("Bring a jacket")) ? true : undefined), `the mail to ${who}`, 130_000, 1_000);
      const told = await co.told("message");
      const all = await Promise.all(Object.values(made).map(fresh));
      expect(new Set(told.map((m) => String(m["customer_id"])))).toEqual(new Set(all.map((b) => String(b["customer_id"]))));
      expect(new Set(told.map((m) => String(m["customer_id"]))).size).toBe(4);
    });

    it("\"my data\" finds what was written by hand, and a guest who signs in sees their bookings", async () => {
      const found = ok(await co.root.post<Found>("/api/v1/privacy/find", { address: at("hanna") })).data;
      expect(found.found).toBe(true);
      expect(JSON.stringify(found.sources)).toContain("bookings");
      expect((await (await co.guest(at("hanna"))).list(refOf("my_bookings"))).map((b) => String(b["ref"]))).toEqual([String((await fresh(made.hand))["ref"])]);
      expect(await (await co.guest(at("lena"))).list(refOf("my_bookings"))).toHaveLength(3);
    });

    it("\"forget me\" reaches every booking of theirs, and no rule puts them back", async () => {
      await co.later(co.now() + 5 * DAY);
      // From Adminium 0.4.17 on a number is asked as an address is, and everybody meant is ticked; before, it had a route of its own.
      const forget = async (asked: { address: string } | { phone: string }) => {
        const confirm = Object.values(asked)[0]!;
        const found = await co.root.post<{ data: { people?: { id: string }[] } }>("/api/v1/privacy/find", asked);
        const people = found.status === 200 ? found.body.data.people : undefined;
        if (people?.length === 0) return;
        const number = "phone" in asked && people === undefined;
        ok(await co.root.post(number ? "/api/v1/privacy/phone/erase" : "/api/v1/privacy/erase", { ...asked, confirm, ...(people === undefined ? {} : { people: people.map((p) => p.id) }) }));
      };
      for (const who of ["hanna", "lena"]) await forget({ address: at(who) });
      for (const phone of Object.values(phones)) await forget({ phone });
      await co.later(co.now() + 20 * 60_000);
      for (const [key, b] of Object.entries(made)) {
        // Name and address stay with the books for as long as the tax office may ask; a wish is no part of them.
        expect((await fresh(b))["note"] ?? null, key).toBeNull();
      }
      expect(JSON.stringify(await co.rows("customers"))).not.toMatch(/hanna|lena|555010/);
    });
  });
