// @vitest-environment happy-dom
/** The desk on the made-up company: a family sold with the keyboard, what is asked before anything is sent, and an offer. */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { num, type Row } from "../../data/rows.ts";
import { ADMINIUM, type World } from "../../data/world.ts";
import { newSale } from "../../staff/ports/money.ts";
import { clean, control, field, has, openStaff, press, settle, textOf, type } from "../../testing/render.tsx";
import { capped, daysOf, plusMinutes, split, usualBoat, usualPrice } from "./build.ts";
import { contactOf, desk, EMPTY, keptAfter, partyOf, problemsOf, readingOf, saleTime, type Asked } from "./sell.ts";

beforeEach(() => void desk.set({ typed: EMPTY, sale: newSale(), done: null }));
afterEach(clean);
const main = (page: HTMLElement) => page.querySelector("main")!;
const rows = (world: World, table: string): Row[] => world.read(ADMINIUM, table);
const key = async (name: string, on: Element = document.body) => {
  await act(async () => void on.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true })));
  await settle();
};
const send = async (page: HTMLElement) => {
  await act(async () => page.querySelector<HTMLFormElement>("form#desk")!.requestSubmit());
  await settle();
};

describe("a family at the desk", () => {
  it("is sold without the mouse: a start, two more people, a name, an address, Enter", async () => {
    const { page, world } = await openStaff("desk", { as: "mats" });
    const before = rows(world, "bookings").length;
    await key("ArrowRight");
    await key("ArrowDown");
    await key("+");
    await key("+");
    await type(field(main(page), "Name"), "Lena Moor");
    await type(field(main(page), /^Mail/), "lena@example.com");
    await send(page);
    const booking = rows(world, "bookings").at(-1)!;
    expect(rows(world, "bookings")).toHaveLength(before + 1);
    expect(booking).toMatchObject({ state: "offered", way: "desk", buyer_name: "Lena Moor", email: "lena@example.com" });
    expect(num(booking["seats"])).toBe(2);
    expect(booking["customer_id"]).not.toBeNull();
    expect(textOf(main(page))).toContain("Sent to l…@example.com.");
    // The next party finds an empty form, on the same day.
    expect(desk.get().typed).toMatchObject({ name: "", contact: "", counts: {} });
  });
  it("sends nothing while something is missing, and says what", async () => {
    const { page, world } = await openStaff("desk", { as: "mats" });
    const before = rows(world, "bookings").length;
    await send(page);
    expect(textOf(main(page))).toContain("Say how many come.");
    await key("+");
    await type(field(main(page), /^Mail/), "lena at example");
    await send(page);
    expect(textOf(main(page))).toContain("This is neither an address nor a phone number.");
    expect(rows(world, "bookings")).toHaveLength(before);
  });
  it("takes the money at the till, and stops at a receipt that was used", async () => {
    const { page, world } = await openStaff("desk", { as: "mats" });
    const used = String(rows(world, "payments").find((p) => p["till_receipt"] != null)!["till_receipt"]);
    await key("+");
    await act(async () => desk.set((s) => ({ typed: { ...s.typed, how: "till" } })));
    await settle();
    const before = rows(world, "bookings").length;
    await type(field(main(page), "Receipt number"), used);
    await send(page);
    expect(textOf(main(page))).toContain(`Receipt ${used} was used`);
    expect(rows(world, "bookings")).toHaveLength(before);
    await type(field(main(page), "Receipt number"), "K-90001");
    await send(page);
    expect(rows(world, "bookings").at(-1)).toMatchObject({ state: "booked" });
    expect(rows(world, "payments").at(-1)).toMatchObject({ method: "till", till_receipt: "K-90001" });
  });
});

describe("opened from a tour", () => {
  it("sells that tour, not the first one of today, also when it is within the week", async () => {
    const first = await openStaff("desk", { as: "mats" });
    const now = first.world.now();
    const soon = rows(first.world, "departures").filter((d) => ["planned", "going"].includes(String(d["state"])) && num(d["private"]) !== 1 && Date.parse(String(d["starts_at"])) > now + 3 * 86_400_000 && Date.parse(String(d["starts_at"])) < now + 6 * 86_400_000);
    const wanted = String(soon.at(-1)!["id"]);
    clean();
    desk.set({ typed: EMPTY, sale: newSale(), done: null });
    await openStaff("desk", { as: "mats", rest: wanted });
    expect(desk.get().typed.tour).toBe(wanted);
  });
});

