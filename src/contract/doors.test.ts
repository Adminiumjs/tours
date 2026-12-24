/** Who sees what at every public door: a stranger, another guest, a supplier, somebody on a list. What is theirs opens, and nothing else does. */
import { beforeAll, describe, expect, it } from "vitest";

import { ALL_DOORS, keyOf, refOf, type Door, type KeyName } from "../data/public/doors.ts";
import { companyOn, HOUR, ok, why, type Row } from "../testing/company.ts";
import { newKey } from "../staff/port.ts";
import { ENGINES } from "../testing/contract-harness.ts";

/** Which doors each of them may read a row at, by the key their page holds. Every other door answers nothing. */
const OPEN: Record<"stranger" | "signed-in guest" | "guest by link" | "supplier" | "on the list", readonly Door[]> = {
  stranger: ["settings", "programs", "texts", "prices", "places", "departures"],
  "signed-in guest": ["settings", "programs", "texts", "prices", "places", "departures", "me", "my_bookings", "my_lines", "my_names", "my_payments"],
  "guest by link": ["own_booking", "own_lines", "own_names", "own_payments", "other_days", "bank"],
  supplier: ["part", "supplier_place", "supplier_settings"],
  "on the list": ["place_on_list", "waiting_settings"],
};
const CREATES: readonly Door[] = ["book", "join_list", "ask_private", "room"];
/** What no door ever says, wherever it is read. */
const NEVER = ["pay_tour", "pay_hour", "pay_guest", "guide_id", "booked", "profit", "sales", "cost", "cost_now", "kept_back", "supplier_id", "made_by", "commission", "to_settle", "share_percent", "reseller_code", "request_id", "link_token"];

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = companyOn(engine, "doors");
    type Page = Awaited<ReturnType<typeof co.visitor>>;
    type Guest = Awaited<ReturnType<typeof co.guestBooked>>;
    let tour: Row = {};
    let mine: Guest;
    let other: Guest;
    let part: Row = {};
    let place: Row = {};
    const pages = {} as Record<keyof typeof OPEN, Page>;
    const link = async (table: string, id: unknown) => String((await co.row(table, id))["link_token"]);
    beforeAll(async () => {
      tour = await co.departure(80, { guide_id: co.at.jule["id"] });
      mine = await co.guestBooked(tour, { adults: 2, children: 1, more: { email: `mine.${engine}@day-guests.dev` } });
      other = await co.guestBooked(tour, { adults: 1, more: { email: `other.${engine}@day-guests.dev`, note: "A quiet place, please." } });
      for (const g of [mine, other]) await co.make("booking_people", { booking_id: g.id, name: g === mine ? "Mia" : "Ole" });
      const supplier = await co.make("suppliers", { name: "Holm", kind: "food", email: `holm.${engine}@day-guests.dev`, language: "en-US" });
      part = await co.make("departure_parts", { departure_id: tour["id"], title: "Fish rolls", kind: "food", source: "supplier", supplier_id: supplier["id"], cost: "4.50", people: 4, state: "to_ask" }, undefined, co.staff.office.caller);
      part = await co.set("departure_parts", part["id"], { state: "asked" }, co.staff.office.caller);
      const joined = await (await co.visitor()).make(refOf("join_list"), { departure_id: tour["id"], email: `waits.${engine}@day-guests.dev`, name: "Olga Petersen", language: "en-US", seats: 2 });
      place = ok(joined, 201).data;
      pages["stranger"] = await co.visitor();
      pages["signed-in guest"] = await co.guest(`mine.${engine}@day-guests.dev`);
      pages["guest by link"] = mine.page;
      pages["supplier"] = await co.visitor("supplier", await link("departure_parts", part["id"]));
      pages["on the list"] = await co.visitor("waiting", await link("waitlist", place["id"]));
    }, 300_000);

    for (const who of Object.keys(OPEN) as (keyof typeof OPEN)[]) {
      it(`shows a ${who} what is theirs at each door, and nothing at the others`, async () => {
        const read: Record<string, boolean> = {};
        for (const door of ALL_DOORS.filter((d) => !CREATES.includes(d))) read[door] = (await pages[who].list(refOf(door))).length > 0;
        expect(Object.entries(read).filter(([, any]) => any).map(([door]) => door)).toEqual(ALL_DOORS.filter((d) => OPEN[who].includes(d)));
      });
    }
    it("never says what only the company knows, at any door", async () => {
      for (const who of Object.keys(OPEN) as (keyof typeof OPEN)[])
        for (const door of OPEN[who]) {
          const rows = await pages[who].list(refOf(door));
          const said = new Set(rows.flatMap((r) => Object.keys(r)));
          expect(NEVER.filter((column) => said.has(column)), `${who} at ${door}`).toEqual([]);
          expect(JSON.stringify(rows), `${who} at ${door}`).not.toMatch(/Jule|A quiet place/);
        }
    });
    it("shows a guest their own booking alone, by link and signed in, and no row of another by its number", async () => {
      for (const [page, door, below] of [[mine.page, "own_booking", ["own_lines", "own_names", "own_payments"]], [pages["signed-in guest"], "my_bookings", ["my_lines", "my_names", "my_payments"]]] as const) {
        expect((await page.list(refOf(door))).map((b) => String(b["id"]))).toEqual([String(mine.id)]);
        for (const d of below) expect([...new Set((await page.list(refOf(d))).map((r) => String(r["booking_id"])))], d).toEqual([String(mine.id)]);
        const theirs = await page.ask("GET", `records/${refOf(door)}/${String(other.id)}`);
        expect(theirs.status).toBeGreaterThanOrEqual(400);
        const change = await page.change(refOf(door), other.id, { state: "cancelled" });
        expect(change.status).toBeGreaterThanOrEqual(400);
      }
      expect((await co.row("bookings", other.id))["state"]).toBe("booked");
    });
    it("books, moves and leaves the list through the port the pages use", async () => {
      const [day, next] = [await co.departure(96), await co.departure(120)];
      await co.inBrowser(async (page) => {
        const values = { program_id: day["program_id"], departure_id: day["id"], buyer_name: "Lee Tan", email: `port.${engine}@day-guests.dev`, language: "en-US", seats: 2, acknowledged: true };
        const children = { booking_lines: [{ price_id: co.at.adult["id"], qty: 2 }] };
        expect(Number((await page.quote("book", values, children)).row["total"])).toBe(76);
        const made = await page.make("book", values, { children, expect: "76.00", clientKey: newKey() });
        expect([made.row["state"], made.token === null, page.holds("link")]).toEqual(["held", false, true]);
        const id = String(made.row["id"]);
        await co.pays({ id });
        await co.set("bookings", id, { state: "booked" }, co.staff.desk.caller);
        for (const step of [{ state: "moving" }, { departure_id: next["id"] }, { state: "booked" }]) await page.change("own_booking", id, step);
        expect((await page.rows("own_booking"))[0]).toMatchObject({ id, state: "booked", departure_id: String(next["id"]) });
        const waits = await page.make("join_list", { departure_id: day["id"], email: `port.${engine}@day-guests.dev`, name: "Lee Tan", language: "en-US", seats: 1 });
        // The way back to the place on the list is in the mail alone.
        expect([waits.token, page.holds("waiting")]).toEqual([null, false]);
        expect(await page.open("waiting", await link("waitlist", waits.row["id"]))).toBe(true);
        const [place] = await page.rows("place_on_list");
        expect(await page.change("place_on_list", String(place!["id"]), { state: "left" })).toMatchObject({ state: "left" });
      });
    });
    it("answers a wrong link like one that never was", async () => {
      const page = await co.visitor("link");
      const wrong = await page.open("AAAA2222BBBB3333");
      expect(wrong.status).toBeGreaterThanOrEqual(400);
      // A link of one kind opens nothing at the key of another.
      for (const [key, token] of [["link", await link("departure_parts", part["id"])], ["supplier", mine.link], ["waiting", mine.link]] as [KeyName, string][]) expect((await (await co.visitor(key)).open(token)).code).toBe(wrong.code);
    });

    it("keeps a private tour out of every list and every free place", async () => {
      const asked = await co.make("requests", { program_id: co.at.harbour["id"], buyer_name: "School", email: `school.${engine}@day-guests.dev`, people: 8, wish_on: "2027-06-20" });
      const closed = await co.departure(90, { request_id: asked["id"] });
      for (const page of [pages["stranger"], mine.page]) for (const door of ["departures", "other_days"] as const) expect((await page.list(refOf(door))).map((d) => String(d["id"]))).not.toContain(String(closed["id"]));
      const room = await pages["stranger"].ask<{ id: string }[]>("GET", `availability/${refOf("room")}?under=${String(co.at.harbour["id"])}`);
      expect(JSON.stringify(room.body)).not.toContain(`"id":"${String(closed["id"])}"`);
      expect((await co.books(closed)).reply.status).toBeGreaterThanOrEqual(400);
    });
    it("says how many places are left only when few are", async () => {
      const few = await co.departure(91, { places: 3 });
      const room = ok(await pages["stranger"].ask<Row[]>("GET", `availability/${refOf("room")}?under=${String(co.at.harbour["id"])}`)).data;
      const of = (t: Row) => room.find((r) => String(r["id"]) === String(t["id"]));
      expect(of(few)).toMatchObject({ left: 3 });
      expect(of(tour)).not.toHaveProperty("left");
    });

    it("works out the price itself: a price sent along, a lower total or another program's price gets nowhere", async () => {
      const page = await co.visitor();
      const [ref, base] = [refOf("book"), { program_id: tour["program_id"], departure_id: tour["id"], buyer_name: "Lee Tan", email: `lee.${engine}@day-guests.dev`, language: "en-US", seats: 1, acknowledged: true }];
      const line = { price_id: co.at.adult["id"], qty: 1 };
      expect((await page.make(ref, { ...base, total: "1.00" }, { booking_lines: [line] })).status).toBeGreaterThanOrEqual(400);
      expect((await page.make(ref, base, { booking_lines: [{ ...line, price: "1.00" }] })).status).toBeGreaterThanOrEqual(400);
      expect((await page.make(ref, base, { booking_lines: [line] }, { expect: "1.00" })).status).toBeGreaterThanOrEqual(400);
      const walk = await co.make("programs", { name: "Harbour walk", slug: "harbour-walk", kind: "walk", minutes: 90, places: 20, minimum: 2, meeting_point_id: co.at.quay["id"], tax_rate: "19.00" });
      const cheap = await co.make("program_prices", { program_id: walk["id"], label: "Adult", price: "5.00", seats: 1, is_adult: 1 });
      expect((await page.make(ref, base, { booking_lines: [{ price_id: cheap["id"], qty: 1 }] })).status).toBeGreaterThanOrEqual(400);
      expect((await page.make(ref, { ...base, program_id: walk["id"] }, { booking_lines: [{ price_id: cheap["id"], qty: 1 }] })).status).toBeGreaterThanOrEqual(400);
    });
    it("holds a party that says one place and brings three tickets for a quarter of an hour, and books it never", async () => {
      const page = await co.visitor();
      const lie = await page.make(refOf("book"), { program_id: tour["program_id"], departure_id: tour["id"], buyer_name: "Lee Tan", email: `lie.${engine}@day-guests.dev`, language: "en-US", seats: 1, acknowledged: true }, { booking_lines: [{ price_id: co.at.adult["id"], qty: 3 }] });
      if (lie.status !== 201) return;
      expect(Number(lie.body.data["not_right"])).toBe(1);
      const held = (lie.body as unknown as { link: { token: string } }).link.token;
      const theirs = await co.visitor("link", held);
      const pay = await theirs.ask("POST", "payments/start", { ref: refOf("own_booking"), id: String(lie.body.data["id"]) }, await theirs.proof());
      expect(pay.status).toBeGreaterThanOrEqual(400);
      expect((await theirs.change(refOf("own_booking"), lie.body.data["id"], { state: "booked" })).status).toBeGreaterThanOrEqual(400);
    });
    it("shows the ticket's code only once the booking stands", async () => {
      const held = await co.books(tour);
      const page = await co.visitor("link", held.link);
      expect((await page.list(refOf("own_booking")))[0]?.["code"] ?? null).toBeNull();
      expect(String((await mine.page.list(refOf("own_booking")))[0]!["code"])).toMatch(/^[A-Z0-9]{6,}$/i);
    });
    it("changes the day only on the way from one to another, and never by the day alone", async () => {
      const next = await co.departure(100);
      const alone = await mine.page.change(refOf("own_booking"), mine.id, { departure_id: next["id"] });
      expect(alone.status).toBeGreaterThanOrEqual(400);
      expect(String((await co.row("bookings", mine.id))["departure_id"])).toBe(String(tour["id"]));
    });

    it("lets a supplier answer once, and only while asked", async () => {
      const page = pages["supplier"];
      const [seen] = await page.list(refOf("part"));
      expect(seen).toMatchObject({ title: "Fish rolls", state: "asked" });
      ok(await page.change(refOf("part"), part["id"], { state: "confirmed", confirmed_cost: "90.00", confirmed_basis: "all", reference: "F-12" }));
      for (const again of [{ confirmed_cost: "900.00" }, { state: "declined" }]) expect((await page.change(refOf("part"), part["id"], again)).status).toBeGreaterThanOrEqual(400);
      // Asked anew, the old link is over and another one goes out.
      const before = await link("departure_parts", part["id"]);
      await co.set("departure_parts", part["id"], { state: "asked" }, co.staff.office.caller);
      expect(await link("departure_parts", part["id"])).not.toBe(before);
      expect((await (await co.visitor("supplier")).open(before)).status).toBeGreaterThanOrEqual(400);
    });
    it("lets somebody leave the waiting list by their link, and tells nobody who is on it", async () => {
      const page = pages["on the list"];
      ok(await page.change(refOf("place_on_list"), place["id"], { state: "left" }));
      expect((await co.row("waitlist", place["id"]))["state"]).toBe("left");
      const joins = async (email: string) => (await co.visitor()).make(refOf("join_list"), { departure_id: tour["id"], email, language: "en-US", seats: 1 });
      const [first, second] = [await joins(`mine.${engine}@day-guests.dev`), await joins(`nobody.${engine}@day-guests.dev`)];
      expect([first.status, Object.keys(first.body.data)]).toEqual([second.status, Object.keys(second.body.data)]);
    });
    it("asks for the company's own data at no door that opens without a key", async () => {
      for (const door of ALL_DOORS) {
        const reply = await fetch(`${co.base}/api/v1/public/records/${refOf(door)}`);
        expect(reply.status, `${keyOf(door)}: ${door}`).toBeGreaterThanOrEqual(400);
      }
    });
    it("cancels within the time for it, and tells the guest of each step", async () => {
      const near = await co.guestBooked(await co.departure(13));
      expect((await near.page.change(refOf("own_booking"), near.id, { state: "cancelled" })).status).toBeGreaterThanOrEqual(400);
      expect((await near.page.change(refOf("own_booking"), near.id, { state: "cancelled_late" })).status).toBeGreaterThanOrEqual(400);
      ok(await near.page.change(refOf("own_booking"), near.id, { state: "cancelled_part", cancelled_by: "guest" }));
      await co.until(async () => ((await co.told("cancelled", { booking_id: near.id })).length > 0 ? true : undefined), "the mail about the cancel", 90_000, 1_000);
      await co.later(co.now() + 1 * HOUR);
    });
    // Last: by then every page opened above has ended.
    it("lets a page left open for an hour go on with its own booking", async () => {
      const guest = await co.guestBooked(tour, { adults: 1 });
      const token = await link("bookings", guest.id);
      await co.inBrowser(async (page) => {
        expect(await page.open("link", token)).toBe(true);
        await co.later(co.now() + 1 * HOUR);
        expect((await page.rows("own_booking")).map((b) => b["id"])).toEqual([String(guest.id)]);
        await co.later(co.now() + 1 * HOUR);
        expect(await page.change("own_booking", String(guest.id), { state: "moving" })).toMatchObject({ state: "moving" });
      });
    });
  });
