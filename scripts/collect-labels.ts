/** `npm run manifest:labels`: put every label the manifest shows into the English file of `translations/manifest`, in order. */
import { writeFileSync } from "node:fs";
import { join } from "node:path";

import { buildManifest } from "../src/manifest/build.ts";
import { asked } from "../src/manifest/labels.ts";

buildManifest();
const labels = asked();
writeFileSync(join(import.meta.dirname, "..", "translations", "manifest", "en-US.json"), `${JSON.stringify(Object.fromEntries(labels.map((label) => [label, label])), null, 2)}\n`);
console.info(`[manifest] ${String(labels.length)} labels`);
