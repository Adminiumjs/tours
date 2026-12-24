/** `manifest.json` is what the modules beside this file say: `npm run manifest` writes it. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { manifestText } from "./build.ts";
import { MAIL_WORDS } from "../manifest-words/words.ts";
import { OUTBOX } from "./outbox.ts";
import { ROLES } from "./roles.ts";
import { TABLES } from "./tables.ts";

const manifest = JSON.parse(manifestText()) as Record<string, unknown>;

describe("the manifest", () => {
  it("is up to date", () => {
    expect(readFileSync(join(import.meta.dirname, "..", "..", "manifest.json"), "utf8")).toBe(manifestText());
  });
  it("keeps to what Adminium takes at once: 8 issues, 96 producers, 32 rules", () => {
    expect((manifest["issues"] as unknown[]).length).toBeLessThanOrEqual(8);
    expect(OUTBOX.producers.length).toBeLessThanOrEqual(96);
    expect((manifest["automations"] as unknown[]).length).toBeLessThanOrEqual(32);
  });
  it("says every mail and text in English", () => {
    expect(Object.entries(MAIL_WORDS["en-US"]).filter(([, words]) => (words ?? "").trim() === "")).toEqual([]);
  });
  it("shows a guide no column of money but the rates of their own, and the desk none of a tour's", () => {
    // What a place costs stands on the guests' page.
    const own = { program_prices: ["price"], guides: ["pay_tour", "pay_hour", "pay_guest"], departure_guides: ["pay"] } as Record<string, string[]>;
    for (const [key, spared] of [["guide", own], ["desk", {} as Record<string, string[]>]] as const) {
      const role = ROLES.find((r) => r.key === key)!;
      const limits = role.limits as unknown as Record<string, { readable?: string[] }>;
      for (const table of key === "guide" ? TABLES : TABLES.filter((t) => t.ref === "departures")) {
        if (!role.permissions.includes(`table:@${table.ref}:read`)) continue;
        const money = table.columns.filter((c) => c.type === "money").map((c) => c.ref).filter((c) => !(spared[table.ref] ?? []).includes(c));
        const readable = limits[table.ref]?.readable;
        for (const column of money) expect(readable !== undefined && !readable.includes(column), `${key}: ${table.ref}.${column}`).toBe(true);
      }
    }
  });
});
