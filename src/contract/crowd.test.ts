/** Many at once: four hundred booked parties called off on a real clock among five thousand rows that are due before them, and a boat of five hundred. */
import { describe, expect, it } from "vitest";

import { refOf } from "../data/public/doors.ts";
import { companyOn, DAY, HOUR, MINUTE, ok, why, type Row } from "../testing/company.ts";
import { ENGINES } from "../testing/contract-harness.ts";

const PARTIES = Number(process.env["CONTRACT_PARTIES"] ?? 400);
const OTHERS = Number(process.env["CONTRACT_OTHERS"] ?? 5_000);

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    const co = companyOn(engine, "crowd");
    /** A file brought in; where too much was asked within a minute, a minute later. */
    const file = async (ref: string, csv: string) => {
      for (let tries = 0; ; tries += 1) {
        const done = await co.root.bringIn(co.connection(), co.ids()[ref]!, csv);
        if (done.statuses.at(-1) !== 429 || tries > 5) return done;
        await new Promise((r) => setTimeout(r, 20_000));
      }
    };
    /** Parties brought in many at a time, as the office would bring them from another system. */
    const many = async (tour: Row, count: number, more: Row) => {
      const columns = ["program_id", "departure_id", "buyer_name", "email", "language", "seats", ...Object.keys(more)];
      const csv = [columns.join(","), ...Array.from({ length: count }, (_, i) => [tour["program_id"], tour["id"], `Party ${String(i)}`, `p${String(i)}.${String(tour["id"])}@day-guests.dev`, "en-US", 1, ...Object.values(more)].join(","))].join("\n");
      const done = await file("bookings", csv);
      expect(done.inserted, JSON.stringify(done)).toBe(count);
    };
    const bringIn = async (ref: string, columns: string[], rows: unknown[][]) => {
      const done = await file(ref, [columns.join(","), ...rows.map((r) => r.join(","))].join("\n"));
      expect(done.inserted, JSON.stringify(done)).toBe(rows.length);
    };
    /** The same, each with a ticket, paid and booked. Four people press, as nobody may ask more than three hundred times a minute. */
    const booked = async (tour: Row, count: number) => {
      await many(tour, count, { state: "offered", offer_until: co.iso(co.now() + 30 * DAY) });
      const ids = (await co.rows("bookings")).filter((b) => String(b["departure_id"]) === String(tour["id"])).map((b) => b["id"]);
      await bringIn("booking_lines", ["booking_id", "price_id", "qty"], ids.map((id) => [id, co.at.adult["id"], 1]));
      await bringIn("payments", ["booking_id", "amount", "method", "till_receipt"], ids.map((id) => [id, "38.00", "till", `T-${String(id)}`]));
      const hands = [co.root, co.staff.owner.caller, co.staff.office.caller, co.staff.desk.caller];
      for (let from = 0; from < ids.length; from += 8)
        await Promise.all(ids.slice(from, from + 8).map(async (id, i) => {
          for (let tries = 0; ; tries += 1) {
            const reply = await co.change(hands[i % hands.length]!, "bookings", id, { state: "booked" });
            if (reply.status !== 429 || tries > 30) return ok(reply);
            await new Promise((r) => setTimeout(r, 5_000));
          }
        }));
    };
    const inState = async (tour: Row, state: string) => {
      const reply = ok(await co.root.get<{ page: { total: number } }>(`${co.url("bookings")}?limit=1&count=exact&where=${encodeURIComponent(JSON.stringify({ and: [{ column: "departure_id", op: "eq", value: tour["id"] }, { column: "state", op: "eq", value: state }] }))}`));
      return reply.page.total;
    };

    it("asks every guest of a tour called off within ten minutes, whatever else is due", async () => {
      const boat = await co.departure(60, { places: 400 });
      await booked(boat, PARTIES);
      const moving = await co.guestBooked(await co.departure(61));
      // What they were told until now is long in their post box.
      const waiting = async () => (await Promise.all(["offer", "booked"].map((kind) => co.told(kind)))).flat().filter((m) => m["state"] === "queued").length;
      await co.until(async () => ((await waiting()) === 0 ? true : undefined), "the mails of before to go", 40 * MINUTE, 5_000);
      // Five thousand holds end a minute before any of them is asked.
      for (let left = OTHERS; left > 0; left -= 1_000) await many(await co.departure(300 + left, { places: 2_000 }), Math.min(left, 1_000), { state: "held" });
      await co.later(co.now() + 16 * MINUTE);
      const from = Date.now();
      ok(await co.change(co.staff.office.caller, "departures", boat["id"], { state: "called_off", off_cause: "weather", off_text: "A storm.", called_off_at: co.iso(co.now()) }));
      await co.until(async () => ((await inState(boat, "to_choose")) === PARTIES ? true : undefined), "every guest to be asked", 15 * MINUTE, 5_000);
      const asked = (Date.now() - from) / MINUTE;
      await co.until(async () => ((await co.told("called_off")).filter((m) => m["state"] === "sent").length >= PARTIES ? true : undefined), "a mail for each", 15 * MINUTE, 5_000);
      const minutes = (Date.now() - from) / MINUTE;
      process.stderr.write(`[crowd] ${engine}: ${String(PARTIES)} guests asked after ${asked.toFixed(1)} minutes, each with the mail after ${minutes.toFixed(1)}; ${String(OTHERS)} other rows due\n`);
      expect(minutes).toBeLessThan(10);
      // Another guest moves meanwhile, and takes the new day's times.
      const next = await co.departure(200);
      const page = await co.visitor("link", String((await co.row("bookings", moving.id))["link_token"]));
      for (const step of [{ state: "moving" }, { departure_id: next["id"] }, { state: "booked" }]) ok(await page.change(refOf("own_booking"), moving.id, step));
      const moved = await co.row("bookings", moving.id);
      expect([moved["starts_at"], moved["free_until"]].map((t) => Date.parse(String(t)))).toEqual([next["starts_at"], next["free_until"]].map((t) => Date.parse(String(t))));
    }, 90 * MINUTE);

    it("takes five hundred and one bookings on one departure, and a change of its time reaches them all", async () => {
      const liner = await co.departure(100, { places: 501 });
      await booked(liner, 501);
      expect(Number((await co.row("departures", liner["id"]))["booked"])).toBe(501);
      const full = await co.books(liner);
      expect([full.reply.status, full.reply.code]).toEqual([409, "PUBLIC_SOLD_OUT"]);
      const later = co.iso(Date.parse(String(liner["starts_at"])) + HOUR);
      ok(await co.change(co.staff.office.caller, "departures", liner["id"], { starts_at: later, ends_at: co.iso(Date.parse(later) + 2 * HOUR), time_by_hand: true }));
      const all = (await co.rows("bookings")).filter((b) => String(b["departure_id"]) === String(liner["id"]));
      expect(all).toHaveLength(501);
      expect(all.every((b) => Date.parse(String(b["starts_at"])) === Date.parse(later))).toBe(true);
    }, 40 * MINUTE);
  });
