// @vitest-environment happy-dom
/** Payments on the made-up company: what is still owed, how it goes back, and who sees any of it. */
import { afterEach, describe, expect, it } from "vitest";

import { num, type Row } from "../../data/rows.ts";
import { ADMINIUM, type World } from "../../data/world.ts";
import { splitBack } from "../../staff/ports/money.ts";
import { leftOf } from "../../staff/ports/owed.ts";
import { owedOf } from "../../staff/ports/owed.ts";
import { digitsOf } from "../../i18n/format.ts";
import type { StaffView } from "../../surface-nav.ts";
import { clean, control, dialog, field, has, openStaff, press, textOf, type } from "../../testing/render.tsx";
import { coinsOf } from "../../i18n/coins.ts";

afterEach(clean);
const main = (page: HTMLElement) => page.querySelector("main")!;
const rows = (world: World, table: string): Row[] => world.read(ADMINIUM, table);
const line = (page: HTMLElement, name: string): HTMLElement => {
  const found = [...main(page).querySelectorAll<HTMLElement>(".m-rows li")].find((li) => textOf(li).includes(name));
  if (found === undefined) throw new Error(`nobody called ${name} on the list`);
  return found;
};
const booking = (world: World, name: string): Row => rows(world, "bookings").find((b) => b["buyer_name"] === name)!;

describe("still owed", () => {
  it("lists the half that is kept and the refund that failed, and is shorter once it was sent", async () => {
    const { page, world } = await openStaff("payments", { as: "frauke" });
    expect(textOf(line(page, "Greta Holm"))).toMatch(/50 per cent is kept.*€63\.50/);
    expect(textOf(line(page, "Nele Brandt"))).toMatch(/account is closed.*€38\.00/);
    await press(control(line(page, "Greta Holm"), /./, "button"));
    expect(textOf(dialog())).toContain("Transfer €63.50 first.");
    await press(control(dialog(), "€63.50 is sent, write it down"));
    expect(rows(world, "refunds").at(-1)).toMatchObject({ method: "bank" });
    expect(num(rows(world, "refunds").at(-1)!["amount"])).toBe(63.5);
    expect(num(booking(world, "Greta Holm")["give_back"])).toBe(0);
    expect(() => line(page, "Greta Holm")).toThrow();
  });
  it("never gives back more than is owed", async () => {
    const { page, world } = await openStaff("payments", { as: "frauke" });
    const before = rows(world, "refunds").length;
    await press(control(line(page, "Greta Holm"), /./, "button"));
    await type(field(dialog(), "How much?"), "63.51");
    expect(textOf(dialog())).toContain("That is more than the €63.50 they are owed.");
    await press(control(dialog(), /write it down/));
    expect(rows(world, "refunds")).toHaveLength(before);
  });
  it("offers the bank once the way they paid has failed", async () => {
    const { page } = await openStaff("payments", { as: "frauke" });
    await press(control(line(page, "Nele Brandt"), /./, "button"));
    expect(has(dialog(), /is sent, write it down/)).toBe(true);
  });
  it("counts from the rows: a refund that was not sent is owed as before", () => {
    const [paid, sent, failed]: Row[] = [{ id: 1, amount: "127.00", method: "online" }, { payment_id: 1, amount: "20.00", refund_state: "done" }, { payment_id: 1, amount: "43.50", refund_state: "not-sent" }];
    expect(owedOf({ state: "cancelled_part", paid: "127.00", total: "127.00", kept_total: "63.50" }, [sent!, failed!], 2)).toBe(43.5);
    // Half a yen cannot be sent: rounded up, for the guest.
    expect(owedOf({ state: "cancelled_part", paid: "4901", kept_total: "2450" }, [], 0)).toBe(2451);
    expect(owedOf({ state: "cancelled_part", paid: "4901", kept_total: "2450" }, [{ amount: "2451", refund_state: null }], 0)).toBe(0);
    expect(leftOf(paid!, [sent!, failed!])).toBe(107);
  });
  it("goes back to where it came from: online first, a voucher last", () => {
    const paid: Row[] = [{ id: 1, method: "voucher", amount: "50.00" }, { id: 2, method: "till", amount: "40.00" }, { id: 3, method: "online", amount: "30.00" }];
    expect(splitBack(75, paid, []).map((x) => [x.payment["id"], x.amount])).toEqual([[3, 30], [2, 40], [1, 5]]);
  });
});

describe("coins", () => {
  it("have as many decimals as the currency", () => {
    expect(["EUR", "JPY", "KWD"].map(digitsOf)).toEqual([2, 0, 3]);
    const [eur, jpy, kwd] = [coinsOf("EUR", "en-US"), coinsOf("JPY", "en-US"), coinsOf("KWD", "en-US")];
    expect([eur.text(63.5), eur.text(-41.65), eur.typed(1234.5)]).toEqual(["€63.50", "−€41.65", "1234.50"]);
    expect(jpy.text(1900)).toMatch(/1,900$/);
    expect(jpy.typed(1900)).toBe("1900");
    expect(kwd.typed(4.25)).toBe("4.250");
  });
  it("are read as they are typed, with a point or a comma", () => {
    const [eur, jpy] = [coinsOf("EUR", "de"), coinsOf("JPY", "en-US")];
    expect(["63,50", "63.5", " 1 200 ", "63.505", "-5", "0", "abc", ""].map(eur.above)).toEqual([63.5, 63.5, 1200, null, null, null, null, null]);
    expect(["1,900", "1900", "19.5"].map(jpy.above)).toEqual([1900, 1900, null]);
  });
});

describe("who sees money", () => {
  it("is nobody without the right to it, on none of these pages", async () => {
    for (const view of ["payments", "statements", "resellers"] as StaffView[])
      for (const as of ["jule", "mats"]) {
        const { page } = await openStaff(view, { as });
        expect(textOf(page), `${view} as ${as}`).not.toMatch(/€|Greta Holm|per cent|15%/);
      }
  }, 30_000);
  it("takes a wrong payment out only with a reason, and leaves the line", async () => {
    const id = String(booking((await openStaff("payments", { as: "frauke" })).world, "Greta Holm")["id"]);
    const { page, world } = await openStaff("payments", { as: "frauke", rest: id });
    expect(textOf(main(page))).toContain("€127.00");
    await press(control(main(page), /Was wrong/));
    await type(dialog().querySelector("input, textarea"), "Typed twice");
    await press(control(dialog(), "Strike it through"));
    expect(rows(world, "payments").find((p) => String(p["booking_id"]) === id)).toMatchObject({ void_reason: "Typed twice" });
    expect(textOf(main(page))).toContain("Typed twice");
  });
});
