/** What Adminium does by itself must not undo what somebody decided a moment before. */
import { describe, expect, it } from "vitest";

import { AUTOMATIONS } from "./automations.ts";

interface Step { kind: string; condition?: unknown; action?: { kind: string } }
interface Rule { key: string; trigger: { kind: string; forEach?: { where: unknown[] } }; graph: { nodes: Step[] } }
const RULES = AUTOMATIONS as unknown as Rule[];

describe("a rule by the clock", () => {
  // Its rows are found at the tick and written a moment later. From where these three find a row late, their move is still a listed one.
  it.each(["call-off-by-itself", "call-off-guests", "ask-suppliers"])("looks again before it acts: %s", (key) => {
    const one = RULES.find((r) => r.key === key)!;
    expect(one.trigger.kind).toBe("schedule");
    expect(one.graph.nodes.map((n) => n.kind)).toEqual(["trigger", "condition", "action"]);
    expect(one.trigger.forEach!.where).toContainEqual(one.graph.nodes[1]!.condition);
  });
});
