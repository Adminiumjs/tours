/** A guest's way over the port alone: what is free, what it costs, places held, another day, a cancel; and what a frame may show. */
import { describe, expect, it, vi } from "vitest";

import type { FrameLink } from "@adminiumjs/public-client/frame";

import { customer } from "../../state/customer.ts";
import { num, type Row } from "../rows.ts";
import { sampleWorld } from "../sample/index.ts";
import { ADMINIUM, type World } from "../world.ts";
import { BY_LINK, cancel, cutsIn, cutsOf, faultOf, faultsOf, finishMove, hold, moveTo, moveUntil, payFor, placesOf, priceOf, readBooking, standingOf, startMove, stateOf, stepNow, stepsOf, type Order } from "./booking.ts";
import { keepTo } from "./frame.ts";
import { lookOf, type PublicPort } from "./port.ts";
import { SAMPLE_VOUCHER, samplePublic } from "./sample.ts";
import { byDay, labelIn, mapOf, readDeparture, readDepartures, readNext, readShelf, wordOf, type Departure, type Price } from "./tours.ts";

const WHO = { name: "Lena Krause", email: "lena@example.com", phone: "", acknowledged: true, news: false };
const open = async (world = sampleWorld()) => {
  const port = samplePublic(world);
  const { tours } = await readShelf(port, "en-US");
  return { world, port, tour: tours.find((x) => x.slug === "fjord-trip")!, tours };
};
const orderOf = (d: Departure, prices: readonly Price[], more: Partial<Order> = {}): Order => ({ departure: d, prices, party: { [prices[0]!.id]: 2, [prices[1]!.id]: 1 }, codes: [], language: "en-US", ...more });
const free = async (port: PublicPort, tour: string) => (await readNext(port, tour)).filter((d) => d.state === "free" && d.left === null);
/** A booking of three, paid. */
async function booked(world: World, port: PublicPort) {
  const { tours } = await readShelf(port, "en-US");
  const tour = tours.find((x) => x.slug === "fjord-trip")!;
  const days = await free(port, tour.id);
  await hold(port, orderOf(days.at(-1)!, tour.prices), WHO, { expect: "127.00", key: "one", terms: null });
  const held = (await readBooking(port, null))!;
  expect(await payFor(port, held, num(held.row["due"])!)).toBe("");
  return { b: (await readBooking(port, null))!, days, tour, world };
}

describe("the shelf", () => {
  it("reads a tour in the reader's language, with the lowest price somebody can book at alone", async () => {
    const { port, tour, tours } = await open();
    expect(tours.map((x) => [x.slug, x.from])).toEqual([["harbour-walk", 19], ["fjord-trip", 49], ["cheese-and-juice", 39]]);
    expect([tour.included.length, tour.notIncluded, tour.ageFrom]).toEqual([3, ["drinks", "the way to the pier"], 6]);
    const german = await readShelf(port, "de-AT");
    expect(german.tours[1]!.name).toBe("Fördefahrt mit Fischbrötchen");
    expect(german.tours[1]!.prices.map((p) => p.label)).toEqual(["Erwachsene", "Kind 6 bis 14"]);
    expect((await readShelf(port, "ja-JP")).tours[1]!.prices[0]!.label).toBe("Adult");
  });
  it("says of a day what is free on it, and how many only when few are left", async () => {
    const { port, tour } = await open();
    const days = byDay(await readDepartures(port, [tour.id], { from: "2027-06-11", days: 14 }), port.zone());
    const said = (day: string, more = {}) => wordOf(days.get(day) ?? [], more);
    expect([said("2027-06-11"), said("2027-06-12"), said("2027-06-19"), said("2027-06-20")]).toEqual([{ is: "none" }, { is: "free" }, { is: "left", n: 5 }, { is: "full" }]);
    // For a party of six, five places are none; the day they have is theirs.
    expect(said("2027-06-19", { party: 6 })).toEqual({ is: "small", n: 5 });
    expect(said("2027-06-19", { own: days.get("2027-06-19")![0]!.id })).toEqual({ is: "own" });
  });
  it("closes a departure at its hour, also on a page that stood open", async () => {
    const { world, port, tours } = await open();
    const walk = tours[0]!;
    const next = (await readNext(port, walk.id)).find((d) => d.state === "free")!;
    world.setNow(Date.parse(next.closesAt!) + 1_000);
    expect((await readDeparture(port, next.id, [walk.id]))!.state).toBe("closed");
    world.setNow(Date.parse(next.starts) + 1_000);
    expect(await readDeparture(port, next.id, [walk.id])).toBeNull();
  });
  it("opens a map at the exact point where there is one, and at the street where only the town is known", () => {
    const street = { street: "Seegartenweg 4", postcode: "24103", town: "Kiel" };
    expect(mapOf({ ...street, place: { lat: 54.3, lng: 10.1, by: "exact" } })).toContain("mlat=54.3&mlon=10.1");
    expect(mapOf({ ...street, place: { lat: 54.3, lng: 10.1, by: "town" } })).toContain(encodeURIComponent("Seegartenweg 4, 24103 Kiel"));
    expect(mapOf({})).toBeNull();
  });
  it("reads a label's texts as an object and as text, and never one in a language nobody asked for", () => {
    for (const label_texts of [{ "de-DE": "Kind" }, '{"de-DE":"Kind"}']) expect([labelIn({ label: "Child", label_texts }, "de-DE"), labelIn({ label: "Child", label_texts }, "fr-FR")]).toEqual(["Kind", "Child"]);
  });
  it("wears Line for a look it does not know", () => expect([lookOf("soft"), lookOf("glitter"), lookOf(null)]).toEqual(["soft", "line", "line"]));
});