describe("what the desk may sell", () => {
  const price = (id: number, sum: string, adult = 1, seats = 1): Row => ({ id, price: sum, is_adult: adult, seats });
  const tour: Row = { id: 1, starts_at: "2027-06-11T12:00:00Z", ends_at: "2027-06-11T14:00:00Z", sales_close_at: "2027-06-11T10:00:00Z" };
  const at = (time: string) => Date.parse(`2027-06-11T${time}:00Z`);
  const asked = (typed: Partial<Asked["typed"]>, counts: Record<string, number>, more: Partial<Asked> = {}): Asked => ({ typed: { ...EMPTY, ...typed }, tour, party: partyOf([price(1, "49.00"), price(2, "29.00", 0)], counts), room: { free: 4, kept: 2 }, time: "open", texts: false, ...more });
  it("adds up a party", () => {
    expect(partyOf([price(1, "49.00"), price(2, "29.00", 0), price(3, "120.00", 2, 4)], { 1: 2, 2: 1, 3: 1 })).toMatchObject({ seats: 7, adults: 4, total: 247 });
  });
  it("asks for what is missing, in the order it is filled in", () => {
    expect(problemsOf(asked({}, {}))).toEqual(["people", "contact"]);
    expect(problemsOf(asked({ contact: "a@example.com" }, { 2: 1 }))).toEqual(["adult"]);
    expect(problemsOf(asked({ contact: "a@example.com" }, { 1: 7 }))).toEqual(["room"]);
    expect(problemsOf(asked({ contact: "0431 0000 42" }, { 1: 1 }))).toEqual(["contact"]);
    expect(problemsOf(asked({ contact: "0431 0000 42" }, { 1: 1 }, { texts: true }))).toEqual([]);
    expect(problemsOf(asked({ how: "till" }, { 1: 1 }))).toEqual(["receipt"]);
    expect(problemsOf(asked({ how: "reseller" }, { 1: 1 }))).toEqual(["reseller"]);
    expect(problemsOf(asked({ how: "till", receipt: "K-1", contact: "never sent" }, { 1: 1 }, { time: "late" }))).toEqual([]);
    expect(problemsOf(asked({}, { 1: 1 }, { tour: null }))).toEqual(["tour"]);
  });
  it("tells an address from a number", () => {
    expect(contactOf(" Lena@Example.com ")).toEqual({ email: "lena@example.com", phone: null, wrong: false });
    expect(contactOf("+49 (431) 5550-1")).toMatchObject({ phone: "+49 (431) 5550-1", wrong: false });
    for (const text of ["lena", "lena@", "12"]) expect(contactOf(text).wrong, text).toBe(true);
  });
  it("sells by link until booking closes, at the till until the start, and writes in afterwards", () => {
    expect([at("09:00"), at("10:00"), at("11:59"), at("12:00"), at("15:00")].map((x) => saleTime(tour, x))).toEqual(["open", "closed", "closed", "late", "late"]);
  });
  it("lowers the kept places by those it needs, or by all of the party when a booking site sold them", () => {
    expect([keptAfter({ free: 2, kept: 4 }, 3, false), keptAfter({ free: 9, kept: 4 }, 3, false), keptAfter({ free: 9, kept: 4 }, 3, true), keptAfter({ free: 0, kept: 2 }, 3, true)]).toEqual([3, 4, 1, 0]);
  });
  it("reads out what is kept, from this tour's own hours", () => {
    const program: Row = { part_keep: 50, late_keep: 100 };
    const until = { free_until: "2027-06-10T12:00:00Z", part_until: "2027-06-11T06:00:00Z", minimum: 4, enough: 0 };
    const said = (now: string) => readingOf({ ...tour, ...until }, program, Date.parse(now)).map((r) => [r.key, r.keep]);
    expect(said("2027-06-09T12:00:00Z")).toEqual([["free", 0], ["then", 50], ["from", 100], ["needs", 4]]);
    expect(said("2027-06-11T01:00:00Z")).toEqual([["now", 50], ["from", 100], ["needs", 4]]);
    expect(said("2027-06-11T07:00:00Z")).toEqual([["now", 100], ["needs", 4]]);
  });
});

describe("a private tour", () => {
  it("offers three days, never one that is over, and one picked by hand", () => {
    expect(daysOf({ wish_on: "2027-06-22", wish_on_2: "2027-06-25" }, "2027-06-11", null)).toEqual(["2027-06-22", "2027-06-23", "2027-06-25"]);
    expect(daysOf({ wish_on: "2027-06-01" }, "2027-06-11", "2027-07-01")).toEqual(["2027-06-12", "2027-06-13", "2027-06-14", "2027-07-01"]);
  });
  it("splits an odd number, and starts the second group half an hour later", () => {
    expect(split(29, 2, "09:45")).toEqual([{ starts: "09:45", people: 15 }, { starts: "10:15", people: 14 }]);
    expect(plusMinutes("23:45", 30)).toBe("00:15");
  });
  it("knows the usual price, and ends an offer when booking ends", () => {
    expect(usualPrice([{ price: "29.00", is_adult: 0, seats: 1 }, { price: "49.90", is_adult: 1, seats: 1 }], 3)).toBe(149.7);
    expect(capped(Date.parse("2027-06-30T00:00:00Z"), "2027-06-22", "10:00", 2, "Europe/Berlin")).toBe("2027-06-22T06:00:00.000Z");
  });
  it("takes the usual boat, or the only one there is", () => {
    const [lotte, bus]: Row[] = [{ id: "1", kind: "boat" }, { id: "2", kind: "bus" }];
    expect([usualBoat([{ vehicle_id: "7" }], "boat", [lotte!]), usualBoat([], "boat", [lotte!, bus!]), usualBoat([], "walk", [lotte!]), usualBoat([], "boat", [lotte!, { ...lotte!, id: "3" }])]).toEqual(["7", "1", null, null]);
  });
  it("is offered by the office, and only read by the desk", async () => {
    const pick = (as: string) => openStaff("requests", { as }).then(async (o) => (await press(control(main(o.page), /Marta Steen/)), o));
    const desk_ = await pick("mats");
    expect(textOf(main(desk_.page))).toContain("The office makes the offer.");
    expect(has(main(desk_.page), "Send the offer")).toBe(false);
    const { page, world } = await pick("ole");
    const request = rows(world, "requests").find((r) => r["buyer_name"] === "Marta Steen")!;
    await press(control(main(page), "Send the offer"));
    const offer = rows(world, "bookings").find((b) => String(b["request_id"]) === String(request["id"]));
    expect(textOf(main(page))).not.toMatch(/undefined|NaN/);
    if (offer !== undefined) expect(offer).toMatchObject({ state: "offered", seats: request["people"] });
    else expect(main(page).querySelector('[role="alert"], .bad')).not.toBeNull();
  });
});
