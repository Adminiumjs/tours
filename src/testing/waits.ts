/**
 * A test of something the released Adminium cannot do yet: it stands beside the others, is skipped, and says what it waits for.
 * `CONTRACT_WAITING=parts-with-departure` (or `all`) runs it against an Adminium that can.
 */
import type { it as It } from "vitest";

import { PENDING, type Pending } from "../manifest/pending.ts";

export type Waiting = Pending["id"];
const asked = (process.env["CONTRACT_WAITING"] ?? "").split(",");
export function waitsFor(what: Waiting, it: typeof It, name: string, test: () => Promise<void>): void {
  if (asked.includes("all") || asked.includes(what)) it(name, test);
  else it.skip(`${name} (waits: ${PENDING.find((p) => p.id === what)!.what})`, test);
}
