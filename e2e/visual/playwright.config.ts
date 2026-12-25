/**
 * The made-up company in a real browser: the shared parts on one page and the frame around the screens, swept by axe
 * (`parts.visual.ts`), the pages for guests in the company's three looks, the pages of those who work there, and the demo with
 * its stories. Pictures are compared on Linux alone (`--grep-invert demo` elsewhere): each system draws letters its own way.
 *
 *   npm run build && npm run visual
 */
import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env["VISUAL_PORT"] ?? 5379);

export default defineConfig({
  testDir: ".",
  // Not `.spec.ts`: vitest collects those.
  testMatch: /\.visual\.ts$/,
  snapshotPathTemplate: "{testDir}/__screenshots__/{platform}/{arg}{ext}",
  outputDir: "../../test-results/visual",
  fullyParallel: true,
  forbidOnly: !!process.env["CI"],
  retries: 0,
  workers: process.env["CI"] ? 2 : 3,
  timeout: 60_000,
  reporter: [["list"], ["html", { open: "never", outputFolder: "../../playwright-report" }]],
  // Smoothing of letters only. Counted in pixels, not as a share of the page: on a long page one lost line is under 0.2 %.
  expect: { toHaveScreenshot: { maxDiffPixels: 60, threshold: 0.2, animations: "disabled", caret: "hide", scale: "css" } },
  use: { ...devices["Desktop Chrome"], baseURL: `http://127.0.0.1:${String(PORT)}/`, contextOptions: { reducedMotion: "reduce" }, timezoneId: "Europe/Berlin", deviceScaleFactor: 1, trace: "retain-on-failure" },
  projects: [{ name: "chromium" }],
  webServer: [
    { command: `npx vite preview --host 127.0.0.1 --strictPort --port ${String(PORT)}`, cwd: "../..", url: `http://127.0.0.1:${String(PORT)}/`, reuseExistingServer: !process.env["CI"], timeout: 30_000 },
    {
      command: `npx vite build --base=/demo/tours/app/ --outDir dist-demo --logLevel error && npx vite preview --base=/demo/tours/app/ --outDir dist-demo --host 127.0.0.1 --strictPort --port ${String(PORT + 1)}`,
      cwd: "../..", url: `http://127.0.0.1:${String(PORT + 1)}/demo/tours/app/`, reuseExistingServer: !process.env["CI"], timeout: 120_000,
    },
  ],
});
