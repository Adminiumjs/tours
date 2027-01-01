/**
 * The office on a real Adminium, through the calls its pages make: programs, single tours, the week, guides who are away,
 * suppliers and the page they answer on, and what is done for one party. Everybody acts with their own role; the Super
 * Admin only looks up a private link, as the mail would carry it.
 */
import { parseStaffConfig } from "@adminiumjs/app-kit/staff";
import { beforeAll, describe, expect, it } from "vitest";

import { idOf, yes } from "../data/rows.ts";
import { addDays, dayIn, timeIn } from "../i18n/format.ts";
import { clashOf, optionsFor, troublesOf, weekdayOf } from "../screens/office/plan.ts";
import { needsOf } from "../screens/office/needs.ts";
import { liveStaff } from "../staff/live.ts";
import type { StaffPort } from "../staff/port.ts";
import {
  addHelper, anotherSupplier, answerFor, askAgain, askSupplier, cancelBooking, cancelByUs, cancelStep, changeParty, changeWeekly, changeWho, copyProgram, daysFor, endWeekly, findBookings, giveTo, handOver, lastToLead,
  letMoveUntil, linkAgain, makeWeekly, mayMove, moveBooking, moveTour, ordersOf, partsAhead, putOnSale, readBooking, readPlan, readProgram, readToday, readTour, saveDeparture, savePrices, saveText, saveUnderSlug, setAway, setLeads,
  swapGuides, today, toursOfSlots, writeNote,
} from "../staff/ports/office.ts";
import { closeOn, hasCalendar, holidaysAhead, WHOLE } from "../staff/ports/holidays.ts";
import { tellAll } from "../staff/ports/calloff.ts";
import { companyOn, DAY, HOUR, ok, why, ZONE, type Row, type StaffKey } from "../testing/company.ts";
import { ENGINES } from "../testing/contract-harness.ts";

const refusal = (work: Promise<unknown>) => work.then(() => "taken", (error: { code?: string }) => error.code ?? String(error));

