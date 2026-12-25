/**
 * Every story of the demo, played to its end with a mouse as a visitor would, on a phone and a desk, on three different days
 * of a year: the first Friday after New Year, a month's end in spring with the clocks about to change, and a leap day.
 */
import { expect, test, type Page } from "@playwright/test";

import { demo, drawn, listen, sound, viewport } from "./look.ts";

const DAYS = ["2027-01-03", "2027-03-26", "2028-02-29"];
const main = (page: Page) => page.getByRole("main");
const strip = (page: Page) => page.locator(".dm-strip");
const press = (page: Page, name: string | RegExp) => main(page).getByRole("button", { name }).first().click();
const isDone = (page: Page) => expect(strip(page).locator(".dm-text .icon, .dm-text > svg").first()).toBeVisible();
/** The step on show is done, and the button for the next one is there. */
async function next(page: Page): Promise<void> {
  await isDone(page);
  await strip(page).getByRole("button", { name: "Next step" }).click();
  await drawn(page);
}

/** A guest books on the website: a day with room, two adults and a child, and pays. */
async function book(page: Page): Promise<void> {
  const day = main(page).getByRole("button", { name: /^Sat .*(free|left)$/ }).last();
  await day.click();
  await press(page, /^11:00/);
  await press(page, "Choose who comes");
  for (const kind of ["Adult", "Adult", "Child 6 to 14"]) await press(page, `One more: ${kind}`);
  await press(page, /^Go on/);
  await expect(main(page).getByRole("textbox", { name: "Name" })).not.toHaveValue("");
  await main(page).getByText(/^I have read the acknowledgement/).click();
  await press(page, /^Book and pay €127\.00/);
  await expect(main(page).getByRole("heading", { level: 1 })).toHaveText("You're booked.");
}
/** The guide ticks one party. */
const tickOne = (page: Page) => press(page, /: all here$/);
/** Calls off the tour the page is about, or the boats, for this reason. */
async function callOff(page: Page, why: string): Promise<void> {
  await press(page, why);
  await press(page, /^Call off/);
  await expect(main(page).getByRole("heading", { level: 1 })).toHaveText("Called off");
}
/** Whoever was on a tour called off takes another day. */
async function anotherDay(page: Page): Promise<void> {
  await expect(main(page).getByText("What would you like?")).toBeVisible();
  await press(page, /^Another day/);
  await main(page).getByRole("button", { name: /^\w{3} \d+ \w+, 11:00.*places free/ }).first().click();
  const sure = main(page).getByRole("button", { name: /^(Take|Yes|Move)/ });
  if (await sure.count() > 0) await sure.first().click();
}
const PLAY: Record<string, ((page: Page) => Promise<void>)[]> = {
  round: [
    book,
    tickOne,
    async (page) => {
      await press(page, "Call off");
      await callOff(page, "Too few");
    },
    anotherDay,
    async (page) => expect(main(page)).toContainText("€249.14"),
  ],
  book: [book, async (page) => expect(main(page)).toContainText("€127.00 paid"), async (page) => expect(main(page)).toContainText("Robin Becker")],
  tick: [
    async (page) => {
      await press(page, /^Luca Marino · 4/);
      await page.getByRole("dialog").getByRole("button", { name: "4", exact: true }).click();
    },
    (page) => press(page, "Dora Lindqvist: all here"),
    async (page) => expect(main(page)).toContainText("Dora Lindqvist"),
  ],
  desk: [
    async (page) => {
      for (const kind of ["Adult", "Adult"]) await press(page, `One more: ${kind}`);
      await main(page).getByRole("textbox", { name: "Name" }).fill("Robin Test");
      await press(page, "At the till");
      await main(page).getByRole("textbox", { name: /receipt/i }).fill("0317");
      await main(page).getByRole("button", { name: /^(Book|Paid|Sold)/ }).last().click();
    },
    async (page) => expect(main(page)).toContainText("Robin Test"),
  ],
  few: [
    async (page) => {
      await press(page, "Call off");
      await callOff(page, "Too few");
    },
    anotherDay,
    async (page) => expect(main(page)).toContainText(/One party took another day|parties told/),
  ],
  storm: [
    async (page) => {
      await press(page, "Boats only");
      await callOff(page, "Weather");
    },
    async (page) => {
      await press(page, /^My money back/);
      await main(page).getByRole("button", { name: /^(Give|Send|Yes)/ }).first().click();
    },
    async (page) => expect(main(page)).toContainText("6 of 6 parties told"),
  ],
  choose: [
    async (page) => {
      await press(page, /^A voucher for/);
      await press(page, "Send me the voucher");
    },
    async (page) => expect(main(page)).toContainText(/2 parties took a voucher|One party took a voucher/),
  ],
  supplier: [
    async (page) => {
      await press(page, "Yes, we do it");
      await press(page, "Send the answer");
    },
    async (page) => expect(main(page)).not.toContainText("Asked, silent"),
  ],
  money: [
    async (page) => {
      await press(page, "Give it back");
      await page.getByRole("dialog").getByRole("button", { name: /write it down$/ }).click();
    },
    async (page) => {
      await press(page, "Give it back");
      await page.getByRole("dialog").getByRole("button", { name: /write it down$/ }).click();
    },
    async (page) => expect(main(page)).toContainText("€144.50"),
  ],
  cheese: [async (page) => expect(main(page)).toContainText("€249.14"), async (page) => expect(main(page)).toContainText("What is left"), async (page) => expect(main(page)).toContainText("How full")],
  owner: [
    async (page) => {
      await press(page, "New weekly departures");
      await press(page, "Harbour walk");
      await press(page, "Mon");
      await press(page, "A time");
      await main(page).getByRole("textbox", { name: "Starts at" }).fill("17:00");
      await press(page, "Add");
      await press(page, /^Make \d+ departures/);
    },
    async (page) => expect(main(page)).toContainText("17:00"),
    async (page) => expect(main(page)).toContainText("Pick a day"),
  ],
};

for (const [id, steps] of Object.entries(PLAY))
  for (const [i, day] of DAYS.entries())
    for (const size of i === 0 ? (["desk", "phone"] as const) : i === 1 ? (["phone"] as const) : (["desk"] as const))
      test(`${id}, played on ${day}, ${size}`, async ({ page }) => {
        test.setTimeout(120_000);
        const said = listen(page);
        await page.setViewportSize(viewport(size));
        await page.goto(demo(`?day=${day}&story=${id}`));
        await drawn(page);
        if (id === "round") await strip(page).getByRole("button", { name: "Show me" }).click();
        for (const [n, play] of steps.entries()) {
          await drawn(page);
          await play(page);
          if (n < steps.length - 1) await next(page);
        }
        await isDone(page);
        await sound(page, said);
        // And once more from the start: nothing of the first time is left.
        await strip(page).getByRole("button", { name: "Another story" }).click();
        await page.getByRole("dialog").locator(`.dm-stories button[aria-current="true"]`).click();
        await drawn(page);
        await expect(strip(page).locator(".dm-dots .on")).toHaveCount(id === "cheese" ? 1 : 0);
      });
