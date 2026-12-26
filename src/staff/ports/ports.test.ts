/** The ports of the staff's screens on the made-up company, each as somebody who works there: the same calls as on a real Adminium, and the same refusals. */
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { num, type Row } from "../../data/rows.ts";
import { SAMPLE_FILE } from "../../data/sample/file.ts";
import { SAMPLE_PEOPLE, sampleWorld } from "../../data/sample/index.ts";
import { emptied } from "../../data/sample/made-up.ts";
import { COUNTED } from "../../manifest/tables/guests.ts";
import { newKey, type StaffPort } from "../port.ts";
import { ADMINIUM } from "../../data/world.ts";
import { sampleStaff } from "../sample.ts";
import { answersOf, callOff, goAhead, toDecide } from "./calloff.ts";
import { leftOver, saveSettings, stepsDone } from "./figures.ts";
import { countIn, guestList, myTours, takeBack } from "./guide.ts";
import { confirm, holdAtDesk, takeAtTill } from "./money.ts";
import { changeWeekly, giveTo, lackingIn, moveBooking, openTo, partsAhead, putOnSale, saveDeparture, saveProgram, supplierAhead, toursBetween } from "./office.ts";
import { handOver, lackingOnPaper, paperReady } from "./paper.ts";

const open = () => {
  const world = sampleWorld();
  const as = (id: string) => sampleStaff(world, SAMPLE_PEOPLE.find((p) => p.id === id)!);
  return { world, as };
};
const why = (work: Promise<unknown>) => work.then(() => "taken", (e: { code?: string }) => e.code ?? String(e));

