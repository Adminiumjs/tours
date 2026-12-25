// @vitest-environment happy-dom
/** The supplier's page: opened by a link, answered in two presses, and closed to everybody else. */
import { afterEach, describe, expect, it } from "vitest";

import { CustomerApp } from "../../app/CustomerApp.tsx";
import { samplePublic } from "../../data/public/sample.ts";
import type { Row } from "../../data/rows.ts";
import { sampleWorld } from "../../data/sample/index.ts";
import { workOut } from "../../data/worked.ts";
import { ADMINIUM } from "../../data/world.ts";
import { TABLES } from "../../manifest/tables.ts";
import { customer } from "../../state/customer.ts";
import { clean, control, draw, field, press, textOf, type } from "../../testing/render.tsx";
import { plainEnough } from "../../data/plain.ts";
import { askedAgain, DIGITS, priceTyped } from "./Part.tsx";

afterEach(clean);
const LINK = "abcdefgh12345678";
async function open(patch: Row = {}, link = LINK, theirs = false) {
  const world = sampleWorld();
  const part = world.rows.get("departure_parts")!.find((p) => p["state"] === "asked" && p["supplier_id"] !== null)!;
  Object.assign(part, { link_token: LINK, people: 6 }, patch, theirs ? { yes_supplier_id: part["supplier_id"] } : {});
  workOut(TABLES, world.rows);
  const port = samplePublic(world);
  await port.open("supplier", link);
  customer.set({ port, view: "part", rest: null });
  const page = await draw(<CustomerApp />);
  return { page: page.querySelector("main")!, world, now: () => world.read(ADMINIUM, "departure_parts").find((p) => p["id"] === part["id"])! };
}

describe("the supplier's page", () => {
  it("asks one question; yes and send are two presses", async () => {
    const { page, now } = await open();
    expect(textOf(page.querySelector("h1"))).toBe("Fish rolls");
    expect(textOf(page)).toContain("for 6 people");
    await press(control(page, "Yes, we do it"));
    await press(control(page, "Send the answer"));
    expect(textOf(page.querySelector("h1"))).toBe("Thank you. We count on you.");
    expect(now()).toMatchObject({ state: "confirmed" });
  });
  it("takes a price, a number and a note, and says what it is in all", async () => {
    const { page, now } = await open();
    await press(control(page, "Yes, we do it"));
    await type(field(page, /Your price/), "2,60");
    await press(control(page, "a person"));
    expect(textOf(page)).toContain("That is €15.60 for 6 people.");
    await type(field(page, /Your number/), "F-12");
    await type(page.querySelector("textarea"), "At the back door.");
    await press(control(page, "Send the answer"));
    expect(now()).toMatchObject({ state: "confirmed", reference: "F-12", supplier_note: "At the back door.", confirmed_basis: "person" });
    expect(Number(now()["confirmed_cost"])).toBe(2.6);
  });
  it("a no needs no reason, and keeps no price typed before", async () => {
    const { page, now } = await open();
    await press(control(page, "Yes, we do it"));
    await type(field(page, /Your price/), "90");
    await press(control(page, "No, not this time"));
    await press(control(page, "Send the answer"));
    expect(textOf(page.querySelector("h1"))).toBe("Thank you for telling us.");
    expect(now()).toMatchObject({ state: "declined" });
    expect(now()["confirmed_cost"] ?? null).toBeNull();
  });
  it("asks once more when the number changed, with what they said before in place", async () => {
    const { page } = await open({ people: 8, confirmed_cost: "2.60", confirmed_basis: "person", reference: "F-12" });
    expect(textOf(page)).toContain("Is this still fine?");
    await press(control(page, "Yes, that is fine"));
    expect([field(page, /Your price/).value, field(page, /Your number/).value]).toEqual(["2.60", "F-12"]);
  });
  it("names the number they said yes to, and the place it is brought to", async () => {
    const { page } = await open({ people: 36, yes_people: 30, yes_at: "2027-06-08T12:20:00.000Z" }, LINK, true);
    expect(textOf(page)).toContain("36, not 30. Still fine?");
    expect(textOf(page)).toContain("You said yes to 30 on Tue 8 Jun.");
    expect(textOf(page.querySelector(".s-when"))).toMatch(/for 36 people.*Seegarten/);
    control(page, "No, that is too many");
    await press(control(page, "Yes, 36 is fine"));
  });
  it("says what stands instead of the question: called off, answered, another's link", async () => {
    expect(textOf((await open({ state: "cancelled" })).page)).toContain("Not needed any more.");
    const { page } = await open({ state: "confirmed", reference: "F-12" });
    expect(textOf(page)).toContain("You said yes.");
    expect(page.querySelectorAll("form")).toHaveLength(0);
    const other = (await open({}, "zzzzzzzz12345678")).page;
    expect(textOf(other.querySelector("h1"))).toBe("This link has ended.");
    expect(textOf(other)).not.toContain("Fish rolls");
  });
});
describe("what the fields take", () => {
  it("words and so many digits, nothing that leads anywhere", () => {
    expect(["F-12", "Ring the bell, twice.", "", "RE-2027-0412"].map((x) => plainEnough(x, DIGITS.reference))).toEqual([true, true, true, true]);
    expect(["1234567890123", "a/b", "me@here", "www.here"].map((x) => plainEnough(x, DIGITS.reference))).toEqual([false, false, false, false]);
    expect(["90", "2,60", "2.605", "-1"].map((x) => priceTyped(x, 2))).toEqual(["90.00", "2.60", null, null]);
  });
  it("knows a second asking from the first", () => {
    expect([askedAgain({ state: "asked", reference: null }), askedAgain({ state: "asked", reference: "F-12" }), askedAgain({ state: "confirmed", reference: "F-12" })]).toEqual([false, true, false]);
  });
});
