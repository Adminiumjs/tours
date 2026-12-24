/** The desk and the money on a real Adminium: selling at the desk, transfers, resellers and their statements. */
import { describe, it } from "vitest";

import { why } from "../testing/company.ts";
import { ENGINES } from "../testing/contract-harness.ts";

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    // `companyOn(engine, "desk-money")` opens a company that is set up, with ports of this file's own.
    it.todo("sells at the desk and by an offer");
    it.todo("settles a month with a reseller");
  });
