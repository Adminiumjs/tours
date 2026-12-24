/** A guide's day on a real Adminium, signed in as guides and never as an admin: the list, the count on two phones, a code, a note, their pay. */
import { parseStaffConfig } from "@adminiumjs/app-kit/staff";
import { memoryStore, openQueue } from "@adminiumjs/app-kit/offline";
import { beforeAll, describe, expect, it } from "vitest";

import { num, yes } from "../data/rows.ts";
import { sessionOf } from "../screens/guide/phone.ts";
import { liveStaff } from "../staff/live.ts";
import { newKey, type StaffPort } from "../staff/port.ts";
import { answerAsk, answerHelp, bringTo, countIn, guestList, myDays, myPay, noteOnce, notesOf, ticketOf, whoseIs } from "../staff/ports/guide.ts";
import { payees, readToday } from "../staff/ports/office.ts";
import { companyOn, HOUR, ok, why, type Row, type StaffKey } from "../testing/company.ts";
import { ENGINES } from "../testing/contract-harness.ts";

const refusal = (work: Promise<unknown>) => work.then(() => "taken", (error: { code?: string }) => error.code ?? String(error));

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = companyOn(engine, "guide", { addOns: ["earnings"] });
    /** What the port's calls go through: a test takes the line away with it. */
    const line = { cut: false, loses: 0 };
    const portOf = async (who: StaffKey): Promise<StaffPort> => {
      const { caller } = co.staff[who];
      const load = async () => parseStaffConfig(ok(await caller.get("/apps/tours/staff/surface-config.json")));
      const real = caller.fetcher() as typeof fetch;
      const wire = (async (input: RequestInfo | URL, init?: RequestInit) => {
        if (line.cut) throw new TypeError("Failed to fetch");
        const answer = await real(input, init);
        // It arrived, and nobody heard the answer.
        if (line.loses > 0 && init?.method === "POST") {
          line.loses -= 1;
          throw new TypeError("Failed to fetch");
        }
        return answer;
      }) as typeof fetch;
      return liveStaff((await load())!, async () => (await load())?.csrfToken ?? null, wire);
    };
    let jule: StaffPort;
    let tarek: StaffPort;
    let tour: Row;
    let party: Row;
    const id = () => String(party["id"]);
    const came = async () => num((await co.row("bookings", party["id"]))["came"]);
    const code = async (booking: Row) => String((await co.row("bookings", booking["id"]))["code"]);
    beforeAll(async () => {
      [jule, tarek] = [await portOf("guide"), await portOf("guide2")];
      // Their pay goes to a payee in Earnings: the code is copied to each tour made from here on.
      for (const [who, code] of [["jule", "JULE"], ["tarek", "TAREK"]] as const) {
        const payee = await co.make("earnings/payees", { name: co.at[who]["name"], kind: "other", code });
        await co.set("guides", co.at[who]["id"], { payee_id: String(payee["id"]), payee_code: code });
      }
      tour = await co.departure(3, { guide_id: co.at.jule["id"] });
      const helps = await co.make("departure_guides", { departure_id: tour["id"], guide_id: co.at.tarek["id"] });
      await co.set("departure_guides", helps["id"], { state: "asked" });
      party = await co.booked(tour, { adults: 3, children: 1 });
    }, 300_000);

    it("reads the list as it is on the phone", async () => {
      const days = await myDays(jule, String(co.at.jule["id"]));
      expect(days.tours.map((d) => String(d["id"]))).toContain(String(tour["id"]));
      expect(days.self).toMatchObject({ name: co.at.jule["name"] });
      expect(days.points.length).toBeGreaterThan(0);
      const [mine] = await guestList(jule, String(tour["id"]));
      expect(mine).toMatchObject({ here: 0, ticks: [] });
      expect(mine!.lines.reduce((n, l) => n + (num(l["seats"]) ?? 0), 0)).toBe(4);
      for (const column of ["email", "total", "paid", "due", "address"]) expect(mine!.booking, column).not.toHaveProperty(column);
    });
    it("the second guide sees it too, and says yes to helping", async () => {
      const days = await myDays(tarek, String(co.at.tarek["id"]));
      const [mine] = days.helps.filter((h) => String(h["departure_id"]) === String(tour["id"]));
      expect(mine).toMatchObject({ state: "asked" });
      expect(await answerHelp(tarek, String(mine!["id"]), true)).toMatchObject({ state: "accepted" });
      expect((await guestList(tarek, String(tour["id"]))).map((p) => String(p.booking["id"]))).toEqual([id()]);
    });
    it("scans a ticket and counts the party in", async () => {
      const parties = await guestList(jule, String(tour["id"]));
      expect(String(ticketOf(parties, (await code(party)).toLowerCase())?.booking["id"])).toBe(id());
      const key = newKey();
      expect(await bringTo(jule, { booking: id(), people: 3, seen: 0 }, key)).toBe(3);
      expect(await bringTo(jule, { booking: id(), people: 3, seen: 0 }, key)).toBe(3);
      expect(await came()).toBe(3);
    });
    it("two phones that count one party do not add up, and the higher number stands", async () => {
      expect(await bringTo(tarek, { booking: id(), people: 4, seen: 0 }, newKey())).toBe(4);
      expect(await bringTo(jule, { booking: id(), people: 2, seen: 0 }, newKey())).toBe(4);
      expect(await came()).toBe(4);
      const [mine] = await guestList(jule, String(tour["id"]));
      expect(new Set(mine!.ticks.map((a) => a["made_by"])).size).toBe(2);
    });
    it("a number is lowered by whoever saw the count, also where the other one ticked", async () => {
      expect(await bringTo(jule, { booking: id(), people: 2, seen: 4 }, newKey())).toBe(2);
      expect(await came()).toBe(2);
      expect(await bringTo(jule, { booking: id(), people: 0, seen: 2 }, newKey())).toBe(0);
      expect(await came()).toBe(0);
    });
    it("two phones in the same second leave one party of four", async () => {
      const both = await Promise.all([bringTo(jule, { booking: id(), people: 4, seen: 0 }, newKey()), bringTo(tarek, { booking: id(), people: 4, seen: 0 }, newKey())]);
      expect(both).toEqual([4, 4]);
      expect(await came()).toBe(4);
      await bringTo(jule, { booking: id(), people: 0, seen: 4 }, newKey());
    });
    it("a line that breaks keeps the tick and the note, and sends each once", async () => {
      const { connectionId } = await jule.place("arrivals");
      const queue = openQueue({ session: sessionOf(jule, connectionId), store: memoryStore(), online: () => true });
      const tick = (people: number, seen: number) => ({ kind: "tick", op: { type: "create" as const, table: "arrivals", key: newKey(), values: { booking_id: id(), people, seen, came_at: new Date(jule.now()).toISOString() } } });
      line.cut = true;
      expect((await queue.add(tick(3, 0))).state).toBe("kept");
      expect((await queue.add({ kind: "note", op: { type: "create", table: "departure_notes", key: newKey(), values: { departure_id: tour["id"], text: "Two left early." } } })).state).toBe("kept");
      expect(queue.offline()).toBe(true);
      line.cut = false;
      // Both saves arrive the first time, and neither answer does.
      line.loses = 1;
      await queue.send();
      line.loses = 1;
      await queue.send();
      await queue.send();
      expect(queue.lines().map((l) => l.state)).toEqual(["sent", "sent"]);
      expect(await came()).toBe(3);
      expect((await notesOf(jule, String(tour["id"]))).map((n) => [n["text"], yes(n["for_office"])])).toEqual([["Two left early.", true]]);
      expect((await noteOnce(jule, String(tour["id"]), "Two left early."))["id"]).toBe((await notesOf(jule, String(tour["id"])))[0]!["id"]);
    });
    it("a ticket for another tour of theirs is told, somebody else's is not", async () => {
      const [later, foreign] = [await co.departure(30, { guide_id: co.at.jule["id"] }), await co.departure(54, { guide_id: co.at.tarek["id"] })];
      const [mine, theirs] = [await co.booked(later, { adults: 1 }), await co.booked(foreign, { adults: 1 })];
      expect(await whoseIs(jule, await code(mine))).toMatchObject({ tour: { id: String(later["id"]) } });
      expect(await whoseIs(jule, String((await co.row("bookings", mine["id"]))["ref"]).slice(0, 7).toLowerCase())).toMatchObject({ booking: { id: String(mine["id"]) } });
      expect(await whoseIs(jule, await code(theirs))).toBeNull();
      expect(await guestList(jule, String(foreign["id"]))).toEqual([]);
      expect(await jule.row("departures", String(foreign["id"]))).toBeNull();
      expect(await refusal(countIn(jule, String(theirs["id"]), 1, newKey()))).not.toBe("taken");
      expect(num((await co.row("bookings", theirs["id"]))["came"])).toBe(0);
    });
    it("a cancelled booking goes from the list, and nobody is counted for it", async () => {
      const gone = await co.booked(tour, { adults: 1 });
      const its = await code(gone);
      await co.set("bookings", gone["id"], { state: "cancelled_late" });
      expect((await guestList(jule, String(tour["id"]))).map((p) => String(p.booking["id"]))).toEqual([id()]);
      expect(await whoseIs(jule, its)).toBeNull();
      expect(await refusal(bringTo(jule, { booking: String(gone["id"]), people: 1, seen: 0 }, newKey()))).not.toBe("taken");
    });
    it("takes no money and reads none", async () => {
      expect(jule.me().can("payments", "create")).toBe(false);
      expect(await refusal(jule.save("payments", { booking_id: id(), amount: "10.00", method: "till", till_receipt: "K-1" }))).toBe("TABLE_FORBIDDEN");
      expect(await refusal(jule.rows("payments"))).toBe("TABLE_FORBIDDEN");
    });
    it("a guide who is asked says no, and the tour leaves their list", async () => {
      const asked = await co.departure(80, { guide_id: co.at.jule["id"] });
      await co.set("departures", asked["id"], { lead_state: "asked" });
      expect(await answerAsk(jule, String(asked["id"]), false)).toMatchObject({ lead_state: "declined" });
      expect((await myDays(jule, String(co.at.jule["id"]))).tours.map((d) => String(d["id"]))).not.toContain(String(asked["id"]));
    });
    it("counts their pay a day after the tour, and shows nobody else's", async () => {
      const since = new Date(jule.now() - 40 * 24 * HOUR).toISOString();
      expect((await myPay(jule, String(co.at.jule["id"]), since))?.lines).toEqual([]);
      await co.later(Date.parse(String(tour["ends_at"])) + 0.1 * HOUR);
      await co.until(async () => ((await co.row("departures", tour["id"]))["state"] === "done" ? true : undefined), "the tour to be over", 130_000, 1_000);
      await co.again("guide");
      jule = await portOf("guide");
      expect((await myPay(jule, String(co.at.jule["id"]), since))?.open.map((d) => String(d["id"]))).toEqual([String(tour["id"])]);
      await co.later(Date.parse(String(tour["ends_at"])) + 25 * HOUR);
      await co.until(async () => ((await co.row("departures", tour["id"]))["state"] === "settled" ? true : undefined), "the tour to be closed", 130_000, 1_000);
      for (const who of ["guide", "guide2"] as const) await co.again(who);
      [jule, tarek] = [await portOf("guide"), await portOf("guide2")];
      const pay = await myPay(jule, String(co.at.jule["id"]), since);
      expect(pay?.open).toEqual([]);
      expect(pay?.lines.map((l) => [l.kind, l.amount, String(l.tour?.["id"])])).toEqual([["share", 60, String(tour["id"])]]);
      expect((await myPay(tarek, String(co.at.tarek["id"]), since))?.lines).toEqual([]);
      expect(await guestList(jule, String(tour["id"]))).toEqual([]);
    });
    it("adds, changes and takes back no tick once the tour is closed", async () => {
      const one = (await co.rows("arrivals")).find((a) => String(a["departure_id"]) === String(tour["id"]) && !yes(a["taken_back"]));
      const before = await came();
      expect(one).toBeDefined();
      const tries = [
        () => jule.update("arrivals", String(one!["id"]), { taken_back: true }), () => tarek.update("arrivals", String(one!["id"]), { taken_back: true }), () => jule.update("arrivals", String(one!["id"]), { people: 9 }),
        () => countIn(jule, id(), 1, newKey()), () => countIn(tarek, id(), 1, newKey()), () => jule.save("arrivals", { booking_id: id(), departure_id: tour["id"], people: 1, client_key: newKey() }),
      ];
      for (const [n, attempt] of tries.entries()) expect(await refusal(attempt()), String(n)).not.toBe("taken");
      expect(await came()).toBe(before);
      expect(await co.row("arrivals", one!["id"])).toMatchObject({ people: one!["people"], taken_back: one!["taken_back"] });
    });
    it("a tour whose guide has no code in Earnings closes all the same, and the pay goes out once the code is there", async () => {
      const mira = await co.make("guides", { name: "Mira Tests", languages: ["en"], pay_tour: "45.00" });
      const bare = await co.departure(6, { guide_id: mira["id"] });
      await co.booked(bare, { adults: 2 });
      await co.set("departures", bare["id"], { state: "going" });
      await co.later(Date.parse(String(bare["ends_at"])) + 25 * HOUR);
      const closed = await co.until(async () => { const now = await co.row("departures", bare["id"]); return now["state"] === "settled" ? now : undefined; }, "the tour to be closed", 200_000, 1_000);
      expect([num(closed["pay_waits"]), num(closed["code_due"]), num(closed["pay"])]).toEqual([1, 0, 45]);
      const paid = async () => (await co.rows("earnings/lines")).filter((l) => num(l["amount"]) === 45);
      expect(await paid()).toEqual([]);
      // The office is told whose code is missing, and reads no code.
      for (const who of ["office", "owner"] as const) await co.again(who);
      const [office, owner] = [await portOf("office"), await portOf("owner")];
      expect((await readToday(office)).unpaid.map((d) => [String(d["id"]), String(d["guide_id"])])).toEqual([[String(bare["id"]), String(mira["id"])]]);
      expect((await office.row("departures", String(bare["id"])))!).not.toHaveProperty("code_now");
      await co.make("earnings/payees", { name: "Mira Tests", kind: "other", code: "MIRA" });
      const payee = (await payees(owner))!.find((p) => p["code"] === "MIRA")!;
      await owner.update("guides", String(mira["id"]), { payee_id: String(payee["id"]), payee_code: payee["code"] });
      // The rule looks every five minutes.
      expect(await co.until(async () => (num((await co.row("departures", bare["id"]))["code_due"]) === 1 ? 1 : undefined), "the code to reach the tour", 30_000, 500)).toBe(1);
      await co.later(co.now() + 6 * 60_000);
      await co.until(async () => ((await co.row("departures", bare["id"]))["late_code"] === payee["code"] ? true : undefined), "the pay to go out", 100_000, 1_000);
      expect((await paid()).length).toBe(1);
      await co.later(co.now() + HOUR);
      expect((await paid()).length).toBe(1);
      expect((await readToday(office)).unpaid).toEqual([]);
    }, 600_000);
  });
