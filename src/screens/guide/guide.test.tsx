// @vitest-environment happy-dom
/** The guide's phone on the made-up company: the list and its count, codes of every kind, and what happens without a signal. */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { World } from "../../data/world.ts";
import { problemOf } from "../../lib/camera.ts";
import { lettersOf, oursByLook } from "../../staff/ports/guide.ts";
import { staff } from "../../staff/state.ts";
import { clean, control, dialog, field, has, openStaff, press, settle, textOf, type } from "../../testing/render.tsx";
import { answerTo } from "./answer.ts";
import { keysOf } from "./GuestList.tsx";
import { madeOf } from "./MyPay.tsx";
import { changesSince } from "./MyTours.tsx";
import { listFrom, phone } from "./phone.ts";
import { lastOf } from "./Shell.tsx";

const WALK = "28";
const row = (world: World, table: string, fits: (r: Record<string, unknown>) => boolean) => world.rows.get(table)!.find(fits)!;
const booking = (world: World, name: string) => row(world, "bookings", (b) => b["buyer_name"] === name);
const signal = async (on: boolean) => {
  Object.defineProperty(navigator, "onLine", { configurable: true, get: () => on });
  await act(async () => void window.dispatchEvent(new Event(on ? "online" : "offline")));
  await settle();
};
const again = async () => {
  await act(async () => void document.dispatchEvent(new Event("visibilitychange")));
  await settle();
};
const counted = (page: Element) => textOf(page.querySelector(".g-count"));
const list = (page: Element) => [...page.querySelectorAll(".guest")].map((li) => textOf(li.querySelector("b")));
afterEach(async () => {
  await clean();
  await signal(true);
  localStorage.clear();
});

