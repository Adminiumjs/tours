// @vitest-environment happy-dom
/** A call-off, a decision, a change, the waiting list and the messages, pressed and typed into on the made-up company. */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { CustomerApp } from "../../app/CustomerApp.tsx";
import { num, type Row } from "../../data/rows.ts";
import { Refused } from "../../data/public/port.ts";
import { samplePublic } from "../../data/public/sample.ts";
import { sampleWorld } from "../../data/sample/index.ts";
import { ADMINIUM, type World } from "../../data/world.ts";
import type { StaffPort } from "../../staff/port.ts";
import { owedOf, sentBack } from "../../staff/ports/calloff.ts";
import { staff } from "../../staff/state.ts";
import { customer } from "../../state/customer.ts";
import { clean, control, dialog, draw, field, has, openStaff, press, settle, textOf, type } from "../../testing/render.tsx";
import { forget, made, pick } from "../guest/trip.ts";

beforeEach(() => sessionStorage.clear());
afterEach(clean);
const rows = (world: World, table: string): Row[] => world.read(ADMINIUM, table);
const the = (world: World, table: string, fits: (r: Row) => boolean): Row => {
  const found = rows(world, table).find(fits);
  if (found === undefined) throw new Error(`no such row in ${table}`);
  return found;
};
const on = (world: World, title: RegExp, day: string): Row => the(world, "departures", (d) => title.test(String(d["title"])) && String(d["starts_at"]).startsWith(day));
const id = (r: Row): string => String(r["id"]);
const said = () => textOf(document.querySelector("main"));
const pressed = (name: string | RegExp, within: ParentNode = document) => press(control(within, name));
/** The first tours of the made-up company, by their ids: they do not change with the hour. */
const first = sampleWorld();
const CHEESE = id(on(first, /Cheese/, "2027-06-11"));
const SHORT = id(on(first, /Fjord/, "2027-06-13"));
const OFF = id(on(first, /Fjord/, "2027-06-10"));
/** The line breaks at the nth save, and holds again after it. */
const breaks = async (nth: number): Promise<void> => {
  const { port } = staff.get();
  let n = 0;
  staff.set({ port: { ...port!, update: (...all: Parameters<StaffPort["update"]>) => { n += 1; return n === nth ? Promise.reject(new TypeError("Failed to fetch")) : port!.update(...all); } } });
  await settle();
};

