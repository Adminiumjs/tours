/**
 * The people of a small tour company, each in a browser of their own on a real Adminium: those who work there signed in with
 * their own role, the guests as strangers. A guide and a guest hold a phone. What a page complains about fails the test.
 */
import { mkdirSync } from "node:fs";
import { chromium, type Browser, type BrowserContext, type Locator, type Page } from "playwright-core";
import { afterAll, afterEach, expect } from "vitest";

import { companyOn, DAY, HOUR, MINUTE, why, type Company, type CompanyOptions, type StaffKey } from "../../src/testing/company.ts";
import type { Caller } from "../../src/testing/contract-harness.ts";
import type { FileName } from "../../src/testing/files.ts";

export { DAY, HOUR, MINUTE, why };
const SHOTS = new URL("../../test-results/days/", import.meta.url).pathname;
/**
 * What the browser itself writes when a server refuses what the page then explains, is too busy for a moment (the page asks
 * again), or when the line was cut: no fault of the page.
 */
const EXPECTED = /status of (4(01|03|04|09|22|29)|503)|ERR_INTERNET_DISCONNECTED/;

export interface Somebody {
  page: Page;
  /** The page's own part, without the frame around it. */
  main: Locator;
  press: (name: string | RegExp) => Promise<void>;
  fill: (label: string | RegExp, value: string) => Promise<void>;
  /** One of a list, by its words. */
  pick: (label: string | RegExp, option: string) => Promise<void>;
  /** Waits until the page says this. */
  reads: (words: string | RegExp, timeout?: number) => Promise<void>;
  text: () => Promise<string>;
  /** To a page of their side, by its address. */
  goes: (path: string) => Promise<void>;
}
export function peopleOf(file: FileName, options: CompanyOptions = {}) {
  const co: Company = companyOn("sqlite", file, options);
  let browser: Browser | null = null;
  const said: string[] = [];
  const open = new Map<string, { context: BrowserContext; somebody: Somebody }>();
  const enter = async (name: string, home: string, phone: boolean, caller?: Caller): Promise<Somebody> => {
    browser ??= await chromium.launch();
    const context = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1360, height: 900 }, timezoneId: "Europe/Berlin", locale: "en-US", acceptDownloads: true, reducedMotion: "reduce" });
    if (caller !== undefined) await context.addCookies(cookiesOf(caller, co.base));
    const page = await context.newPage();
    // Paying is only rehearsed here, and only by one: whoever works there is told what they would be told with a real service.
    if (options.online === true && home.endsWith("/staff/")) await page.route("**/surface-config.json", async (route) => {
      const answer = await route.fetch();
      const said = (await answer.json()) as { payments?: object | null };
      await route.fulfill({ response: answer, json: { ...said, payments: { ...said.payments, online: true } } });
    });
    page.setDefaultTimeout(60_000);
    page.on("console", (m) => m.type() === "error" && !EXPECTED.test(m.text()) && said.push(`${name}: ${m.text()}`));
    page.on("pageerror", (e) => said.push(`${name}: ${e.message}`));
    // A sheet stands inside the page's own part, or over it.
    const main = page.locator("body");
    const button = (label: string | RegExp) => main.getByRole("button", { name: label }).or(main.getByRole("link", { name: label })).filter({ visible: true }).first();
    const somebody: Somebody = {
      page, main,
      press: (label) => button(label).click(),
      fill: (label, value) => main.getByRole("textbox", { name: label }).filter({ visible: true }).first().fill(value),
      pick: async (label, option) => void (await main.getByRole("combobox", { name: label }).filter({ visible: true }).first().selectOption({ label: option })),
      text: async () => (await page.locator("main").innerText()).replace(/\s+/g, " "),
      reads: async (words, timeout = 90_000) => {
        const fits = async () => { const now = await somebody.text().catch(() => ""); return typeof words === "string" ? now.includes(words) : words.test(now); };
        const until = Date.now() + timeout;
        while (!(await fits())) {
          if (Date.now() > until) throw new Error(`${name} never read ${String(words)} on ${page.url().replace(/#.*/, "")}, but: ${(await somebody.text().catch(() => "nothing")).slice(0, 1200)}`);
          await page.waitForTimeout(150);
        }
      },
      goes: async (path) => {
        await page.goto(`${co.base}${home}${path}`);
        await page.locator("main").waitFor();
      },
    };
    open.set(name, { context, somebody });
    await somebody.goes("");
    return somebody;
  };
  afterEach(async ({ task }) => {
    if (task.result?.state === "fail") {
      mkdirSync(SHOTS, { recursive: true });
      for (const [name, { somebody }] of open) await somebody.page.screenshot({ path: `${SHOTS}${file}-${name}.png`, fullPage: true }).catch(() => undefined);
    }
    expect(said.splice(0), "said in a console").toEqual([]);
  });
  afterAll(async () => browser?.close());
  return {
    co,
    /** Somebody who works there, on the staff side. */
    staff: (who: StaffKey, phone = false) => enter(who, "/apps/tours/staff/", phone, co.staff[who].caller),
    /** A stranger on the company's page; `rehearses`: with the session that may try paying where no money moves. */
    guest: (name: string, rehearses = false) => enter(name, "/apps/tours/customer/", true, rehearses ? co.root : undefined),
    /** Time goes by; whoever was signed in for a day signs in again. */
    later: async (hours: number, ...again: StaffKey[]) => {
      await co.later(co.now() + hours * HOUR);
      for (const who of again) {
        await co.again(who);
        await open.get(who)?.context.addCookies(cookiesOf(co.staff[who].caller, co.base));
      }
    },
  };
}
function cookiesOf(caller: Caller, base: string) {
  const { cookie = "" } = caller.sessionHeaders("GET");
  return cookie.split("; ").map((c) => ({ name: c.slice(0, c.indexOf("=")), value: c.slice(c.indexOf("=") + 1), url: base }));
}
