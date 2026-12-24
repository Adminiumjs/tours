// @vitest-environment happy-dom
/** The guests' page on the made-up company: every page of it opens, and a booking goes through the port the pages use. */
import { describe, expect, it } from "vitest";

import { num } from "../data/rows.ts";
import { sampleWorld } from "../data/sample/index.ts";
import { samplePublic } from "../data/public/sample.ts";
import { customer } from "../state/customer.ts";
import type { CustomerView } from "../surface-nav.ts";
import { clean, draw } from "../testing/render.tsx";
import { CUSTOMER_NAV, CUSTOMER_PARAMS } from "./address.ts";
import { CustomerApp } from "./CustomerApp.tsx";
import { GUEST_SCREENS } from "./guestScreens.ts";

const refusal = (work: Promise<unknown>) => work.then(() => "taken", (e: { code?: string }) => e.code ?? String(e));

describe("the page for guests", () => {
  it("opens every page under one heading, and has an address for each", async () => {
    const addressed = [...CUSTOMER_NAV, ...CUSTOMER_PARAMS].map((n) => n.view);
    for (const view of Object.keys(GUEST_SCREENS) as CustomerView[]) {
      expect(addressed, view).toContain(view);
      await clean();
      customer.set({ port: samplePublic(sampleWorld()), view, rest: view === "legal" ? "privacy" : null });
      const page = await draw(<CustomerApp />);
      expect(page.querySelectorAll("main"), view).toHaveLength(1);
      expect(page.querySelector("main h1")?.textContent ?? "", view).not.toBe("");
      expect(page.textContent, view).not.toMatch(/\b(guest|common|state|legal)\.[a-z]+\b/i);
    }
  }, 30_000);
  it("quotes a party, holds it, and moves it in three steps once it is booked", async () => {
    const world = sampleWorld();
    const port = samplePublic(world);
    const program = (await port.rows("programs")).find((p) => p["slug"] === "fjord-trip")!;
    const prices = await port.rows("prices", { where: [{ column: "program_id", op: "eq", value: program["id"] }], order: "position.asc" });
    const days = (await port.rows("departures", { where: [{ column: "program_id", op: "eq", value: program["id"] }], order: "starts_at.asc" })).filter((d) => d["state"] === "planned");
    const values = { program_id: program["id"], departure_id: days[0]!["id"], buyer_name: "Lena Krause", email: "lena.krause@example.com", language: "en-US", seats: 3, acknowledged: true };
    const children = { booking_lines: [{ price_id: prices[0]!["id"], qty: 2 }, { price_id: prices[1]!["id"], qty: 1 }] };
    const quote = await port.quote("book", values, children);
    expect([num(quote.row["total"]), quote.room]).toEqual([127, true]);
    expect(await refusal(port.make("book", values, { children, expect: "100.00" }))).toBe("PUBLIC_PRICE_CHANGED");
    const made = await port.make("book", values, { children, expect: "127.00" });
    expect([made.row["state"], port.holds("link"), made.token === null]).toEqual(["held", true, false]);

    const id = String(made.row["id"]);
    world.save({ id: "", name: "", roles: [] }, "payments", { booking_id: id, amount: 127, method: "online" });
    world.update({ id: "", name: "", roles: [] }, "bookings", id, { state: "booked" });
    expect(await refusal(port.change("own_booking", id, { departure_id: days[1]!["id"] }))).not.toBe("taken");
    await port.change("own_booking", id, { state: "moving" });
    expect(await refusal(port.change("own_booking", id, { state: "booked", departure_id: days[1]!["id"] }))).not.toBe("taken");
    await port.change("own_booking", id, { departure_id: days[1]!["id"] });
    expect(await port.change("own_booking", id, { state: "booked" })).toMatchObject({ state: "booked", departure_id: days[1]!["id"], starts_at: days[1]!["starts_at"] });
  });
});
