/** What the app rests on, each as it would go wrong on a busy day: the last place, a week made by the clock, a storm. */
import { describe, expect, it } from "vitest";

import { refOf } from "../data/public/doors.ts";
import { companyOn, DAY, HOUR, MINUTE, ok, why, type Row } from "../testing/company.ts";
import { ENGINES } from "../testing/contract-harness.ts";

const OWN = refOf("own_booking");

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = companyOn(engine, "proofs", { addOns: ["offers"] });
    const booked = async (tour: Row) => Number((await co.row("departures", tour["id"]))["booked"]);
    const state = async (id: unknown) => (await co.row("bookings", id))["state"];

    it("sells the last five places to five of fifty who press at once, each with their line", async () => {
      const tour = await co.departure(72, { places: 5 });
      const all: Awaited<ReturnType<typeof co.books>>[] = [];
      for (let from = 0; from < 50; from += 10) all.push(...(await Promise.all(Array.from({ length: 10 }, () => co.books(tour)))));
      const taken = all.filter((b) => b.reply.status === 201);
      expect(taken).toHaveLength(5);
      expect([...new Set(all.filter((b) => b.reply.status !== 201).map((b) => b.reply.code))]).toEqual(["PUBLIC_SOLD_OUT"]);
      expect(await booked(tour)).toBe(5);
      const lines = await co.rows("booking_lines");
      for (const one of taken) expect(lines.filter((l) => String(l["booking_id"]) === String(one.id))).toHaveLength(1);
      // One more place, and what was held for a guest who never paid is free again.
      await co.later(co.now() + 17 * MINUTE);
      await co.until(async () => ((await booked(tour)) === 0 ? true : undefined), "the holds to end", 100_000, 2_000);
      ok((await co.books(tour)).reply, 201);
    });

    it("lets one of two guests move to the last place, and leaves the other where they were", async () => {
      const [from, last] = [await co.departure(80), await co.departure(100, { places: 1 })];
      const guests = [await co.guestBooked(from), await co.guestBooked(from)];
      for (const g of guests) ok(await g.page.change(OWN, g.id, { state: "moving" }));
      const moves = await Promise.all(guests.map((g) => g.page.change(OWN, g.id, { departure_id: last["id"] })));
      expect(moves.map((m) => m.status).sort(), JSON.stringify(moves.map((m) => m.body))).toEqual([200, 409]);
      expect([await booked(from), await booked(last)]).toEqual([1, 1]);
      const [won, lost] = moves[0]!.status === 200 ? guests : [guests[1]!, guests[0]!];
      ok(await won!.page.change(OWN, won!.id, { state: "booked" }));
      const [there_, here] = [await co.row("bookings", won!.id), await co.row("bookings", lost!.id)];
      expect(String(there_["starts_at"]).slice(0, 16)).toBe(String((await co.row("departures", last["id"]))["starts_at"]).slice(0, 16));
      expect([here["state"], String(here["departure_id"])]).toEqual(["moving", String(from["id"])]);
      // Whoever moved is told once of the new day; whoever did not is told nothing.
      await co.until(async () => ((await co.told("moved", { booking_id: won!.id })).length === 1 ? true : undefined), "the mail about the new day", 90_000, 1_000);
      expect(await co.told("moved", { booking_id: lost!.id })).toEqual([]);
      // Nothing chosen in a quarter of an hour: the booking stands as it was.
      await co.later(co.now() + 17 * MINUTE);
      await co.until(async () => ((await state(lost!.id)) === "booked" ? true : undefined), "the unfinished move to end", 100_000, 2_000);
      expect(await co.told("moved", { booking_id: lost!.id })).toEqual([]);
    });

    it("makes the weeks ahead from a weekly departure, with its guide and boat, and never two tours for one guide", async () => {
      const slot = { program_id: co.at.harbour["id"], weekday: "mon", starts: "10:00", minutes: 120, places: 12, language: "en-US", guide_id: co.at.jule["id"], vehicle_id: co.at.boat["id"], from_on: "2027-06-14", active: true };
      const first = await co.make("departure_slots", slot, undefined, co.staff.office.caller);
      const of = async (id: unknown) => (await co.rows("departures")).filter((d) => String(d["slot_id"]) === String(id));
      const weeks = await co.until(async () => { const made = await of(first["id"]); return made.length >= 4 ? made : undefined; }, "the weeks to be made", 180_000, 2_000);
      expect(weeks.every((d) => String(d["guide_id"]) === String(co.at.jule["id"]) && String(d["vehicle_id"]) === String(co.at.boat["id"]))).toBe(true);
      expect(weeks.every((d) => d["decide_at"] !== null && d["free_until"] !== null)).toBe(true);
      // The same guide an hour later the same day: a departure by hand is refused, and says why.
      const at = Date.parse(String(weeks[0]!["starts_at"])) + HOUR;
      const second = await co.save(co.staff.office.caller, "departures", { program_id: co.at.harbour["id"], starts_at: co.iso(at), ends_at: co.iso(at + 2 * HOUR), language: "en-US", places: 12, guide_id: co.at.jule["id"] });
      expect([second.status, String(second.code)]).toEqual([409, "BOOKING_TAKEN"]);
    });
    it("gives each tour the parts of its program in the same save, made by hand or by the week, and none to one that is refused", async () => {
      await co.make("program_parts", { program_id: co.at.harbour["id"], title: "Fish rolls", kind: "food", cost_basis: "person", cost: "4.50", state: "to_ask", source: "supplier", supplier_id: (await co.make("suppliers", { name: "Holm", kind: "food", email: `holm.${engine}@day-guests.dev`, language: "en-US", payment_days: 14, active: true }))["id"] });
      const partsOf = async (d: Row) => (await co.rows("departure_parts")).filter((p) => String(p["departure_id"]) === String(d["id"])).map((p) => [p["title"], p["state"], Number(p["cost"])]);
      const byHand = await co.departure(24 * 40, { guide_id: co.at.tarek["id"] });
      expect(await partsOf(byHand)).toEqual([["Fish rolls", "to_ask", 4.5]]);
      const before = (await co.rows("departure_parts")).length;
      expect((await co.save(co.staff.office.caller, "departures", { program_id: co.at.harbour["id"], starts_at: byHand["starts_at"], ends_at: byHand["ends_at"], language: "en-US", places: 12, guide_id: co.at.tarek["id"] })).code).toBe("BOOKING_TAKEN");
      expect((await co.rows("departure_parts")).length).toBe(before);
      const slot = await co.make("departure_slots", { program_id: co.at.harbour["id"], weekday: "wed", starts: "16:00", minutes: 60, places: 8, language: "en-US", guide_id: co.at.jule["id"], from_on: "2027-06-14", active: true }, undefined, co.staff.office.caller);
      const weekly = await co.until(async () => (await co.rows("departures")).find((d) => String(d["slot_id"]) === String(slot["id"])), "a week to be made", 180_000, 2_000);
      expect(await partsOf(weekly)).toEqual([["Fish rolls", "to_ask", 4.5]]);
    });

    it("keeps places back for booking sites: guests find them taken, the desk may use them", async () => {
      const tour = await co.departure(120, { places: 6, kept_back: 4 });
      const kept = await co.until(async () => (await co.rows("bookings")).find((b) => String(b["departure_id"]) === String(tour["id"])), "the places to be kept back", 180_000, 1_000);
      expect([kept["state"], Number(kept["seats"]), Number(kept["seats_live"])]).toEqual(["kept", 4, 0]);
      const tooMany = await co.books(tour, { adults: 3 });
      expect([tooMany.reply.status, tooMany.reply.code]).toEqual([409, "PUBLIC_SOLD_OUT"]);
      ok((await co.books(tour, { adults: 2 })).reply, 201);
      // The desk sells one of the kept places when the office lets them go.
      await co.set("bookings", kept["id"], { state: "let_go" }, co.staff.office.caller);
      expect((await co.booking(tour, { adults: 4 }))["state"]).toBe("held");
    });

    it("reserves a voucher for a guest who asks for one, and issues it a minute later", async () => {
      const tour = await co.departure(90);
      const guest = await co.guestBooked(tour, { adults: 2 });
      ok(await co.change(co.staff.office.caller, "departures", tour["id"], { state: "called_off", off_cause: "weather", off_text: "A storm.", called_off_at: co.iso(co.now()) }));
      await co.until(async () => ((await state(guest.id)) === "to_choose" ? true : undefined), "the guest to be asked", 130_000, 1_000);
      ok(await guest.page.change(refOf("own_voucher"), guest.id, { state: "voucher_wanted" }));
      const [card] = await co.rows("offers/gift_cards");
      expect(card?.["status"]).toBe("inactive");
      try {
        await co.until(async () => ((await state(guest.id)) === "voucher" ? true : undefined), "the voucher", 130_000, 1_000);
      } catch (error) {
        // Now and then it does not come: what Adminium's rules did says why.
        const runs = ok(await co.root.get<{ runs: { id: string; ruleName: string }[] }>("/api/v1/automation-runs")).runs.filter((r) => r.ruleName.includes("voucher"));
        const whole = await Promise.all(runs.slice(0, 5).map(async (r) => (await co.root.get(`/api/v1/automation-runs/${r.id}`)).body));
        throw new Error(`${String(error)}; the booking is ${String(await state(guest.id))}; its rules: ${JSON.stringify(whole).slice(0, 6_000)}`, { cause: error });
      }
      const [issued] = await co.rows("offers/gift_cards");
      expect([issued?.["status"], Number(issued?.["balance"])]).toEqual(["active", 76]);
      // The rule that lets the guests choose, reaching this one late (its rows are found a moment before): it leaves the choice alone.
      const { rules } = ok(await co.root.get<{ rules: { id: string; name: string; trigger: Row; graph: Row }[] }>(`/api/v1/automations?connectionId=${co.connection()}`));
      const choose = rules.find((r) => r.name === "Guests of a tour called off may choose")!;
      const { trace } = ok(await co.root.post<{ trace: { steps: { kind: string; status: string }[] } }>(`/api/v1/automations/${choose.id}/test`, { trigger: choose.trigger, graph: choose.graph, sampleRecordId: String(guest.id) }));
      expect(trace.steps.filter((s) => s.kind === "action").map((s) => s.status)).toEqual(["skip"]);
      // Never both: the money is spent on the voucher.
      const both = await guest.page.change(OWN, guest.id, { state: "money_back" });
      expect(both.status).toBeGreaterThanOrEqual(400);
      // The add-on that keeps the vouchers sends it; this app writes no second mail.
      const email = String((await co.row("bookings", guest.id))["email"]);
      await co.until(async () => ((await co.mails(email)).some((m) => m.text.includes(String(issued?.["code"]))) ? true : undefined), `the mail with the voucher among ${JSON.stringify((await co.mails(email)).map((m) => m.subject))}`, 90_000, 1_000);
    });

    it("takes a payment that lands after the call-off, and its guest chooses like everybody else", async () => {
      const tour = await co.departure(95);
      const held = await co.booking(tour);
      ok(await co.change(co.staff.office.caller, "departures", tour["id"], { state: "called_off", off_cause: "weather", called_off_at: co.iso(co.now()) }));
      await co.pays(held);
      await co.set("bookings", held["id"], { state: "booked" }, co.staff.desk.caller);
      await co.until(async () => ((await state(held["id"])) === "to_choose" ? true : undefined), "the guest to be asked", 130_000, 1_000);
      expect(Number((await co.row("bookings", held["id"]))["voucher_amount"])).toBe(76);
      expect(await co.told("booked", { booking_id: held["id"] })).toEqual([]);
    });

    it("calls a tour with too few guests off by itself where its program says so, and leaves the full one alone", async () => {
      await co.set("programs", co.at.harbour["id"], { auto_off_hours: 47 });
      const [few, enough] = [await co.departure(47.2), await co.departure(47.2, { vehicle_id: null })];
      const [lone, party] = [await co.booked(few), await co.booked(enough, { adults: 4 })];
      const reached = (tour: Row, to: string) => co.until(async () => ((await co.row("departures", tour["id"]))["state"] === to ? true : undefined), `the tour to be ${to}`, 150_000, 1_000);
      await reached(few, "to_decide");
      await reached(enough, "going");
      await co.later(co.now() + 20 * MINUTE);
      await reached(few, "called_off");
      expect((await co.row("departures", few["id"]))["off_cause"]).toBe("too_few");
      await co.until(async () => ((await state(lone["id"])) === "to_choose" ? true : undefined), "the guest to be asked", 130_000, 1_000);
      expect([(await co.row("departures", enough["id"]))["state"], await state(party["id"])]).toEqual(["going", "booked"]);
      await co.set("programs", co.at.harbour["id"], { auto_off_hours: null });
    });

    it("takes nobody new on a tour called off, and lets nobody move onto it", async () => {
      const [tour, off] = [await co.departure(104), await co.departure(108)];
      const booked = await co.booked(tour);
      ok(await co.change(co.staff.office.caller, "departures", off["id"], { state: "called_off", off_cause: "supplier", called_off_at: co.iso(co.now()) }));
      const refused = async (work: Promise<unknown>) => String(await work.then(() => "taken", (e: Error) => e.message));
      expect(await refused(co.booking(off))).toMatch(/expected 201, got 4\d\d/);
      expect((await co.books(off)).reply.status).toBeGreaterThanOrEqual(400);
      await co.set("bookings", booked["id"], { state: "moving" }, co.staff.desk.caller);
      expect((await co.change(co.staff.desk.caller, "bookings", booked["id"], { departure_id: off["id"] })).status).toBeGreaterThanOrEqual(400);
      await co.set("bookings", booked["id"], { state: "booked" }, co.staff.desk.caller);
    });

    it("counts a code that may be used once, gives it back with a cancel, and still finds the guest of a booking written by hand", async () => {
      const tour = await co.departure(180);
      const offer = await co.make("offers/offers", { name: "Summer", public_name: { "en-US": "Summer" }, gives: "percent", value: "10", trigger: "code", applies_to: "order" });
      await co.set("offers/offers", offer["id"], { status: "active" });
      const word = `SUMMER${engine.toUpperCase()}`;
      await co.make("offers/codes", { offer_id: offer["id"], code: word, max_uses: 1, active: true });
      const uses = async () => (await co.rows("offers/redemptions")).filter((r) => String(r["offer_id"]) === String(offer["id"])).map((r) => r["state"]);
      const first = await co.guestBooked(tour, { adults: 2, codes: [word] });
      expect(Number((await co.row("bookings", first["id"]))["discount"])).toBe(7.6);
      expect((await co.books(tour, { adults: 1, codes: [word] })).reply.status).toBe(400);
      expect(await uses()).toEqual(["counted"]);
      // One more comes along: a share off is a share of the new sum, which only Adminium knows.
      await co.set("bookings", first["id"], { seats: 3 }, co.staff.office.caller);
      await co.set("booking_lines", (await co.rows("booking_lines")).find((l) => String(l["booking_id"]) === String(first["id"]))!["id"], { qty: 3 }, co.staff.office.caller);
      const more = await co.row("bookings", first["id"]);
      expect(["subtotal", "discount", "total", "due"].map((c) => Number(more[c]))).toEqual([114, 11.4, 102.6, 34.2]);
      expect(await uses()).toHaveLength(1);
      await co.set("bookings", first["id"], { state: "cancelled", cancelled_by: "office" }, co.staff.owner.caller);
      expect(await uses()).toEqual(["given_back"]);
      expect((await co.books(tour, { adults: 1, codes: [word] })).reply.status).toBe(201);
      // A price with Offers beside it stands once it is booked; whose booking it is may still be found afterwards.
      const phone = await co.booked(tour, { adults: 1, more: { email: null, phone: "+49 431 0000102" } });
      await co.until(async () => ((await co.row("bookings", phone["id"]))["customer_id"] === null ? undefined : true), "the guest to be found", 150_000, 1000);
    }, 5 * MINUTE);
    it("keeps a private tour to the one who asked for it", async () => {
      const ask = async (n: number) => co.make("requests", { program_id: co.at.harbour["id"], buyer_name: `Group ${String(n)}`, email: `group.${String(n)}.${engine}@day-guests.dev`, people: 8, wish_on: "2027-06-20" }, undefined, co.staff.office.caller);
      const [mine, theirs] = [await ask(1), await ask(2)];
      const [tour, other] = [await co.departure(150, { request_id: mine["id"] }), await co.departure(160, { request_id: theirs["id"] })];
      const offer = async (of: Row, request: Row) =>
        co.booking(of, { adults: 8, more: { way: "request", state: "offered", request_id: request["id"], email: request["email"], offer_until: co.iso(co.now() + 3 * DAY) } }, co.staff.office.caller);
      const held = await offer(tour, mine);
      expect([held["state"], Number(held["wrong_tour"])]).toEqual(["offered", 0]);
      await co.set("requests", mine["id"], { state: "offered" }, co.staff.office.caller);
      // Staff change it as they like.
      ok(await co.change(co.staff.office.caller, "departures", tour["id"], { places: 10 }));
      // In no list, and refused to a stranger who guesses its number.
      expect((await (await co.visitor()).list(refOf("departures"))).map((d) => String(d["id"]))).not.toContain(String(tour["id"]));
      const stranger = await co.books(tour);
      expect(stranger.reply.status).toBeGreaterThanOrEqual(400);
      // Neither does the guest of another private tour get in by their own link, nor a guest of an open one.
      const open = await co.guestBooked(await co.departure(140));
      const link = String((await co.row("bookings", held["id"]))["link_token"]);
      const page = await co.visitor("link", link);
      await co.pays(held);
      await co.set("bookings", held["id"], { state: "booked" }, co.staff.desk.caller);
      for (const [who, id] of [[open.page, open.id], [page, held["id"]]] as const) {
        ok(await who.change(OWN, id, { state: "moving" }));
        const into = await who.change(OWN, id, { departure_id: other["id"] });
        expect(into.status, JSON.stringify(into.body)).toBeGreaterThanOrEqual(400);
      }
    });
    it("reminds whoever booked before the evening before, and nobody who booked after it", async () => {
      const start = new Date(co.now() + 5 * DAY).toISOString().slice(0, 10);
      const tour = await co.departure((Date.parse(`${start}T12:00:00Z`) - co.now()) / HOUR);
      const early = await co.booked(tour);
      // The evening before, half past six on the company's wall in summer.
      await co.later(Date.parse(`${start}T16:30:00Z`) - DAY);
      const reminded = async () => (await co.told("day_before")).filter((m) => String(m["to_address"]).endsWith("@day-guests.dev")).map((m) => String(m["booking_id"]));
      await co.until(async () => ((await reminded()).includes(String(early["id"])) ? true : undefined), "the reminder", 120_000, 1_000);
      const late = await co.booked(tour);
      await co.until(async () => (await co.told("booked")).find((m) => String(m["booking_id"]) === String(late["id"])), "the mail that it is booked", 120_000, 1_000);
      await co.later(co.now() + 20 * MINUTE);
      await new Promise((r) => setTimeout(r, 5_000));
      expect(await reminded()).not.toContain(String(late["id"]));
    }, 6 * MINUTE);
  });
