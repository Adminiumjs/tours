/**
 * The page for guests on a real Adminium: from the tours to a booking of their own, moved, cancelled, or chosen for after a
 * call-off. Everything a guest does goes through the port and the steps the screens use; the office only does the office's part.
 */
import { describe, expect, it } from "vitest";

import { acknowledge, BY_LINK, calledOff, cancel, changedFrom, changeSelf, giveBack, givesVouchers, hold, moveTo, priceOf, readBooking, SIGNED_IN, standingOf, startMove, stateOf, stepNow, takeDay, wantsNames, type Booking, type Order } from "../data/public/booking.ts";
import { refOf } from "../data/public/doors.ts";
import { isShut, isSignedOut, isSoldOut, type PublicPort } from "../data/public/port.ts";
import { labelIn, readDeparture, readDepartures, readNext, readShelf, type Tour } from "../data/public/tours.ts";
import { num, yes } from "../data/rows.ts";
import { newKey } from "../staff/port.ts";
import { dayIn } from "../i18n/format.ts";
import { livePublic } from "../data/public/live.ts";
import { companyOn, HOUR, ok, why, type Row } from "../testing/company.ts";
import { ENGINES } from "../testing/contract-harness.ts";

const MINUTE = 60_000;

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = companyOn(engine, "guest", { online: true });
    const who = (name: string, mail: string) => ({ name, email: `${mail}.${engine}@day-guests.dev`, phone: "", acknowledged: true, news: false });
    const tourOf = async (page: PublicPort): Promise<Tour> => (await readShelf(page, "en-US")).tours.find((x) => x.slug === "harbour-by-boat")!;
    const orderOf = async (page: PublicPort, day: Row, adults: number, children = 0): Promise<Order> => {
      const tour = await tourOf(page);
      return { departure: { id: String(day["id"]), tour: tour.id }, prices: tour.prices, party: { [String(co.at.adult["id"])]: adults, [String(co.at.child["id"])]: children }, codes: [], language: "en-US" };
    };
    const mine = async (page: PublicPort): Promise<Booking> => (await readBooking(page, null))!;
    const linkOf = async (id: unknown) => String((await co.row("bookings", id))["link_token"]);
    /** On Adminium's own pay page, on the service that is only rehearsed. */
    const pay = async (id: string) => co.checkout("link", refOf("own_booking"), id, await linkOf(id));
    const refused = (work: Promise<unknown>) => work.then(() => null, (error: unknown) => error as { code?: string });
    /** A tab of somebody who opened the link in their mail. */
    const byLink = (id: unknown, run: (page: PublicPort) => Promise<void>) =>
      co.inBrowser(async (page) => {
        expect(await page.open("link", await linkOf(id))).toBe(true);
        await run(page);
      });

    it("finds the tours, books a party and pays", async () => {
      const day = await co.departure(200);
      await co.rehearsed(async (page) => {
        const tour = await tourOf(page);
        expect([tour.name, tour.minutes, tour.prices.map((p) => [p.label, p.price, p.adults])]).toEqual(["Harbour by boat", 120, [["Adult", 38, 1], ["Child", 19, 0]]]);
        expect((await readNext(page, tour.id)).find((d) => d.id === String(day["id"]))).toMatchObject({ state: "free" });
        // Asked as a stranger, before there is a booking: the page offers no way to book that nobody could pay.
        expect(await page.canPay()).toBe(true);
        // The two weeks the calendar shows, on the company's wall.
        const from = dayIn(String(day["starts_at"]), page.zone());
        expect((await readDepartures(page, [tour.id], { from, days: 14 })).map((d) => d.id)).toContain(String(day["id"]));
        expect((await readDepartures(page, [tour.id, "0"], { from, days: 1 })).map((d) => d.id)).toEqual([String(day["id"])]);
        expect((await readDeparture(page, String(day["id"]), [tour.id]))?.id).toBe(String(day["id"]));
        const order = await orderOf(page, day, 2, 1);
        const quote = await priceOf(page, order);
        expect([num(quote.row["total"]), quote.room]).toEqual([95, true]);
        expect(quote.children["booking_lines"]!.map((l) => [labelIn(l, "en-US"), num(l["qty"]), num(l["amount"])])).toEqual([["Adult", 2, 76], ["Child", 1, 19]]);
        const lee = who("Lee Tan", "lee");
        expect(await refused(hold(page, order, lee, { expect: "94.00", key: newKey(), terms: null }))).toMatchObject({ code: "PUBLIC_PRICE_CHANGED" });

        // Pressed twice for one answer that got lost: one booking.
        const key = newKey();
        const [first, second] = [await hold(page, order, lee, { expect: "95.00", key, terms: null }), await hold(page, order, lee, { expect: "95.00", key, terms: null })];
        expect(first["id"]).toBe(second["id"]);
        const held = await mine(page);
        expect([stateOf(held), num(held.row["due"]), held.lines.length, await standingOf(page, held)]).toEqual(["held", 95, 2, "unpaid"]);

        expect(await page.pay("own_booking", held.id)).toContain("/pay/");
        const till = await pay(held.id);
        ok(await till.finish("succeeds"));
        const paid = await co.until(async () => { const b = await mine(page); return stateOf(b) === "booked" ? b : undefined; }, "the booking to be paid", 60_000, 500);
        expect([num(paid.row["paid"]), num(paid.row["due"]), paid.payments.length, await standingOf(page, paid)]).toEqual([95, 0, 1, "booked"]);
        expect(String(paid.row["code"]).length).toBeGreaterThan(10);

        // Another way in: the mail with the six figures, and everything of theirs behind it.
        await page.sendLink(lee.email, "en-US");
        const code = await co.until(async () => (await co.mails(lee.email)).map((m) => /(?<!\d)(\d{6})(?!\d)/.exec(m.text)?.[1]).find((c) => c !== undefined), "the mail with the figures", 60_000, 250);
        expect(await page.enterCode(lee.email, code!)).toBe(true);
        expect(page.holds("customer")).toBe(true);
        const signed = await readBooking(page, paid.id);
        expect([signed?.doors, signed?.id]).toEqual([SIGNED_IN, paid.id]);

        // Half an hour later: the private link opens itself once more, the sign-in is asked for again, the tours stay on show.
        await co.later(co.now() + 32 * MINUTE);
        expect((await mine(page)).id).toBe(paid.id);
        expect(isSignedOut(await refused(page.rows("my_bookings")))).toBe(true);
        expect((await readShelf(page, "en-US")).tours.length).toBeGreaterThan(0);
        expect((await readBooking(page, paid.id))?.doors).toBe(BY_LINK);
      });
    });

    it("tells whoever is slower that the places are gone, and gives them back when nobody paid", async () => {
      const day = await co.departure(210, { places: 3 });
      const fast = await co.books(day, { adults: 3 });
      ok(fast.reply, 201);
      const slow = async (page: PublicPort, key: string) => hold(page, await orderOf(page, day, 1), who("Bo Slow", "bo"), { expect: "38.00", key, terms: null });
      await co.inBrowser(async (page) => {
        expect(isSoldOut(await refused(slow(page, newKey())))).toBe(true);
        const tour = await tourOf(page);
        await co.until(async () => ((await readDeparture(page, String(day["id"]), [tour.id]))?.state === "full" ? true : undefined), "the day to be full", 60_000, 1_000);
      });
      await co.later(co.now() + 16 * MINUTE);
      await co.until(async () => ((await co.row("bookings", fast.id))["state"] === "lapsed" ? true : undefined), "the places to be let go", 90_000, 1_000);
      await byLink(fast.id, async (page) => {
        const over = await mine(page);
        expect([stateOf(over), await standingOf(page, over)]).toEqual(["lapsed", "over"]);
      });
      await co.inBrowser(async (page) => expect((await slow(page, newKey()))["state"]).toBe("held"));
    });

    it("waits for a payment that lands after the fifteen minutes", async () => {
      const day = await co.departure(220);
      await co.rehearsed(async (page) => {
        const row = await hold(page, await orderOf(page, day, 1), who("Mo Late", "mo"), { expect: "38.00", key: newKey(), terms: null });
        const till = await pay(String(row["id"]));
        await co.later(co.now() + 17 * MINUTE);
        // The page asks whenever somebody looks; what it is told is never "over" while the payment is open.
        expect(["checking", "confirming"]).toContain(await standingOf(page, await mine(page)));
        ok(await till.finish("succeeds"));
        await co.until(async () => (stateOf(await mine(page)) === "booked" ? true : undefined), "the late payment to book", 90_000, 1_000);
      });
    });

    it("moves the booking by its private link, and leaves it on its day when the new one is full", async () => {
      const [from, to, small] = [await co.departure(230), await co.departure(254), await co.departure(240, { places: 1 })];
      const guest = await co.guestBooked(from, { adults: 2 });
      await byLink(guest.id, async (page) => {
        const b = await mine(page);
        expect(await moveTo(page, b, String(small["id"]))).toBe("full");
        const still = await mine(page);
        expect([stateOf(still), still.row["departure_id"]]).toEqual(["booked", String(from["id"])]);
        expect(await moveTo(page, still, String(to["id"]))).toBe("taken");
        const there = await mine(page);
        expect([stateOf(there), there.row["departure_id"], num(there.row["due"])]).toEqual(["booked", String(to["id"]), 0]);
        // The code on their phone stays the same.
        expect(there.row["code"]).toBe(b.row["code"]);
      });
      expect(num((await co.row("departures", from["id"]))["booked"])).toBe(0);
    });

    it("finishes a move by itself that stopped half way", async () => {
      const [from, to] = [await co.departure(260), await co.departure(284)];
      const guest = await co.guestBooked(from, { adults: 1 });
      await byLink(guest.id, async (page) => {
        const b = await mine(page);
        await startMove(page, b);
        expect(await takeDay(page, b, String(to["id"]))).toBe("taken");
        // The page is closed here. Whoever comes back within the hold is offered to finish it.
        const half = await mine(page);
        expect([stateOf(half), half.row["departure_id"]]).toEqual(["moving", String(to["id"])]);
        await co.later(co.now() + 17 * MINUTE);
        await co.until(async () => { const x = await mine(page); return stateOf(x) === "booked" && x.row["departure_id"] === String(to["id"]) ? true : undefined; }, "the move to be finished", 90_000, 1_000);
      });
    });

    it("is cancelled by its private link, for what the page said it costs", async () => {
      const [far, near] = [await co.guestBooked(await co.departure(300), { adults: 2, children: 1 }), await co.guestBooked(await co.departure(18), { adults: 2, children: 1 })];
      for (const [guest, move] of [[far, "cancelled"], [near, "cancelled_part"]] as const)
        await byLink(guest.id, async (page) => {
          const b = await mine(page);
          const step = stepNow(b, page.now(), 2)!;
          expect(step.move).toBe(move);
          // A dearer or a cheaper step than the one that is open is refused.
          expect(await refused(cancel(page, b, move === "cancelled" ? "cancelled_late" : "cancelled"))).not.toBeNull();
          await cancel(page, b, step.move);
          const after = await mine(page);
          expect([stateOf(after), num(after.row["give_back"])]).toEqual([move, step.back]);
          expect([step.back + step.kept, stepNow(after, page.now(), 2)]).toEqual([95, null]);
        });
    });

    it("chooses after a call-off", async () => {
      const day = await co.departure(310);
      const guest = await co.guestBooked(day, { adults: 1 });
      ok(await co.change(co.staff.office.caller, "departures", day["id"], { state: "called_off", off_cause: "weather", off_text: "A storm.", called_off_at: co.iso(co.now()) }));
      await byLink(guest.id, async (page) => {
        const asked = await co.until(async () => { const b = await mine(page); return stateOf(b) === "to_choose" ? b : undefined; }, "the guest to be asked", 130_000, 1_000);
        expect([calledOff(asked.row), stepNow(asked, page.now(), 2)]).toEqual([true, null]);
        await page.change(asked.doors.booking, asked.id, { state: "money_back" });
        const after = await mine(page);
        expect([stateOf(after), num(after.row["give_back"])]).toEqual(["money_back", 38]);
      });
    });

    it("offers no voucher where nothing makes one, takes none, and gives the money back where one was wanted all the same", async () => {
      const day = await co.departure(312);
      const [guest, wished] = [await co.guestBooked(day, { adults: 1 }), await co.guestBooked(day, { adults: 1 })];
      ok(await co.change(co.staff.office.caller, "departures", day["id"], { state: "called_off", off_cause: "weather", off_text: "A storm.", called_off_at: co.iso(co.now()) }));
      const reach = (id: unknown, to: string) => co.until(async () => ((await co.row("bookings", id))["state"] === to ? true : undefined), `the booking to be ${to}`, 200_000, 1_000);
      for (const g of [guest, wished]) await reach(g.id, "to_choose");
      expect(yes((await co.rows("settings"))[0]!["vouchers_on"])).toBe(true);
      await byLink(guest.id, async (page) => {
        expect([givesVouchers(page), page.opens("own_booking")]).toEqual([false, true]);
        const no = await refused(page.change("own_voucher", String(guest.id), { state: "voucher_wanted" }));
        expect(isShut(no), JSON.stringify(no)).toBe(true);
        // Nor by the other door.
        expect(await refused(page.change("own_booking", String(guest.id), { state: "voucher_wanted" }))).not.toBeNull();
        expect(stateOf(await mine(page))).toBe("to_choose");
      });
      // Written down by hand in Adminium itself: no voucher ever comes, so it is money after some hours.
      await co.set("bookings", wished.id, { state: "voucher_wanted" });
      await co.later(co.now() + 7 * HOUR);
      await reach(wished.id, "money_back");
      expect(num((await co.row("bookings", wished.id))["give_back"])).toBe(38);
      // Where the company wants none, nobody can write one down either.
      await co.again("office");
      await co.set("settings", co.at.settings["id"], { vouchers_on: false });
      expect((await co.change(co.staff.office.caller, "bookings", guest.id, { state: "voucher_wanted" })).status).toBeGreaterThanOrEqual(400);
      await co.set("settings", co.at.settings["id"], { vouchers_on: true });
    });

    it("keeps whoever signed in when the tab is loaded again, and forgets them when they sign out", async () => {
      const lee = who("Reload Lee", "reload");
      const party = await co.guestBooked(await co.departure(314), { adults: 1, more: { email: lee.email, buyer_name: lee.name } });
      await co.inBrowser(async (page) => {
        const { publishableKey, publicKeys = {} } = (await (await fetch(`${co.base}/apps/tours/customer/surface-config.json`)).json()) as { publishableKey: string; publicKeys?: Record<string, string> };
        const load = async () => (await livePublic({ baseUrl: co.base, publishableKey, publicKeys }, { fetchImpl: (input, init) => fetch(input, { ...init, headers: { ...Object.fromEntries(new Headers(init?.headers)), origin: co.base } }) }))!;
        const before = (await co.mails(lee.email)).length;
        await page.sendLink(lee.email, "en-US");
        const code = await co.until(async () => (await co.mails(lee.email)).slice(before).map((m) => /(?<!\d)(\d{6})(?!\d)/.exec(m.text)?.[1]).find((c) => c !== undefined), "the mail with the figures", 60_000, 250);
        expect(await page.enterCode(lee.email, code!)).toBe(true);
        const again = await load();
        expect([again.holds("customer"), again.lapsed(), (await again.rows("my_bookings")).map((r) => String(r["id"]))]).toEqual([true, false, [String(party.id)]]);
        await again.signOut();
        expect((await load()).holds("customer")).toBe(false);
      });
    });

    it("writes the names of the party, an address for the invoice, a wish for a tour of their own and a place on the list", async () => {
      const day = await co.departure(330);
      await co.set("programs", co.at.harbour["id"], { names_wanted: true });
      await co.inBrowser(async (page) => {
        const order = await orderOf(page, day, 2, 1);
        expect((await tourOf(page)).names).toBe(true);
        await hold(page, { ...order, names: true }, who("Ida Many", "ida"), { expect: "95.00", key: newKey(), terms: null });
        const b = await mine(page);
        expect([wantsNames(b.row), b.names.map((n) => yes(n["child"])).sort()]).toEqual([true, [false, false, true]]);
        await page.change(b.doors.names, String(b.names[0]!["id"]), { name: "Mia" });
        await page.change(b.doors.booking, b.id, { company: "Many Ltd", address: "Quay 1", tax_id: null });
        const after = await mine(page);
        expect([after.names.map((n) => n["name"]).filter((n) => n !== null), after.row["company"], after.row["address"]]).toEqual([["Mia"], "Many Ltd", "Quay 1"]);
        const tour = order.departure.tour;
        expect((await page.make("ask_private", { program_id: tour, buyer_name: "Ida Many", email: `ida.${engine}@day-guests.dev`, language: "en-US", people: 8, wish_on: "2027-07-20", note: "A birthday." })).row["state"]).toBe("new");
        expect((await page.make("join_list", { departure_id: String(day["id"]), email: `ida.${engine}@day-guests.dev`, language: "en-US", seats: 2 })).row["state"]).toBe("waiting");
      });
      await co.set("programs", co.at.harbour["id"], { names_wanted: false });
    });

    it("takes an offer by bank transfer, and shows where to send it", async () => {
      const offer = await co.booking(await co.departure(340), { adults: 2, more: { state: "offered", offer_until: co.iso(co.now() + 48 * 60 * MINUTE), transfer_ok: true } }, co.staff.office.caller);
      await byLink(offer["id"], async (page) => {
        const b = await mine(page);
        expect([stateOf(b), num(b.row["due"])]).toEqual(["offered", 76]);
        await page.change(b.doors.booking, b.id, { state: "awaiting_transfer" });
        expect(stateOf(await mine(page))).toBe("awaiting_transfer");
        expect((await page.rows("bank"))[0]).toMatchObject({ transfer_holder: "Lotsenweg Touren" });
      });
    });

    it("keeps that an offer was read, with its moment, before it is paid and never after", async () => {
      const offer = await co.booking(await co.departure(341), { adults: 1, more: { state: "offered", offer_until: co.iso(co.now() + 48 * 60 * MINUTE), transfer_ok: true, acknowledged: false } }, co.staff.office.caller);
      await byLink(offer["id"], async (page) => {
        const b = await mine(page);
        expect([yes(b.row["acknowledged"]), (await co.row("bookings", b.id))["acknowledged_at"]]).toEqual([false, null]);
        await acknowledge(page, b);
        const kept = await co.row("bookings", b.id);
        expect([yes(kept["acknowledged"]), kept["acknowledged_at"] === null]).toEqual([true, false]);
        // What was read cannot be unread.
        expect(await refused(page.change(b.doors.booking, b.id, { acknowledged: false }))).not.toBeNull();
      });
      const without = await co.booking(await co.departure(342), { adults: 1, more: { acknowledged: false } });
      await co.pays(without);
      await co.set("bookings", without["id"], { state: "booked" }, co.staff.desk.caller);
      await byLink(without["id"], async (page) => expect(await refused(page.change("own_booking", String(without["id"]), { acknowledged: true }))).not.toBeNull());
    });

    it("says of a mail and a phone only what one knows them by, and takes another name and phone", async () => {
      const day = await co.departure(343);
      await co.inBrowser(async (page) => {
        await hold(page, await orderOf(page, day, 1), { ...who("Kim Long", "kim"), phone: "+49 431 5550 418" }, { expect: "38.00", key: newKey(), terms: null });
        const b = await mine(page);
        expect([b.row["mail_shown"], b.row["phone_shown"], "email" in b.row, "phone" in b.row]).toEqual(["k…@day-guests.dev", "+49 … 418", false, false]);
        await changeSelf(page, b, { name: "Kim Longer", phone: "+45 7010 2299" });
        const after = await mine(page);
        expect([after.row["buyer_name"], after.row["phone_shown"]]).toEqual(["Kim Longer", "+45 … 299"]);
        expect((await co.row("bookings", b.id))["phone"]).toBe("+45 7010 2299");
        // The address is what a link goes to: no page behind that link changes it.
        expect(await refused(page.change("own_booking", b.id, { email: "someone@day-guests.dev" }))).not.toBeNull();
        expect(await refused(page.rows("own_booking", { where: [{ column: "email", op: "eq", value: `kim.${engine}@day-guests.dev` }] }))).not.toBeNull();
      });
    });

    it("gives held places back at once, and forgets who began to book", async () => {
      const day = await co.departure(344, { places: 2 });
      await co.inBrowser(async (page) => {
        await hold(page, await orderOf(page, day, 2), who("Pia Two", "pia"), { expect: "76.00", key: newKey(), terms: null });
        const b = await mine(page);
        expect(await giveBack(page, b)).toBe(true);
        // Somebody else, or the same guest with another party, has them within the same breath.
        ok((await co.books(day, { adults: 2 })).reply, 201);
        const gone = await co.until(async () => { const r = await co.row("bookings", b.id); return r["state"] === "lapsed" ? r : undefined; }, "the booking to be let go", 90_000, 1_000);
        expect([gone["buyer_name"], gone["email"], gone["mail_shown"]]).toEqual([null, null, null]);
      });
      const paid = await co.guestBooked(await co.departure(345), { adults: 1 });
      await byLink(paid.id, async (page) => {
        expect(await giveBack(page, await mine(page))).toBe(false);
        expect(stateOf(await mine(page))).toBe("booked");
      });
    });

    it("tells whoever was on a tour what it was before it changed, and lets them go for nothing until it starts", async () => {
      const day = await co.departure(30);
      const before = await co.guestBooked(day, { adults: 1 });
      const starts = Date.parse(String(day["starts_at"]));
      await co.later(co.now() + 20 * MINUTE);
      const patch = { starts_at: co.iso(starts - 2 * 60 * MINUTE), ends_at: co.iso(starts), meeting_point_id: co.at.quay["id"], time_by_hand: true, was_starts_at: day["starts_at"], was_point_id: day["meeting_point_id"], change_text: "The lock closes early.", changed_at: co.iso(co.now()), free_again_until: co.iso(starts - 2 * 60 * MINUTE) };
      ok(await co.change(co.staff.office.caller, "departures", day["id"], patch));
      await co.later(co.now() + 60 * MINUTE);
      const late = await co.guestBooked(day, { adults: 1 });
      await byLink(before.id, async (page) => {
        const b = await mine(page);
        const was = changedFrom(b, page.now());
        expect([was === null ? null : Date.parse(String(was.starts)), was?.words]).toEqual([starts, "The lock closes early."]);
        expect(stepNow(b, page.now(), 2)).toMatchObject({ move: "cancelled", kept: 0 });
        await cancel(page, b, "cancelled", "Too early for us.");
        const row = await co.row("bookings", b.id);
        expect([row["state"], row["leave_reason"]]).toEqual(["cancelled", "Too early for us."]);
        // Said once: a booking that is over is written to by nobody, and no page reads the reason back.
        expect(await refused(page.change("own_booking", b.id, { leave_reason: "Another one." }))).not.toBeNull();
        expect("leave_reason" in (await mine(page)).row).toBe(false);
      });
      await byLink(late.id, async (page) => expect(changedFrom(await mine(page), page.now())).toBeNull());
    });

    it("lets a guest who signed in change their own name and phone, and nobody else's", async () => {
      const [a, b] = ["ada", "bea"].map((x) => `${x}.${engine}@day-guests.dev`);
      await co.guestBooked(await co.departure(346), { adults: 1, more: { email: a, buyer_name: "Ada" } });
      await co.guestBooked(await co.departure(347), { adults: 1, more: { email: b, buyer_name: "Bea" } });
      const [ada, bea] = [await co.guest(a!), (await co.rows("customers")).find((c) => c["email"] === b)!];
      const me = (await ada.list(refOf("me")))[0]!;
      ok(await ada.change(refOf("me"), me["id"], { name: "Ada Berg", phone: "+49 431 5550 777" }));
      expect(await co.row("customers", me["id"])).toMatchObject({ name: "Ada Berg", phone: "+49 431 5550 777" });
      expect((await ada.change(refOf("me"), bea["id"], { name: "Not Bea" })).status).toBeGreaterThanOrEqual(400);
      expect((await co.row("customers", bea["id"]))["name"]).toBe("Bea");
      const stranger = await co.visitor();
      expect((await stranger.change(refOf("me"), me["id"], { name: "Nobody" })).status).toBeGreaterThanOrEqual(400);
    });

    it("opens nobody else's booking", async () => {
      // All of this file comes from one address: a minute on, it may ask again.
      await co.later(co.now() + 2 * MINUTE);
      const [a, b] = [await co.guestBooked(await co.departure(320)), await co.guestBooked(await co.departure(321))];
      await byLink(a.id, async (page) => {
        expect((await page.rows("own_booking")).map((r) => String(r["id"]))).toEqual([String(a.id)]);
        expect(await refused(page.change("own_booking", String(b.id), { state: "cancelled", cancelled_by: "guest" }))).not.toBeNull();
        for (const patch of [{ phone: "+49 431 5550 999" }, { phone_shown: "… 999" }, { leave_reason: "Not mine." }, { acknowledged: true }, { given_back: true }]) expect(await refused(page.change("own_booking", String(b.id), patch)), Object.keys(patch)[0]).not.toBeNull();
        const untouched = await co.row("bookings", b.id);
        expect([untouched["phone"], untouched["leave_reason"], yes(untouched["given_back"])]).toEqual([null, null, false]);
      });
      await co.inBrowser(async (page) => {
        expect([await page.open("link", "AAAA2222BBBB3333"), await readBooking(page, String(b.id))]).toEqual([false, null]);
      });
      expect((await co.row("bookings", b.id))["state"]).toBe("booked");
    });
  });
