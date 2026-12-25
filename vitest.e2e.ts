/** Whole days of the company in real browsers on a real Adminium: `npm run build:surface` first, then `npm run e2e`. */
import { defineConfig } from "vitest/config";

export default defineConfig({ test: { include: ["e2e/days/**/*.day.ts"], env: { CONTRACT_PAGES: "1" }, bail: 1, testTimeout: 300_000, hookTimeout: 600_000 } });
