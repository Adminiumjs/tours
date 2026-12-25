/**
 * The pages themselves, on the made-up company: what a guest walks through, in each of the company's three looks; the guide's
 * phone; and the pages of figures and of set-up. Every picture is of the same minute of the same day.
 */
import { expect, test, type Page } from "@playwright/test";

import { drawn, holdClock, listen, sound, viewport, type Scheme, type Size } from "./look.ts";

interface World { rows: Map<string, Record<string, unknown>[]> }
/** What stands in a row of the made-up company: its address is asked of the company, so no test knows a number. */
async function ask(page: Page, look: string, table: "bookings" | "departures", fits: Record<string, string>, column: string): Promise<string> {
  await page.goto(`/?look=${look}`);
  await drawn(page);
  return page.evaluate(([ref, want, take]) => {
    const { world } = window as unknown as { world: World };
    const row = world.rows.get(ref)!.find((r) => Object.entries(want).every(([k, v]) => String(r[k]).startsWith(v)));
    if (row === undefined) throw new Error(`no ${ref} with ${JSON.stringify(want)}`);
    return String(row[take]);
  }, [table, fits, column] as const);
}
const linkOf = (page: Page, look: string, name: string, state = "") => ask(page, look, "bookings", { buyer_name: name, state }, "link_token");

async function picture(page: Page, name: string, said: readonly string[], whole = true): Promise<void> {
  await drawn(page);
  await sound(page, said);
  await expect.soft(page).toHaveScreenshot(`${name}.png`, { fullPage: whole });
}

const press = (page: Page, name: string | RegExp) => page.getByRole("main").getByRole("button", { name }).first().click();
/** What a guest walks through: how each page is reached. */
const GUEST: Record<string, (page: Page, look: string) => Promise<void>> = {
  tour: async (page, look) => {
    await page.goto(`/tour/fjord-trip?look=${look}`);
    await drawn(page);
    await press(page, /^Sat 19 Jun/);
    await press(page, /^11:00/);
  },
  "book-party": async (page, look) => {
    await GUEST["tour"]!(page, look);
    await press(page, "Choose who comes");
    for (const kind of ["Adult", "Adult", "Child 6 to 14"]) await press(page, `One more: ${kind}`);
  },
  "book-who": async (page, look) => {
    await GUEST["book-party"]!(page, look);
    await press(page, /^Go on/);
    await page.getByRole("main").getByRole("textbox", { name: "Name" }).fill("Maja Lind");
    await page.getByRole("main").getByRole("textbox", { name: "Mail" }).fill("maja.lind@example.com");
  },
  booking: async (page, look) => void (await page.goto(`/b?look=${look}#${await linkOf(page, look, "Maja Lind")}`)),
  move: async (page, look) => void (await page.goto(`/b/move?look=${look}#${await linkOf(page, look, "Maja Lind")}`)),
  cancel: async (page, look) => void (await page.goto(`/b/cancel?look=${look}#${await linkOf(page, look, "Maja Lind")}`)),
  offer: async (page, look) => void (await page.goto(`/b/offer?look=${look}#${await linkOf(page, look, "Rike Sommer", "offered")}`)),
  choose: async (page, look) => void (await page.goto(`/b/choose?look=${look}#${await linkOf(page, look, "Ines Falk")}`)),
};
/** What each of them says: a page that only tells that a link has ended is a picture too. */
const SAYS: Record<string, string> = {
  tour: "Choose who comes", "book-party": "Who comes?", "book-who": "Who is booking?", booking: "Show the code", move: "Pick a new day", cancel: "€127.00 comes back", offer: "Book and pay €254.00", choose: "What would you like?",
};
/** Each page on a phone and on a desk, in light and in dark, and in each look: three pictures that hold every one of them. */
const LOOKS = [["line", "light", "phone"], ["soft", "dark", "phone"], ["poster", "light", "desk"]] as const satisfies readonly (readonly [string, Scheme, Size])[];
for (const [name, open] of Object.entries(GUEST))
  for (const [look, colorScheme, size] of LOOKS)
    test.describe(() => {
      test.use({ locale: "en-US", colorScheme, viewport: viewport(size) });
      test(`guest: ${name}, ${look}, ${colorScheme}, ${size}`, async ({ page }) => {
        const said = listen(page);
        await holdClock(page);
        await open(page, look);
        await expect(page.locator("main")).toContainText(SAYS[name]!);
        await picture(page, `guest-${name}-${look}`, said);
      });
    });

/** Whose page, under which address, on what. */
const STAFF: readonly (readonly [name: string, who: string, path: string, size: Size, more?: string])[] = [
  ["guest-list", "tarek", "guest-list/", "phone"],
  ["scan", "tarek", "scan/", "phone"],
  ["my-tours", "jule", "my-tours", "phone"],
  ["profit", "frauke", "profit", "desk"],
  ["profit", "frauke", "profit", "phone"],
  ["reports-early", "frauke", "reports", "desk"],
  ["today", "ole", "today", "desk"],
  ["today-empty", "ina", "today", "desk", "with=nothing"],
  ["set-up-empty", "ina", "set-up", "desk", "with=nothing"],
  ["set-up-half-way", "ina", "set-up", "phone", "with=a-draft"],
  ["set-up-ready", "ina", "set-up", "desk"],
  ["settings-times", "ina", "settings/times", "desk"],
  ["settings-website", "ina", "settings/website", "desk"],
  ["meeting-points", "ole", "meeting-points", "desk"],
];
STAFF.forEach(([name, who, path, size, more = ""], i) =>
  test.describe(() => {
    test.use({ locale: "en-US", colorScheme: i % 3 === 2 ? "dark" : "light", viewport: viewport(size) });
    test(`staff: ${name} as ${who}, ${size}`, async ({ page }) => {
      const said = listen(page);
      await holdClock(page);
      const id = path.endsWith("/") ? await ask(page, "line", "departures", { starts_at: "2027-06-11T08:00" }, "id") : "";
      await page.goto(`/${path}${id}?side=staff&as=${who}${more === "" ? "" : `&${more}`}`);
      await drawn(page);
      if (name === "scan") {
        await page.getByRole("button", { name: /^Type/ }).first().click();
        await page.getByRole("textbox").first().waitFor();
      }
      await picture(page, `staff-${name}-${size}`, said);
    });
  }),
);
