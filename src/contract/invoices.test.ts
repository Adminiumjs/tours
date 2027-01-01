/**
 * A company's own invoices on a real Adminium with the add-on Invoices beside it: a drawn paper while e-invoices are off, an
 * original made as the invoice goes out from the day they are on. Written by the office, mended by the money and the owner,
 * and every sum taken from the booking.
 */
import { parseStaffConfig } from "@adminiumjs/app-kit/staff";
import { beforeAll, describe, expect, it } from "vitest";

import { readBooking as readOwn } from "../data/public/booking.ts";
import { refOf } from "../data/public/doors.ts";
import { num, type Row } from "../data/rows.ts";
import { KEPT_WORDS, MARGIN_WORDS, PAID_WORDS } from "../manifest/tables/programs.ts";
import { enter } from "../staff/enter.ts";
import { liveStaff } from "../staff/live.ts";
import { newKey, refusalOf, saidIn, type StaffPort } from "../staff/port.ts";
import { saveSettings } from "../staff/ports/figures.ts";
import { apartFrom, buyerFrom, buyerOf, checkInvoice, keepBuyer, readPapers, saysNow, standing, takeBack, takeOff, tooLate, writeInvoice, type Buyer } from "../staff/ports/invoices.ts";
import { newSale, sellForReseller } from "../staff/ports/money.ts";
import { changeParty, readBooking } from "../staff/ports/office.ts";
import { companyOn, HOUR, ok, why, type StaffKey } from "../testing/company.ts";
import { ENGINES } from "../testing/contract-harness.ts";

