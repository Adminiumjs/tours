/**
 * The day everything goes wrong, on a real Adminium: a storm over several tours at once, a line that breaks half way, two
 * people in the office, and what every guest chose. Everybody acts with their own role, through the ports their pages use; the
 * Super Admin only sets the company up and looks up a private link, as the mail would carry it.
 */
import { parseStaffConfig } from "@adminiumjs/app-kit/staff";
import { beforeAll, describe, expect, it } from "vitest";

import { givesVouchers, hold, moveTo, readBooking, startMove, stateOf, takeDay, type Booking } from "../data/public/booking.ts";
import { refOf } from "../data/public/doors.ts";
import { isShut, type PublicPort } from "../data/public/port.ts";
import { readShelf } from "../data/public/tours.ts";
import { num, str } from "../data/rows.ts";
import { liveStaff } from "../staff/live.ts";
import { newKey, type StaffPort } from "../staff/port.ts";
import {
  answersOf, askAfterChange, backOn, callOffAll, changeTour, enoughOn, foresee, goAhead, newsOf, offerTo, offerUntil, owedOf, putBackOn, readLists, readOff, remindOpen, sentBack, tellAll, toDecide, untold, waitAgain, type OffStep,
} from "../staff/ports/calloff.ts";
import { askSupplier, linkAgain } from "../staff/ports/office.ts";
import { companyOn, HOUR, MINUTE, ok, why, type Row, type StaffKey } from "../testing/company.ts";
import { ENGINES } from "../testing/contract-harness.ts";

const refusal = (work: Promise<unknown>) => work.then(() => "taken", (error: { code?: string }) => error.code ?? String(error));

