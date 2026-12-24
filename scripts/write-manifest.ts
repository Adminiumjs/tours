/**
 * `npm run manifest`: re-write `manifest.json` from `src/manifest/`.
 *
 * `--draft` writes it even while some labels are untranslated (shown in English),
 * for checking a change against the validator before its words are in; the
 * drift test never accepts a draft.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";

import { buildManifest, manifestText } from "../src/manifest/build.ts";
import { unwritten } from "../src/manifest/labels.ts";

const draft = process.argv.includes("--draft");
const file = join(import.meta.dirname, "..", "manifest.json");
if (draft) {
  writeFileSync(file, `${JSON.stringify(buildManifest(), null, 2)}\n`);
  const missing = unwritten();
  console.info(`[manifest] wrote a DRAFT: ${String(missing.length)} labels without words`);
} else {
  writeFileSync(file, manifestText());
  console.info("[manifest] wrote manifest.json");
}