describe("calling off", () => {
  it("says who is told and what could go back before the press, and takes no press without a reason", async () => {
    const { world } = await openStaff("calloff", { as: "ole", rest: CHEESE });
    expect(said()).toContain("6 parties choose: another day, a voucher or their money, by Mon 14 Jun, 09:40.");
    const paid = rows(world, "bookings").filter((b) => String(b["departure_id"]) === CHEESE && b["state"] === "booked").reduce((n, b) => n + num(b["paid"])! - (num(b["refunded"]) ?? 0), 0);
    expect(said()).toContain(`€${paid.toFixed(2)} could go back.`);
    await pressed(/^Call off this tour$/);
    expect(the(world, "departures", (d) => id(d) === CHEESE)["state"]).not.toBe("called_off");
    expect((control(document, "Too few") as HTMLButtonElement).disabled || control(document, "Too few").getAttribute("aria-disabled") === "true").toBe(true);
  });
  it("calls several off with one sentence, and a line that breaks half way goes on where it stopped", async () => {
    const { world } = await openStaff("calloff", { as: "ole", rest: "day-2027-06-12" });
    const ticks = () => [...document.querySelectorAll<HTMLInputElement>("main input[type=checkbox]")];
    for (const i of [0, 1, 2]) { await act(async () => ticks()[i]!.click()); await settle(); }
    await pressed("Weather");
    await breaks(2);
    await pressed(/^Call off 3 tours/);
    const day = () => rows(world, "departures").filter((d) => String(d["starts_at"]).startsWith("2027-06-12"));
    const off = () => day().filter((d) => d["state"] === "called_off");
    expect(off().length).toBeLessThan(3);
    expect(said()).toContain("What is done stays done.");
    await pressed("Go on with the other 2");
    expect(off()).toHaveLength(3);
    expect(new Set(off().map((d) => d["off_text"])).size).toBe(1);
  });
  it("stands while the tour is not read again yet: the page knows what was pressed", async () => {
    await openStaff("calloff", { as: "ole", rest: CHEESE });
    const { port } = staff.get();
    let done = false;
    staff.set({ port: { ...port!, rows: (...all: Parameters<StaffPort["rows"]>) => (done ? new Promise<Row[]>(() => undefined) : port!.rows(...all)), update: async (...all: Parameters<StaffPort["update"]>) => { const row = await port!.update(...all); done = true; return row; } } });
    await settle();
    await pressed("Weather");
    await act(async () => { control(document, "Call off this tour").click(); await new Promise((r) => setTimeout(r, 50)); });
    expect(said()).toContain("Called off by you, 09:40.");
  });
  it("put back on, with a line that breaks before the message: the same press writes to everybody, once", async () => {
    const { world } = await openStaff("calloff", {
      as: "ole", rest: CHEESE,
      prepare: (w) => {
        const [tour, at] = [w.rows.get("departures")!.find((d) => id(d) === CHEESE)!, "2027-06-11T07:00:00.000Z"];
        Object.assign(tour, { state: "called_off", off_cause: "weather", off_text: "A storm.", called_off_at: at, booked: 0 });
        for (const b of w.rows.get("bookings")!) if (String(b["departure_id"]) === CHEESE && b["state"] === "booked") Object.assign(b, { state: "to_choose", called_off_at: at, choose_until: "2027-06-14T07:00:00.000Z" });
      },
    });
    const { port } = staff.get();
    let broken = true;
    staff.set({ port: { ...port!, save: (...all: Parameters<StaffPort["save"]>) => (all[0] === "broadcasts" && broken ? Promise.reject(new TypeError("Failed to fetch")) : port!.save(...all)) } });
    await settle();
    await pressed("Put it back on");
    await pressed("Put it back on", dialog());
    expect(the(world, "departures", (d) => id(d) === CHEESE)["state"]).toBe("planned");
    expect(rows(world, "broadcasts").filter((b) => String(b["departure_id"]) === CHEESE)).toHaveLength(0);
    // Another read of the page does not take the sheet away.
    await act(async () => { staff.set({ version: staff.get().version + 1 }); });
    await settle();
    broken = false;
    await pressed("Put it back on", dialog());
    expect(rows(world, "broadcasts").filter((b) => String(b["departure_id"]) === CHEESE)).toHaveLength(1);
    expect(rows(world, "bookings").filter((b) => String(b["departure_id"]) === CHEESE && b["state"] === "to_choose")).toHaveLength(0);
    expect(staff.get().view).toBe("departure");
  });
  it("says where a voucher is wanted and nothing makes one", async () => {
    await openStaff("calloff", { as: "ole", rest: CHEESE });
    expect(said()).not.toContain("not offered a voucher");
    const { port } = staff.get();
    staff.set({ port: { ...port!, addOns: () => [] } });
    await settle();
    expect(said()).toContain("not offered a voucher");
    expect(said()).toContain("choose: another day or their money, by");
  });
  it("shows the desk what will happen and gives it nothing to press", async () => {
    await openStaff("calloff", { as: "mats", rest: OFF });
    expect(has(document, /It was a mistake|Money is sent/)).toBe(false);
  });
  it("counts who has not answered, and says what happens to them then", async () => {
    await openStaff("calloff", { as: "ole", rest: OFF });
    expect(said()).toContain("3 parties have not answered. Without an answer by Sun 13 Jun, 07:40 their money goes back.");
    expect(said()).toContain("One party took a voucher");
  });
});

