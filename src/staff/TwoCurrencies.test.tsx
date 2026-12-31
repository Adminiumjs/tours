// @vitest-environment happy-dom
/** Two currencies: who is asked, who is only told, and that one answer is written in both places. */
import { afterEach, describe, expect, it } from "vitest";

import type { World } from "../data/world.ts";
import { sampleWorld, SAMPLE_PEOPLE } from "../data/sample/index.ts";
import { clean, control, has, openStaff, press, textOf } from "../testing/render.tsx";
import { saveSettings } from "./ports/figures.ts";
import { sampleStaff } from "./sample.ts";
import { chooseCurrency } from "./TwoCurrencies.tsx";

afterEach(clean);
const settings = (world: World) => world.rows.get("settings")![0]!;
const pounds = (world: World) => { world.currency = "GBP"; };
const ina = SAMPLE_PEOPLE.find((p) => p.id === "ina")!;

describe("two currencies", () => {
  it("say nothing while there is one", async () => {
    expect(textOf((await openStaff("today")).page)).not.toContain("Two currencies");
  });
  it("ask the owner, who can take the one the prices are shown in", async () => {
    const { page, world } = await openStaff("today", { prepare: pounds });
    expect(textOf(page)).toContain("Your prices are shown in British Pound (GBP), but online payments would ask for Euro (EUR).");
    // The other one is Adminium's own to change, and this owner does not look after it.
    expect([has(page, "Euro (EUR)"), textOf(page).includes("has to set it there")]).toEqual([false, true]);
    await press(control(page, "British Pound (GBP)"));
    expect([settings(world)["currency"], world.currency]).toEqual(["GBP", "GBP"]);
    expect(textOf(page)).not.toContain("Two currencies");
  });
  it("tell the desk why nobody can pay, with nothing to press", async () => {
    const { page } = await openStaff("today", { as: "frauke", prepare: pounds });
    expect(textOf(page)).toContain("The owner can choose the right one here.");
    expect(has(page, "British Pound (GBP)")).toBe(false);
  });
  it("are read as Adminium reads them, and what is no currency can only be replaced", async () => {
    const typed = (code: string) => (world: World) => { pounds(world); settings(world)["currency"] = code; };
    expect(textOf((await openStaff("today", { prepare: typed(" gbp ") })).page)).not.toContain("Two currencies");
    for (const code of ["£", "GB", "EURO"]) {
      await clean();
      const { page, world } = await openStaff("today", { prepare: typed(code) });
      expect(textOf(page)).toContain(`but online payments would ask for ${code}.`);
      expect(textOf(page)).not.toContain("has to set it there");
      await press(control(page, "British Pound (GBP)"));
      expect(settings(world)["currency"]).toBe("GBP");
    }
  });
  it("become the other one in both places", async () => {
    const world = sampleWorld();
    world.currency = "GBP";
    await chooseCurrency(sampleStaff(world, ina), "EUR");
    expect([settings(world)["currency"], world.currency]).toEqual(["EUR", "EUR"]);
  });
  it("never begin: the company's first row takes Adminium's own", async () => {
    const world = sampleWorld();
    world.currency = "GBP";
    world.rows.get("settings")!.length = 0;
    await saveSettings(sampleStaff(world, ina), { name: "Kai & Co" });
    expect(settings(world)["currency"]).toBe("GBP");
  });
  it("nor for a company typed over the made-up one", async () => {
    const world = sampleWorld();
    world.currency = "GBP";
    await saveSettings(sampleStaff(world, ina), { name: "Kai & Co", street: "Quay 1", email: "hello@example.com" });
    expect(settings(world)["currency"]).toBe("GBP");
  });
});