describe("the guest list", () => {
  it("counts from the first look, the open ones first, and says what a guide has to know of a party", async () => {
    const { page } = await openStaff("guestlist", { as: "tarek", rest: WALK });
    expect(counted(page)).toBe("6 of 10");
    expect(list(page)).toEqual(["Dora Lindqvist · 2", "Jan Petersen · 1", "Luca Marino · 4", "Rima Khatib · 3"]);
    expect(textOf(page)).toContain("One of us walks with a stick.");
    expect(textOf(page)).not.toMatch(/@|€/);
  });
  it("ticks a whole party with one press, takes it back with the next, and asks how many of a large one", async () => {
    const { page, world } = await openStaff("guestlist", { as: "tarek", rest: WALK });
    await press(control(page, "Dora Lindqvist: all here"));
    expect(counted(page)).toBe("8 of 10");
    await press(control(page, "Dora Lindqvist is here. Take the tick back"));
    expect(counted(page)).toBe("6 of 10");
    await press(control(page, /^Luca Marino · 4/));
    await press(control(dialog(), "4"));
    expect(counted(page)).toBe("7 of 10");
    expect(booking(world, "Luca Marino")["came"]).toBe(4);
    await press(control(page, /^Luca Marino · 4/));
    await press(control(dialog(), "2"));
    expect(booking(world, "Luca Marino")["came"]).toBe(2);
  });
  it("goes on without a signal, and sends the last number of each party when it is back", async () => {
    const { page, world } = await openStaff("guestlist", { as: "tarek", rest: WALK });
    await signal(false);
    expect(textOf(page)).toContain("No signal. List from 09:40.");
    await press(control(page, "Dora Lindqvist: all here"));
    await press(control(page, "Jan Petersen: all here"));
    await press(control(page, "Jan Petersen is here. Take the tick back"));
    await press(control(page, "Write a note"));
    await type(dialog().querySelector("textarea"), "Two left early.");
    await press(control(dialog(), "Save"));
    expect(counted(page)).toBe("8 of 10");
    expect(textOf(page)).toMatch(/1 tick waits? on this phone/);
    expect(textOf(page)).toContain("Two left early.waits on this phone");
    expect(booking(world, "Dora Lindqvist")["came"]).toBe(0);
    await signal(true);
    expect(textOf(page)).toContain("The signal is back. 1 tick and your note sent, 09:40.");
    expect([booking(world, "Dora Lindqvist")["came"], booking(world, "Jan Petersen")["came"]]).toEqual([2, 0]);
    expect(world.rows.get("departure_notes")!.filter((n) => n["text"] === "Two left early.")).toHaveLength(1);
  });
  it("says which tick could not be saved, by name", async () => {
    const { page, world } = await openStaff("guestlist", { as: "tarek", rest: WALK });
    await signal(false);
    await press(control(page, "Dora Lindqvist: all here"));
    const gone = booking(world, "Dora Lindqvist");
    vi.spyOn(world, "save").mockImplementation(() => {
      throw Object.assign(new Error("no"), { status: 403, code: "FORBIDDEN" });
    });
    gone["guide_sees"] = 0;
    await signal(true);
    expect(textOf(page)).toContain("The tick for Dora Lindqvist could not be saved.");
    expect(counted(page)).toBe("6 of 8");
    await press(control(page, "Close"));
    expect(textOf(page)).not.toContain("could not be saved");
  });
  it("keeps the names of a tour called off, with nothing left to tick", async () => {
    const { page, world } = await openStaff("guestlist", { as: "tarek", rest: WALK });
    Object.assign(row(world, "departures", (d) => d["id"] === WALK), { state: "called_off", called_off_at: "2027-06-11T07:54:00.000Z" });
    for (const b of world.rows.get("bookings")!) if (b["departure_id"] === WALK) b["guide_sees"] = 0;
    await again();
    expect(textOf(page)).toContain("Called off at 09:54.");
    expect(list(page)).toHaveLength(4);
    expect([...page.querySelectorAll<HTMLButtonElement>(".guest .here")].every((b) => b.disabled)).toBe(true);
    expect(has(page, "Scan")).toBe(false);
  });
  it("lets go of a tour that is somebody else's now", async () => {
    const { page, world } = await openStaff("guestlist", { as: "tarek", rest: WALK });
    Object.assign(row(world, "departures", (d) => d["id"] === WALK), { guide_id: "1", user_id: "jule" });
    await again();
    expect(textOf(page.querySelector("h1"))).toBe("This tour is no longer yours.");
    expect(textOf(page)).not.toContain("Marino");
  });
  it("says what to do when it was never opened", async () => {
    Object.defineProperty(navigator, "onLine", { configurable: true, get: () => false });
    const { page } = await openStaff("guestlist", { as: "tarek", rest: WALK });
    expect(textOf(page.querySelector("h1"))).toBe("The list is not on this phone.");
    expect(page.querySelector<HTMLAnchorElement>('a[href^="tel:"]')?.href).toBe("tel:04310000140");
  });
});

describe("my tours", () => {
  it("have the next one on top with the way to its list, and only their own", async () => {
    const { page } = await openStaff("mytours", { as: "jule" });
    expect(textOf(page.querySelector(".g-next"))).toContain("10 people, 4 parties, German");
    expect(textOf(page)).toContain("Ready without a signal, 09:40.");
    await press(control(page, "Guest list"));
    expect(staff.get()).toMatchObject({ view: "guestlist", rest: "29" });
  });
  it("ask first where the office does, and a no takes the tour away without a word of the office", async () => {
    const { page, world } = await openStaff("mytours", { as: "tarek", prepare: (w) => void (row(w, "departures", (d) => d["id"] === "35")["lead_state"] = "asked") });
    expect(textOf(page.querySelector(".g-ask"))).toContain("Sun 13 Jun, 14:00–16:00");
    await press(control(page, "No"));
    expect(row(world, "departures", (d) => d["id"] === "35")["lead_state"]).toBe("declined");
    expect(textOf(page)).not.toMatch(/Can you do this one|no longer yours/);
  });
  it("know what moved, what begins elsewhere and what went since they were looked at", () => {
    const seen = { a: { at: "2027-06-12T08:00:00.000Z", point: "1" }, b: { at: "2027-06-12T12:00:00.000Z", point: "1" }, c: { at: "2027-06-13T08:00:00.000Z", point: "1" }, d: { at: "2027-06-01T08:00:00.000Z", point: "1" } };
    const now = Date.parse("2027-06-11T08:00:00.000Z");
    const change = changesSince(seen, [{ id: "a", starts_at: "2027-06-12T08:30:00Z", meeting_point_id: "1" }, { id: "b", starts_at: "2027-06-12T12:00:00Z", meeting_point_id: "2" }, { id: "new", starts_at: "2027-06-14T08:00:00Z" }], now);
    expect([[...change.moved], [...change.place], change.away]).toEqual([[["a", seen.a.at]], ["b"], [seen.c.at]]);
  });
});

