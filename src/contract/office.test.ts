/** The office on a real Adminium: programs, the week, single tours, suppliers and requests. */
import { describe, it } from "vitest";

import { why } from "../testing/company.ts";
import { ENGINES } from "../testing/contract-harness.ts";

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    // `companyOn(engine, "office")` opens a company that is set up, with ports of this file's own.
    it.todo("plans a week and changes one day of it");
    it.todo("asks a supplier and hears back");
    it.todo("answers a request with an offer");
  });