const FIRM: Buyer = { business: true, name: "Moor GmbH", street: "Lindenhof 37", postcode: "04229", town: "Leipzig", country: "DE", taxId: "DE123456788", reference: "R-7", order: "PO-7" };
const SETTINGS = "/api/v1/add-ons/invoices/settings";
const sums = (row: Row, ...columns: string[]) => columns.map((c) => num(row[c]));

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = companyOn(engine, "invoices", { addOns: ["invoices", "offers"] });
    const ports = {} as Record<StaffKey, StaffPort>;
    const open = async (who: StaffKey) => {
      const { caller } = co.staff[who];
      const load = async () => parseStaffConfig(ok(await caller.get("/apps/tours/staff/surface-config.json")));
      ports[who] = { ...liveStaff((await load())!, async () => (await load())?.csrfToken ?? null, caller.fetcher()), now: co.now };
    };
    const of = (id: unknown) => co.row("bookings", id);
    const refused = async (work: Promise<unknown>) => { const r = refusalOf(await work.then(() => null, (e: unknown) => e)); return r === null ? "taken" : r.code; };
    const page = async (who: StaffKey, url: string) => { const r = await co.staff[who].caller.fetcher()(`${co.base}${url}`); expect(r.status, url).toBe(200); return r.text(); };
    const paper = async (who: StaffKey, kind: string, table: string, row: Row, locale = "en-US") => { const at = await ports[who].paper(kind, table, String(row["id"]), locale); expect(at, `${kind} of ${table} ${String(row["id"])}`).not.toBeNull(); return page(who, at!); };
    const addOn = async (values: Row) => ok(await co.root.put<{ values: Row }>(SETTINGS, { values })).values;
    const write = async (booking: Row, buyer: Buyer = buyerOf(booking), who: StaffKey = "office") => { const made = await writeInvoice(ports[who], await of(booking["id"]), buyer, newKey()); return co.row("invoices", made["id"]); };
    const count = async () => (await co.rows("invoices")).length;
    let day: Row;
    beforeAll(async () => {
      for (const who of ["desk", "office", "money", "owner"] as const) await open(who);
      day = await co.departure(200, { places: 60 });
      day = { ...day, program_id: co.at.harbour["id"] };
    }, 200_000);

    it("hands the company's address to the add-on in its parts, and leaves what somebody typed there", async () => {
      await addOn({ seller_city: "Kiel-Holtenau" });
      await saveSettings(ports.owner, { tax_id: "DE999999999" });
      await enter(ports.owner);
      expect(await addOn({})).toMatchObject({ business_name: "Lotsenweg Touren", seller_street: "Am Kai 4", seller_postcode: "24103", seller_city: "Kiel-Holtenau", seller_country: "DE" });
      await addOn({ seller_city: "" });
      await saveSettings(ports.owner, { street: "Am Kai 5" });
      await enter(ports.owner);
      expect(await addOn({})).toMatchObject({ seller_street: "Am Kai 5", seller_city: "Kiel" });
    });

    it("writes one from the booking, sends it with the paper, and no second one while it stands", async () => {
      const booking = await co.booked(day, { adults: 2, children: 1 });
      const made = await write(booking);
      expect(made["number"]).toBe("T-0001");
      expect(made).toMatchObject({ state: "sent", buyer_name: booking["buyer_name"], service_from: expect.stringContaining("2027-06-19"), terms: PAID_WORDS["en-US"], due_on: null });
      expect(sums(made, "total", "net", "tax", "open", "missing")).toEqual([95, 79.84, 15.16, 0, 0]);
      expect((await co.rows("invoice_lines")).filter((l) => l["invoice_id"] === made["id"]).map((l) => [l["title"], l["tour"], num(l["pieces"]), num(l["gross"])])).toEqual([["Adult", "Harbour by boat", 2, 76], ["Child", "Harbour by boat", 1, 19]]);
      const drawn = await paper("office", "invoice", "invoices", made);
      for (const words of ["T-0001", "Lotsenweg Touren", "Am Kai 5", "Adult", "Harbour by boat", "95.00", "15.16", "19%", PAID_WORDS["en-US"]]) expect(drawn, words).toContain(words);
      expect(drawn).not.toMatch(/>\s*Adminium\s*</);
      const mail = await co.until(async () => (await co.mails(String(booking["email"]))).find((m) => m.subject.includes("T-0001")), "the mail with the invoice", 150_000, 1_000);
      expect((mail as unknown as { attachments: unknown[] }).attachments).toHaveLength(1);
      expect(mail.text).toContain("attached");
      expect(tooLate(await refused(write(booking)))).toBe(true);
      expect(await refused(writeInvoice(ports.desk, await of(booking["id"]), buyerOf(booking), newKey()))).not.toBe("taken");
      expect(await count()).toBe(1);
    });

    it("two people press at once: one invoice, and no number is lost", async () => {
      const booking = await co.booked(day, { adults: 1 });
      const both = await Promise.allSettled([write(booking, FIRM, "office"), write(booking, FIRM, "money")]);
      expect(both.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      const next = await write(await co.booked(day, { adults: 1 }));
      expect(next["number"]).toBe("T-0003");
      // An answer that was lost: the same press again is the same invoice.
      const again = await co.booked(day, { adults: 1 });
      const key = newKey();
      const [one, two] = [await writeInvoice(ports.office, await of(again["id"]), FIRM, key), await writeInvoice(ports.office, await of(again["id"]), FIRM, key)];
      expect(two["id"]).toBe(one["id"]);
    });

    it("takes the sums from the booking: no line left out, none of another one, none twice", async () => {
      const [booking, other] = [await co.booked(day, { adults: 2, children: 1 }), await co.booked(day, { adults: 1 })];
      const lines = async (id: unknown) => (await co.rows("booking_lines")).filter((l) => l["booking_id"] === id);
      const [first, second] = await lines(booking["id"]);
      const [foreign] = await lines(other["id"]);
      const before = await count();
      const tries = (list: Row[]) => refused(ports.office.save("invoices", { booking_id: booking["id"], buyer_name: "Moor" }, { clientKey: newKey(), children: { invoice_lines: list } }));
      const line = (l: Row) => ({ booking_line_id: l["id"], title: "Adult" });
      expect(await tries([line(first!)])).not.toBe("taken");
      expect(await tries([line(first!), line(foreign!)])).not.toBe("taken");
      expect(await tries([line(first!), line(first!), line(second!)])).not.toBe("taken");
      expect(await tries([])).not.toBe("taken");
      expect(await count()).toBe(before);
      const made = await write(booking);
      expect(await refused(ports.office.save("invoice_lines", { invoice_id: made["id"], title: "More" }))).not.toBe("taken");
      for (const who of ["office", "money", "owner"] as const) expect(await refused(ports[who].update("invoices", String(made["id"]), { buyer_name: "Somebody else" })), who).not.toBe("taken");
    });

    it("with a code taken off and an odd price, the lines come to what the booking costs", async () => {
      const offer = await co.make("offers/offers", { name: "Summer", public_name: { "en-US": "Summer" }, gives: "percent", value: "7", trigger: "code", applies_to: "order" });
      await co.set("offers/offers", offer["id"], { status: "active" });
      const word = `SUMMER${engine.toUpperCase()}`;
      await co.make("offers/codes", { offer_id: offer["id"], code: word, active: true });
      const booking = await of((await co.guestBooked(day, { adults: 3, children: 1, codes: [word] })).id);
      expect(num(booking["discount"])).toBeGreaterThan(0);
      const made = await write(booking);
      expect(num(made["total"])).toBe(num(booking["total"]));
      expect(sums(made, "missing", "beyond")).toEqual([0, 0]);
    });

    it("is taken back by the money or the owner, not by the office; then a new one is written", async () => {
      const booking = await co.booked(day, { adults: 2 });
      const wrong = await write(booking, FIRM);
      expect(await refused(takeBack(ports.office, wrong, "Wrong buyer"))).not.toBe("taken");
      expect(await refused(ports.money.update("invoices", String(wrong["id"]), { state: "void" }))).not.toBe("taken");
      await takeBack(ports.money, wrong, "Wrong buyer");
      const cancelled = await paper("office", "credit-note", "invoices", wrong);
      for (const words of [String(wrong["number"]), "Wrong buyer", "Moor GmbH"]) expect(cancelled, words).toContain(words);
      const right = await write(booking, { ...FIRM, name: "Heath GmbH" });
      const papers = await readPapers(ports.office, String(booking["id"]));
      expect(String(standing(papers)?.["id"])).toBe(String(right["id"]));
      expect(papers.invoices.map((i) => i["state"])).toEqual(["sent", "void"]);
      expect(buyerFrom(papers.invoices[1]!)).toEqual(FIRM);
      expect(papers.before).toEqual([]);
      // Found at once and taken back before the mail was due: none is sent.
      await co.until(async () => ((await co.told("invoice_sent", { invoice_id: wrong["id"] }))[0]?.["state"] === "skipped" ? true : undefined), "the mail of the wrong one to be dropped", 150_000, 1_000);
    });

    it("a booking cancelled in part: a credit note brings its invoice down to what is kept", async () => {
      const booking = await co.booked(await co.departure(18, { places: 20 }), { adults: 2 });
      const made = await write(booking, FIRM);
      await co.set("bookings", booking["id"], { state: "cancelled_part", cancelled_by: "office" }, co.staff.office.caller);
      const now = await of(booking["id"]);
      expect(sums(now, "kept_total", "billable")).toEqual([38, 38]);
      expect(apartFrom(ports.office, now, made)).toEqual({ over: 38, otherDay: false });
      expect(await refused(takeOff(ports.office, made, 38, "Cancelled", newKey()))).not.toBe("taken");
      expect(await refused(takeOff(ports.money, made, 76.01, "Cancelled", newKey()))).toBe("BALANCE_EXCEEDED");
      expect(await refused(takeOff(ports.money, made, 0, "Cancelled", newKey()))).not.toBe("taken");
      const both = await Promise.allSettled([takeOff(ports.money, made, 38, "Cancelled", newKey()), takeOff(ports.owner, made, 38.01, "Cancelled", newKey())]);
      expect(both.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      const [credit] = (await readPapers(ports.money, String(booking["id"]))).credits;
      expect(credit!["number"]).toMatch(/^TC-000\d$/);
      const drawn = await paper("money", "credit-note", "credits", credit!);
      for (const words of [String(credit!["number"]), String(made["number"]), "Cancelled"]) expect(drawn, words).toContain(words);
      // With a credit note on it, not the whole of it as well.
      expect(await refused(takeBack(ports.owner, made, "All of it"))).not.toBe("taken");
      const after = await co.row("invoices", made["id"]);
      expect(Math.abs(saysNow(after) - 38)).toBeLessThan(0.02);
    });

    it("written after the cancel, it is for what is kept, in the guest's language", async () => {
      const booking = await co.booked(await co.departure(18, { places: 20 }), { adults: 1, more: { language: "de-DE" } });
      await co.set("bookings", booking["id"], { state: "cancelled_part", cancelled_by: "office" }, co.staff.office.caller);
      const made = await write(booking);
      expect(sums(made, "total", "tax", "net")).toEqual([19, 3.03, 15.97]);
      expect(await paper("office", "invoice", "invoices", made, "de-DE")).toContain(KEPT_WORDS["de-DE"]);
      const free = await co.booked(day, { adults: 1 });
      const stood = await write(free);
      await co.set("bookings", free["id"], { state: "cancelled", cancelled_by: "office" }, co.staff.office.caller);
      expect(apartFrom(ports.office, await of(free["id"]), stood).over).toBe(38);
      await takeBack(ports.owner, stood, "Cancelled for free");
      expect(await refused(write(free))).not.toBe("taken");
    });

    it("says so when the booking is on another day, or for more people, than its invoice", async () => {
      const booking = await co.booked(day, { adults: 1 });
      const made = await write(booking);
      const later = await co.departure(230, { places: 20 });
      await co.set("bookings", booking["id"], { state: "moving" }, co.staff.office.caller);
      await co.set("bookings", booking["id"], { departure_id: later["id"] }, co.staff.office.caller);
      await co.set("bookings", booking["id"], { state: "booked" }, co.staff.office.caller);
      expect(apartFrom(ports.office, await of(booking["id"]), made)).toEqual({ over: 0, otherDay: true });
      await co.set("bookings", booking["id"], { seats: 2 }, co.staff.office.caller);
      await co.set("booking_lines", (await co.rows("booking_lines")).find((l) => l["booking_id"] === booking["id"])!["id"], { qty: 2 }, co.staff.office.caller);
      expect(apartFrom(ports.office, await of(booking["id"]), made).over).toBe(-38);
    });

    it("fewer of one price after the invoice: nobody is counted on that line, and the next invoice leaves it out", async () => {
      const booking = await co.booked(day, { adults: 2, children: 1 });
      const made = await write(booking);
      const page = async () => (await readBooking(ports.office, String(booking["id"])))!;
      const counts = (first: Row[], adults: number, children: number) => new Map(first.map((p) => [String(p["id"]), p["id"] === co.at.adult["id"] ? adults : p["id"] === co.at.child["id"] ? children : 0]));
      const now = await page();
      const after = await changeParty(ports.desk, now, counts(now.prices, 3, 0));
      expect([...sums(after, "seats", "line_seats", "total", "due"), num(after["not_right"])]).toEqual([3, 3, 114, 19, 0]);
      expect(apartFrom(ports.office, after, made).over).toBe(-19);
      await takeBack(ports.money, made, "One more adult");
      const next = await write(booking);
      expect([num(next["total"]), (await co.rows("invoice_lines")).filter((l) => l["invoice_id"] === next["id"]).length]).toEqual([114, 1]);
    });

    it("all of it taken off by credit notes: the next one can be written, and a reason is not rewritten", async () => {
      const booking = await co.booked(day, { adults: 2 });
      const first = await write(booking, FIRM);
      await takeOff(ports.money, first, 10, "A cold cabin", newKey());
      expect(tooLate(await refused(write(booking, FIRM)))).toBe(true);
      await takeOff(ports.money, await co.row("invoices", first["id"]), 66, "Another day", newKey());
      expect(standing(await readPapers(ports.office, String(booking["id"])))).toBeNull();
      const both = await Promise.allSettled([write(booking, FIRM, "office"), write(booking, FIRM, "money")]);
      expect(both.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      const next = standing(await readPapers(ports.office, String(booking["id"])))!;
      await takeBack(ports.money, next, "Wrong buyer");
      for (const who of ["money", "owner"] as const) expect(await refused(ports[who].update("invoices", String(next["id"]), { void_reason: "Something else" })), who).not.toBe("taken");
    });

    it("a private person's has no number of a firm, what came and is kept is all of a cancelled one, and no day to pay lies behind", async () => {
      const firm = await co.booked(day, { adults: 1, more: { company: "Moor GmbH", tax_id: "DE123456788", their_ref: "R-7" } });
      const own = await write(firm, { ...buyerOf(firm), business: false, name: "Ines Falk", order: "PO-7" });
      expect(own).toMatchObject({ buyer_name: "Ines Falk", buyer_tax_id: null, order_number: null, buyer_reference: "R-7" });
      // Somebody more came along and has not paid yet.
      const soon = await co.booked(await co.departure(18, { places: 20 }), { adults: 1 });
      const grow = (await readBooking(ports.office, String(soon["id"])))!;
      await changeParty(ports.office, grow, new Map(grow.prices.map((p) => [String(p["id"]), p["id"] === co.at.adult["id"] ? 3 : 0])));
      await co.set("bookings", soon["id"], { pay_by: co.iso(co.now() - 9 * 24 * HOUR) });
      const waits = await write(soon);
      expect(String(waits["due_on"]).slice(0, 10)).toBe("2027-06-18");
      await takeBack(ports.money, waits, "Cancelled");
      await co.set("bookings", soon["id"], { state: "cancelled_part", cancelled_by: "office" }, co.staff.office.caller);
      expect(sums(await of(soon["id"]), "kept_total", "money_in", "billable")).toEqual([57, 38, 38]);
      expect(num((await write(soon))["total"])).toBe(38);
    });

    it("none for a booking nobody has agreed to pay, and none where a reseller took the money", async () => {
      expect(await refused(write(await co.booking(day, { adults: 1 })))).not.toBe("taken");
      const them = await co.make("resellers", { name: "Harbour Inn", code: "INN", collects: "them", percent: "15.00" });
      const sold = await sellForReseller(ports.desk, { tour: day, name: "Inn Guest", email: null, language: "en-US", prices: [{ price: co.at.adult, qty: 1 }], reseller: { code: String(them["code"]), ref: "HI-1" } }, newSale());
      expect(num((await of(sold["id"]))["billable"])).toBe(0);
      expect(await refused(write(sold))).not.toBe("taken");
    });

    it("a guest types where it goes, in its parts; an address from before is read into them", async () => {
      const { id, link } = await co.guestBooked(day, { adults: 1 });
      await co.inBrowser(async (tab) => {
        expect(await tab.open("link", link)).toBe(true);
        const own = (await readOwn(tab, null))!;
        await tab.change(own.doors.booking, own.id, { company: "c/o Moor & Co", street: "Hafenstr. 4/2", postcode: "24103", town: "Kiel", country: "DE", tax_id: null, their_ref: "04011000-12345-34", address: null });
        expect((await readOwn(tab, null))!.row).toMatchObject({ street: "Hafenstr. 4/2", their_ref: "04011000-12345-34" });
      });
      expect(buyerOf(await of(id))).toEqual({ business: true, name: "c/o Moor & Co", street: "Hafenstr. 4/2", postcode: "24103", town: "Kiel", country: "DE", taxId: "", reference: "04011000-12345-34", order: "" });
      const old = await co.booked(day, { adults: 1, more: { address: "Quay Street 1, 24103 Kiel" } });
      expect(buyerOf(await of(old["id"]))).toMatchObject({ business: false, street: "Quay Street 1", postcode: "24103", town: "Kiel" });
      await keepBuyer(ports.office, await of(old["id"]), FIRM);
      expect(buyerOf(await of(old["id"]))).toEqual({ ...FIRM, order: "" });
    });

    it("from the day e-invoices are on: what is missing is said before, nothing is saved, and no number is used up", async () => {
      await addOn({ einvoices_from: "2027-06-11", iban: "DE02120300000000202051", account_holder: "Lotsenweg Touren", contact_name: "Ina Kai", contact_phone: "0431 0000 42", contact_email: "hallo@day-guests.dev" });
      const big = await co.make("program_prices", { program_id: co.at.harbour["id"], label: "Whole boat", price: "990.00", seats: 1, is_adult: 1 });
      const sold = async () => {
        const held = await co.make("bookings", { program_id: day["program_id"], departure_id: day["id"], buyer_name: "Boat Guest", email: `boat.${engine}@day-guests.dev`, language: "en-US", seats: 1, acknowledged: true }, { booking_lines: [{ price_id: big["id"], qty: 1 }] }, co.staff.desk.caller);
        await co.pays(held);
        return co.set("bookings", held["id"], { state: "booked" }, co.staff.desk.caller);
      };
      const booking = await of((await sold())["id"]);
      const before = await count();
      const lacking = { ...FIRM, street: "", postcode: "", town: "" };
      const said = await checkInvoice(ports.office, booking, lacking);
      expect(said.reasons.length, JSON.stringify(said)).toBeGreaterThan(0);
      for (const locale of ["de-DE", "ar-EG", "zh-TW"]) expect(saidIn(said.reasons[0]!, locale)).not.toBe(saidIn(said.reasons[0]!, "en-US"));
      const held = refusalOf(await writeInvoice(ports.office, booking, lacking, newKey()).then(() => null, (e: unknown) => e));
      expect([held?.code, held?.held.map((r) => r.code)]).toEqual(["DOCUMENT_HELD_BACK", said.reasons.map((r) => r.code)]);
      expect(await count()).toBe(before);
      expect((await checkInvoice(ports.office, booking, FIRM)).reasons).toEqual([]);
      const last = Math.max(...(await co.rows("invoices")).map((i) => Number(i["number_seq"])));
      const made = await write(booking, FIRM);
      expect(num(made["number_seq"])).toBe(last + 1);
      const original = await paper("office", "invoice", "invoices", made);
      for (const words of [String(made["number"]), "Moor GmbH", "Lindenhof 37", "04229", "PO-7", "Whole boat", "990.00"]) expect(original, words).toContain(words);
      const docs = ok(await co.root.get<{ documents: { original: { format: string } | null }[] }>(`/api/v1/documents?entityTable=${encodeURIComponent(co.ids()["invoices"]!)}&entityId=${encodeURIComponent(`id=${String(made["id"])}`)}`)).documents;
      expect(docs.map((d) => d.original?.format)).toEqual(["zugferd"]);
      // Both papers that undo one are originals too.
      const credit = await takeOff(ports.money, made, 90, "The heating was off", newKey());
      expect(await paper("money", "credit-note", "credits", credit)).toContain("The heating was off");
      const wrong = await write(await sold(), FIRM);
      await paper("office", "invoice", "invoices", wrong);
      await takeBack(ports.owner, wrong, "Wrong buyer");
      expect(await paper("owner", "credit-note", "invoices", wrong)).toContain("Wrong buyer");
    });

    it("as e-invoices: the margin scheme by its name, what is kept, a booking not paid yet, and a company that charges no VAT", async () => {
      const isle = await co.make("programs", { name: "Weekend on the isle", slug: "isle-weekend", kind: "boat", minutes: 180, places: 45, minimum: 4, meeting_point_id: co.at.quay["id"], free_hours: 24, part_hours: 24, tax_way: "margin", tax_rate: "19.00" });
      await co.make("program_texts", { program_id: isle["id"], language: "en-US", title: "Weekend on the isle", short: "Two days, one night." });
      const price = await co.make("program_prices", { program_id: isle["id"], label: "Adult", price: "119.00", seats: 1, is_adult: 1 });
      await co.set("programs", isle["id"], { state: "on_sale" });
      const tour = await co.departure(240, { program_id: isle["id"] });
      for (const language of ["en-US", "de-DE", "fr-FR", "zh-TW"] as const) {
        const held = await co.make("bookings", { program_id: isle["id"], departure_id: tour["id"], buyer_name: "Isle Guest", email: `isle.${language.toLowerCase()}.${engine}@day-guests.dev`, language, seats: 2, acknowledged: true }, { booking_lines: [{ price_id: price["id"], qty: 2 }] }, co.staff.desk.caller);
        await co.pays(held);
        const booking = await co.set("bookings", held["id"], { state: "booked" }, co.staff.desk.caller);
        expect((await checkInvoice(ports.office, await of(booking["id"]), FIRM)).reasons, language).toEqual([]);
        const made = await write(booking, FIRM);
        expect([...sums(made, "total", "tax", "net"), made["rate"]]).toEqual([238, 0, 238, null]);
        const text = await paper("office", "invoice", "invoices", made, language);
        expect(text, language).toContain(MARGIN_WORDS[language]);
        expect(text, language).not.toMatch(/19\s?%/);
      }
      const kept = await co.booked(await co.departure(18, { places: 20 }), { adults: 1 });
      await co.set("bookings", kept["id"], { state: "cancelled_part", cancelled_by: "office" }, co.staff.office.caller);
      expect((await checkInvoice(ports.office, await of(kept["id"]), FIRM)).reasons).toEqual([]);
      await paper("office", "invoice", "invoices", await write(kept, FIRM));
      // Three lines of odd sums and a code: what each was rounded to adds up, and the original says the same.
      const odd = await of((await co.guestBooked(day, { adults: 3, children: 2, codes: [`SUMMER${engine.toUpperCase()}`] })).id);
      expect((await checkInvoice(ports.office, odd, FIRM)).reasons).toEqual([]);
      await paper("office", "invoice", "invoices", await write(odd, FIRM));
      const waits = await co.booking(day, { adults: 1, more: { state: "offered", offer_until: co.iso(co.now() + 48 * HOUR), transfer_ok: true } }, co.staff.office.caller);
      ok(await (await co.visitor("link", String((await of(waits["id"]))["link_token"]))).change(refOf("own_booking"), waits["id"], { state: "awaiting_transfer" }));
      const unpaid = await write(waits, FIRM);
      expect(unpaid).toMatchObject({ terms: null, due_on: expect.stringMatching(/^2027-/) });
      expect(num(unpaid["open"])).toBe(38);
      await paper("office", "invoice", "invoices", unpaid);

      await saveSettings(ports.owner, { small_trader: true });
      await enter(ports.owner);
      expect(await addOn({})).toMatchObject({ small_business: true });
      // The add-on's words name the German law.
      await saveSettings(ports.owner, { country: "DK" });
      await enter(ports.owner);
      expect(await addOn({})).toMatchObject({ small_business: false, seller_country: "DK" });
      await saveSettings(ports.owner, { country: "DE" });
      await enter(ports.owner);
      expect(await addOn({})).toMatchObject({ small_business: true, seller_country: "DE" });
      const none = await co.booked(await co.departure(210, { places: 20 }), { adults: 1 });
      const booking = await of(none["id"]);
      expect((await checkInvoice(ports.office, booking, FIRM)).reasons, JSON.stringify(sums(booking, "tax_rate", "tax"))).toEqual([]);
      const made = await write(none, FIRM);
      expect(sums(made, "tax", "total")).toEqual([0, 38]);
      await paper("office", "invoice", "invoices", made);
    });
  });