describe("a code", () => {
  const ask = async (as: string, id: string, code: (w: World) => string, typed = false) => {
    const { world } = await openStaff("guestlist", { as, rest: id });
    return answerTo(staff.get().port!, id, code(world), typed);
  };
  const codeOf = (name: string, tour: string) => (w: World) => String(row(w, "bookings", (b) => b["buyer_name"] === name && b["departure_id"] === tour)["code"]);
  it("opens its party, and says when everybody of it was counted", async () => {
    expect(await ask("tarek", WALK, (w) => codeOf("Luca Marino", WALK)(w).toLowerCase())).toMatchObject({ is: "party", party: { here: 3 } });
    expect((await ask("tarek", WALK, codeOf("Rima Khatib", WALK))).is).toBe("twice");
  });
  it("is told apart when it is for another day or tour of theirs, for somebody else's, or not ours at all", async () => {
    expect(await ask("tarek", WALK, codeOf("Jonna Dietz", "32"))).toMatchObject({ is: "elsewhere", tour: { id: "32" } });
    expect((await ask("tarek", WALK, codeOf("Pia Dietz", "29"))).is).toBe("unknown");
    expect((await ask("tarek", WALK, () => "https://example.com/menu")).is).toBe("foreign");
    expect((await ask("tarek", WALK, () => "")).is).toBe("foreign");
  });
  it("is known without a signal where the phone holds the list, and nothing is claimed of the others", async () => {
    const { world } = await openStaff("guestlist", { as: "tarek", rest: WALK });
    await signal(false);
    const port = staff.get().port!;
    expect((await answerTo(port, WALK, codeOf("Dora Lindqvist", WALK)(world))).is).toBe("party");
    expect((await answerTo(port, WALK, codeOf("Jonna Dietz", "32")(world))).is).toBe("unsure");
    expect((await answerTo(port, WALK, "HELLO")).is).toBe("foreign");
  });
  it("whose booking left the list is told by its name", async () => {
    const { world } = await openStaff("guestlist", { as: "tarek", rest: WALK });
    booking(world, "Jan Petersen")["guide_sees"] = 0;
    await again();
    expect(await answerTo(staff.get().port!, WALK, codeOf("Jan Petersen", WALK)(world))).toMatchObject({ is: "dropped" });
  });
  it("can be typed: four letters of the number, as somebody types them", async () => {
    const { page, world } = await openStaff("scan", { as: "tarek", rest: WALK });
    const letters = String(booking(world, "Luca Marino")["ref"]).slice(3, 7).toLowerCase();
    expect(textOf(page)).toContain("No camera was found.");
    await press(control(page, "Type it"));
    await type(page.querySelector("input"), `to-${letters}`);
    expect(textOf(page)).toContain("It can only be");
    await press(control(page, /Luca Marino/));
    await press(control(page, "4"));
    expect(counted(page)).toBe("7 of 10");
    // No camera works here: the next one is typed at once, in empty boxes, and who was counted is said.
    expect(textOf(page)).toContain("Luca Marino, 4 of 4 are here. Next one.");
    expect((page.querySelector("input") as HTMLInputElement).value).toBe("");
    await type(page.querySelector("input"), letters);
    await press(control(page, /Luca Marino/));
    expect(textOf(page)).toContain("All 4 are here already. This adds nobody.");
    expect(() => field(page, "nothing")).toThrow();
  });
  it("looks like ours or does not", () => {
    expect(["AAAA2222BBBB3333", " aaaa2222bbbb3333 ", "0AZ1TX0000000001"].map(oursByLook)).toEqual([true, true, true]);
    expect(["AAAA2222BBBB333", "AAAA2222BBBB333O", ""].map(oursByLook)).toEqual([false, false, false]);
    expect(["to-7kq2", "TO 7KQ2", " to - 7kq2", "7kq2", "to-o1li"].map(lettersOf)).toEqual(["7KQ2", "7KQ2", "7KQ2", "7KQ2", "0111"]);
  });
});

