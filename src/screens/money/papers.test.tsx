// @vitest-environment happy-dom
/** Invoices on the page of a booking and of its money: written, something taken off, taken back, and who sees what of it. */
import { afterEach, describe, expect, it } from "vitest";

import { addressOf, townOf } from "../../data/address.ts";
import { num, type Row } from "../../data/rows.ts";
import { ADMINIUM, type World } from "../../data/world.ts";
import { buyerOf } from "../../staff/ports/invoices.ts";
import { clean, control, dialog, field, has, openStaff, press, textOf, type } from "../../testing/render.tsx";

afterEach(clean);
const rows = (world: World, table: string): Row[] => world.read(ADMINIUM, table);
const addOns = ["invoices"];
/** A booking that is paid and stands, as the sample has it. */
const paid = (world: World): Row => rows(world, "bookings").find((b) => b["state"] === "booked" && num(b["due"]) === 0 && num(b["total"])! > 0)!;
const papers = (page: HTMLElement): HTMLElement => page.querySelector<HTMLElement>(".m-papers")!;
const firstId = async (as: string) => { const { world } = await openStaff("payments", { as, addOns }); return String(paid(world)["id"]); };

describe("an address in its parts", () => {
  it("finds the postcode before the town, and leaves together what it is not sure of", () => {
    expect(["24103 Kiel", "1012 AB Amsterdam", "110 00 Praha 1", "00-950 Warszawa", "D-24103 Kiel", "London SW1A 1AA", "Kiel", ""].map((x) => Object.values(townOf(x)))).toEqual([["24103", "Kiel"], ["1012 AB", "Amsterdam"], ["110 00", "Praha 1"], ["00-950", "Warszawa"], ["D-24103", "Kiel"], ["", "London SW1A 1AA"], ["", "Kiel"], ["", ""]]);
    expect(addressOf({ address: "Am Kai 4\n24103 Kiel" })).toEqual({ street: "Am Kai 4", postcode: "24103", town: "Kiel" });
    expect(addressOf({ address: "Am Kai 4, Kiel" })).toEqual({ street: "Am Kai 4 Kiel", postcode: "", town: "" });
    expect(addressOf({ address: "from before", street: "Neu 1", town: "Kiel" })).toEqual({ street: "Neu 1", postcode: "", town: "Kiel" });
    expect(buyerOf({ buyer_name: "Ines Falk", company: " " })).toMatchObject({ business: false, name: "Ines Falk", country: "" });
  });
});

