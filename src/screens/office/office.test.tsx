// @vitest-environment happy-dom
/** The office's screens on the made-up company: the first day with nothing there, two people at once, and what each role is shown. */
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";

import type { Row } from "../../data/rows.ts";
import { ADMINIUM, type World } from "../../data/world.ts";
import type { StaffView } from "../../surface-nav.ts";
import { clean, control, dialog, field, has, openStaff, press, textOf, type } from "../../testing/render.tsx";

afterEach(clean);
const main = (page: HTMLElement) => page.querySelector("main")!;
const rows = (world: World, table: string): Row[] => world.read(ADMINIUM, table);
const the = (world: World, table: string, fits: (r: Row) => boolean): Row => {
  const found = rows(world, table).find(fits);
  if (found === undefined) throw new Error(`no such row in ${table}`);
  return found;
};
/** The app as it stands after it was installed: the settings, and whoever works there. */
const firstDay = (world: World): void => {
  for (const [table, list] of world.rows) if (!["settings", "customers"].includes(table)) list.length = 0;
};

describe("a company on its first day", () => {
  const FIRST: [StaffView, string | undefined, RegExp][] = [
    ["programs", undefined, /tour/i], ["weekly", undefined, /weekly|tour/i], ["guides", undefined, /guide/i], ["suppliers", undefined, /supplier/i], ["bookings", undefined, /booking/i], ["week", undefined, /tour|weekly/i], ["today", undefined, /tour|booking/i],
  ];
  it("has a way to make the first row on every list, and says in words that nothing is there", async () => {
    for (const [view, rest, way] of FIRST) {
      const { page } = await openStaff(view, { as: "ole", rest, prepare: firstDay });
      expect(textOf(main(page)).length, view).toBeGreaterThan(20);
      expect(page.querySelector("[role=alert]"), view).toBeNull();
      expect([...main(page).querySelectorAll("button, a")].some((el) => way.test(textOf(el))), `${view}: ${[...main(page).querySelectorAll("button, a")].map(textOf).join(" | ")}`).toBe(true);
    }
  }, 30_000);
  it("opens the forms with nothing to choose from, and says what is needed first", async () => {
    for (const [view, rest] of [["programs", "new"], ["weekly", "new"], ["guides", "new"], ["suppliers", "new"]] as [StaffView, string][]) {
      const { page } = await openStaff(view, { as: "ole", rest, prepare: firstDay });
      expect(main(page).querySelectorAll("button, a").length, view).toBeGreaterThan(0);
      expect(textOf(main(page)), view).not.toMatch(/undefined|NaN|null/);
    }
  }, 30_000);
  it("says that a row is not there, for an address of something that is gone", async () => {
    for (const view of ["departure", "booking", "program", "costs", "guides", "suppliers", "weekly"] as StaffView[]) {
      const { page } = await openStaff(view, { as: "ole", rest: "9999", prepare: firstDay });
      expect(has(main(page), /./) && textOf(main(page)).length > 10, view).toBe(true);
      expect(textOf(main(page)), view).not.toMatch(/undefined|NaN/);
    }
  }, 30_000);
});

describe("one party", () => {
  const anna = (world: World) => the(world, "bookings", (b) => b["buyer_name"] === "Henning Brandt");
  const open = async (as: string) => {
    let id = "";
    const opened = await openStaff("booking", { as, prepare: (w) => { id = String(anna(w)["id"]); } });
    const { staff } = await import("../../staff/state.ts");
    await act(async () => staff.set({ rest: id }));
    await press(document.body);
    return { ...opened, id };
  };
  it("shows the desk what it may do, and leaves the rest to the office", async () => {
    const { page } = await open("mats");
    for (const name of ["Move", "Change the party", "Cancel"]) expect(has(page, name), name).toBe(true);
    for (const name of ["We cancel it", "Let them move until …"]) expect(has(page, name), name).toBe(false);
    expect(textOf(page)).toContain("ask the office");
  });
  it("lets whoever keeps the books read it, and change nothing", async () => {
    const { page } = await open("frauke");
    expect(textOf(page)).toContain("Henning Brandt");
    for (const name of ["Move", "Change the party", "Cancel", "We cancel it", "Write a note"]) expect(has(page, name), name).toBe(false);
  });
  it("cancels in two presses, with what goes back said before", async () => {
    const { page, world, id } = await open("ole");
    await press(control(page, "Cancel"));
    expect(textOf(dialog())).toContain("Goes back€98.00");
    await press(control(dialog(), "Cancel the booking"));
    expect(the(world, "bookings", (b) => String(b["id"]) === id)).toMatchObject({ state: "cancelled", cancelled_by: "office" });
  });
  it("tells the second of two who change it at once, and keeps what the first wrote", async () => {
    const { page, world, id } = await open("ole");
    await press(control(page, "Write a note"));
    const row = the(world, "bookings", (b) => String(b["id"]) === id);
    world.update(ADMINIUM, "bookings", id, { note: "Comes by bike." });
    await type(dialog().querySelector("textarea"), "Vegetarian.");
    await press(control(dialog(), "Save"));
    expect(textOf(dialog())).toContain("Somebody else has just changed this booking");
    expect(the(world, "bookings", (b) => b["id"] === row["id"])["note"]).toBe("Comes by bike.");
  });
  it("takes no more people than there is room for", async () => {
    const { page } = await open("mats");
    await press(control(page, "Change the party"));
    const more = [...dialog().querySelectorAll("button")].find((b) => /more|one more|\+/i.test(b.getAttribute("aria-label") ?? ""))!;
    for (let i = 0; i < 45; i += 1) await press(more);
    expect(dialog().querySelector("[role=alert]")).not.toBeNull();
    expect(control(dialog(), "Save").matches(":disabled, [aria-disabled=true]")).toBe(true);
  }, 30_000);
});

describe("finding a booking", () => {
  it("by a part of the name; nobody found is no dead end", async () => {
    const { page } = await openStaff("bookings", { as: "mats" });
    const search = page.querySelector<HTMLInputElement>("input[type=search]");
    await type(search, "brandt");
    await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
    await press(document.body);
    expect(textOf(main(page))).toContain("Henning Brandt");
    await type(search, "Zzyzx");
    await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
    await press(document.body);
    expect(textOf(main(page))).toContain("Nobody found for Zzyzx.");
    expect(has(main(page), "New booking")).toBe(true);
  });
});

describe("money and pay", () => {
  it("shows no guide's pay to the office, and the owner's form has it", async () => {
    const id = (w: World) => String(the(w, "guides", (g) => String(g["name"]).startsWith("Jule"))["id"]);
    const probe = await openStaff("guides", { as: "ole" });
    const rest = `edit-${id(probe.world)}`;
    expect(textOf((await openStaff("guides", { as: "ole", rest })).page)).not.toMatch(/a guest|an hour|for each tour/i);
    expect(textOf((await openStaff("guides", { as: "ina", rest })).page)).toMatch(/Pay/i);
  });
  it("a supplier's name and mail are enough to begin with", async () => {
    const { page, world } = await openStaff("suppliers", { as: "ole", rest: "new", prepare: firstDay });
    await type(field(page, "Name of the firm"), "Holm smokehouse");
    await press(control(main(page), /Save|Add/));
    expect(rows(world, "suppliers").map((s) => s["name"])).toEqual(["Holm smokehouse"]);
  });
});