describe("the small sums", () => {
  it("part a long list in five keys by the last name", () => {
    expect(lastOf("Maria de la Vega ")).toBe("Vega");
    expect(keysOf(["Kim Ahlers", "Jo Brandt", "Al Conrad", "Di Dubois", "Lu Falk", "Mo Hansen", "Pi Weber"]).map((k) => k.label)).toEqual(["A–B", "C–D", "F–H", "W"]);
    expect(keysOf([])).toEqual([]);
  });
  it("say how a pay is made only where it comes to the sum that was counted", () => {
    const tour = { starts_at: "2027-06-04T17:00:00Z", ends_at: "2027-06-04T19:30:00Z", came: 14 };
    const line = { id: "1", on: "2027-06-04", label: "", kind: "share", why: null, tour };
    const self = { pay_tour: "40.00", pay_hour: null, pay_guest: "2.00" };
    expect(madeOf({ ...line, amount: 68 }, self, 2)).toMatchObject({ tour: 40, perGuests: 28, guests: 14 });
    expect(madeOf({ ...line, amount: 66 }, self, 2)).toBeNull();
  });
  it("keep the names of who left the list, once", () => {
    const party = (id: string) => ({ booking: { id }, lines: [], people: [], here: 0, ticks: [] });
    const now = { tour: { state: "going" }, point: null, notes: [], at: 1 };
    const first = listFrom(null, { ...now, parties: [party("1"), party("2")] });
    const next = listFrom(first, { ...now, parties: [party("2"), party("3")] });
    expect([next.fresh, next.gone.map((p) => p.booking["id"])]).toEqual([["3"], ["1"]]);
    expect(listFrom(next, { ...now, parties: [party("1"), party("2")] }).gone.map((p) => p.booking["id"])).toEqual(["3"]);
  });
  it("tell a camera that is not allowed from one that is not there", () => {
    expect([problemOf({ name: "NotAllowedError" }), problemOf({ name: "NotReadableError" })]).toEqual(["blocked", "none"]);
  });
});
it("holds nothing of one guide when another signs in", async () => {
  await openStaff("guestlist", { as: "tarek", rest: WALK });
  expect(phone.get().lists[WALK]).toBeTruthy();
  const { page } = await openStaff("guestlist", { as: "jule", rest: WALK });
  expect(textOf(page)).not.toContain("Marino");
});
it("asks before a sign-out that would lose a tick, and keeps nothing of it on the phone afterwards", async () => {
  const { page, world } = await openStaff("guestlist", { as: "tarek", rest: WALK });
  const leave = vi.spyOn(staff.get().port!, "signOut");
  await signal(false);
  await press(control(page, "Dora Lindqvist: all here"));
  await press(control(page, /^Menu: /));
  await press(control(dialog(), "Sign out"));
  expect(textOf(dialog())).toContain("not sent");
  expect(leave).not.toHaveBeenCalled();
  await press(control(dialog(), "Stay signed in"));
  await press(control(dialog(), "Sign out"));
  await press(control(dialog(), "Sign out and lose it"));
  expect(leave).toHaveBeenCalledOnce();
  await signal(true);
  expect(booking(world, "Dora Lindqvist")["came"]).toBe(0);
});