describe("to decide", () => {
  it("shows both ways with their sums, and lets a tour go ahead with one press", async () => {
    const { world } = await openStaff("decide", { as: "ole" });
    expect(said()).toContain("6 of 8");
    expect(said()).toContain("If not: €274.00 may go back");
    expect(said()).toContain("Other days with room for all 3 parties: Sat 12 Jun, Thu 24 Jun, Sat 26 Jun");
    await pressed("It goes ahead");
    expect(the(world, "departures", (d) => id(d) === SHORT)["state"]).toBe("going");
    expect(said()).toContain("Every tour has enough guests.");
  });
  it("says that the hour has passed and nobody decided", async () => {
    await openStaff("decide", { as: "ole", now: Date.parse("2027-06-11T09:20:00Z") });
    expect(said()).toContain("The time to decide passed on Fri 11 Jun, 11:00 and nobody decided. The tour is still on.");
  });
  it("offers another supplier where one said no, or goes without", async () => {
    const { world } = await openStaff("decide", {
      as: "ole",
      prepare: (w) => { const p = w.rows.get("departure_parts")!.find((x) => x["state"] === "asked" && x["supplier_name"] === "Räucherei Holm" && String(x["departure_id"]) === SHORT)!; Object.assign(p, { state: "declined", supplier_note: "Our oven is broken." }); },
    });
    expect(said()).toContain("Räucherei Holm said no");
    expect(said()).toContain("Our oven is broken.");
    await pressed("Do without");
    expect(the(world, "departure_parts", (p) => String(p["departure_id"]) === SHORT && p["supplier_note"] === "Our oven is broken.")["state"]).toBe("not_needed");
  });
  it("says that nothing waits, and when the next decision is", async () => {
    await openStaff("decide", { as: "ole", prepare: (w) => { for (const t of ["departure_parts", "departure_guides"]) w.rows.get(t)!.length = 0; for (const d of w.rows.get("departures")!) if (d["state"] === "to_decide") d["state"] = "going"; } });
    expect(said()).not.toContain("Too few guests");
  });
});

describe("another time or place", () => {
  it("shows the old and the new, the mail in words, and tells every party once", async () => {
    const { world } = await openStaff("change", { as: "ole", rest: `${CHEESE}-2027-06-11T1700` });
    expect(said()).toContain("Your tour starts at another time: 17:00 instead of 18:00.");
    expect(said()).toContain("free of charge until Fri 11 Jun, 17:00.");
    await pressed("Change it and tell 6 parties");
    const tour = the(world, "departures", (d) => id(d) === CHEESE);
    expect([new Date(String(tour["starts_at"])).toISOString(), new Date(String(tour["was_starts_at"])).toISOString()]).toEqual(["2027-06-11T15:00:00.000Z", "2027-06-11T16:00:00.000Z"]);
    expect(rows(world, "broadcasts").filter((b) => b["kind"] === "change" && String(b["departure_id"]) === CHEESE)).toHaveLength(1);
  });
  it("takes a few minutes for a small change, and an hour for a big one, until somebody says otherwise", async () => {
    await openStaff("change", { as: "ole", rest: CHEESE });
    const big = () => [...document.querySelectorAll<HTMLInputElement>("input[type=radio]")].map((x) => x.checked);
    await type(field(document, "Starts at"), "18:15");
    expect(big()).toEqual([true, false]);
    expect(said()).not.toContain("free of charge until");
    await type(field(document, "Starts at"), "19:00");
    expect(big()).toEqual([false, true]);
  });
  it("a change that was saved and told to nobody is found again, and only the mail goes out", async () => {
    const { world } = await openStaff("change", { as: "ole", rest: `${CHEESE}-2027-06-11T1700` });
    const { port } = staff.get();
    let broken = true;
    staff.set({ port: { ...port!, save: (...all: Parameters<StaffPort["save"]>) => (all[0] === "broadcasts" && broken ? Promise.reject(new TypeError("Failed to fetch")) : port!.save(...all)) } });
    await settle();
    await pressed("Change it and tell 6 parties");
    expect(rows(world, "broadcasts").some((b) => b["kind"] === "change")).toBe(false);
    broken = false;
    expect(said()).toContain("The tour is changed, but nobody has been told.");
    await pressed("Tell the 6 parties");
    expect(rows(world, "broadcasts").filter((b) => b["kind"] === "change")).toHaveLength(1);
  });
});