describe("places kept back", () => {
  it("are there for the desk to sell, never past the last place, and not there for the page", async () => {
    const { world, as } = open();
    const taken = (id: unknown) => world.read(ADMINIUM, "bookings").filter((b) => b["departure_id"] === id && COUNTED.includes(String(b["state"]))).reduce((n, b) => n + Number(b["seats"]), 0);
    const [tour, free] = world.read(ADMINIUM, "departures").filter((d) => d["state"] === "planned" && (d["request_id"] ?? null) === null).map((d) => [d, Number(d["places"]) - taken(d["id"])] as const).at(-1)!;
    const party = (seats: number) => ({ seats, departure_id: tour["id"], program_id: tour["program_id"], way: "desk", buyer_name: "Rosa Lind", language: "en-US", state: "offered" });
    await as("ole").save("bookings", { ...party(free), way: "kept", state: "kept" });
    expect(() => world.save(ADMINIUM, "bookings", { ...party(1), way: "own_page", state: "held" })).toThrow("no more room");
    expect(await why(as("ina").save("bookings", party(free)))).toBe("taken");
    expect(await why(as("ina").save("bookings", party(1)))).toBe("CAPACITY_FULL");
  });
});
describe("the office", () => {
  it("keeps a program off sale until it has a price, a text and a place to meet", async () => {
    const port = open().as("ole");
    const bare = await saveProgram(port, { program: { name: "Lighthouse", slug: "lighthouse", minutes: 90, places: 10 } });
    expect(lackingIn(bare)).toEqual(["price", "text", "meeting-point"]);
    expect(await why(putOnSale(port, String(bare["id"])))).toBe("STATE_MOVE_REFUSED");
    const point = (await port.rows("meeting_points", { limit: 1 }))[0]!;
    const whole = await saveProgram(port, { program: { name: "Old town", slug: "old-town", minutes: 90, places: 10, meeting_point_id: point["id"] }, texts: [{ language: "en-US", title: "Old town" }], prices: [{ label: "Adult", price: "15.00" }] });
    expect(lackingIn((await port.row("programs", String(whole["id"])))!)).toEqual([]);
    expect(await putOnSale(port, String(whole["id"]))).toMatchObject({ state: "on_sale" });
  });
  it("makes a tour with its parts once, and gives no guide two tours at once", async () => {
    const port = open().as("ole");
    const program = (await port.rows("programs", { where: [{ column: "slug", op: "eq", value: "fjord-trip" }] }))[0]!;
    const tour = await saveDeparture(port, { program, day: "2027-06-15", starts: "18:00", language: "en-US" });
    expect((await port.rows("departure_parts", { where: [{ column: "departure_id", op: "eq", value: tour["id"] }], order: "position.asc" })).map((p) => [p["title"], p["state"]])).toEqual([["Boat with skipper", "to_ask"], ["Fish rolls", "to_ask"]]);
    const [morning] = await toursBetween(port, "2027-06-15", "2027-06-15");
    const same = await saveDeparture(port, { program, day: "2027-06-15", starts: "10:30", language: "en-US" });
    expect(await why(giveTo(port, String(same["id"]), String(morning!["guide_id"])))).toBe("BOOKING_TAKEN");
  });
  it("orders from a supplier put in later for the tours that are planned already, and leaves one who was asked alone", async () => {
    const port = open().as("ole");
    const program = (await port.rows("programs", { where: [{ column: "slug", op: "eq", value: "fjord-trip" }] }))[0]!;
    const [part] = await port.rows("program_parts", { where: [{ column: "program_id", op: "eq", value: program["id"] }, { column: "title", op: "eq", value: "Fish rolls" }] });
    const other = await port.save("suppliers", { name: "Rolls & More", kind: "food", email: "rolls@example.com", language: "en-US", payment_days: 14, active: true });
    const now = await port.update("program_parts", String(part!["id"]), { supplier_id: other["id"] });
    const { parts } = await partsAhead(port, String(program["id"]), part!);
    const free = openTo(parts);
    expect(free.length).toBeGreaterThan(0);
    await supplierAhead(port, free, now);
    const after = (await partsAhead(port, String(program["id"]), part!)).parts;
    for (const p of after) expect([p["state"], p["supplier_id"] === other["id"]], String(p["id"])).toEqual(free.some((x) => x["id"] === p["id"]) ? ["to_ask", true] : [p["state"], false]);
  });
  it("makes no paper before it can say who sends it", () => {
    expect(lackingOnPaper({ name: "Kai & Co", city: "Kiel" })).toEqual(["street", "tax_id"]);
    expect(paperReady({ name: "Kai & Co", street: "Quay 1", city: "Kiel", tax_id: "DE 1", paper_as: null })).toBe(false);
  });
  it("hands no made-up company to an add-on, and gives up its account for a real one", async () => {
    const [world, asked] = [sampleWorld(), [] as string[]];
    const row = { ...world.read(ADMINIUM, "settings")[0]! };
    const live = (loaded: boolean | null): StaffPort => ({
      ...sampleStaff(world, SAMPLE_PEOPLE.find((p) => p.id === "ina")!), source: "live", addOns: () => ["invoices", "offers"],
      call: <T,>(method: string, path: string) => (asked.push(`${method} ${path}`), path.endsWith("/sample-data") && loaded === null ? Promise.reject(new Error("403")) : Promise.resolve((path.endsWith("/sample-data") ? { loaded } : {}) as T)),
    });
    expect(await handOver(live(false), row)).toBe(row);
    expect(asked).toEqual([]);
    const own = { name: "Kai & Co", street: "Quay 1", city: "20457 Hamburg", country: "DE", tax_id: "DE 1" };
    // Typed over it while the sample is still there: theirs, without the account that was invented, and handed over later.
    expect(await saveSettings(live(true), own)).toMatchObject({ ...own, transfer_holder: null, transfer_iban: null, transfer_bic: null, phone: null, paper_as: null });
    expect(world.read(ADMINIUM, "settings")[0]).toMatchObject({ ack_text: null, weather_text: null, weeks_ahead: 12, refund_limit: null, review_ask_on: false });
    expect(asked.some((a) => a.startsWith("PUT"))).toBe(false);
    expect(paperReady(await handOver(live(false), world.read(ADMINIUM, "settings")[0]!))).toBe(true);
  });
  it("gives back every setting of the made-up company, and none that somebody changed", () => {
    const made = sampleWorld().read(ADMINIUM, "settings")[0]!;
    const row = (JSON.parse(readFileSync(SAMPLE_FILE, "utf8")) as { tables: { ref: string; rows: Row[] }[] }).tables.find((x) => x.ref === "settings")!.rows[0]!;
    // The country and what follows from it are asked for again; the number of a text only ever goes up.
    const asked = ["@onlyIfEmpty", "country", "no_withdrawal", "currency", "ack_version"];
    expect(Object.keys(emptied(made)).sort()).toEqual(Object.keys(row).filter((c) => !asked.includes(c)).sort());
    const kept = { ack_text: { ...(made["ack_text"] as Row), "en-US": "Mind the step." }, weeks_ahead: 6 };
    expect(Object.keys(emptied({ ...made, ...kept }))).not.toEqual(expect.arrayContaining(["ack_text"]));
    expect(emptied({ ...made, ...kept })).not.toHaveProperty("weeks_ahead");
  });
  it("takes the tours along when a weekly departure changes, and leaves those with guests at their hour", async () => {
    const port = open().as("ole");
    const of = async (slot: unknown) => (await port.rows("departures", { where: [{ column: "slot_id", op: "eq", value: slot }, { column: "state", op: "eq", value: "planned" }], order: "starts_at.asc" })).map((d) => [String(d["starts_at"]).slice(5, 13), num(d["places"])]);
    const harbour = (await port.rows("programs", { where: [{ column: "slug", op: "eq", value: "harbour-walk" }] }))[0]!;
    const empty = await port.save("departure_slots", { program_id: harbour["id"], weekday: "tue", starts: "17:00", minutes: 90, places: 10, language: "de-DE", from_on: "2027-06-11", active: true });
    expect(await of(empty["id"])).toEqual([["06-15T15", 10], ["06-22T15", 10], ["06-29T15", 10]]);
    await changeWeekly(port, empty, "2027-06-11", { starts: "18:00", places: 12 });
    expect(await of(empty["id"])).toEqual([["06-15T16", 12], ["06-22T16", 12], ["06-29T16", 12]]);
    const [booked] = await port.rows("departure_slots", { where: [{ column: "weekday", op: "eq", value: "tue" }, { column: "starts", op: "eq", value: "14:00" }] });
    await changeWeekly(port, booked!, "2027-06-11", { starts: "15:00", places: 12 });
    expect(await of(booked!["id"])).toEqual([["06-15T12", 12], ["06-22T12", 12], ["06-29T12", 12]]);
    for (const slot of [empty, booked!]) await port.update("departure_slots", String(slot["id"]), { active: false });
    expect([(await of(empty["id"])).length, (await of(booked!["id"])).length]).toEqual([0, 3]);
  });
  it("moves a party to another day, and leaves it where it was when that one is full", async () => {
    const { world, as } = open();
    const port = as("ole");
    const booking = world.rows.get("bookings")!.find((b) => b["buyer_name"] === "Uwe Kahl")!;
    const [there] = await toursBetween(port, "2027-06-17", "2027-06-17").then((list) => list.filter((t) => t["title"] === "Fjord trip with fish rolls"));
    expect(await moveBooking(port, String(booking["id"]), String(there!["id"]))).toMatchObject({ state: "booked", departure_id: there!["id"], starts_at: there!["starts_at"] });
    const [full] = await toursBetween(port, "2027-06-19", "2027-06-19").then((list) => list.filter((t) => t["title"] === "Fjord trip with fish rolls"));
    await port.update("departures", String(full!["id"]), { places: num(full!["booked"]) });
    expect(await why(moveBooking(port, String(booking["id"]), String(full!["id"])))).toBe("CAPACITY_FULL");
    expect(await port.row("bookings", String(booking["id"]))).toMatchObject({ state: "booked", departure_id: there!["id"] });
  });
  it("decides the tour with six of eight, either way", async () => {
    const [go, off] = [open().as("ole"), open().as("ole")];
    const [tour] = await toDecide(go);
    expect(await goAhead(go, String(tour!["id"]))).toMatchObject({ state: "going" });
    expect(await callOff(off, String(tour!["id"]), "too_few", null)).toMatchObject({ state: "called_off" });
  });
  it("sees what the guests of a tour called off chose", async () => {
    const port = open().as("ole");
    const [tour] = await port.rows("departures", { where: [{ column: "state", op: "eq", value: "called_off" }] });
    expect(await answersOf(port, String(tour!["id"]))).toMatchObject({ toChoose: 3, voucher: 1 });
  });
});
describe("the desk", () => {
  it("holds a party, takes its money at the till once, and books it", async () => {
    const port = open().as("mats");
    const [tour] = await toursBetween(port, "2027-06-12", "2027-06-12");
    const prices = await port.rows("program_prices", { where: [{ column: "program_id", op: "eq", value: tour!["program_id"] }], order: "position.asc" });
    const held = await holdAtDesk(port, { tour: tour!, name: "Lena Krause", language: "en-US", prices: [{ price: prices[0]!, qty: 2 }, { price: prices[1]!, qty: 1 }] });
    const fresh = (await port.row("bookings", String(held["id"])))!;
    expect(num(fresh["due"])).toBe(47);
    expect(await why(confirm(port, String(held["id"])))).toBe("STATE_MOVE_REFUSED");
    const key = newKey();
    const [once, twice] = [await takeAtTill(port, fresh, "K-1", key), await takeAtTill(port, fresh, "K-1", key)];
    expect(twice["id"]).toBe(once["id"]);
    expect(await confirm(port, String(held["id"]))).toMatchObject({ state: "booked" });
  });
});
describe("a guide", () => {
  it("has the tours of their own, the party of four with three here, and no money", async () => {
    const { world, as } = open();
    const mine = world.rows.get("departures")!.find((t) => t["starts_at"] === "2027-06-11T08:00:00.000Z")!;
    const guide = world.rows.get("guides")!.find((g) => g["id"] === mine["guide_id"])!;
    const port = as(String(guide["user_id"]));
    expect((await myTours(port)).every((t) => t["guide_id"] === guide["id"])).toBe(true);
    const list = await guestList(port, String(mine["id"]));
    expect(list.map((p) => [p.booking["buyer_name"], p.here])).toEqual([["Dora Lindqvist", 0], ["Jan Petersen", 0], ["Luca Marino", 3], ["Rima Khatib", 3]]);
    for (const column of ["email", "total", "paid"]) expect(list[0]!.booking).not.toHaveProperty(column);
    const luca = String(list[2]!.booking["id"]);
    const tick = newKey();
    await countIn(port, luca, 1, tick);
    await countIn(port, luca, 1, tick);
    expect((await guestList(port, String(mine["id"])))[2]!.here).toBe(4);
    await takeBack(port, luca);
    expect((await guestList(port, String(mine["id"])))[2]!.here).toBe(3);
  });
});
describe("the figures", () => {
  it("are the tour's own, and a company that is set up has done every step", async () => {
    const port = open().as("ina");
    expect(new Set(Object.values(await stepsDone(port)))).toEqual(new Set([true]));
    const [past] = await port.rows("departures", { where: [{ column: "state", op: "eq", value: "settled" }], limit: 1 });
    const left = leftOver(past!);
    expect(left.profit).toBeCloseTo(left.sales - left.commissions - left.parts - left.pay, 2);
    expect(left.sales).toBeGreaterThan(0);
  });
});
