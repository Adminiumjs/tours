/** Profit, reports and the set-up on a real Adminium. */
import { describe, it } from "vitest";

import { why } from "../testing/company.ts";
import { ENGINES } from "../testing/contract-harness.ts";

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    // `companyOn(engine, "figures")` opens a company that is set up, with ports of this file's own.
    it.todo("says what each tour left over");
    it.todo("takes a new company through its set-up");
  });