describe("the waiting list", () => {
  const full = (w: World) => w.rows.get("departures")!.find((d) => d["id"] === w.rows.get("waitlist")![0]!["departure_id"])!;
  it("offers a place only to a party that fits, holds it, and keeps the others in their turn", async () => {
    const { world } = await openStaff("waitlist", { as: "ole", prepare: (w) => { full(w)["places"] = num(full(w)["places"])! + 1; } });
    expect(said()).toContain("One place is free.");
    await pressed("Offer them");
    expect(textOf(dialog())).toContain("Offer to Jan Mertens");
    await pressed("Send the offer, €49.00", dialog());
    expect(the(world, "waitlist", (e) => e["name"] === "Jan Mertens")["state"]).toBe("offered");
    expect(the(world, "waitlist", (e) => e["name"] === "Olga Petersen")["state"]).toBe("waiting");
    expect(the(world, "bookings", (b) => b["buyer_name"] === "Jan Mertens")).toMatchObject({ state: "offered", seats: 1 });
  });
  it("puts somebody on it who calls, and asks for a mail address", async () => {
    const { world } = await openStaff("waitlist", { as: "mats", rest: id(the(first, "departures", (d) => d["id"] === rows(first, "waitlist")[0]!["departure_id"])) });
    await pressed("Put somebody on the list");
    await type(field(dialog(), "Name"), "Rosa Lind");
    await pressed("Put on the list", dialog());
    expect(textOf(dialog())).toContain("A mail address, please.");
    await type(field(dialog(), "Mail"), "rosa@example.com");
    await pressed("Put on the list", dialog());
    expect(the(world, "waitlist", (e) => e["name"] === "Rosa Lind")).toMatchObject({ state: "waiting", seats: 2, customer_id: the(world, "customers", (c) => c["email"] === "rosa@example.com")["id"] });
  });
});

describe("messages", () => {
  const post = (w: World, more: Row): void => void w.rows.get("messages")!.push({ id: 9000 + w.rows.get("messages")!.length, created_at: "2027-06-10T05:41:00.000Z", state: "failed", kind: "called_off", ...more });
  const party = (w: World, name: string) => w.rows.get("bookings")!.find((b) => b["buyer_name"] === name)!["id"];
  const prepare = (w: World) => {
    w.rows.set("messages", []);
    post(w, { booking_id: party(w, "Ines Falk"), error: "The address does not exist" });
    // The text failed, and the mail came through.
    post(w, { booking_id: party(w, "Sara Nowak"), kind: "called_off_text" });
    post(w, { booking_id: party(w, "Sara Nowak"), state: "sent" });
  };
  it("names whom nothing has reached, and lets go of them once something did", async () => {
    await openStaff("messages", { as: "ole", prepare });
    expect(said()).toContain("Ines Falk");
    expect(said()).not.toContain("Sara Nowak");
    await pressed("Everything");
    expect(said()).toContain("Sara Nowak");
  });
  it("writes to a whole tour once, though it is pressed again after a broken line", async () => {
    const { world } = await openStaff("messages", { as: "ole" });
    await pressed("Write to a tour");
    await type(dialog().querySelector("select"), CHEESE);
    for (const box of dialog().querySelectorAll("textarea")) await type(box, "The cellar is closed at the front, please ring at the side.");
    const { port } = staff.get();
    let lost = true;
    staff.set({ port: { ...port!, save: async (...all: Parameters<StaffPort["save"]>) => { const row = await port!.save(...all); if (all[0] === "broadcasts" && lost) { lost = false; throw new TypeError("Failed to fetch"); } return row; } } });
    await settle();
    await pressed(/^Send to 6 parties/, dialog());
    await pressed(/^Send to 6 parties/, dialog());
    expect(rows(world, "broadcasts").filter((b) => String(b["departure_id"]) === CHEESE)).toHaveLength(1);
  });
});