describe("a party", () => {
  const prices: Price[] = [{ id: "a", label: "Adult", price: 49, seats: 1, adults: 1, ageTo: null }, { id: "c", label: "Child", price: 29, seats: 1, adults: 0, ageTo: 14 }, { id: "f", label: "Family", price: 129, seats: 4, adults: 2, ageTo: null }, { id: "b", label: "Baby", price: 0, seats: 0, adults: 0, ageTo: 2 }];
  it("counts places, not heads, and says what is wrong before Adminium has to", () => {
    expect(placesOf(prices, { a: 1, f: 1, b: 2 })).toBe(5);
    const say = (party: Record<string, number>, left: number | null = null) => faultOf(prices, party, { max: 12, left });
    expect([say({}), say({ b: 1 }), say({ c: 2 }), say({ f: 1 }), say({ a: 3 }, 2), say({ a: 13 })]).toEqual(["empty", "alone", "alone", null, "left", "large"]);
  });
  it("wants a name without figures, a mail, and the tick only where there is something to read", () => {
    expect(faultsOf({ ...WHO, name: "", email: "lena@", acknowledged: false }, { acknowledged: true })).toEqual(["name", "email", "acknowledged"]);
    expect(faultsOf({ ...WHO, name: "Win 500", acknowledged: false }, { acknowledged: false })).toEqual(["digits"]);
  });
  it("asks its price, takes a voucher off it, and refuses a code that is none", async () => {
    const { port, tour } = await open();
    const [d] = await free(port, tour.id);
    expect(num((await priceOf(port, orderOf(d!, tour.prices))).row["total"])).toBe(127);
    expect(num((await priceOf(port, orderOf(d!, tour.prices, { codes: [SAMPLE_VOUCHER.code.toLowerCase()] }))).row["total"])).toBe(0);
    await expect(priceOf(port, orderOf(d!, tour.prices, { codes: ["NOPE"] }))).rejects.toMatchObject({ status: 400 });
  });
  it("is held once, however often a press is sent again after a line that broke", async () => {
    const { world, port, tour } = await open();
    const [d] = await free(port, tour.id);
    const before = world.rows.get("bookings")!.length;
    const one = await hold(port, orderOf(d!, tour.prices), WHO, { expect: "127.00", key: "press", terms: "3" });
    const two = await hold(port, orderOf(d!, tour.prices), WHO, { expect: "127.00", key: "press", terms: "3" });
    expect([one["id"] === two["id"], world.rows.get("bookings")!.length - before]).toEqual([true, 1]);
  });
  it("holds nobody at another price than the one on the button, and nobody too many", async () => {
    const { port, tour } = await open();
    const all = await readNext(port, tour.id);
    const [few] = all.filter((d) => d.left === 5);
    await expect(hold(port, orderOf(few!, tour.prices), WHO, { expect: "126.00", key: "k", terms: null })).rejects.toMatchObject({ code: "PUBLIC_PRICE_CHANGED" });
    await expect(hold(port, orderOf(few!, tour.prices, { party: { [tour.prices[0]!.id]: 6 } }), WHO, { expect: "294.00", key: "k", terms: null })).rejects.toMatchObject({ code: "PUBLIC_SOLD_OUT" });
  });
  it("is waited for when the fifteen minutes are over and its payment is on the way, and let go when none is", async () => {
    const row = { state: "held", held_until: "2027-06-11T08:00:00Z" };
    const standing = (said: string, now: string) => standingOf({ now: () => Date.parse(now), payment: async () => said } as unknown as PublicPort, { id: "1", doors: BY_LINK, row });
    expect(await standing("confirming", "2027-06-11T08:20:00Z")).toBe("confirming");
    expect(await standing("none", "2027-06-11T08:20:00Z")).toBe("over");
    expect(await standing("none", "2027-06-11T07:50:00Z")).toBe("unpaid");
    expect(await standing("open", "2027-06-11T08:20:00Z")).toBe("checking");
  });
});