describe("the invoices of a booking", () => {
  it("is written by the office for a business, and then stands there; only the money mends it", async () => {
    const id = await firstId("ole");
    const { page, world } = await openStaff("booking", { as: "ole", rest: id, addOns });
    const booking = rows(world, "bookings").find((b) => String(b["id"]) === id)!;
    await press(control(papers(page), "Write the invoice"));
    expect(field(dialog(), "Name")).toHaveProperty("value", booking["buyer_name"]);
    await press(control(dialog(), "A business"));
    await type(field(dialog(), "Company"), "Moor GmbH");
    await type(field(dialog(), "Street and number"), "Lindenhof 37");
    await type(field(dialog(), "Postcode"), "04229");
    await type(field(dialog(), "Town"), "Leipzig");
    await press(control(dialog(), /^Write the invoice: /));
    const [made] = rows(world, "invoices");
    expect(made).toMatchObject({ buyer_name: "Moor GmbH", business: true, state: "sent", service_from: expect.any(String) });
    expect(rows(world, "invoice_lines").length).toBeGreaterThan(0);
    expect(rows(world, "bookings").find((b) => String(b["id"]) === id)).toMatchObject({ company: "Moor GmbH", town: "Leipzig", street: "Lindenhof 37" });
    expect(textOf(papers(page))).toContain("Moor GmbH");
    for (const no of ["Write the invoice", "Take the invoice back", "Take something off"]) expect(has(papers(page), no), no).toBe(false);
  });
  it("says what to do once the booking is worth less, and takes that off", async () => {
    const id = await firstId("frauke");
    const write = (world: World, more: Row = {}) => {
      const b = world.rows.get("bookings")!.find((x) => String(x["id"]) === id)!;
      world.rows.get("invoices")!.push({ id: 1, number: "T-0001", booking_id: b["id"], state: "sent", stands: 1, issued_on: "2027-06-10", service_from: String(b["starts_at"]).slice(0, 10), total: num(b["billable"])! + 20, credited: 0, buyer_name: "Moor GmbH", ...more });
    };
    const first = await openStaff("payments", { as: "frauke", rest: id, addOns, prepare: (w) => write(w) });
    expect(textOf(papers(first.page))).toContain("The invoice says €20.00 more than the booking comes to now.");
    await press(control(papers(first.page), "Write the credit note"));
    expect(field(dialog(), "How much?")).toHaveProperty("value", "20.00");
    await type(field(dialog(), "How much?"), "99999");
    expect(textOf(dialog())).toContain("At most");
    expect(control(dialog(), "Write the credit note")).toHaveProperty("disabled", true);
    await type(field(dialog(), "How much?"), "20");
    await type(field(dialog(), "Why"), "One came less");
    await press(control(dialog(), "Write the credit note"));
    expect(rows(first.world, "credits")[0]).toMatchObject({ reason: "One came less" });
    // The office reads the same, and is told who mends it.
    const second = await openStaff("booking", { as: "ole", rest: id, addOns, prepare: (w) => write(w) });
    expect(textOf(papers(second.page))).toContain("Money or the owner does that.");
    expect(has(papers(second.page), "Write the credit note")).toBe(false);
    // With a part of it taken off, the whole is not taken back as well.
    const third = await openStaff("payments", { as: "frauke", rest: id, addOns, prepare: (w) => write(w, { credited: 20 }) });
    expect(has(papers(third.page), "Take the invoice back")).toBe(false);
    // Something taken off for another reason is meant: nobody is told that the two no longer agree.
    const fourth = await openStaff("payments", { as: "frauke", rest: id, addOns, prepare: (w) => write(w, { credited: 27 }) });
    expect(textOf(papers(fourth.page))).not.toContain("than its invoice says");
  });
  it("is taken back with a reason, and the next one starts with the same buyer", async () => {
    const id = await firstId("frauke");
    const { page, world } = await openStaff("payments", { as: "frauke", rest: id, addOns });
    await press(control(papers(page), "Write the invoice"));
    await type(field(dialog(), "Name"), "Somebody else");
    await press(control(dialog(), /^Write the invoice: /));
    await press(control(papers(page), "Take the invoice back"));
    expect(control(dialog(), "Take the invoice back")).toHaveProperty("disabled", true);
    await type(field(dialog(), "Why"), "Wrong name");
    await press(control(dialog(), "Take the invoice back"));
    expect(rows(world, "invoices")[0]).toMatchObject({ state: "void", void_reason: "Wrong name" });
    expect(textOf(papers(page))).toMatch(/Taken back.*Wrong name/);
    await press(control(papers(page), "Write the invoice"));
    expect(field(dialog(), "Name")).toHaveProperty("value", "Somebody else");
  });
  it("a reference typed for a firm stays in sight for a private person, as it goes on the invoice", async () => {
    const id = await firstId("ole");
    const { page, world } = await openStaff("booking", { as: "ole", rest: id, addOns });
    await press(control(papers(page), "Write the invoice"));
    await press(control(dialog(), "A business"));
    await type(field(dialog(), "Their order number"), "PO-7");
    await type(field(dialog(), "Their reference"), "R-7");
    await press(control(dialog(), "A private person"));
    expect(field(dialog(), "Their reference")).toHaveProperty("value", "R-7");
    expect(textOf(dialog())).not.toContain("Their order number");
    await press(control(dialog(), /^Write the invoice: /));
    expect(rows(world, "invoices")[0]).toMatchObject({ buyer_reference: "R-7", business: false });
    expect(rows(world, "invoices")[0]!["order_number"] ?? null).toBeNull();
  });
  it("there are none without the add-on, at the desk, and where a reseller took the money", async () => {
    const id = await firstId("ole");
    expect(papers((await openStaff("booking", { as: "ole", rest: id })).page)).toBeNull();
    const { page: desk } = await openStaff("booking", { as: "mats", rest: id, addOns });
    expect(papers(desk)).toBeNull();
    const { page } = await openStaff("booking", { as: "ole", rest: id, addOns, prepare: (w) => {
      const b = w.rows.get("bookings")!.find((x) => String(x["id"]) === id)!;
      Object.assign(b, { reseller_id: w.rows.get("resellers")!.find((r) => r["collects"] === "them")!["id"], collects: "them" });
    } });
    expect(textOf(papers(page))).toContain("took the money for this booking");
    expect(has(papers(page), "Write the invoice")).toBe(false);
  });
});
