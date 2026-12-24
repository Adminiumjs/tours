/** The contract tests run without the app's own build around them: they need the manifest, the sample and a server. */
import { defineConfig } from "vitest/config";

export default defineConfig({ test: { include: ["src/contract/**/*.test.ts"], testTimeout: 60_000, hookTimeout: 600_000 } });