describe("a booking that stands", () => {
  it("moves to another day in one go, and keeps its old one when the new one has just filled up", async () => {
    const world = sampleWorld();
    const port = samplePublic(world);
    const { b, days, tour } = await booked(world, port);
    const full = (await readNext(port, tour.id)).find((d) => d.state === "full")!;
    expect(await moveTo(port, b, full.id)).toBe("full");
    const still = (await readBooking(port, null))!;
    expect([stateOf(still), still.row["departure_id"]]).toEqual(["booked", b.row["departure_id"]]);
    expect(await moveTo(port, still, days[0]!.id)).toBe("taken");
    const there = (await readBooking(port, null))!;
    expect([stateOf(there), String(there.row["departure_id"]), num(there.row["due"])]).toEqual(["booked", days[0]!.id, 0]);
  });
  it("is finished from where a move stopped, and by itself when nobody comes back", async () => {
    const world = sampleWorld();
    const port = samplePublic(world);
    const { b, days } = await booked(world, port);
    await startMove(port, b);
    const half = (await readBooking(port, null))!;
    expect(stateOf(half)).toBe("moving");
    // Pressed once more, the first step is not taken twice.
    expect(await startMove(port, half)).toBeNull();
    await port.change("own_booking", b.id, { departure_id: days[0]!.id });
    await finishMove(port, half);
    expect(stateOf((await readBooking(port, null))!)).toBe("booked");
    await startMove(port, (await readBooking(port, null))!);
    world.setNow(world.now() + 20 * 60_000);
    expect(stateOf((await readBooking(port, null))!)).toBe("booked");
  });
  it("costs nothing to cancel, then its share to the cent, then all of it, and nothing once it has begun", async () => {
    const row: Row = { state: "booked", paid: "127.01", refunded: "0", free_until: "2027-06-18T09:00:00Z", part_until: "2027-06-19T03:00:00Z", part_keep: "50", late_keep: "100", starts_at: "2027-06-19T09:00:00Z" };
    const at = (t: string) => stepNow({ row }, Date.parse(t), 2);
    expect(at("2027-06-18T08:59:59Z")).toMatchObject({ move: "cancelled", back: 127.01, kept: 0 });
    expect(at("2027-06-18T09:00:00Z")).toMatchObject({ move: "cancelled_part", back: 63.51, kept: 63.5 });
    expect(at("2027-06-19T03:00:00Z")).toMatchObject({ move: "cancelled_late", back: 0, kept: 127.01 });
    expect(at("2027-06-19T09:00:00Z")).toBeNull();
    // Moved by the office in a way that counts: free again until it starts, and there is no step in between.
    const again = { row: { ...row, free_again_until: "2027-06-19T09:00:00Z" } };
    expect([stepNow(again, Date.parse("2027-06-19T08:00:00Z"), 2)!.move, stepsOf(again, 2).length, cutsIn(again).part]).toEqual(["cancelled", 2, null]);
    // The office may let somebody move for longer than the free time.
    expect(moveUntil({ row: { ...row, move_until: "2027-06-19T07:00:00Z" } })).toBe(Date.parse("2027-06-19T07:00:00Z"));
  });
  it("says before it is booked what the booking says after", async () => {
    const world = sampleWorld();
    const port = samplePublic(world);
    const { b, days, tour } = await booked(world, port);
    expect(cutsOf(days.at(-1)!, tour)).toEqual(cutsIn(b));
  });
  it("is cancelled by its guest, once", async () => {
    const world = sampleWorld();
    const port = samplePublic(world);
    const { b } = await booked(world, port);
    expect(await cancel(port, b, stepNow(b, world.now(), 2)!.move)).toMatchObject({ state: "cancelled" });
    expect(world.read(ADMINIUM, "bookings").find((r) => String(r["id"]) === b.id)).toMatchObject({ cancelled_by: "guest" });
    await expect(cancel(port, b, "cancelled")).rejects.toMatchObject({ code: "PUBLIC_WRITE_REFUSED" });
  });
  it("is shown to nobody else: signed in, only one's own; with no link, none", async () => {
    const world = sampleWorld();
    const all = world.read(ADMINIUM, "bookings");
    const mine = all[0];
    const other = all.find((r) => String(r["customer_id"]) !== String(mine!["customer_id"]));
    const port = samplePublic(world, { signedIn: String(mine!["customer_id"]) });
    expect((await readBooking(port, String(mine!["id"])))?.id).toBe(String(mine!["id"]));
    expect(await readBooking(port, String(other!["id"]))).toBeNull();
    expect(await readBooking(samplePublic(world), null)).toBeNull();
  });
});

describe("a frame on the company's website", () => {
  it("shows the tours and a booking being made, and sends everything of one's own to a tab of its own", () => {
    customer.set({ view: "tours", rest: null });
    const opened: [string, string][] = [];
    const link = { allows: (s: string) => ["tours", "tour", "book", "request"].includes(s), go: (s: string, path: string) => (opened.push([s, path]), false), scrollIntoView: vi.fn() } as unknown as FrameLink;
    const stop = keepTo(link);
    customer.set({ view: "tour", rest: "fjord-trip" });
    expect([customer.get().view, opened]).toEqual(["tour", []]);
    for (const view of ["booking", "cancel", "move"] as const) customer.set({ view, rest: null });
    customer.set({ view: "legal", rest: "privacy" });
    expect([customer.get().view, customer.get().rest]).toEqual(["tour", "fjord-trip"]);
    // A frame's link opens nothing outside it: one's own page is found by mail there.
    expect(opened).toEqual([["booking", "/mine"], ["cancel", "/mine"], ["move", "/mine"], ["legal", "/legal/privacy"]]);
    stop();
  });
});
