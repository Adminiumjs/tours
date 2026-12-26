/**
 * The desk and the money on a real Adminium, through the calls the screens make and as the people who make them: a queue at
 * the desk, a private tour offered, money that comes twice, late or in parts, money that goes back, a month with a reseller.
 */
import { readFileSync } from "node:fs";

import { parseStaffConfig } from "@adminiumjs/app-kit/staff";
import { beforeAll, describe, expect, it } from "vitest";

import { refOf } from "../data/public/doors.ts";
import { exact, stepsOf } from "../data/public/booking.ts";
import { idOf, num } from "../data/rows.ts";
import { digitsOf, rounded, tidy } from "../i18n/format.ts";
import { liveStaff } from "../staff/live.ts";
import { refusalOf, type StaffPort } from "../staff/port.ts";
import { callOff, owedOf as owedOfTour } from "../staff/ports/calloff.ts";
import {
  agreeStatement, awaited, codeFor, confirm, declineRequest, drawInvoice, findPayments, giveBack, linksOfToday, linkUntil, lowerKept, mayChangeWay, moneyIsHere, moreTime, newSale, noteTransfer, readDesk, readOwed, readRequest, readStatements, receiptUsed, roomOf,
  saleOfLine, saveReseller, sellAtTill, sellForReseller, sendOffer, sendPayLink, sendStatement, settleStatement, takeBackOffer, voidPayment, writeRequest, type DeskParty, type OfferDraft, type Statement,
} from "../staff/ports/money.ts";
import { cancelByUs } from "../staff/ports/office.ts";
import { companyOn, DAY, HOUR, ok, why, type Row, type StaffKey } from "../testing/company.ts";
import { ENGINES } from "../testing/contract-harness.ts";