for (const [engine, there] of ENGINES)
  // Each step stands on the ones before it.
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = companyOn(engine, "office", { addOns: ["holiday-calendars"] });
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
    const day = (n: number) => addDays(today(ports.office), n);
    const dayOf = (at: string) => dayIn(at, ZONE);
    const id = (row: Row | undefined) => String(row!["id"]);
    const fresh = async (table: string, row: Row) => (await ports.office.row(table, id(row)))!;
    const made = {} as Record<"holm" | "ropes" | "fjord" | "tour" | "other" | "rolls" | "anna" | "slot", Row>;
    let [jule, tarek] = ["", ""];
    beforeAll(async () => {
      for (const who of ["owner", "office", "money", "desk", "guide", "guide2"] as const) ports[who] = await portOf(who);
      [jule, tarek] = [id(co.at.jule), id(co.at.tarek)];
    }, 200_000);

    it("answers every page of a company with no tour yet", async () => {
      for (const who of ["owner", "office", "desk"] as const) {
        const port = ports[who];
        const w = await readToday(port);
        expect([w.plan.tours, w.few, w.choosing, w.waitlist, w.requests, w.parts], who).toEqual([[], [], [], [], [], []]);
        expect(needsOf(port, w, []), who).toEqual([]);
        expect(await findBookings(port, ""), who).toEqual([]);
        expect(await findBookings(port, "Nobody 0171"), who).toEqual([]);
      }
      expect(await ordersOf(ports.office)).toEqual([]);
    });

    it("makes a program with its words, prices and parts, and a second one of the same name", async () => {
      made.holm = await ports.office.save("suppliers", { name: "Holm smokehouse", kind: "food", email: `holm.${engine}@day-guests.dev`, language: "en-US" });
      made.ropes = await ports.office.save("suppliers", { name: "Kai catering", kind: "food", email: `kai.${engine}@day-guests.dev`, language: "en-US" });
      const program = { name: "Fjord trip", kind: "boat", minutes: 180, places: 12, minimum: 2, meeting_point_id: co.at.quay["id"], tax_rate: "19.00", kept_back: 0 };
      const parts = [{ title: "Fuel", kind: "transport", cost_basis: "tour", cost: "90.00" }, { title: "Fish rolls", kind: "food", source: "supplier", supplier_id: made.holm["id"], cost_basis: "person", cost: "4.50", state: "to_ask" }];
      const first = await saveUnderSlug(ports.office, { program, prices: [{ label: "Adult", price: "49.00", seats: 1, is_adult: 1 }], parts });
      const second = await saveUnderSlug(ports.office, { program, prices: [{ label: "Adult", price: "49.00", seats: 1, is_adult: 1 }] });
      expect([first["slug"], second["slug"]]).toEqual(["fjord-trip", "fjord-trip-2"]);
      await saveText(ports.office, id(first), "en-US", { title: "Fjord trip", short: "Three hours." });
      await saveText(ports.office, id(first), "en-US", { short: "Three hours on the water." });
      const page = (await readProgram(ports.office, id(first)))!;
      expect(page.texts.map((x) => [x["title"], x["short"]])).toEqual([["Fjord trip", "Three hours on the water."]]);
      await savePrices(ports.office, id(first), [{ id: page.prices[0]!["id"], label: "Adult", price: "49.00", seats: 1, is_adult: 1 }, { id: null, label: "Child", price: "29.00", seats: 1, is_adult: 0 }]);
      made.fjord = await putOnSale(ports.office, id(first));
      expect(made.fjord["state"]).toBe("on_sale");
      const copy = await copyProgram(ports.office, (await readProgram(ports.office, id(first)))!, "Fjord trip, in the evening");
      const copied = (await readProgram(ports.office, id(copy)))!;
      expect([copy["state"], copied.prices.length, copied.parts.length, copied.texts.length]).toEqual(["draft", 2, 2, 1]);
      expect(await refusal(ports.desk.update("programs", id(first), { places: 40 }))).not.toBe("taken");
    });

    it("makes one tour on one day with its parts, in the same save", async () => {
      made.tour = await saveDeparture(ports.office, { program: made.fjord, day: day(6), starts: "11:00", language: "en-US" });
      made.other = await saveDeparture(ports.office, { program: made.fjord, day: day(6), starts: "15:00", language: "en-US" });
      expect([dayOf(String(made.tour["starts_at"])), timeIn(String(made.tour["starts_at"]), ZONE), Number(made.tour["places"])]).toEqual([day(6), "11:00", 12]);
      const page = (await readTour(ports.office, id(made.other)))!;
      expect(page.parts.map((p) => [p["title"], p["state"]])).toEqual([["Fuel", "not_needed"], ["Fish rolls", "to_ask"]]);
      await writeNote(ports.office, id(made.tour), "The quay is being repaired.");
      expect((await readTour(ports.owner, id(made.tour)))!.notes.map((n) => n["text"])).toEqual(["The quay is being repaired."]);
    });

    it("two people change the same tour: the second is told, and nothing of the first is lost", async () => {
      const [mine, theirs] = [await fresh("departures", made.tour), (await ports.owner.row("departures", id(made.tour)))!];
      await giveTo(ports.office, id(made.tour), jule, { guide_id: mine["guide_id"] ?? null });
      expect(await refusal(giveTo(ports.owner, id(made.tour), tarek, { guide_id: theirs["guide_id"] ?? null }))).toBe("ROW_CHANGED");
      expect(idOf((await fresh("departures", made.tour))["guide_id"])).toBe(jule);
      const moved = await moveTour(ports.office, made.other, day(6), "15:30");
      expect(await refusal(moveTour(ports.owner, made.other, day(7), "15:00"))).toBe("ROW_CHANGED");
      made.other = await moveTour(ports.office, moved, day(6), "15:00");
      expect([timeIn(String(made.other["starts_at"]), ZONE), timeIn(String(made.other["ends_at"]), ZONE)]).toEqual(["15:00", "18:00"]);
    });

    it("nobody leads two tours at once, and the page says why before anybody presses", async () => {
      const same = await saveDeparture(ports.office, { program: made.fjord, day: day(6), starts: "12:00", language: "en-US" });
      expect(await refusal(giveTo(ports.office, id(same), jule))).toBe("BOOKING_TAKEN");
      const plan = await readPlan(ports.office, day(6), day(6));
      expect(clashOf(jule, same, plan)).not.toBeNull();
      const fits = Object.fromEntries(optionsFor(same, plan, dayOf).map((o) => [String(o.guide["id"]), o.fit]));
      expect([fits[jule], fits[tarek]]).toEqual(["leads", "free"]);
      // The boat too is one boat.
      await ports.office.update("departures", id(made.tour), { vehicle_id: co.at.boat["id"] });
      expect(await refusal(ports.office.update("departures", id(same), { vehicle_id: co.at.boat["id"] }))).toBe("BOOKING_TAKEN");
      // A second pair of hands is not refused; the page shows it.
      await addHelper(ports.office, id(same), co.at.jule);
      expect(troublesOf(same, await readPlan(ports.office, day(6), day(6)), dayOf, true).length).toBeGreaterThan(0);
      await giveTo(ports.office, id(same), tarek);
      await swapGuides(ports.office, await fresh("departures", made.tour), await fresh("departures", same));
      expect([idOf((await fresh("departures", made.tour))["guide_id"]), idOf((await fresh("departures", same))["guide_id"])]).toEqual([tarek, jule]);
      // One of them changed since the page was read: none of the two moves.
      const old = await fresh("departures", same);
      await giveTo(ports.owner, id(same), null);
      expect(await refusal(swapGuides(ports.office, await fresh("departures", made.tour), old))).toBe("ROW_CHANGED");
      expect([idOf((await fresh("departures", made.tour))["guide_id"]), idOf((await fresh("departures", same))["guide_id"])]).toEqual([tarek, null]);
    });

    it("a guide is away: their tours go to others, one that is refused stays and says so", async () => {
      const free = await saveDeparture(ports.office, { program: made.fjord, day: day(8), starts: "11:00", language: "en-US", guide: tarek });
      const taken = await saveDeparture(ports.office, { program: made.fjord, day: day(9), starts: "11:00", language: "en-US", guide: tarek });
      await saveDeparture(ports.office, { program: made.fjord, day: day(9), starts: "12:00", language: "en-US", guide: jule });
      await setAway(ports.office, tarek, day(8), day(9), "other");
      const plan = await readPlan(ports.office, day(8), day(9));
      expect(troublesOf(plan.tours.find((t) => id(t) === id(free))!, plan, dayOf, true).length).toBeGreaterThan(0);
      expect(optionsFor(taken, plan, dayOf).find((o) => id(o.guide) === tarek)?.fit).toBe("now");
      const done = await handOver(ports.office, [{ tour: free, guide: jule }, { tour: taken, guide: jule }]);
      expect(done.map((d) => (d.error === null ? "over" : (d.error as { code?: string }).code))).toEqual(["over", "BOOKING_TAKEN"]);
      expect(idOf((await fresh("departures", taken))["guide_id"])).toBe(tarek);
      const w = await readToday(ports.office);
      expect(JSON.stringify(needsOf(ports.office, w, [made.holm]))).toContain(`"${id(taken)}"`);
      await giveTo(ports.office, id(taken), null);
    });

    it("says who may lead what, and never leaves a tour to nobody", async () => {
      const all = async () => ({ programs: [co.at.harbour, made.fjord], guides: await ports.office.rows("guides"), leads: await ports.office.rows("program_guides") });
      // Nobody is named for the fjord: all may. Without Jule the others are named.
      await setLeads(ports.office, jule, [id(co.at.harbour)], await all());
      const now = await all();
      expect(now.leads.filter((l) => idOf(l["program_id"]) === id(made.fjord)).map((l) => idOf(l["guide_id"]))).toEqual([tarek]);
      expect(lastToLead(tarek, [], now).map(id)).toEqual([id(made.fjord)]);
      await setLeads(ports.office, jule, [id(co.at.harbour), id(made.fjord)], now);
      expect(lastToLead(tarek, [], await all())).toEqual([]);
    });

    it("every week from a day on: made ahead, each with its parts from the start", async () => {
      await makeWeekly(ports.office, { program: made.fjord, weekdays: [weekdayOf(day(4))], times: [{ starts: "09:00", guide: null }], from: day(4), until: null, vehicle: null, places: 12, language: "en-US" });
      made.slot = (await ports.office.rows("departure_slots"))[0]!;
      const tours = await co.until(async () => {
        const list = await toursOfSlots(ports.office, [id(made.slot)], day(0));
        return list.length >= 4 ? list : undefined;
      }, "the weekly departures", 120_000, 1_000);
      expect(tours.slice(0, 3).map((t) => dayOf(String(t["starts_at"])))).toEqual([day(4), day(11), day(18)]);
      const parts = await ports.office.rows("departure_parts", { order: "position.asc" });
      for (const tour of tours) expect(parts.filter((p) => String(idOf(p["departure_id"])) === id(tour)).map((p) => [p["title"], p["state"]]), dayOf(String(tour["starts_at"]))).toEqual([["Fuel", "not_needed"], ["Fish rolls", "to_ask"]]);
      expect((await partsAhead(ports.office, id(made.fjord), { title: "Fish rolls", kind: "food" })).parts.length).toBeGreaterThanOrEqual(3);
    });

    it("another time from a later week on: a tour with guests keeps its own", async () => {
      const list = await toursOfSlots(ports.office, [id(made.slot)], day(0));
      const [adult] = (await readProgram(ports.office, id(made.fjord)))!.prices;
      const kept = list.find((t) => dayOf(String(t["starts_at"])) === day(18))!;
      const held = await co.make("bookings", { program_id: made.fjord["id"], departure_id: kept["id"], buyer_name: "Lena Krause", phone: "0170 0000 11", email: `lena.${engine}@day-guests.dev`, language: "en-US", seats: 2, acknowledged: true }, { booking_lines: [{ price_id: adult!["id"], qty: 2 }] }, co.staff.desk.caller);
      await co.pays(held);
      await co.set("bookings", held["id"], { state: "booked" }, co.staff.desk.caller);
      const next = await changeWeekly(ports.office, made.slot, day(11), { starts: "10:00" });
      expect(id(next)).toBe(id(made.slot));
      const timeOf = (t: Row) => timeIn(String(t["starts_at"]), ZONE);
      const was = timeOf(kept);
      const after = await co.until(async () => {
        const all = await toursOfSlots(ports.office, [id(made.slot)], day(11));
        return all.length >= 3 && all.every((t) => id(t) === id(kept) || timeOf(t) === "10:00") ? all : undefined;
      }, "the weeks at the new time", 200_000, 1_000);
      expect(was).not.toBe("10:00");
      expect(timeOf(after.find((t) => id(t) === id(kept))!)).toBe(was);
      // One tour a day, whoever stayed at the old hour.
      expect(new Set(after.map((t) => dayOf(String(t["starts_at"])))).size).toBe(after.length);
      await endWeekly(ports.office, [next], day(12));
      await co.until(async () => ((await toursOfSlots(ports.office, [id(next)], day(13))).length === 1 ? true : undefined), "no more weeks", 200_000, 1_000);
      expect((await toursOfSlots(ports.office, [id(made.slot)], day(13))).map(id)).toEqual([id(kept)]);
    });

    it("asks a supplier, who answers on their own page and sees nothing of a guest", async () => {
      made.rolls = (await readTour(ports.office, id(made.tour)))!.parts.find((p) => p["title"] === "Fish rolls")!;
      made.rolls = await askSupplier(ports.office, made.rolls, 6);
      expect(made.rolls["state"]).toBe("asked");
      expect((await ordersOf(ports.office, id(made.holm))).map((o) => id(o.part))).toContain(id(made.rolls));
      const before = String((await co.row("departure_parts", made.rolls["id"]))["link_token"]);
      await co.inBrowser(async (page) => {
        expect(page.holds("supplier")).toBe(false);
        expect(await page.open("supplier", before)).toBe(true);
        const [part] = await page.rows("part");
        expect(part).toMatchObject({ title: "Fish rolls", tour: "Fjord trip", state: "asked" });
        expect(Number(part!["people"])).toBe(6);
        for (const column of ["cost", "departure_id", "supplier_id", "supplier_email"]) expect(part, column).not.toHaveProperty(column);
        for (const door of ["own_booking", "my_bookings"] as const) expect(await page.rows(door).catch(() => []), door).toEqual([]);
        await page.change("part", id(part), { state: "confirmed", confirmed_cost: "2.60", confirmed_basis: "person", reference: "RE 2027 0412", supplier_note: "At the back door." });
        expect(await refusal(page.change("part", id(part), { state: "declined" }))).not.toBe("taken");
      });
      const said = await fresh("departure_parts", made.rolls);
      expect([said["state"], Number(said["confirmed_cost"]), said["reference"], said["supplier_note"]]).toEqual(["confirmed", 2.6, "RE 2027 0412", "At the back door."]);
      // Two more guests: asked anew, and the link of before opens nothing.
      made.rolls = await askAgain(ports.office, said, 8);
      expect(await refusal(askAgain(ports.owner, said, 9))).toBe("ROW_CHANGED");
      const link = String((await co.row("departure_parts", made.rolls["id"]))["link_token"]);
      expect(link).not.toBe(before);
      await co.inBrowser(async (page) => {
        expect(await page.open("supplier", before)).toBe(false);
        expect(await page.open("supplier", link)).toBe(true);
        const [part] = await page.rows("part");
        expect([part!["state"], Number(part!["people"]), part!["reference"]]).toEqual(["asked", 8, "RE 2027 0412"]);
        // The number they said yes to, its day, and the place it is brought to.
        expect([Number(part!["people_before"]), part!["yes_at"] === null, idOf(part!["meeting_point_id"])]).toEqual([6, false, idOf(said["meeting_point_id"])]);
        expect((await page.rows("supplier_place")).find((p) => String(p["id"]) === idOf(part!["meeting_point_id"]))).toMatchObject({ name: "Quay 4", street: "Am Kai 4" });
        await page.change("part", id(part), { state: "declined", supplier_note: "Too many." });
      });
      const no = await fresh("departure_parts", made.rolls);
      expect(needsOf(ports.office, await readToday(ports.office), [made.holm]).length).toBeGreaterThan(0);
      const other = await anotherSupplier(ports.office, no, id(made.ropes), 8);
      expect([other["state"], idOf(other["supplier_id"]), other["reference"], other["confirmed_cost"]]).toEqual(["asked", id(made.ropes), null, null]);
      // Another supplier on the same part is told nothing of what the first one said.
      const theirs = String((await co.row("departure_parts", other["id"]))["link_token"]);
      await co.inBrowser(async (page) => {
        expect(await page.open("supplier", theirs)).toBe(true);
        const [part] = await page.rows("part");
        expect([Number(part!["people_before"]), part!["yes_at"] ?? null]).toEqual([0, null]);
      });
      expect((await answerFor(ports.office, other, "confirmed"))["state"]).toBe("confirmed");
    });

    it("finds a party by name, code and phone, and moves it", async () => {
      const [party] = await findBookings(ports.desk, "krau");
      expect((await findBookings(ports.office, String(party!["ref"]).slice(-5))).map(id)).toEqual([id(party)]);
      expect((await findBookings(ports.office, "0000 11")).map(id)).toEqual([id(party)]);
      expect((await findBookings(ports.money, "Krause")).map(id)).toEqual([id(party)]);
      expect((await findBookings(ports.office, "")).map(id)).toContain(id(party));
      const page = (await readBooking(ports.office, id(party)))!;
      expect([page.lines.length, page.payments.length, Number(page.booking["paid"]), page.program?.["name"]]).toEqual([1, 1, 98, "Fjord trip"]);
      expect(mayMove(page.booking, co.now())).toBe(true);
      const days = await daysFor(ports.desk, page.booking);
      expect(days.map(id)).toContain(id(made.tour));
      expect(days.map(id)).not.toContain(String(page.booking["departure_id"]));
      made.anna = await moveBooking(ports.desk, id(party), id(made.tour));
      expect([made.anna["state"], idOf(made.anna["departure_id"])]).toEqual(["booked", id(made.tour)]);
      expect(Number((await fresh("departures", made.tour))["booked"])).toBe(2);
      // A part nobody was asked for counts with whoever is booked; the one a supplier knows a number of keeps that.
      const count = async () => Object.fromEntries((await readTour(ports.office, id(made.tour)))!.parts.map((p) => [p["title"], Number(p["heads"])]));
      expect(await co.until(async () => { const now = await count(); return now["Fuel"] === 2 ? now : undefined; }, "the parts to count two", 120_000, 1_000)).toEqual({ Fuel: 2, "Fish rolls": 8 });
    });

    it("more and fewer people: the places first, then the sum", async () => {
      const page = async () => (await readBooking(ports.desk, id(made.anna)))!;
      const prices = (await page()).prices;
      const count = (adult: number, child: number) => new Map(prices.map((p) => [id(p), p["label"] === "Adult" ? adult : child]));
      const sums = (b: Row) => [b["state"], Number(b["seats"]), Number(b["total"]), Number(b["due"])];
      expect(sums(await changeParty(ports.desk, await page(), count(2, 1)))).toEqual(["booked", 3, 127, 29]);
      expect(Number((await fresh("departures", made.tour))["booked"])).toBe(3);
      const stale = await page();
      await changeParty(ports.office, await page(), count(2, 2));
      expect(await refusal(changeParty(ports.desk, stale, count(3, 1)))).toBe("ROW_CHANGED");
      expect(await refusal(changeParty(ports.desk, await page(), count(13, 0)))).not.toBe("taken");
      expect(sums((await page()).booking)).toEqual(["booked", 4, 156, 58]);
      const less = await changeParty(ports.desk, await page(), count(1, 0));
      expect([...sums(less), Number(less["give_back"])]).toEqual(["booked", 1, 49, -49, 49]);
    });

    it("cancels by the steps for the desk, and only the office cancels for the company", async () => {
      const held = (await readBooking(ports.desk, id(made.anna)))!.booking;
      expect(await refusal(cancelByUs(ports.desk, held, 0))).not.toBe("taken");
      expect(await refusal(ports.money.update("bookings", id(held), { note: "x" }))).not.toBe("taken");
      const until = new Date(Date.parse(String(held["starts_at"])) - 2 * HOUR).toISOString();
      expect(Date.parse(String((await letMoveUntil(ports.office, id(held), until))["move_until"]))).toBe(Date.parse(until));
      const mails = (await co.mails(String(held["email"]))).length;
      await linkAgain(ports.desk, id(held));
      await co.until(async () => ((await co.mails(String(held["email"]))).length > mails ? true : undefined), "the link again", 120_000, 1_000);
      const step = cancelStep(held, co.now())!;
      expect(step).toEqual({ state: "cancelled", keep: 0 });
      const gone = await cancelBooking(ports.desk, held, step);
      expect([gone["state"], gone["cancelled_by"], Number(gone["kept_total"]), Number(gone["give_back"])]).toEqual(["cancelled", "office", 0, 98]);
      expect(await refusal(cancelBooking(ports.office, held, step))).toBe("ROW_CHANGED");
      const party = await co.booked(await co.departure(5 * 24), { adults: 2 });
      const ours = await cancelByUs(ports.office, (await ports.office.row("bookings", id(party)))!, 50, "The boat is too small for your chair.");
      expect([ours["state"], Number(ours["kept_total"]), Number(ours["give_back"])]).toEqual(["cancelled_by_us", 38, 38]);
      const told = await co.until(async () => (await co.mails(String(ours["email"]))).find((m) => m.text.includes("The boat is too small for your chair.")), "the mail with the reason", 120_000, 1_000);
      expect(told.text).toContain(String(ours["ref"]));
    });

    it("a wrong address is put right: the next mail goes to the new one, and the old one opens nothing more", async () => {
      const party = await co.guestBooked(await co.departure(4 * 24 + 3), { adults: 1 });
      const right = `right.${engine}@day-guests.dev`;
      const now = await changeWho(ports.desk, (await ports.desk.row("bookings", String(party.id)))!, { email: right, phone: "0170 0000 13" });
      expect([now["email"], now["phone"]]).toEqual([right, "0170 0000 13"]);
      await linkAgain(ports.desk, String(party.id));
      await co.until(async () => ((await co.mails(right)).length > 0 ? true : undefined), "the mail to the new address", 120_000, 1_000);
      expect(await (await co.guest(party.email)).list("my_bookings")).toEqual([]);
    });

    it("writes to everybody of a tour once", async () => {
      const tour = await co.departure(4 * 24);
      // Two booked at the desk, one of them by phone only; and one on the page, who is on file already.
      const online = await co.guestBooked(tour, { adults: 1 });
      const parties = [await co.booked(tour, { adults: 1 }), { email: online.email }];
      const byPhone = await co.booked(tour, { adults: 1, more: { email: null, phone: "0170 0000 12" } });
      const said = await tellAll(ports.office, String(tour["id"]), { kind: "message", subject: "Bring a jacket", body: "It is windy on the water.", byText: false });
      // Whoever has no address is named, so that somebody calls.
      expect([said.reached, said.missed.map(id)]).toEqual([2, [id(byPhone)]]);
      for (const p of parties) await co.until(async () => ((await co.mails(String(p["email"]))).some((m) => m.subject.includes("Bring a jacket")) ? true : undefined), "the mail to the party", 130_000, 1_000);
      expect(await co.told("message")).toHaveLength(2);
    });

    it("shows each role what is theirs: no pay to the office, no money of a tour to desk and guide, no guests to a guide who does not lead", async () => {
      const guide = (await ports.office.row("guides", jule))!;
      for (const column of ["pay_tour", "pay_hour", "pay_guest"]) expect(guide, column).not.toHaveProperty(column);
      expect(await refusal(ports.office.update("guides", jule, { pay_tour: "90.00" }))).not.toBe("taken");
      expect(Number((await ports.owner.row("guides", jule))!["pay_tour"])).toBe(60);
      const seen = async (who: StaffKey) => (await ports[who].row("departures", id(made.tour)).catch(() => null)) ?? {};
      expect(await seen("office")).toHaveProperty("parts_cost");
      for (const who of ["desk", "guide2"] as const) for (const column of ["sales", "parts_cost", "profit", "pay"]) expect(await seen(who), `${who} ${column}`).not.toHaveProperty(column);
      expect(await seen("office")).not.toHaveProperty("profit");
      expect(ports.guide.me().can("suppliers", "read")).toBe(false);
      const mine = await ports.guide.rows("bookings").catch(() => []);
      const led = new Set((await ports.guide.rows("departures")).filter((t) => idOf(t["guide_id"]) === jule).map(id));
      expect(mine.every((b) => led.has(String(b["departure_id"])))).toBe(true);
      expect(yes(guide["active"])).toBe(true);
    });

    it("the evening before: the free time is over, and the office still gives more of it", async () => {
      const tour = await co.departure(30);
      const party = await co.booked(tour, { adults: 2 });
      await co.later(co.now() + 0.5 * DAY);
      await again("office", "desk");
      const late = (await ports.desk.row("bookings", id(party)))!;
      expect(mayMove(late, co.now())).toBe(false);
      expect(cancelStep(late, co.now())?.state).toBe("cancelled_part");
      const other = await co.departure(72);
      expect(await refusal(moveBooking(ports.desk, id(party), id(other)))).not.toBe("taken");
      expect((await ports.desk.row("bookings", id(party)))!["state"]).toBe("booked");
      await letMoveUntil(ports.office, id(party), new Date(co.now() + 15 * 60_000).toISOString());
      expect(idOf((await moveBooking(ports.office, id(party), id(other)))["departure_id"])).toBe(id(other));
    });

    it("closes on public holidays from the calendar: none twice, and a tour planned on one stays", async () => {
      const ahead = (who: StaffKey) => holidaysAhead(ports[who], "de", day(1));
      expect([hasCalendar(ports.office), [...(await ahead("office")).keys()]]).toEqual([true, [WHOLE]]);
      // This year's: the add-on brings the next one's as well, once they are known.
      const days = (await ahead("owner")).get(WHOLE)!.filter((d) => d.day.startsWith("2027"));
      expect(days.map((d) => d.name)).toEqual(["Tag der Deutschen Einheit", "Erster Weihnachtstag", "Zweiter Weihnachtstag"]);
      const [first, second] = [days[0]!, days[1]!];
      const tour = await co.departure((Date.parse(`${first.day}T10:00:00Z`) - co.now()) / HOUR);
      const party = await co.booked(tour, { adults: 2 });
      expect(await closeOn(ports.office, [first])).toBe(1);
      expect(await closeOn(ports.owner, [first, second])).toBe(1);
      const closed = await ports.office.rows("closures", { where: [{ column: "from_on", op: "gte", value: first.day }, { column: "to_on", op: "lte", value: second.day }], order: "from_on.asc" });
      expect(closed.map((c) => [String(c["from_on"]).slice(0, 10), String(c["to_on"]).slice(0, 10), c["reason"], idOf(c["holiday_id"]), yes(c["active"])])).toEqual([first, second].map((d) => [d.day, d.day, d.name, d.id, true]));
      expect([(await ports.office.row("departures", id(tour)))!["state"], (await ports.office.row("bookings", id(party)))!["state"]]).toEqual(["planned", "booked"]);
      for (const who of ["desk", "money", "guide"] as const) expect(await refusal(ahead(who)), who).not.toBe("taken");
    });
  });
