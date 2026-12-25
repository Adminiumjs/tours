// @vitest-environment happy-dom
/** Resellers on the made-up company: a month worked out, sent once, and never changed after that. */
import { afterEach, describe, expect, it } from "vitest";

import { num, type Row } from "../../data/rows.ts";
import { ADMINIUM, type World } from "../../data/world.ts";
import { codeFor, saleOfLine, weOwe } from "../../staff/ports/money.ts";
import { clean, control, dialog, field, has, openStaff, press, textOf, type } from "../../testing/render.tsx";
import { oneShare, statementFile } from "./parts.ts";

afterEach(clean);
const main = (page: HTMLElement) => page.querySelector("main")!;
const rows = (world: World, table: string): Row[] => world.read(ADMINIUM, table);

describe("a statement", () => {
  it("is sent once, with the lines it was shown with", async () => {
    const { page, world } = await openStaff("statements", { as: "frauke" });
    await press(control(main(page), /Hotel Hafenblick/));
    expect(textOf(main(page))).toMatch(/We owe Hotel Hafenblick €17\.04/);
    await press(control(main(page), "Send by mail"));
    await press(control(dialog(), "Send it"));
    const sent = rows(world, "reseller_statements").at(-1)!;
    expect(sent).toMatchObject({ state: "sent" });
    expect(num(sent["total_sent"])).toBe(17.04);
    expect(rows(world, "statement_lines").filter((l) => l["statement_id"] === sent["id"])).toHaveLength(3);
    expect(has(main(page), "Send by mail")).toBe(false);
  });
  it("that was sent stays as it was; what changed since stands on the next month", async () => {
    const { page } = await openStaff("statements", { as: "frauke" });
    await press(control(main(page), /Förde-Info/));
    expect(textOf(main(page))).toContain("€144.50");
    await clean();
    const next = await openStaff("statements", { as: "frauke", rest: "2027-06" });
    await press(control(main(next.page), /Förde-Info/));
    const text = textOf(main(next.page));
    expect(text).toContain("One line from an earlier statement.");
    expect(text).toContain("−€64.60");
    expect(control(main(next.page), "Send by mail")).toHaveProperty("disabled", true);
  });
  it("sums a line from its own amount, whatever became of the booking", () => {
    const [them, us]: Row[] = [{ collects: "them", share_percent: "15.00", earned: "127.00", total: "127.00" }, { collects: "us", share_percent: "15.00", earned: "63.50", total: "127.00" }];
    expect(saleOfLine({ booking: them!, amount: 107.95, correction: false } as never, 2)).toBe(127);
    expect(saleOfLine({ booking: { ...them!, earned: "0.00", total: "76.00" }, amount: -64.6, correction: true } as never, 2)).toBe(-76);
    expect(saleOfLine({ booking: us!, amount: 9.53, correction: false } as never, 2)).toBe(63.5);
    expect(saleOfLine({ booking: { ...us!, share_percent: "0" }, amount: 0, correction: false } as never, 2)).toBe(0);
  });
  it("says one share only where all lines have it", () => {
    const line = (share: string) => ({ booking: { share_percent: share }, amount: 1, correction: false }) as never;
    expect([oneShare([line("15"), line("15.00")]), oneShare([line("15"), line("12")])]).toEqual([15, null]);
  });
  it("goes into a file a spreadsheet reads, without names and without formulas", () => {
    const file = statementFile(["Day", "Sum"], [{ booking: { ref: "TO-1", reseller_ref: '=HYPERLINK("x")', tour: "Harbour", seats: 2, buyer_name: "Lena Moor", collects: "them", share_percent: "15", earned: "127.00" }, amount: 107.95, correction: false } as never], (x) => x, 2);
    expect(file).toContain(`"'=HYPERLINK(""x"")"`);
    expect(file).toContain("127.00;107.95");
    expect(file).not.toContain("Lena");
  });
  it("says who owes whom as it was when it was sent", () => {
    expect([weOwe({ reseller: { collects: "them" } }), weOwe({ reseller: { collects: "them" }, row: { collects: "us" } })]).toEqual([false, true]);
  });
});

describe("a reseller", () => {
  it("keeps who takes the money while bookings of theirs are open", async () => {
    const { page } = await openStaff("resellers", { as: "frauke" });
    await press(control(main(page), /Hotel Hafenblick/));
    expect(textOf(dialog())).toContain("This stays as it is while bookings of theirs are open.");
  });
  it("is added with a code of its own", async () => {
    const { page, world } = await openStaff("resellers", { as: "frauke" });
    await press(control(main(page), "Add a reseller"));
    await type(field(dialog(), "Name"), "Café am Wall");
    await type(field(dialog(), "Their share, per cent"), "10");
    await type(field(dialog(), "Mail"), "wall@example.com");
    await press(control(dialog(), "Save"));
    expect(rows(world, "resellers").at(-1)).toMatchObject({ name: "Café am Wall", email: "wall@example.com" });
    expect(num(rows(world, "resellers").at(-1)!["percent"])).toBe(10);
    expect(codeFor("Hotel Hafenblick", ["HOTELHAF"])).not.toBe("HOTELHAF");
    expect(codeFor("Café am Wall", [])).toMatch(/^[A-Z0-9]+$/);
  });
});