for (const [engine, there] of ENGINES)
  // Each step stands on the ones before it.
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = companyOn(engine, "calloff", { addOns: ["offers"], online: true });
    const ports = {} as Record<StaffKey, StaffPort>;
    const portOf = async (who: StaffKey): Promise<StaffPort> => {
      const { caller } = co.staff[who];
      const load = async () => parseStaffConfig(ok(await caller.get("/apps/tours/staff/surface-config.json")));
      return liveStaff((await load())!, async () => (await load())?.csrfToken ?? null, caller.fetcher());
    };
    const again = async (...who: StaffKey[]) => {
      for (const one of who) {
        await co.again(one);
        ports[one] = await portOf(one);
      }
    };
    const id = (row: Row | undefined) => String(row!["id"]);
    const booking = (b: unknown) => co.row("bookings", b);
    const state = async (b: unknown) => String((await booking(b))["state"]);
    const tourNow = (t: Row) => co.row("departures", t["id"]);
    const reach = (b: unknown, wanted: string) => co.until(async () => ((await state(b)) === wanted ? true : undefined), `booking ${String(b)} to be "${wanted}"`, 200_000, 1_000);
    const byLink = (b: unknown, run: (page: PublicPort) => Promise<void>) =>
      co.inBrowser(async (page) => {
        expect(await page.open("link", String((await booking(b))["link_token"]))).toBe(true);
        await run(page);
      });
    const mine = async (page: PublicPort): Promise<Booking> => (await readBooking(page, null))!;
    const choose = (b: unknown, how: "voucher_wanted" | "money_back") => byLink(b, async (page) => void (await page.change(how === "voucher_wanted" ? "own_voucher" : "own_booking", String(b), { state: how })));
    /** A message to everybody goes to the guests on file. */
    const heard = async (kind: string, b: unknown) => { const to = (await booking(b))["customer_id"]; return (await co.told(kind)).filter((m) => to !== null && String(m["customer_id"]) === String(to)).length; };
    const mailsOf = async (kind: string, b: unknown) => (await co.told(kind, { booking_id: b })).length;
    const look = async (port: StaffPort, tours: Row[]) => {
      const around = await readOff(port, { tours: tours.map(id) });
      return { around, says: foresee(around, { now: port.now(), hours: 72, texts: false }) };
    };
    /** The same port with a line that breaks at the nth save. */
    const breaksAt = (port: StaffPort, nth: number, after = false): StaffPort => {
      let n = 0;
      return { ...port, update: async (...all) => {
        n += 1;
        if (n === nth && !after) throw new TypeError("Failed to fetch");
        const done = await port.update(...all);
        if (n === nth) throw new TypeError("Failed to fetch");
        return done;
      } };
    };
    const states = (steps: readonly OffStep[]) => steps.map((s) => s.state);
    let holm: Row = {};
    beforeAll(async () => {
      for (const who of ["owner", "office", "money", "desk"] as const) ports[who] = await portOf(who);
      holm = await co.make("suppliers", { name: "Holm smokehouse", kind: "food", email: `holm.${engine}@day-guests.dev`, phone: "0431 0000 7", language: "en-US" });
    }, 200_000);

    it("says before the press who is told and what could go back, with the party of the desk and the one that is paying", async () => {
      const [a, b] = [await co.departure(30, { guide_id: co.at.jule["id"] }), await co.departure(34)];
      const part = await co.make("departure_parts", { departure_id: a["id"], title: "Fish rolls", kind: "food", source: "supplier", supplier_id: holm["id"], cost_basis: "person", cost: "4.50", state: "to_ask" });
      await askSupplier(ports.office, part, 5);
      const hotel = await co.make("resellers", { name: "Harbour hotel", kind: "hotel", email: `hotel.${engine}@day-guests.dev`, code: `HOTEL${engine.slice(0, 2)}`, collects: "them", language: "en-US" });
      const desk = await co.booked(a, { adults: 2 });
      const web = await co.guestBooked(a, { adults: 1 });
      const paying = await co.booking(a, { adults: 1 });
      const offered = await co.booking(a, { adults: 1, more: { state: "offered", offer_until: co.iso(co.now() + 20 * HOUR) } }, co.staff.office.caller);
      const sold = await co.booking(a, { adults: 2, more: { way: "reseller", reseller_code: hotel["code"] } });
      await co.set("bookings", sold["id"], { state: "resold" }, co.staff.desk.caller);
      const other = await co.booked(b, { adults: 1 });
      const { says } = await look(ports.office, [a, b]);
      expect([says.choose, says.sum, says.paying, says.unpaid]).toEqual([3, 38 * 4, 1, 1]);
      expect(says.resellers).toEqual([{ name: "Harbour hotel", parties: 1, sum: 76, mail: true }]);
      expect([says.suppliers.map((s) => s.name), says.guides.map((g) => g.name)]).toEqual([["Holm smokehouse"], ["Jule Harms"]]);
      // Enough guests are there: "too few" would not be true, and is refused.
      expect(enoughOn([await tourNow(a)]).length).toBe(1);

      // The line breaks at the second tour: the first is off, the second is on, and the same press goes on with it.
      const seen: string[] = [];
      const half = await callOffAll(breaksAt(ports.office, 2), [id(a), id(b)], "weather", "A storm warning.", (steps) => seen.push(states(steps).join(" ")));
      expect(states(half)).toEqual(["off", "on"]);
      expect([(await tourNow(a))["state"], (await tourNow(b))["state"]]).toEqual(["called_off", expect.not.stringMatching("called_off")]);
      const since = (await tourNow(a))["called_off_at"];
      // An answer that is lost on the way back is no second call-off.
      const rest = await callOffAll(breaksAt(ports.office, 1, true), [id(a), id(b)], "weather", "A storm warning.", (steps) => seen.push(states(steps).join(" ")), half);
      expect(states(rest)).toEqual(["off", "off"]);
      expect((await tourNow(a))["called_off_at"]).toEqual(since);
      expect(seen).toContain("off working");

      // The payment that was open lands now: that guest chooses too.
      await co.pays(paying);
      await co.set("bookings", paying["id"], { state: "booked" }, co.staff.desk.caller);
      for (const p of [desk["id"], web.id, paying["id"], other["id"]]) await reach(p, "to_choose");
      await reach(offered["id"], "lapsed");
      await co.until(async () => ((await mailsOf("reseller_off", sold["id"])) === 1 ? true : undefined), "the mail to the hotel", 400_000, 2_000);
      const news = await co.until(async () => {
        const list = await newsOf(ports.office, [id(a), id(b)]);
        return list.every((n) => [...n.parties, ...n.others].every((x) => x.how === "told")) ? list : undefined;
      }, "everybody to be told", 400_000, 2_000);
      expect(news.map((n) => n.parties.length)).toEqual([5, 1]);
      expect(news[0]!.others.map((o) => o.name).sort()).toEqual(["Holm smokehouse", "Jule Harms"]);
      for (const p of [desk["id"], web.id, paying["id"], other["id"]]) expect(await mailsOf("called_off", p)).toBe(1);
      expect(await state(sold["id"])).toBe("resold");

      // Another day, a voucher, the money: each as the guest's page does it.
      const later = await co.departure(120);
      await byLink(web.id, async (page) => {
        expect(await moveTo(page, await mine(page), id(later))).toBe("taken");
        expect(stateOf(await mine(page))).toBe("booked");
      });
      await choose(desk["id"], "voucher_wanted");
      await reach(desk["id"], "voucher");
      await choose(paying["id"], "money_back");
      const answers = await answersOf(ports.office, id(a));
      expect(answers).toMatchObject({ asked: 0, toChoose: 0, moved: 1, voucher: 1, moneyBack: 1, owed: 38 });

      // Paid at the till: the office sends it, once, though two people press and one of them again.
      const [owed] = await owedOf(ports.office, id(a));
      expect([id(owed!.booking), owed!.amount, owed!.stuck]).toEqual([id(paying), 38, false]);
      expect(await sentBack(ports.office, id(paying), 38, "Called off")).toBe(38);
      expect(await sentBack(ports.owner, id(paying), 38, "Called off")).toBeNull();
      expect(await owedOf(ports.owner, id(a))).toEqual([]);
      expect((await co.rows("refunds")).filter((r) => String(r["booking_id"]) === id(paying)).map((r) => Number(r["amount"]))).toEqual([38]);
      // A voucher took the money: nothing is owed there.
      expect(await sentBack(ports.office, id(desk), 76, "Called off")).toBeNull();
    }, 1_500_000);

    it("two people call the same tours off: each is off once, and the second reads who was first", async () => {
      const [a, b] = [await co.departure(40), await co.departure(44)];
      await co.booked(a);
      const [one, two] = await Promise.all([callOffAll(ports.office, [id(a), id(b)], "weather", "A storm.", () => undefined), callOffAll(ports.owner, [id(b), id(a)], "other", "The quay is closed.", () => undefined)]);
      const by = (steps: readonly OffStep[], t: Row) => steps.find((s) => s.id === id(t))!.state;
      for (const t of [a, b]) expect([by(one, t), by(two, t)].sort()).toEqual(["off", "theirs"]);
      for (const t of [a, b]) expect((await tourNow(t))["off_text"]).toBe(by(one, t) === "off" ? "A storm." : "The quay is closed.");
    }, 400_000);

    it("refuses \"too few\" where enough are, and lets a tour go ahead that is short", async () => {
      const full = await co.departure(50);
      await co.booked(full, { adults: 4 });
      const [step] = await callOffAll(ports.office, [id(full)], "too_few", null, () => undefined);
      expect([step!.state, (await tourNow(full))["state"]]).toEqual(["refused", "planned"]);
      const short = await co.departure(26);
      await co.booked(short, { adults: 1 });
      await co.later(Math.max(co.now(), Date.parse(String((await tourNow(short))["decide_at"] ?? co.iso(co.now()))) + MINUTE));
      await again("office", "owner", "desk", "money");
      if ((await co.until(async () => { const s = (await tourNow(short))["state"]; return s === "to_decide" || s === "going" ? s : undefined; }, "the tour to wait for a decision", 200_000, 1_000)) === "to_decide") expect((await toDecide(ports.office)).map(id)).toContain(id(short));
      await goAhead(ports.office, id(short));
      expect((await tourNow(short))["state"]).toBe("going");
    }, 900_000);

    it("puts back a tour that was called off by mistake, with its guests and suppliers, and goes on where it stopped", async () => {
      const tour = await co.departure(60);
      const part = await co.make("departure_parts", { departure_id: tour["id"], title: "Fish rolls", kind: "food", source: "supplier", supplier_id: holm["id"], cost_basis: "person", cost: "4.50", state: "to_ask" });
      await askSupplier(ports.office, part, 4);
      // Two on their own page, and two written down in Adminium itself: a rule puts those on file.
      const [stay, stay2, gone, loose] = [await co.guestBooked(tour), await co.guestBooked(tour), await co.booked(tour, { adults: 1 }), await co.booked(tour, { adults: 1 })];
      await callOffAll(ports.office, [id(tour)], "weather", "A storm.", () => undefined);
      // As long as Adminium has not asked everybody it cannot be put back; the page waits for that.
      const early = (await readOff(ports.office, { tours: [id(tour)] })).tours[0]!;
      if (early.parties.some((p) => p["state"] === "booked")) expect([backOn(early, ports.office.now()).ready, await refusal(putBackOn(ports.office, id(tour)))]).toEqual([false, expect.not.stringMatching("taken")]);
      for (const p of [stay, stay2, gone, loose]) await reach(p["id"], "to_choose");
      await co.until(async () => ((await co.row("departure_parts", part["id"]))["state"] === "cancelled" ? true : undefined), "the order to be called off", 200_000, 1_000);
      await choose(gone["id"], "money_back");
      expect(backOn((await readOff(ports.office, { tours: [id(tour)] })).tours[0]!, ports.office.now())).toMatchObject({ ready: true, stay: [{ id: id(stay) }, { id: id(stay2) }, { id: id(loose) }], gone: [{ id: id(gone) }] });
      expect(await refusal(putBackOn(breaksAt(ports.office, 4), id(tour)))).toContain("Failed to fetch");
      const done = await putBackOn(ports.office, id(tour));
      expect([await state(stay.id), await state(stay2.id), await state(gone["id"]), await state(loose["id"])]).toEqual(["booked", "booked", "money_back", "booked"]);
      expect([done.left, (await tourNow(tour))["state"], num((await tourNow(tour))["booked"])]).toEqual([[], "planned", 3]);
      expect((await co.row("departure_parts", part["id"]))["state"]).toBe("asked");
      // Told in words, and once, though the answer was lost and somebody presses again.
      const words = { kind: "message" as const, subject: "It goes ahead after all", body: "The storm passes south of us.", byText: false };
      const [told, once] = [await tellAll(ports.office, id(tour), words), await tellAll(ports.owner, id(tour), words)];
      expect([told.again, once.again]).toEqual([false, true]);
      expect([told.reached, told.missed.map(id)]).toEqual([3, []]);
      for (const p of [stay, stay2, loose]) await co.until(async () => ((await heard("message", id(p))) === 1 ? true : undefined), "the mail that it goes ahead", 200_000, 1_000);

      // And off again, truly this time: whoever had the mail before is told again.
      const [step] = await callOffAll(ports.office, [id(tour)], "weather", "A storm after all.", () => undefined);
      expect(step!.state).toBe("off");
      for (const p of [stay, stay2]) await reach(p["id"], "to_choose");
      await co.later(co.now() + 2 * MINUTE);
      // Each call-off has a mail of its own. A mail is written first and sent a moment later: until then the page says "waiting".
      for (const p of [stay, stay2]) {
        await co.until(async () => ((await newsOf(ports.office, [id(tour)]))[0]!.parties.find((x) => id(x.booking) === id(p))?.how === "told" ? true : undefined), "the guest to be told again", 200_000, 1_000);
        expect([await mailsOf("called_off", p.id), await mailsOf("link_again", p.id)]).toEqual([2, 0]);
      }
      expect((await tourNow(tour))["off_by"]).toBe("office person");
    }, 1_500_000);

    it("a guest who moved to a day that is called off as well is written to again", async () => {
      const [first, second] = [await co.departure(70), await co.departure(74)];
      const guest = await co.guestBooked(first, { adults: 1 });
      await callOffAll(ports.office, [id(first)], "weather", "A storm.", () => undefined);
      await reach(guest.id, "to_choose");
      await co.until(async () => ((await mailsOf("called_off", guest.id)) === 1 ? true : undefined), "the first mail", 200_000, 1_000);
      await byLink(guest.id, async (page) => expect(await moveTo(page, await mine(page), id(second))).toBe("taken"));
      await callOffAll(ports.office, [id(second)], "weather", "Another storm.", () => undefined);
      await reach(guest.id, "to_choose");
      await co.until(async () => ((await mailsOf("called_off", guest.id)) >= 2 ? true : undefined), "word of the second call-off", 300_000, 1_000);
      expect([await mailsOf("called_off", guest.id), await mailsOf("link_again", guest.id)]).toEqual([2, 0]);
      expect((await newsOf(ports.office, [id(second)]))[0]!.parties.map((p) => p.how)).not.toContain("missed");
    }, 900_000);

    it("a full day leaves the choice open, a move that stopped finishes by itself, and no answer gives the money back", async () => {
      const [off, full, free] = [await co.departure(150), await co.departure(200, { places: 1 }), await co.departure(210)];
      await co.booked(full, { adults: 1 });
      const [picky, half, silent] = [await co.guestBooked(off), await co.guestBooked(off), await co.guestBooked(off)];
      const online = { id: "" };
      await co.rehearsed(async (page) => {
        const tour = (await readShelf(page, "en-US")).tours.find((x) => x.slug === "harbour-by-boat")!;
        const order = { departure: { id: id(off), tour: tour.id }, prices: tour.prices, party: { [id(co.at.adult)]: 1 }, codes: [], language: "en-US" };
        online.id = String((await hold(page, order, { name: "Mo Online", email: `mo.${engine}@day-guests.dev`, phone: "", acknowledged: true, news: false }, { expect: "38.00", key: newKey(), terms: null }))["id"]);
      });
      const pay = await co.checkout("link", refOf("own_booking"), online.id, String((await booking(online.id))["link_token"]));
      ok(pay.reply);
      ok(await pay.finish());
      await reach(online.id, "booked");
      await callOffAll(ports.office, [id(off)], "weather", "A storm.", () => undefined);
      for (const g of [picky, half, silent, online]) await reach(g.id, "to_choose");
      await byLink(picky.id, async (page) => {
        const b = await mine(page);
        await startMove(page, b);
        expect(await takeDay(page, b, id(full))).toBe("full");
        expect(await takeDay(page, b, id(free))).toBe("taken");
        await page.change("own_booking", b.id, { state: "booked" });
        expect([stateOf(await mine(page)), str((await mine(page)).row["departure_id"])]).toEqual(["booked", id(free)]);
      });
      await byLink(half.id, async (page) => {
        const b = await mine(page);
        await startMove(page, b);
        expect(await takeDay(page, b, id(free))).toBe("taken");
      });
      expect(await remindOpen(ports.office, id(off))).toBe(2);
      expect(await remindOpen(ports.owner, id(off))).toBe(0);
      await co.later(co.now() + 17 * MINUTE);
      await reach(half.id, "booked");
      expect(str((await booking(half.id))["departure_id"])).toBe(id(free));
      await co.later(Date.parse(String((await booking(silent.id))["choose_until"])) + 2 * MINUTE);
      await again("office", "owner", "desk", "money");
      for (const g of [silent, online]) await reach(g.id, "money_back");
      // What came online goes back by itself, whole and once; what came over the till is the office's to send.
      await co.until(async () => (num((await booking(online.id))["give_back"]) === 0 ? true : undefined), "the money to go back by itself", 300_000, 1_000);
      expect((await owedOf(ports.office, id(off))).map((o) => [id(o.booking), o.amount])).toEqual([[String(silent.id), 38]]);
      expect((await co.rows("refunds")).filter((r) => String(r["booking_id"]) === String(online.id)).map((r) => [Number(r["amount"]), r["method"]])).toEqual([[38, "online"]]);
      expect(await refusal(sentBack(ports.desk, String(silent.id), 38, "Called off"))).not.toBe("taken");
      expect(num((await booking(silent.id))["give_back"])).toBe(38);
    }, 1_500_000);

    it("changes the time in a big way: once, with the way out open, and everybody is told", async () => {
      const tour = await co.departure(100);
      const part = await co.make("departure_parts", { departure_id: tour["id"], title: "Fish rolls", kind: "food", source: "supplier", supplier_id: holm["id"], cost_basis: "person", cost: "4.50", state: "to_ask" });
      await askSupplier(ports.office, part, 2);
      const guest = await co.guestBooked(tour, { adults: 2 });
      // A minute later: MySQL keeps whole seconds, and whoever books in the second of the change knows the new time.
      await co.later(co.now() + 60_000);
      // A page keeps the clock it was opened with, and the server's has moved: it is opened again.
      await again("office", "owner", "desk");
      const now = (await ports.office.row("departures", id(tour)))!;
      const starts = co.iso(Date.parse(String(now["starts_at"])) + 2 * HOUR);
      const changed = await changeTour(ports.office, now, { starts, point: str(now["meeting_point_id"]), big: true, words: "The tide is later." });
      expect([Date.parse(String(changed["starts_at"])), Date.parse(String(changed["was_starts_at"]))]).toEqual([Date.parse(starts), Date.parse(String(now["starts_at"]))]);
      expect(await refusal(changeTour(ports.owner, now, { starts: co.iso(Date.parse(starts) + HOUR), point: str(now["meeting_point_id"]), big: false, words: "x" }))).toBe("ROW_CHANGED");
      // The page was closed before the mail: it is seen, and the mail goes once.
      expect(untold(changed, await ports.office.rows("broadcasts"), await ports.office.rows("bookings", { where: [{ column: "departure_id", op: "eq", value: id(tour) }] }))).toBe(true);
      const words = { kind: "change" as const, subject: "Another time", body: "We start two hours later.", byText: false };
      await tellAll(ports.office, id(tour), words);
      expect([(await tellAll(ports.office, id(tour), words)).again, untold(changed, await ports.office.rows("broadcasts"), await ports.office.rows("bookings", { where: [{ column: "departure_id", op: "eq", value: id(tour) }] }))]).toEqual([true, false]);
      expect([await askAfterChange(ports.office, id(tour)), await askAfterChange(ports.owner, id(tour))]).toEqual([1, 0]);
      await co.until(async () => ((await heard("changed", guest.id)) === 1 ? true : undefined), "the mail about the change", 200_000, 1_000);
      const until = String((await booking(guest.id))["free_again_until"]);
      expect(Math.round((Date.parse(until) - co.now()) / HOUR)).toBe(72);
      await linkAgain(ports.desk, String(guest.id));
    }, 600_000);

    it("offers a free place to whoever waits, once, and again after they missed it", async () => {
      const tour = await co.departure(160, { places: 2 });
      const holder = await co.booked(tour, { adults: 2 });
      await co.inBrowser(async (page) => {
        for (const name of ["ida", "ben"]) await page.make("join_list", { departure_id: id(tour), email: `${name}.wait.${engine}@day-guests.dev`, language: "en-US", seats: 1 });
      });
      const read = async (port: StaffPort) => (await readLists(port, id(tour)))[0]!;
      expect([(await read(ports.desk)).entries.length, (await read(ports.desk)).free]).toEqual([2, 0]);
      const adult = { price: co.at.adult, qty: 1 };
      const settings = (await ports.office.rows("settings"))[0]!;
      const until = offerUntil(await tourNow(tour), settings, co.now())!;
      // Full: no offer is made, and they wait as before.
      const [ida] = (await read(ports.office)).entries;
      expect(await refusal(offerTo(ports.office, await tourNow(tour), ida!, [adult], until))).not.toBe("taken");
      expect((await read(ports.office)).entries[0]!["state"]).toBe("waiting");
      ok(await co.change(co.staff.desk.caller, "bookings", holder["id"], { state: "cancelled", cancelled_by: "guest" }));
      // Two people offer it at the same moment.
      const both = await Promise.all([refusal(offerTo(ports.office, await tourNow(tour), ida!, [adult], until)), refusal(offerTo(ports.desk, await tourNow(tour), ida!, [adult], until))]);
      expect(both).toContain("taken");
      const offers = (await co.rows("bookings")).filter((b) => String(b["waitlist_id"]) === id(ida));
      expect(offers.map((b) => b["state"])).toEqual(["offered"]);
      await co.until(async () => ((await mailsOf("offer", offers[0]!["id"])) === 1 ? true : undefined), "the offer", 200_000, 1_000);
      await co.later(Date.parse(until) + 2 * MINUTE);
      await again("office", "desk");
      await reach(offers[0]!["id"], "lapsed");
      const missed = await co.until(async () => (await read(ports.office)).entries.find((e) => e["state"] === "missed"), "the offer to be missed", 300_000, 1_000);
      await waitAgain(ports.desk, missed);
      expect((await read(ports.office)).entries.find((e) => id(e) === id(ida))!["state"]).toBe("waiting");
    }, 1_200_000);

    it("writes to a whole tour, with the guests of a hotel, and names whom nothing can reach", async () => {
      const tour = await co.departure(180);
      const hotel = await co.make("resellers", { name: "Quay hotel", kind: "hotel", email: `quay.${engine}@day-guests.dev`, code: `QUAY${engine.slice(0, 2)}`, collects: "them", language: "en-US" });
      const web = await co.guestBooked(tour, { adults: 1 });
      const sold = await co.booking(tour, { adults: 1, more: { way: "reseller", reseller_code: hotel["code"], email: `sold.${engine}@day-guests.dev`, buyer_name: "Sold There" } });
      await co.set("bookings", sold["id"], { state: "resold" }, co.staff.desk.caller);
      const phone = await co.booked(tour, { adults: 1, more: { email: null, phone: "0170 0000 15" } });
      for (const p of [sold, phone]) await co.until(async () => ((await booking(p["id"]))["customer_id"] === null ? undefined : true), "the guest to be on file", 150_000, 500);
      const told = await tellAll(ports.office, id(tour), { kind: "message", subject: "Bring a jacket", body: "It is windy on the water.", byText: false });
      expect(told.missed.map(id)).toEqual([id(phone)]);
      for (const p of [web.id, sold["id"]]) await co.until(async () => ((await heard("message", p)) === 1 ? true : undefined), "the mail to the party", 200_000, 1_000);
    }, 600_000);

    it("whatever makes vouchers is paused, then taken away, between the mail and the press: refused, and nobody's money is lost", async () => {
      const off = await co.departure(190);
      const [late, asked, taken, wished] = [await co.guestBooked(off, { adults: 1 }), await co.guestBooked(off, { adults: 1 }), await co.guestBooked(off, { adults: 1 }), await co.guestBooked(off, { adults: 1 })];
      await callOffAll(ports.office, [id(off)], "weather", "A storm.", () => undefined);
      for (const g of [late, asked, taken, wished]) await reach(g.id, "to_choose");
      await choose(taken.id, "voucher_wanted");
      await reach(taken.id, "voucher");
      const pause = (paused: boolean) => co.root.patch("/api/v1/add-ons/offers", { attachedTo: "tours", enabled: !paused }).then(ok);
      const refused = (work: Promise<unknown>) => work.then(() => null, (error: unknown) => error);
      const door = async (b: unknown, open: boolean) => {
        const v = await co.visitor("link", String((await booking(b))["link_token"]));
        await co.until(async () => ((await v.ask("GET", `records/${refOf("own_voucher")}?limit=1`)).status < 400) === open ? true : undefined, `the door to be ${open ? "open" : "shut"}`, 60_000, 1_000);
      };
      await byLink(late.id, async (page) => {
        expect(givesVouchers(page)).toBe(true);
        const email = String((await booking(asked.id))["email"]);
        const before = (await co.mails(email)).length;
        await page.sendLink(email, "en-US");
        const code = await co.until(async () => (await co.mails(email)).slice(before).map((m) => /(?<!\d)(\d{6})(?!\d)/.exec(m.text)?.[1]).find((c) => c !== undefined), "the mail with the figures", 60_000, 250);
        expect([await page.enterCode(email, code!), page.opens("my_voucher")]).toEqual([true, true]);
        // The page is open since before; Adminium takes some seconds to shut the door.
        await pause(true);
        await door(late.id, false);
        for (const [at, b] of [["own_voucher", late], ["my_voucher", asked]] as const) expect(isShut(await refused(page.change(at, String(b.id), { state: "voucher_wanted" }))), at).toBe(true);
        expect(page.holds("customer")).toBe(true);
        // The choice stays open and nothing is lost: the money can be had while it is paused.
        expect(stateOf(await mine(page))).toBe("to_choose");
        await page.change("own_booking", String(late.id), { state: "money_back" });
        expect(stateOf(await mine(page))).toBe("money_back");
        await pause(false);
        await door(late.id, true);
        // Taken away for good, with this page still open: Adminium wants it paused first.
        await pause(true);
        ok(await co.root.delete("/api/v1/add-ons/offers"));
        await door(asked.id, false);
        expect(isShut(await refused(page.change("my_voucher", String(asked.id), { state: "voucher_wanted" })))).toBe(true);
        await page.change("my_bookings", String(asked.id), { state: "money_back" });
      });
      // Loaded now, the page has no such choice.
      await byLink(wished.id, async (page) => expect(givesVouchers(page)).toBe(false));
      // A wish that nothing answers any more becomes money.
      await co.set("bookings", wished.id, { state: "voucher_wanted" });
      await co.later(co.now() + 7 * HOUR);
      await again("office", "owner", "desk", "money");
      await reach(wished.id, "money_back");
      expect((await owedOf(ports.office, id(off))).map((o) => [id(o.booking), o.amount]).sort()).toEqual([late, asked, wished].map((g) => [String(g.id), 38]).sort());
      // Whoever has theirs keeps it.
      expect(await state(taken.id)).toBe("voucher");
    }, 900_000);
  });