describe("the guest's own page after a call-off", () => {
  let world: World;
  const open = async (name: string) => {
    forget(); made(null); pick(null);
    world = sampleWorld();
    const port = samplePublic(world);
    const booking = the(world, "bookings", (b) => b["buyer_name"] === name);
    expect(await port.open("link", String(booking["link_token"]))).toBe(true);
    customer.set({ port, view: "choose", rest: null, theme: "light" });
    await draw(<CustomerApp />);
    return () => the(world, "bookings", (b) => id(b) === id(booking));
  };
  it("three ways of the same size, each with its sum, and what happens without an answer", async () => {
    await open("Tom Becker");
    expect(said()).toContain("Another day");
    expect(said()).toContain("A voucher for €127.00");
    expect(said()).toContain("My money back: €127.00");
    expect(said()).toContain("No answer by Sun 13 Jun, 07:40: your money comes back by itself.");
  });
  it("another day: nothing is taken by looking, and one press moves the booking", async () => {
    const now = await open("Tom Becker");
    await pressed(/^Another day/);
    await pressed(/^Sun 13 Jun/);
    expect(now()["state"]).toBe("to_choose");
    await pressed("Take this day");
    expect([now()["state"], String(now()["departure_id"])]).toEqual(["booked", SHORT]);
    expect(said()).toContain("Moved to Sun 13 Jun");
  });
  it("the money back asks once more, and is chosen once", async () => {
    const now = await open("Ines Falk");
    await pressed(/^My money back/);
    expect(now()["state"]).toBe("to_choose");
    await pressed(/^(Send|Give|Yes).*(back|€98\.00)/);
    expect(now()["state"]).toBe("money_back");
    expect(has(document, /^A voucher/)).toBe(false);
  });
  it("whoever chose already, on another device, is told so and nothing is changed", async () => {
    const now = await open("Ines Falk");
    const { port } = customer.get();
    customer.set({ port: { ...port!, change: () => { world.rows.get("bookings")!.find((b) => b["buyer_name"] === "Ines Falk")!["state"] = "money_back"; return Promise.reject(new Refused(409, "STATE_NOT_ALLOWED", "no")); } } });
    await settle();
    await pressed(/^A voucher/);
    await pressed(/^(Send|Make|Yes|I take).*voucher/i);
    expect(now()["state"]).toBe("money_back");
    expect(said()).toContain("Your money is on its way");
    expect(has(document, /^A voucher/)).toBe(false);
  });
});

describe("money on its way back", () => {
  it("leaves to the office only what came by transfer, and never what goes back by itself", async () => {
    await openStaff("today", { as: "ole" });
    const booking: Row = { id: "b1", departure_id: OFF, state: "money_back", paid: "48.00", give_back: "48.00", buyer_name: "Mo" };
    const kept: Record<string, Row[]> = { bookings: [booking], refunds: [], payments: [{ id: "p1", booking_id: "b1", amount: "38.00", method: "online" }, { id: "p2", booking_id: "b1", amount: "10.00", method: "bank" }] };
    const written: Row[] = [];
    const { port } = staff.get();
    const lone: StaffPort = { ...port!, rows: async (table) => kept[table] ?? [], row: async () => booking, save: async (_table, values) => { written.push(values); return values; } };
    expect((await owedOf(lone, OFF)).map((o) => [o.amount, o.byItself])).toEqual([[10, false], [38, true]]);
    expect(await sentBack(lone, "b1", 48, "Called off")).toBeNull();
    expect(await sentBack(lone, "b1", 10, "Called off")).toBe(10);
    expect(written.map((r) => [r["payment_id"], Number(r["amount"])])).toEqual([["p2", 10]]);
  });
});
