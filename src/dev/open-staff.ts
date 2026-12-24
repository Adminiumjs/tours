/** The staff side of the made-up company: `?side=staff&as=<first name>`, and `&factor` for a role without its second factor. */
import { sampleStaff } from "../staff/sample.ts";
import { staff } from "../staff/state.ts";
import { openWorld, personAt } from "./open-world.ts";

export async function openStaffSample(ask: URLSearchParams): Promise<void> {
  const port = sampleStaff(openWorld(ask), { ...personAt(ask.get("as")), secondFactorNeeded: ask.has("factor") });
  staff.set({ port });
  await (await import("../staff/enter.ts")).enter(port);
}
