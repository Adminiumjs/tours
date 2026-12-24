/** Every shared part on one page, and each stub of a screen in its frame: swept in light and dark, English, German and Arabic, on a phone and a desk. */
import { expect, test } from "@playwright/test";

import { drawn, listen, sound, viewport, type Scheme, type Size } from "./look.ts";

const LOOKS = [["light", "en-US"], ["dark", "en-US"], ["light", "de-DE"], ["dark", "de-DE"], ["light", "ar-EG"], ["dark", "ar-EG"]] as const satisfies readonly (readonly [Scheme, string])[];
for (const [scheme, lang] of LOOKS)
  for (const size of ["desk", "phone"] as const satisfies readonly Size[])
    test(`the shared parts, ${scheme}, ${lang}, ${size}`, async ({ page }) => {
      const said = listen(page);
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize(viewport(size));
      await page.goto(`/?parts&theme=${scheme}&lang=${lang}`);
      await drawn(page);
      await sound(page, said);
      await expect(page.locator("[dir]").first()).toHaveAttribute("dir", lang === "ar-EG" ? "rtl" : "ltr");
      await page.screenshot({ path: `test-results/parts/${scheme}-${lang}-${size}.png`, fullPage: true });
    });

const STAFF = { ina: ["/today", "/set-up", "/settings"], ole: ["/week", "/tours", "/to-decide"], mats: ["/desk"], frauke: ["/profit"], jule: ["/my-tours"] } as const;
for (const [who, paths] of Object.entries(STAFF))
  for (const size of ["desk", "phone"] as const)
    test(`the frame as ${who}, ${size}`, async ({ page }) => {
      const said = listen(page);
      await page.setViewportSize(viewport(size));
      for (const path of paths) {
        await page.goto(`${path}?side=staff&as=${who}`);
        await drawn(page);
        await expect(page.locator("main h1")).toHaveCount(1);
        await sound(page, said);
      }
    });
test("the page for guests, phone", async ({ page }) => {
  const said = listen(page);
  await page.setViewportSize(viewport("phone"));
  for (const path of ["/", "/tour/harbour-walk", "/legal/privacy", "/mine"]) {
    await page.goto(path);
    await drawn(page);
    await sound(page, said);
  }
});
test("photos are made smaller before they are kept", async ({ page }) => {
  await page.goto("/?parts");
  await drawn(page);
  const png = await page.evaluate(() => {
    const c = document.createElement("canvas");
    [c.width, c.height] = [4000, 3000];
    const g = c.getContext("2d")!;
    for (let i = 0; i < 4000; i += 40) { g.fillStyle = `hsl(${String(i % 360)} 60% 50%)`; g.fillRect(i, 0, 40, 3000); }
    return c.toDataURL("image/jpeg", 0.95).split(",")[1]!;
  });
  await page.setInputFiles("input[type=file]", { name: "deck.jpg", mimeType: "image/jpeg", buffer: Buffer.from(png, "base64") });
  const photo = page.locator(".shots img");
  await expect(photo).toHaveCount(1);
  await expect.poll(() => photo.evaluate((img: HTMLImageElement) => Math.max(img.naturalWidth, img.naturalHeight))).toBe(2048);
});