const OWN = refOf("own_booking");
const sums = (row: Row | null, ...columns: string[]) => columns.map((c) => Number(row?.[c] ?? 0));
/** Whether the app says how an invoice is filled from a booking: without that the add-on has nothing to draw from. */
const DRAWN = (JSON.parse(readFileSync(process.env["CONTRACT_MANIFEST"] ?? new URL("../../manifest.json", import.meta.url), "utf8")) as { documents?: unknown[] }).documents !== undefined;
const lost = () => new TypeError("fetch failed");

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = companyOn(engine, "desk-money", { online: true, addOns: ["invoices"] });
    // `trial`: somebody who tries paying out. What they sell is paid on the service that is only rehearsed, for no money.
    const ports = {} as Record<StaffKey | "trial", StaffPort>;
    const of = (id: unknown) => co.row("bookings", id);
    let fjord: Row;
    let adult: Row;
    let child: Row;
    let n = 0;
    /** Two adults at €49 and a child at €29. */
    const family = (tour: Row, more: Partial<DeskParty> = {}): DeskParty => {
      n += 1;
      return { tour, name: `Party ${String.fromCharCode(65 + (n % 26), 65 + (Math.floor(n / 26) % 26))}`, email: `party.${String(n)}.${engine}@day-guests.dev`, language: "en-US", prices: [{ price: adult, qty: 2 }, { price: child, qty: 1 }], ...more };
    };
    const departure = (hours: number, more: Row = {}) => co.departure(hours, { program_id: fjord["id"], places: 45, ...more });
    const receipt = () => `K-${String((n += 1))}`;
    const linkOf = async (id: unknown) => String((await of(id))["link_token"]);
    const offered = async (tour: Row, more: Partial<DeskParty> = {}) => sendPayLink(ports.trial, family(tour, more), linkUntil(ports.trial, tour, 2)!.until, newSale());
    const online = async (tour: Row): Promise<Row> => {
      const booking = await offered(tour);
      await (await co.checkout("link", OWN, booking["id"], await linkOf(booking["id"]))).finish();
      return reaches(booking["id"], "booked");
    };
    const reaches = (id: unknown, state: string) => co.until(async () => { const r = await of(id); return r["state"] === state ? r : undefined; }, `booking ${String(id)} to be "${state}"`, 130_000, 500);
    const cancels = async (id: unknown, state: string) => ok(await (await co.visitor("link", await linkOf(id))).change(OWN, id, { state, cancelled_by: "guest" }));
    /** The same port with one call that never gets its answer, though Adminium had it. */
    const deaf = (port: StaffPort, table: string, before = false): StaffPort => {
      let done = false;
      return {
        ...port,
        save: async (t, values, more) => {
          if (t !== table || done) return port.save(t, values, more);
          done = true;
          if (!before) await port.save(t, values, more);
          throw lost();
        },
      };
    };
    /** The page as somebody opens it, signed in. */
    const opens = async (who: StaffKey | "trial") => {
      const caller = who === "trial" ? co.root : co.staff[who].caller;
      const load = async () => parseStaffConfig(ok(await caller.get("/apps/tours/staff/surface-config.json")));
      ports[who] = { ...liveStaff((await load())!, async () => (await load())?.csrfToken ?? null, caller.fetcher()), now: co.now };
    };

    beforeAll(async () => {
      for (const who of ["desk", "office", "money", "owner", "guide", "trial"] as const) await opens(who);
      const made = await co.make("programs", { name: "Fjord trip", slug: "fjord-trip", kind: "boat", minutes: 180, places: 45, minimum: 4, meeting_point_id: co.at.quay["id"], free_hours: 24, part_hours: 6, tax_rate: "19.00" });
      await co.make("program_texts", { program_id: made["id"], language: "en-US", title: "Fjord trip", short: "Three hours on the water." });
      await co.make("program_parts", { program_id: made["id"], title: "Fish rolls", kind: "food", cost_basis: "person", cost: "6.50" });
      adult = await co.make("program_prices", { program_id: made["id"], label: "Adult", price: "49.00", seats: 1, is_adult: 1 });
      child = await co.make("program_prices", { program_id: made["id"], label: "Child", price: "29.00", seats: 1, is_adult: 0 });
      fjord = await co.set("programs", made["id"], { state: "on_sale" });
    }, 200_000);

    // ── the desk ──
    it("sends a link to pay: two hours, one mail, and a second press is the same booking", async () => {
      const tour = await departure(80);
      const [what, sale] = [family(tour), newSale()];
      const { until } = linkUntil(ports.desk, tour, 2)!;
      const booking = await sendPayLink(ports.desk, what, until, sale);
      expect(booking).toMatchObject({ state: "offered", way: "desk" });
      expect(sums(await of(booking["id"]), "total", "due", "seats", "seats_live")).toEqual([127, 127, 3, 3]);
      expect(Math.abs(Date.parse(String(booking["offer_until"])) - co.now() - 2 * HOUR)).toBeLessThan(30_000);
      expect(idOf((await sendPayLink(ports.desk, what, until, sale))["id"])).toBe(idOf(booking["id"]));
      await co.until(async () => ((await co.told("offer", { booking_id: booking["id"] })).length === 1 ? true : undefined), "the mail with the link", 60_000);
      expect((await linksOfToday(ports.desk)).map((b) => idOf(b["id"]))).toContain(idOf(booking["id"]));
    });
    it("a link that is paid books, with nobody at the desk", async () => {
      const booking = await offered(await departure(80));
      await (await co.checkout("link", OWN, booking["id"], await linkOf(booking["id"]))).finish();
      expect(sums(await reaches(booking["id"], "booked"), "paid", "due", "give_back")).toEqual([127, 0, 0]);
    });
    it("never lets a link outlive the end of booking", async () => {
      const tour = await departure(3);
      const link = linkUntil(ports.desk, tour, 2)!;
      expect(link.closes).toBe(true);
      expect(Date.parse(link.until)).toBe(Date.parse(String(tour["sales_close_at"])));
      expect(linkUntil(ports.desk, await departure(1), 2)).toBeNull();
    });
    it("sells at the till, on file as a guest at the source; an answer that is lost costs nobody twice", async () => {
      const tour = await departure(81);
      const [what, sale, number] = [family(tour), newSale(), receipt()];
      // First the booking's answer is lost, then the payment's.
      await expect(sellAtTill(deaf(ports.desk, "bookings"), what, number, sale)).rejects.toThrow("fetch failed");
      await expect(sellAtTill(deaf(ports.desk, "payments"), what, number, sale)).rejects.toThrow("fetch failed");
      const booking = await sellAtTill(ports.desk, what, number, sale);
      expect(booking["state"]).toBe("booked");
      const mine = (await co.rows("bookings")).filter((b) => b["email"] === what.email);
      expect(mine).toHaveLength(1);
      expect(idOf(mine[0]!["customer_id"])).not.toBeNull();
      expect(sums(await of(booking["id"]), "paid", "due", "give_back")).toEqual([127, 0, 0]);
      expect((await receiptUsed(ports.desk, number))?.name).toBe(what.name);
      expect(await receiptUsed(ports.desk, `${number}9`)).toBeNull();
      expect((await findPayments(ports.money, number)).map((p) => p["booking_id"]).map(String)).toEqual([String(booking["id"])]);
    });
    it("frees the places of a first try when the party is another one by the second", async () => {
      const tour = await departure(82);
      const [what, sale] = [family(tour), newSale()];
      await expect(sellAtTill(deaf(ports.desk, "payments", true), what, receipt(), sale)).rejects.toThrow("fetch failed");
      const first = idOf(sale.booking?.["id"]);
      const booking = await sellAtTill(ports.desk, { ...what, prices: [{ price: adult, qty: 2 }] }, receipt(), sale);
      expect(idOf(booking["id"])).not.toBe(first);
      expect(sums(await of(booking["id"]), "paid", "seats")).toEqual([98, 2]);
      await co.until(async () => ((await of(first))["state"] === "lapsed" ? true : undefined), "the places of the first try to be free", 130_000, 1_000);
    });
    it("two desks sell the last places at once: one of them gets them", async () => {
      const tour = await departure(83, { places: 4 });
      const both = await Promise.allSettled([sellAtTill(ports.desk, family(tour), receipt(), newSale()), sellAtTill(ports.office, family(tour), receipt(), newSale())]);
      expect(both.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect(refusalOf(both.find((r) => r.status === "rejected")!.reason)?.code).toMatch(/^CAPACITY/);
      expect(sums(await co.row("departures", tour["id"]), "booked")).toEqual([3]);
    });
    it("uses the places kept for booking sites, and lowers them afterwards", async () => {
      const tour = await departure(84, { places: 6 });
      const kept = await co.make("bookings", { program_id: fjord["id"], departure_id: tour["id"], way: "kept", state: "kept", seats: 4 }, undefined, co.staff.office.caller);
      const list = await readDesk(ports.desk, new Date(Date.parse(String(tour["starts_at"]))).toISOString().slice(0, 10));
      expect(roomOf(list.tours.find((t) => String(t["id"]) === String(tour["id"]))!, list.kept)).toEqual({ free: 2, kept: 4 });
      const booking = await sellAtTill(ports.desk, family(tour), receipt(), newSale());
      expect(booking["state"]).toBe("booked");
      await lowerKept(ports.desk, kept, 3);
      const after = await readDesk(ports.desk, new Date(Date.parse(String(tour["starts_at"]))).toISOString().slice(0, 10));
      expect(roomOf(after.tours.find((t) => String(t["id"]) === String(tour["id"]))!, after.kept)).toEqual({ free: 0, kept: 3 });
      // Somebody else lowered them in the meantime: said, and not written over.
      expect(refusalOf(await lowerKept(ports.desk, kept, 2).catch((e: unknown) => e))?.code).toBe("ROW_CHANGED");
      // The last ones too: then nothing is kept any more.
      await lowerKept(ports.desk, await of(kept["id"]), 0);
      expect((await of(kept["id"]))["state"]).toBe("let_go");
    });
    it("a wrong payment no longer counts, and the place can be paid again", async () => {
      const booking = await sellAtTill(ports.desk, family(await departure(85)), receipt(), newSale());
      const [payment] = (await co.rows("payments")).filter((p) => String(p["booking_id"]) === String(booking["id"]));
      await voidPayment(ports.money, String(payment!["id"]), "Typed twice");
      expect(sums(await of(booking["id"]), "paid", "due")).toEqual([0, 127]);
      expect(refusalOf(await voidPayment(ports.money, String(payment!["id"]), "Again").catch((e: unknown) => e))?.code).toBe("ROW_CHANGED");
    });

    // ── a link that is paid twice, late, or for nothing ──
    it("pressed twice, a link is paid once", async () => {
      const booking = await offered(await departure(86));
      const link = await linkOf(booking["id"]);
      const [one, two] = [await co.checkout("link", OWN, booking["id"], link), await co.checkout("link", OWN, booking["id"], link)];
      await one.finish();
      await two.finish();
      expect(sums(await reaches(booking["id"], "booked"), "paid", "give_back")).toEqual([127, 0]);
    });
    it("paid at the till and online at the same moment: booked once, and nothing more is taken", async () => {
      const booking = await offered(await departure(86));
      const pay = await co.checkout("link", OWN, booking["id"], await linkOf(booking["id"]));
      await co.pays(booking);
      await confirm(ports.desk, String(booking["id"]));
      await pay.finish();
      expect(sums(await of(booking["id"]), "paid", "give_back", "seats_live")).toEqual([127, 0, 3]);
    });
    it("a second sum that did arrive is owed", async () => {
      const booking = await sellAtTill(ports.desk, family(await departure(86)), receipt(), newSale());
      await noteTransfer(ports.money, String(booking["id"]), 127, crypto.randomUUID());
      expect(sums(await of(booking["id"]), "paid", "give_back", "seats_live")).toEqual([254, 127, 3]);
      expect((await readOwed(ports.money)).owed.find((o) => String(o.booking["id"]) === String(booking["id"]))?.owed).toBe(127);
    });
    it("paid when the tour was called off already: nobody comes, and the money stands on the list", async () => {
      const tour = await departure(87);
      const booking = await offered(tour);
      const pay = await co.checkout("link", OWN, booking["id"], await linkOf(booking["id"]));
      await callOff(ports.office, String(tour["id"]), "weather", "A storm.");
      await pay.finish();
      // Booked on a tour that is off: Adminium asks at once whether they want the money or a voucher, and gives them the time.
      const now = await reaches(booking["id"], "to_choose");
      expect(sums(now, "paid", "earned", "seats_live")).toEqual([127, 0, 0]);
      ok(await (await co.visitor("link", await linkOf(booking["id"]))).change(OWN, booking["id"], { state: "money_back" }));
      // Paid online, so Adminium sends it back: seen on the list, and nobody is asked to send it a second time.
      const list = await readOwed(ports.money);
      expect(list.owed.map((o) => String(o.booking["id"]))).not.toContain(String(booking["id"]));
      expect([...list.alone.map((o) => String(o.booking["id"])), ...list.onWay.map((r) => String(r["booking_id"]))]).toContain(String(booking["id"]));
      await co.until(async () => (sums(await of(booking["id"]), "refunded", "give_back").join() === "127,0" ? true : undefined), "the money to go back", 60_000);
    });

    // ── money that goes back ──
    it("half is kept: €63.50 stay owed until somebody sent them, once", async () => {
      const booking = await sellAtTill(ports.desk, family(await departure(12)), receipt(), newSale());
      await cancels(booking["id"], "cancelled_part");
      const entry = (await readOwed(ports.money)).owed.find((o) => String(o.booking["id"]) === String(booking["id"]))!;
      expect(entry.owed).toBe(63.5);
      const mine = new Set<string>();
      const back = (port: StaffPort) => giveBack(port, String(booking["id"]), 63.5, false, "Cancelled late", entry.refunds, mine);
      await expect(back(deaf(ports.money, "refunds"))).rejects.toThrow("fetch failed");
      await back(ports.money);
      expect((await co.rows("refunds")).filter((r) => String(r["booking_id"]) === String(booking["id"]))).toHaveLength(1);
      expect(sums(await of(booking["id"]), "give_back", "earned", "refunded")).toEqual([0, 63.5, 63.5]);
      // Somebody who still sees the old page is stopped.
      expect(refusalOf(await giveBack(ports.owner, String(booking["id"]), 63.5, false, "", entry.refunds, new Set()).catch((e: unknown) => e))?.code).toBe("ROW_CHANGED");
      expect((await readOwed(ports.money)).owed.map((o) => String(o.booking["id"]))).not.toContain(String(booking["id"]));
    });
    it("a part of what was paid online goes back by itself, the same way, once; what came at the till too somebody sends", async () => {
      const mine = async (b: Row) => (await co.rows("refunds")).filter((r) => String(r["booking_id"]) === String(b["id"]));
      const sent = (b: Row) => co.until(async () => (await mine(b)).find((r) => ["pending", "done"].includes(String(r["refund_state"]))), "the refund to be sent", 60_000);
      const booking = await online(await departure(12.2));
      await cancels(booking["id"], "cancelled_part");
      expect((await readOwed(ports.money)).owed.map((o) => String(o.booking["id"]))).not.toContain(String(booking["id"]));
      const refund = await sent(booking);
      expect([refund["method"], Number(refund["amount"]), String(refund["provider_ref"]).length > 5]).toEqual(["online", 63.5, true]);
      expect(sums(await of(booking["id"]), "refunded", "earned", "give_back")).toEqual([63.5, 63.5, 0]);
      // Cancelled by the office, which keeps a fifth: the same way.
      const ours = await online(await departure(91));
      await cancelByUs(ports.office, await of(ours["id"]), 20);
      expect(Number((await sent(ours))["amount"])).toBe(101.6);
      expect(sums(await of(ours["id"]), "give_back", "earned")).toEqual([0, 25.4]);
      // One more came along and paid at the till: Adminium gives back what came online, and the rest is on the list.
      const both = await online(await departure(92));
      await co.save(co.staff.desk.caller, "booking_lines", { booking_id: both["id"], price_id: adult["id"], qty: 1 });
      await co.set("bookings", both["id"], { seats: 4 }, co.staff.desk.caller);
      await co.pays(both);
      await cancels(both["id"], "cancelled");
      expect(Number((await sent(both))["amount"])).toBe(127);
      const entry = (await readOwed(ports.money)).owed.find((o) => String(o.booking["id"]) === String(both["id"]));
      expect([entry?.owed, (await mine(both)).length]).toEqual([49, 1]);
    });
    it("one that fails is owed again until it is sent another way", async () => {
      const booking = await sellAtTill(ports.desk, family(await departure(90)), receipt(), newSale());
      await cancels(booking["id"], "cancelled");
      const [payment] = (await co.rows("payments")).filter((p) => String(p["booking_id"]) === String(booking["id"]));
      // The service knows no such payment, as with an account that was closed.
      await ports.money.save("refunds", { payment_id: payment!["id"], amount: "127.00", method: "online", reason: "Cancelled" });
      await co.until(async () => (await co.rows("refunds")).find((r) => String(r["booking_id"]) === String(booking["id"]) && r["refund_state"] === "not-sent"), "the refund to fail", 60_000);
      const entry = (await readOwed(ports.money)).owed.find((o) => String(o.booking["id"]) === String(booking["id"]));
      expect(entry?.owed).toBe(127);
      await giveBack(ports.money, String(booking["id"]), 127, false, "By transfer", entry!.refunds, new Set());
      expect((await readOwed(ports.money)).owed.map((o) => String(o.booking["id"]))).not.toContain(String(booking["id"]));
    });

    it("a tour called off with everybody on it: the page of the call-off and the list of payments say the same, to the cent", async () => {
      const tour = await departure(91);
      const id = String(tour["id"]);
      const [them, us] = await Promise.all((["them", "us"] as const).map((collects) =>
        saveReseller(ports.money, null, { name: `Harbour ${collects}`, kind: "hotel", email: `off.${collects}.${engine}@day-guests.dev`, language: "en-US", collects, percent: 15, code: codeFor(`Off ${collects} ${engine}`, []), active: true })));
      const till = await sellAtTill(ports.desk, family(tour), receipt(), newSale());
      const refused = await sellAtTill(ports.desk, family(tour), receipt(), newSale());
      const web = await online(tour);
      const theirs = await sellForReseller(ports.desk, family(tour, { email: null, reseller: { code: String(them!["code"]), ref: "HI-90" } }), newSale());
      const ours = await sellAtTill(ports.desk, family(tour, { reseller: { code: String(us!["code"]) } }), receipt(), newSale());
      const part = await offered(tour);
      await noteTransfer(ports.money, String(part["id"]), 50, crypto.randomUUID());
      const late = await sellAtTill(ports.desk, family(tour), receipt(), newSale());
      await cancels(late["id"], "cancelled");
      const both = async () => {
        const [page, list] = [await owedOfTour(ports.office, id), await readOwed(ports.money)];
        const here = list.owed.filter((o) => String(o.booking["departure_id"]) === id).map((o) => [String(o.booking["id"]), o.owed]);
        const said = page.filter((o) => !o.byItself).map((o) => [String(o.booking["id"]), o.amount]);
        expect(said.sort()).toEqual(here.sort());
        return { owed: Object.fromEntries(said) as Record<string, number>, stuck: page.filter((o) => o.stuck).map((o) => String(o.booking["id"])) };
      };
      expect((await both()).owed).toEqual({ [String(late["id"])]: 127 });
      await callOff(ports.office, id, "weather", "A storm.");
      for (const b of [till, refused, web, ours]) await reaches(b["id"], "to_choose");
      // Whoever has paid a part chooses as everybody does, within five minutes.
      await co.later(co.now() + 6 * 60_000);
      await reaches(part["id"], "to_choose");
      // Whoever may still choose is owed nothing yet.
      expect((await both()).owed).toEqual({ [String(late["id"])]: 127 });
      for (const b of [till, refused, web, ours, part]) ok(await (await co.visitor("link", await linkOf(b["id"]))).change(OWN, b["id"], { state: "money_back" }));
      const rest = { [String(late["id"])]: 127, [String(part["id"])]: 50, [String(till["id"])]: 127, [String(refused["id"])]: 127, [String(ours["id"])]: 127 };
      expect((await both()).owed).toEqual(rest);
      // What was paid online went back by itself; the reseller who collected gives its own guest the money.
      await co.until(async () => (sums(await of(web["id"]), "refunded", "give_back").join() === "127,0" ? true : undefined), "the money of the guest who paid online", 60_000);
      expect(sums(await of(theirs["id"]), "give_back", "earned", "to_settle")).toEqual([0, 0, 0]);
      // A refund the service turns down has given nobody anything, on either page and in the booking itself.
      const [payment] = (await co.rows("payments")).filter((p) => String(p["booking_id"]) === String(refused["id"]));
      await ports.money.save("refunds", { payment_id: payment!["id"], amount: "127.00", method: "online", reason: "Called off" });
      await co.until(async () => (await co.rows("refunds")).find((r) => String(r["booking_id"]) === String(refused["id"]) && r["refund_state"] === "not-sent"), "the refund to fail", 60_000);
      expect(sums(await of(refused["id"]), "refunded", "give_back")).toEqual([0, 127]);
      expect(await both()).toEqual({ owed: rest, stuck: [String(refused["id"])] });
      // Half of one is sent: both pages say the other half.
      const entry = (await readOwed(ports.money)).owed.find((o) => String(o.booking["id"]) === String(till["id"]))!;
      await giveBack(ports.money, String(till["id"]), 63.5, false, "Called off", entry.refunds, new Set());
      expect((await both()).owed).toEqual({ ...rest, [String(till["id"])]: 63.5 });
      for (const [booking, sum] of Object.entries({ ...rest, [String(till["id"])]: 63.5 })) {
        const open = (await readOwed(ports.money)).owed.find((o) => String(o.booking["id"]) === booking)!;
        await giveBack(ports.money, booking, sum, false, "Called off", open.refunds, new Set());
      }
      expect((await both()).owed).toEqual({});
      expect(sums(await co.row("departures", id), "sales")).toEqual([0]);
    });

    // ── a private tour ──
    const asked = (people = 28, days = 6) => writeRequest(ports.desk, { program_id: fjord["id"], buyer_name: "School by the Wall", email: `school.${String((n += 1))}.${engine}@day-guests.dev`, phone: null, language: "en-US", people, wish_on: co.iso(co.now() + days * DAY).slice(0, 10), wish_on_2: null, note: "Ten years old." });
    const draft = async (request: Row, more: Partial<OfferDraft> = {}): Promise<OfferDraft> => ({
      page: (await readRequest(ports.office, String(request["id"])))!, day: String(request["wish_on"]).slice(0, 10), vehicle: null, language: "en-US", price: 480, label: "Group of 28", note: "Two groups.", until: co.iso(co.now() + 48 * HOUR), payBy: null,
      groups: [{ starts: "09:00", people: 14, guide: co.at.jule }, { starts: "09:30", people: 14, guide: co.at.tarek }], ...more,
    });
    it("a school of 28: one offer for two groups, paid by transfer in two parts, booked", async () => {
      const request = await asked();
      expect(idOf(request["customer_id"])).not.toBeNull();
      const plan = await draft(request, { payBy: co.iso(co.now() + 5 * DAY) });
      // The last step breaks: the tour that was made is used by the next try.
      await expect(sendOffer(deaf(ports.office, "bookings", true), plan)).rejects.toThrow("fetch failed");
      const half = (await readRequest(ports.office, String(request["id"])))!;
      expect([half.request["state"], half.offer]).toEqual(["offered", null]);
      const offer = await sendOffer(ports.office, await draft(half.request, { payBy: co.iso(co.now() + 5 * DAY) }));
      const page = (await readRequest(ports.office, String(request["id"])))!;
      expect((await co.rows("departures")).filter((d) => String(d["request_id"]) === String(request["id"]))).toHaveLength(1);
      expect(page.tour).toMatchObject({ private: 1 });
      expect(Date.parse(String(page.tour!["ends_at"])) - Date.parse(String(page.tour!["starts_at"]))).toBe(210 * 60_000);
      expect(page.helpers.map((h) => idOf(h["guide_id"]))).toEqual([idOf(co.at.tarek["id"])]);
      expect(sums(await of(offer["id"]), "total", "seats", "not_right", "wrong_tour")).toEqual([480, 28, 0, 0]);
      expect(await sendOffer(ports.owner, plan).then(() => null, (e: unknown) => refusalOf(e)?.code)).toBe("ROW_CHANGED");
      ok(await (await co.visitor("link", await linkOf(offer["id"]))).change(OWN, offer["id"], { state: "awaiting_transfer" }));
      expect((await awaited(ports.money)).map((b) => String(b["id"]))).toContain(String(offer["id"]));
      const part = await moneyIsHere(ports.money, await of(offer["id"]), 200, crypto.randomUUID());
      expect([part["state"], Number(part["due"])]).toEqual(["awaiting_transfer", 280]);
      const [key, before] = [crypto.randomUUID(), await of(offer["id"])];
      const whole = await moneyIsHere(ports.office, before, 280, key);
      expect(whole["state"]).toBe("booked");
      expect(sums(await of(offer["id"]), "paid", "due")).toEqual([480, 0]);
      await co.until(async () => ((await co.row("requests", request["id"]))["state"] === "booked" ? true : undefined), "the request to be booked", 60_000);
    });
    it("whoever keeps the books notes a transfer, and the office books it", async () => {
      const request = await asked(10, 7);
      const offer = await sendOffer(ports.office, await draft(request, { groups: [{ starts: "09:00", people: 10, guide: co.at.jule }], note: null, payBy: co.iso(co.now() + 5 * DAY) }));
      ok(await (await co.visitor("link", await linkOf(offer["id"]))).change(OWN, offer["id"], { state: "awaiting_transfer" }));
      const noted = await moneyIsHere(ports.money, await ports.money.row("bookings", String(offer["id"])) ?? {}, 480, crypto.randomUUID());
      expect(num(noted["due"])).toBe(0);
      if (noted["state"] !== "booked") await confirm(ports.office, String(offer["id"]));
      expect((await of(offer["id"]))["state"]).toBe("booked");
    });
    it("no transfer where nobody allowed one", async () => {
      const offer = await sendOffer(ports.office, await draft(await asked(10, 8), { groups: [{ starts: "09:00", people: 10, guide: co.at.jule }], note: null }));
      expect((await (await co.visitor("link", await linkOf(offer["id"]))).change(OWN, offer["id"], { state: "awaiting_transfer" })).status).toBeGreaterThanOrEqual(400);
    });
    it("two people answer one request at once: one offer, one tour", async () => {
      const request = await asked(10, 9);
      const plan = await draft(request, { groups: [{ starts: "09:00", people: 10, guide: co.at.jule }], note: null });
      const both = await Promise.allSettled([sendOffer(ports.office, plan), sendOffer(ports.owner, plan)]);
      expect(both.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect((await co.rows("bookings")).filter((b) => String(b["request_id"]) === String(request["id"]))).toHaveLength(1);
      expect((await co.rows("departures")).filter((b) => String(b["request_id"]) === String(request["id"]))).toHaveLength(1);
    });
    it("an offer taken back frees the guide, and can be made again; no is said in words", async () => {
      const request = await asked(10, 10);
      const one = { groups: [{ starts: "09:00", people: 10, guide: co.at.jule }], note: null };
      const offer = await sendOffer(ports.office, await draft(request, one));
      const later = co.iso(Date.parse(String(offer["offer_until"])) + DAY);
      expect(Date.parse(String((await moreTime(ports.office, offer, later))["offer_until"]))).toBe(Date.parse(later));
      await takeBackOffer(ports.office, (await readRequest(ports.office, String(request["id"])))!);
      const after = await co.until(async () => { const p = await readRequest(ports.office, String(request["id"])); return p?.request["state"] === "lapsed" ? p : undefined; }, "the request to be open again", 60_000);
      expect(after.tour?.["state"]).toBe("called_off");
      const second = await sendOffer(ports.office, await draft(after.request, one));
      expect([idOf(second["id"]) === idOf(offer["id"]), second["state"]]).toEqual([false, "offered"]);
      const no = await asked(10, 11);
      await declineRequest(ports.office, no, "We are away that week.");
      await co.until(async () => ((await co.told("request_declined", { request_id: no["id"] })).length === 1 ? true : undefined), "the mail that says no", 60_000);
    });

    // ── a month with a reseller ──
    const only = async (port: StaffPort, reseller: Row, month: string): Promise<Statement> => (await readStatements(port, month, String(reseller["id"])))[0]!;
    it("settles a month with a reseller who has the money, and with one who has not; what changes later comes on the next", async () => {
      const seller = (name: string, collects: string) => saveReseller(ports.money, null, { name, kind: "hotel", email: `${collects}.${engine}@day-guests.dev`, language: "en-US", collects, percent: 15, code: codeFor(`${name} ${engine}`, []), active: true });
      const [them, us] = [await seller("Harbour Info", "them"), await seller("House on the Quay", "us")];
      const [one, two] = [await departure(100), await departure(101)];
      const sold = await sellForReseller(ports.desk, family(one, { email: null, reseller: { code: String(them["code"]), ref: "HI-77" } }), newSale());
      const gone = await sellForReseller(ports.desk, family(two, { email: null, reseller: { code: String(them["code"]), ref: "HI-78" } }), newSale());
      const ours = await sellAtTill(ports.desk, family(one, { reseller: { code: String(us["code"]) } }), receipt(), newSale());
      expect((await of(sold["id"]))).toMatchObject({ state: "resold", way: "reseller", reseller_ref: "HI-77" });
      expect(sums(await of(sold["id"]), "commission", "to_settle", "give_back", "due")).toEqual([19.05, 107.95, 0, 0]);
      expect(sums(await of(ours["id"]), "commission", "to_settle")).toEqual([19.05, 19.05]);
      const june = "2027-06-01";
      const [theirs, mine] = [await only(ports.money, them, june), await only(ports.money, us, june)];
      expect([theirs.total, theirs.lines.length, mine.total, mine.lines.length]).toEqual([215.9, 2, 19.05, 1]);
      expect([await mayChangeWay(ports.money, String(them["id"]))]).toEqual([false]);
      // Two people press at once, and one answer is lost: one statement, one sum.
      const both = await Promise.allSettled([sendStatement(ports.money, theirs), sendStatement(ports.owner, theirs)]);
      expect(both.filter((r) => r.status === "fulfilled").length).toBeGreaterThanOrEqual(1);
      await expect(sendStatement(deaf(ports.money, "reseller_statements"), mine, "R-2027-014")).rejects.toThrow("fetch failed");
      await sendStatement(ports.money, await only(ports.money, us, june), "R-2027-014");
      const sent = await only(ports.money, them, june);
      expect([sent.sent, sent.total, Number(sent.row!["total_sent"]), sent.row!["state"]]).toEqual([true, 215.9, 215.9, "sent"]);
      expect((await co.rows("reseller_statements")).filter((s) => String(s["reseller_id"]) === String(them["id"]))).toHaveLength(1);
      expect((await only(ports.money, us, june)).row).toMatchObject({ invoice_no: "R-2027-014", state: "sent" });
      await co.until(async () => ((await co.told("statement", { statement_id: sent.row!["id"] })).length >= 1 ? true : undefined), "the statement's mail", 60_000);
      // The second tour is called off: they give the guest the money back, and we claim less.
      await callOff(ports.office, String(two["id"]), "weather", "A storm.");
      const same = await only(ports.money, them, june);
      expect([same.total, same.lines.length, same.since, Number(same.row!["amount"])]).toEqual([215.9, 2, -107.95, 215.9]);
      await sendStatement(ports.money, same);
      expect((await only(ports.money, them, june)).row).toMatchObject({ state: "sent" });
      expect(Number((await only(ports.money, them, june)).row!["total_sent"])).toBe(215.9);
      const next = await only(ports.money, them, "2027-07-01");
      expect(next.lines.map((l) => [l.amount, l.correction])).toEqual([[-107.95, true]]);
      await sendStatement(ports.money, next);
      const all = await only(ports.money, them, "2027-07-01");
      expect([all.total, all.sent]).toEqual([-107.95, true]);
      expect(sums(await of(gone["id"]), "to_settle")).toEqual([0]);
      const agreed = await agreeStatement(ports.money, all.row!);
      await settleStatement(ports.money, agreed);
      expect(refusalOf(await sendStatement(ports.money, await only(ports.money, them, "2027-07-01")).catch((e: unknown) => e))).not.toBeNull();
      expect((await co.row("reseller_statements", all.row!["id"]))["state"]).toBe("settled");
    });

    it.skipIf(!DRAWN)("an invoice asked for afterwards: the address typed, the lines and the sum as they were sold", async () => {
      const booking = await sellAtTill(ports.desk, family(await departure(88)), receipt(), newSale());
      await ports.office.update("bookings", String(booking["id"]), { company: "Moor Ltd", address: "Quay Street 1", tax_id: "DE129273398" });
      for (const who of ["office", "money", "owner"] as const) {
        const paper = await drawInvoice(ports[who], String(booking["id"]), "en-US");
        const page = await (await co.staff[who].caller.fetcher()(new URL(paper.printUrl!, co.base).href)).text();
        for (const words of ["127.00", "Quay Street 1", "20.28", "106.72", "19%", "Fjord trip", new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: ports.desk.zone() }).format(new Date(String((await of(booking["id"]))["starts_at"])))]) expect(page, who).toContain(words);
        expect(page, who).toMatch(/Paid on [^<]*\d{4}/);
        expect(page, who).toContain("Till receipt");
        expect(page, who).not.toContain("How to pay");
        expect(page, who).not.toContain("Margin scheme");
      }
    });
    it.skipIf(!DRAWN)("under the margin scheme an invoice names the scheme in its own language, and no VAT", async () => {
      const made = await co.make("programs", { name: "Weekend on the isle", slug: "isle-weekend", kind: "boat", minutes: 180, places: 45, minimum: 4, meeting_point_id: co.at.quay["id"], free_hours: 24, part_hours: 6, tax_way: "margin", tax_rate: "19.00" });
      await co.make("program_texts", { program_id: made["id"], language: "en-US", title: "Weekend on the isle", short: "Two days, one night." });
      const price = await co.make("program_prices", { program_id: made["id"], label: "Adult", price: "119.00", seats: 1, is_adult: 1 });
      await co.set("programs", made["id"], { state: "on_sale" });
      const tour = await departure(89, { program_id: made["id"] });
      const words = { "en-US": "Margin scheme for travel agents", "de-DE": "Sonderregelung für Reisebüros", "fr-FR": "Régime particulier des agences de voyages", "zh-TW": "旅行社差額課稅制度" };
      for (const [language, scheme] of Object.entries(words)) {
        const booking = await sellAtTill(ports.desk, family(tour, { language, prices: [{ price, qty: 2 }] }), receipt(), newSale());
        expect(sums(await of(booking["id"]), "total", "tax", "net")).toEqual([238, 0, 238]);
        const paper = await drawInvoice(ports.desk, String(booking["id"]), language);
        const page = await (await co.staff.desk.caller.fetcher()(new URL(paper.printUrl!, co.base).href)).text();
        expect(page, language).toContain(`Weekend on the isle · ${scheme}`);
        expect(page, language).not.toContain("till");
        // Neither the rate, nor a row for VAT with nothing in it.
        expect(page, language).not.toMatch(/19\s?%|>\s*(VAT|Tax|Steuer|MwSt|USt|TVA|Taxe|稅)/);
      }
    });
    // A yen has no cents and a dinar has a thousand fils: what a share comes to is rounded to what can be paid.
    it.each([
      { currency: "JPY", price: "4901", back: 2451, kept: 2450, tax: 783, lines: [4166, 4166], share: 735, two: 9802 },
      { currency: "KWD", price: "16.335", back: 8.168, kept: 8.167, tax: 2.608, lines: [13.885, 13.885], share: 2.45, two: 32.67 },
    ])("a whole booking in $currency: sold, paid, half kept, given back, and settled with a reseller", async ({ currency, price: each, back, kept, tax, lines, share, two }) => {
      const connection = `/api/v1/connections/${co.connection()}`;
      const settings = String(co.at.settings["id"]);
      const digits = digitsOf(currency);
      ok(await co.root.patch(connection, { currency }));
      await co.set("settings", settings, { currency });
      try {
        for (const who of ["desk", "money", "trial"] as const) await opens(who);
        expect(ports.money.currency()).toBe(currency);
        const price = await co.make("program_prices", { program_id: fjord["id"], label: `In ${currency}`, price: each, seats: 1, is_adult: 1 });
        const one = { prices: [{ price, qty: 1 }] };
        const near = currency === "JPY" ? 12.4 : 13.4;
        const booking = await sellAtTill(ports.desk, family(await departure(near), one), receipt(), newSale());
        expect(sums(await of(booking["id"]), "total", "paid", "due", "tax")).toEqual([Number(each), Number(each), 0, tax]);
        // What the guest reads before they press is what is kept.
        expect(stepsOf({ row: await of(booking["id"]) }, digits).find((s) => s.move === "cancelled_part")).toMatchObject({ back, kept });
        await cancels(booking["id"], "cancelled_part");
        expect(sums(await of(booking["id"]), "kept_total", "give_back", "earned")).toEqual([kept, back, kept]);
        const entry = (await readOwed(ports.money)).owed.find((o) => String(o.booking["id"]) === String(booking["id"]))!;
        expect(entry.owed).toBe(back);
        await giveBack(ports.money, String(booking["id"]), entry.owed, false, "Cancelled late", entry.refunds, new Set());
        expect(sums(await of(booking["id"]), "refunded", "give_back")).toEqual([back, 0]);
        expect((await readOwed(ports.money)).owed.map((o) => String(o.booking["id"]))).not.toContain(String(booking["id"]));
        // Paid on the service, and all of it back the way it came.
        const later = await departure(near + 90);
        const online = await sendPayLink(ports.trial, family(later, one), linkUntil(ports.trial, later, 2)!.until, newSale());
        await (await co.checkout("link", OWN, online["id"], await linkOf(online["id"]))).finish();
        await reaches(online["id"], "booked");
        await cancels(online["id"], "cancelled");
        await co.until(async () => (sums(await of(online["id"]), "refunded")[0] === Number(each) ? true : undefined), "the whole sum back", 130_000, 1_000);
        // Two on the guests' own page: the price they were shown is the one Adminium holds.
        const day = await departure(near + 100);
        await co.inBrowser(async (page) => {
          expect(page.currency()).toBe(currency);
          const ask = { program_id: day["program_id"], departure_id: day["id"], language: "en-US", seats: 2 };
          const quote = await page.quote("book", ask, { booking_lines: [{ price_id: price["id"], qty: 2 }] });
          expect(num(quote.row["total"])).toBe(two);
          const held = await page.make("book", { ...ask, buyer_name: "Noor Aziz", email: `noor.${currency.toLowerCase()}.${engine}@day-guests.dev`, acknowledged: true }, { children: { booking_lines: [{ price_id: price["id"], qty: 2 }] }, expect: exact(quote.row["total"], page.currency()) });
          expect(num(held.row["total"])).toBe(two);
        });
        for (const collects of ["them", "us"]) {
          const code = codeFor(`${currency} ${collects} ${engine}`, []);
          const seller = await saveReseller(ports.money, null, { name: `${currency} House ${collects}`, kind: "hotel", email: `house.${collects}.${engine}@day-guests.dev`, language: "en-US", collects, percent: 15, code, active: true });
          for (const hours of [102, 103]) {
            const party = family(await departure(hours), { ...one, reseller: { code: String(seller["code"]) }, ...(collects === "them" ? { email: null } : {}) });
            await (collects === "them" ? sellForReseller(ports.desk, party, newSale()) : sellAtTill(ports.desk, party, receipt(), newSale()));
          }
          const june = (await readStatements(ports.money, "2027-06-01", String(seller["id"])))[0]!;
          // The share is rounded on each line, and the sum is that of the lines.
          expect([june.lines.map((l) => l.amount), june.lines.map((l) => saleOfLine(l, digits))]).toEqual([collects === "them" ? lines : [share, share], [Number(each), Number(each)]]);
          expect(Math.abs(june.total)).toBe(tidy((collects === "them" ? lines[0]! : share) * 2));
          await sendStatement(ports.money, june);
          expect((await readStatements(ports.money, "2027-07-01", String(seller["id"])))[0]?.lines ?? []).toEqual([]);
        }
        // Nowhere in what was written now is there a part of the smallest coin.
        const mine = (await co.rows("bookings")).filter((b) => num(b["total"]) !== null && [Number(each), two].includes(num(b["total"])!));
        expect(mine.length).toBeGreaterThanOrEqual(7);
        const ids = mine.map((b) => String(b["id"]));
        for (const [table, columns] of Object.entries({ bookings: ["subtotal", "total", "tax", "net", "paid", "refunded", "due", "kept_total", "not_kept", "earned", "give_back", "commission", "to_settle", "settled"], booking_lines: ["price", "amount", "tax", "net"], payments: ["amount"], refunds: ["amount"], statement_lines: ["amount"] }))
          for (const row of (await co.rows(table)).filter((r) => ids.includes(String(table === "bookings" ? r["id"] : r["booking_id"])))) for (const c of columns) expect(rounded(num(row[c]) ?? 0, digits), `${table}.${c}`).toBe(num(row[c]) ?? 0);
      } finally {
        ok(await co.root.patch(connection, { currency: "EUR" }));
        await co.set("settings", settings, { currency: "EUR" });
        for (const who of ["desk", "money", "trial"] as const) await opens(who);
      }
    }, 900_000);

    // ── who may see money ──
    it("whoever may not see money sees none, and whoever may not move it is refused", async () => {
      for (const table of ["payments", "refunds", "reseller_statements", "statement_lines"]) expect(refusalOf(await ports.guide.rows(table).catch((e: unknown) => e))?.status, table).toBeGreaterThanOrEqual(400);
      expect(ports.guide.me().can("payments", "read")).toBe(false);
      const [seller] = await ports.desk.rows("resellers");
      expect(seller).not.toHaveProperty("percent");
      for (const table of ["reseller_statements", "statement_lines"]) expect(refusalOf(await ports.desk.rows(table).catch((e: unknown) => e))?.status, table).toBeGreaterThanOrEqual(400);
      const [payment] = await ports.desk.rows("payments");
      expect(refusalOf(await ports.desk.save("refunds", { payment_id: payment!["id"], amount: "1.00", method: "bank", reason: "x" }).catch((e: unknown) => e))?.status).toBe(403);
      expect(refusalOf(await voidPayment(ports.desk, String(payment!["id"]), "x").catch((e: unknown) => e))?.status).toBe(403);
      const [booking] = await ports.money.rows("bookings");
      for (const column of ["phone", "note", "link_token", "code"]) expect(booking).not.toHaveProperty(column);
      expect(refusalOf(await ports.money.rows("requests").catch((e: unknown) => e))?.status).toBeGreaterThanOrEqual(400);
    });

    // ── what only time brings; last, as the clock does not go back ──
    it("an offer nobody takes runs out, and a tour that is over still takes a late booking without a mail", async () => {
      const request = await asked(10, 12);
      const offer = await sendOffer(ports.office, await draft(request, { groups: [{ starts: "09:00", people: 10, guide: co.at.jule }], note: null, until: co.iso(co.now() + 2 * HOUR) }));
      const link = await offered(await departure(95));
      const pay = await co.checkout("link", OWN, link["id"], await linkOf(link["id"]));
      const past = await departure(2);
      // Somebody is on it, or it would not run at all.
      await sellAtTill(ports.desk, family(past), receipt(), newSale());
      await co.later(co.now() + 2.2 * HOUR);
      await reaches(offer["id"], "lapsed");
      await reaches(link["id"], "lapsed");
      // Finished after the end: either no money is taken, or it is owed and stands on the list. Never kept in silence.
      await pay.finish();
      const late = await of(link["id"]);
      expect(late["state"]).toBe("lapsed");
      expect((await readOwed(ports.money)).owed.find((o) => String(o.booking["id"]) === String(link["id"]))?.owed ?? 0).toBe(Number(late["paid"]));
      const page = await co.until(async () => { const p = await readRequest(ports.office, String(request["id"])); return p?.request["state"] === "lapsed" ? p : undefined; }, "the request to run out", 60_000);
      expect(["planned", "to_decide", "going"]).toContain(page.tour?.["state"]);
      await co.later(co.now() + 2.7 * HOUR);
      await co.again("desk");
      await opens("desk");
      const tour = await co.until(async () => { const d = await co.row("departures", past["id"]); return ["done", "called_off"].includes(String(d["state"])) ? d : undefined; }, "the tour to be over", 200_000, 1_000).catch(() => co.row("departures", past["id"]));
      const booking = await sellAtTill(ports.desk, family(tour, { email: null, name: "Came Late" }), receipt(), newSale());
      expect(booking["state"]).toBe("booked");
      // Nobody to write to: whatever Adminium queued for it has no address.
      expect((await co.told("booked", { booking_id: booking["id"] })).filter((m) => m["email"] != null), JSON.stringify(await co.told("booked", { booking_id: booking["id"] }))).toEqual([]);
    });
  });
