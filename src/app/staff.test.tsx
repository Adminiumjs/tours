// @vitest-environment happy-dom
/** Each person's first screen, what is said to somebody who opens one that is not theirs, and a menu that agrees with the roles. */
import { describe, expect, it } from "vitest";

import { ROLES } from "../manifest/roles.ts";
import { menuOf, OPENS } from "../staff/nav.ts";
import { SURFACE_NAV, type StaffView } from "../surface-nav.ts";
import type { StaffRole } from "../staff/port.ts";
import { openStaff } from "../testing/render.tsx";
import { STAFF_SCREENS } from "./staffScreens.ts";

const heading = (page: HTMLElement) => page.querySelector("main h1")?.textContent ?? "";
const VIEWS = Object.keys(STAFF_SCREENS) as StaffView[];

describe("the staff side on the made-up company", () => {
  it("opens every screen for the owner, each under a heading", async () => {
    for (const view of VIEWS) {
      const { page } = await openStaff(view, { as: "ina", rest: "1" });
      expect(heading(page), view).not.toBe("");
      expect(page.querySelectorAll("main"), view).toHaveLength(1);
    }
  }, 120_000);
  it("shows a guide their tours and nothing of the office", async () => {
    const { page } = await openStaff("today", { as: "jule" });
    expect(page.textContent).not.toContain("Petersen");
    const menu = [...page.querySelectorAll("header.top nav a, header.top nav button")].map((a) => a.textContent);
    expect(menu.join()).not.toMatch(/Programs|Profit|Settings/);
  });
  it("speaks German where the words are written, and never shows a key", async () => {
    const { page } = await openStaff("today", { as: "ole", locale: "de-DE" });
    expect(page.textContent).not.toMatch(/\b(nav|common|role)\.[a-z]/);
  });
});
describe("the menu", () => {
  const roles = ROLES as unknown as { key: StaffRole; permissions: string[] }[];
  const staffNav = SURFACE_NAV.filter((n) => n.side === "staff") as readonly { view: StaffView; requires?: string }[];
  it("has a screen for every entry of Adminium's sidebar and of the app's own menu", () => {
    for (const { view } of staffNav) expect(VIEWS).toContain(view);
    for (const { key } of roles) {
      const { bar, within, money, more } = menuOf([key]);
      expect(bar.length, key).toBeGreaterThan(0);
      for (const { view } of [...bar, ...within, ...money, ...more]) expect(OPENS[view], `${key} ${view}`).toContain(key);
    }
  });
  it("asks in Adminium's sidebar for what whoever opens it may read", () => {
    for (const { view, requires } of staffNav)
      if (requires !== undefined) for (const role of roles) if (OPENS[view].includes(role.key)) expect(role.permissions, `${role.key} ${view}`).toContain(requires);
  });
});
