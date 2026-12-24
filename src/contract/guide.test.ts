/** A guide's day on a real Adminium: their tours, the list, the count, notes and pay. */
import { describe, it } from "vitest";

import { why } from "../testing/company.ts";
import { ENGINES } from "../testing/contract-harness.ts";

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    // `companyOn(engine, "guide")` opens a company that is set up, with ports of this file's own.
    it.todo("reads the list as it is on the phone");
    it.todo("scans a ticket and counts the party in");
  });
