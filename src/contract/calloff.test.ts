/** Called off, on a real Adminium: too few guests, several tours at once, what the guests chose, what is still owed. */
import { describe, it } from "vitest";

import { why } from "../testing/company.ts";
import { ENGINES } from "../testing/contract-harness.ts";

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    // `companyOn(engine, "calloff")` opens a company that is set up, with ports of this file's own.
    it.todo("calls several tours off and follows the answers");
    it.todo("offers a free place to whoever waits");
  });
