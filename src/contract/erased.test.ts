/** Somebody who asks to be forgotten: no name, address or word about them is left in any column, but on what the books keep. And who signed in a while ago proves the address once more, and goes on. */
import { describe, expect, it } from "vitest";

import { asksForCode, type PublicPort } from "../data/public/port.ts";
import { companyOn, ok, why, type Row } from "../testing/company.ts";
import { ENGINES } from "../testing/contract-harness.ts";

interface Erased { done: boolean; left: unknown[] }
/** What a booking or an invoice has to show for as long as the tax office may ask. */
const BOOKS = ["bookings.address", "bookings.buyer_name", "bookings.company", "bookings.email", "bookings.phone", "bookings.tax_id"];
const SIX = /(?<!\d)(\d{6})(?!\d)/;

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = companyOn(engine, "erased");
    const at = (who: string) => `${who}.${engine}@day-guests.dev`;
    /** Every column of every table that still says one of these words. */
    const says = async (...words: string[]): Promise<string[]> => {
      const out = new Set<string>();
      for (const ref of Object.keys(co.ids())) for (const row of await co.rows(ref)) for (const [column, value] of Object.entries(row)) {
        const text = typeof value === "object" ? JSON.stringify(value) : String(value);
        if (words.some((w) => text.toLowerCase().includes(w.toLowerCase()))) out.add(`${ref}.${column}`);
      }
      return [...out].sort();
    };
    /** Somebody with a word of theirs in every place the pages have for one. */
    const guest = async (first: string, last: string, mail: string, phone: string): Promise<{ booking: Row; words: string[] }> => {
      const tour = await co.departure(24 * 9);
      const booking = await co.booking(tour, { adults: 2, more: { buyer_name: `${first} ${last}`, email: at(mail), phone, note: `${first} cannot swim`, company: `${last} Ltd`, address: `Fuchsweg 77, ${last}`, tax_id: "DE557771" } });
      await co.make("booking_people", { booking_id: booking["id"], name: `${first} ${last}`, child: false });
      await co.pays(booking);
      await co.set("bookings", booking["id"], { state: "booked" }, co.staff.desk.caller);
      const customer = await co.until(async () => (await co.row("bookings", booking["id"]))["customer_id"] ?? undefined, "the guest on file", 150_000, 500);
      const asked = await co.make("requests", { program_id: co.at.harbour["id"], buyer_name: `${first} ${last}`, email: at(mail), phone, people: 8, wish_on: "2027-06-20", note: `${first} turns fifty` }, undefined, co.staff.office.caller);
      // Written by hand, with no link to anybody: the address alone says whose it is.
      await co.set("requests", asked["id"], { state: "declined", answer_text: `Dear ${first}, we are full.` }, co.staff.office.caller);
      await co.make("waitlist", { departure_id: tour["id"], email: at(mail), name: `${first} ${last}`, seats: 2, language: "en-US" });
      await co.make("messages", { customer_id: customer, booking_id: booking["id"], kind: "message", to_address: at(mail), language: "en-US", state: "held" });
      await co.set("bookings", booking["id"], { state: "cancelled", cancelled_by: "guest", leave_reason: `${first} is ill` }, co.staff.owner.caller);
      const [payment] = (await co.rows("payments")).filter((p) => String(p["booking_id"]) === String(booking["id"]));
      await co.make("refunds", { booking_id: booking["id"], payment_id: payment!["id"], amount: "1.00", method: "bank", reason: `${first} was unhappy` });
      return { booking, words: [first, last, at(mail), phone.slice(-7), "Fuchsweg", "DE557771"] };
    };

    it("is gone from every column of every table, but for the name and address the books keep", async () => {
      const one = await guest("Ottokar", "Zimmerling", "otto", "+49 170 5557771");
      const other = await guest("Waltraut", "Niemals", "waltraut", "+49 170 5557772");
      const before = await says("Ottokar", "otto.");
      expect(before).toEqual(expect.arrayContaining(["booking_people.name", "customers.name", "messages.to_address", "requests.answer_text", "waitlist.name", "refunds.reason", "bookings.leave_reason"]));
      const done = ok(await co.root.post<{ data: Erased }>("/api/v1/privacy/erase", { address: at("otto"), confirm: at("otto") })).data;
      expect(done).toMatchObject({ done: true, left: [] });
      expect(await says(...one.words.slice(0, 4))).toEqual(BOOKS.filter((c) => c !== "bookings.tax_id"));
      expect((await co.row("bookings", one.booking["id"]))["note"] ?? null).toBeNull();
      // Nobody else loses a word.
      expect(await says("Waltraut", "waltraut.")).toEqual(before);
      expect((await co.row("bookings", other.booking["id"]))["note"]).toBe("Waltraut cannot swim");
    });

    it("eleven minutes after signing in, one's data and being forgotten ask for the figures of a new mail, and then go through", async () => {
      const tour = await co.departure(24 * 12);
      const box = at("lars");
      const booking = await co.booking(tour, { adults: 1, more: { buyer_name: "Lars Spaet", email: box } });
      await co.until(async () => (await co.row("bookings", booking["id"]))["customer_id"] ?? undefined, "the guest on file", 150_000, 500);
      await co.pays(booking);
      await co.set("bookings", booking["id"], { state: "booked" }, co.staff.desk.caller);
      const figures = async (page: PublicPort) => {
        const before = (await co.mails(box)).length;
        await page.sendLink(box, "en-US");
        return (await co.until(async () => (await co.mails(box)).slice(before).map((m) => SIX.exec(m.text)?.[1]).find((c) => c !== undefined), "the mail with the figures", 60_000, 250))!;
      };
      await co.inBrowser(async (page) => {
        expect(await page.enterCode(box, await figures(page))).toBe(true);
        expect((await page.myData()).size).toBeGreaterThan(100);
        for (const work of [() => page.myData(), () => page.forgetMe()] as (() => Promise<unknown>)[]) {
          await co.later(co.now() + 11 * 60_000);
          expect(await page.rows("my_bookings")).toHaveLength(1);
          expect(await work().then(() => false, asksForCode)).toBe(true);
          const right = await figures(page);
          expect(await page.enterCode(box, right === "123456" ? "654321" : "123456").catch(() => false)).toBe(false);
          expect(await page.enterCode(box, right)).toBe(true);
          await work();
        }
      });
      expect((await says("Spaet", "lars.")).filter((c) => !BOOKS.includes(c))).toEqual([]);
    });
  });
