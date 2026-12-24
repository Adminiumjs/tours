/** The page for guests on a real Adminium: from the tours to a booking of their own, moved, cancelled, or chosen for after a call-off. */
import { describe, it } from "vitest";

import { why } from "../testing/company.ts";
import { ENGINES } from "../testing/contract-harness.ts";

for (const [engine, there] of ENGINES)
  describe.skipIf(why !== null || !there)(engine, () => {
    // `companyOn(engine, "guest")` opens a company that is set up, with ports of this file's own.
    it.todo("finds the tours, books a party and pays");
    it.todo("moves the booking and cancels it by its private link");
    it.todo("chooses after a call-off");
  });
