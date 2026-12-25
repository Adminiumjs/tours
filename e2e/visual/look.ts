/** How a page is looked at in every file here: the same day and minute, and the same five questions. */
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

export const SIZES = { desk: [1366, 800], tablet: [1024, 768], phone: [390, 760] } as const;
export type Size = keyof typeof SIZES;
export type Scheme = "light" | "dark";
export const viewport = (size: Size) => ({ width: SIZES[size][0], height: SIZES[size][1] });

/** The website's demo, which is a build of its own on the next port. */
export const demo = (path = ""): string => `http://127.0.0.1:${String(Number(process.env["VISUAL_PORT"] ?? 5379) + 1)}/demo/tours/app/${path}`;

/** Whatever the page complains about, and whoever it calls besides its own address. */
export function listen(page: Page): string[] {
  const said: string[] = [];
  page.on("console", (m) => m.type() === "error" && said.push(m.text()));
  page.on("pageerror", (e) => said.push(e.message));
  page.on("request", (r) => /^(https?|wss?):/.test(r.url()) && new URL(r.url()).hostname !== "127.0.0.1" && said.push(`asked ${r.url()}`));
  return said;
}
/** The made-up company's clock goes on from the moment the page opens; here it stands still, or a minute shows on a picture. */
export const holdClock = (page: Page) => page.clock.setFixedTime(new Date("2027-06-11T07:40:00Z"));

export async function drawn(page: Page): Promise<void> {
  // A sum that is still being asked for is drawn faint.
  await expect(page.locator('.spin, [aria-busy="true"]')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState("networkidle");
}
/** Nothing wider than the screen, axe finds nothing, a gloved finger hits what is pressed (44 px, or a word in a line). */
export async function sound(page: Page, said: readonly string[]): Promise<void> {
  expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), "wider than the screen").toBeLessThanOrEqual(0);
  expect.soft((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`), "axe").toEqual([]);
  const small = await page.evaluate(() => {
    const seen = (el: HTMLElement) => el.offsetParent !== null || getComputedStyle(el).position === "fixed";
    // A field is as large as the label around it, a button in a row that lays itself over it as the row; a link in a sentence is a word.
    const over = (el: HTMLElement) => {
      let at: Element | null = getComputedStyle(el, "::after").position === "absolute" ? el : null;
      while (at !== null && getComputedStyle(at).position === "static") at = at.parentElement;
      return at;
    };
    const box = (el: HTMLElement) => (el.closest("label") ?? over(el) ?? el).getBoundingClientRect();
    return [...document.querySelectorAll<HTMLElement>("button, a[href], summary, select, textarea, input:not([type=hidden], [type=file])")]
      .filter((el) => seen(el) && !el.classList.contains("vh") && !(el instanceof HTMLAnchorElement && getComputedStyle(el).display === "inline"))
      .map((el) => ({ el, height: Math.max(box(el).height, el.getBoundingClientRect().height) }))
      .filter(({ height }) => height > 4 && height < 43.5)
      .map(({ el, height }) => `${String(Math.round(height))}px ${el.tagName.toLowerCase()}.${el.className} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40)}"`);
  });
  expect.soft(small, "too small for a finger").toEqual([]);
  expect.soft(said, "console").toEqual([]);
}
