/** `npm run sample`: write the file an operator adds from Adminium. `src/data/sample/sample.test.ts` fails when it is out of date. */
import { writeFileSync } from "node:fs";
import { join } from "node:path";

import { buildSample, SAMPLE_FILE } from "../src/data/sample/index.ts";

const bundle = buildSample();
writeFileSync(join(import.meta.dirname, "..", SAMPLE_FILE), `${JSON.stringify(bundle)}\n`);
console.info(`wrote ${SAMPLE_FILE}: ${String(bundle.tables.length)} tables, ${String(bundle.tables.reduce((n, t) => n + t.rows.length, 0))} rows`);
