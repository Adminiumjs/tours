/**
 * The page's skin contract, held: `public/skin-contract.json` says what the page's own code draws, the manifest names it, a
 * released one is never changed.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { contractProblems, parseContract, screenKindOf, type SkinContract } from "@adminiumjs/skin-kit";
import { assertAdditive, checkSkin, contractConformance } from "@adminiumjs/skin-kit/testing";
import { describe, expect, it } from "vitest";

import { Coffee } from "lucide-react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ICONS } from "../components/icons.ts";
import { LOOKS } from "../data/public/port.ts";
import { buildManifest, KEY } from "../manifest/build.ts";
import { SURFACE_NAV, SURFACE_PARAMS, type CustomerView } from "../surface-nav.ts";
import { WORDS } from "./kit.tsx";
import { FREE_VIEWS, HOST_IDS, REQUIRED_HOSTS, RULES_SLOTS, SLOT_HOSTS, SLOT_IDS, SLOT_PROPS } from "./props.ts";
import { hrefOfRoute, ROUTE_IDS } from "./routes.ts";

const root = join(import.meta.dirname, "..", "..");
const read = <T,>(path: string): T => JSON.parse(readFileSync(join(root, path), "utf8")) as T;
const contract = read<SkinContract>("public/skin-contract.json");
const VIEWS = [...new Set([...SURFACE_NAV, ...SURFACE_PARAMS].filter((e) => e.side === "customer").map((e) => e.view as CustomerView))];

describe("the skin contract", () => {
  it("is one the kit reads, for this app", () => {
    expect(contractProblems(contract)).toEqual([]);
    expect(parseContract(contract)).toMatchObject({ app: KEY, contract: "1.0", kit: "1.3" });
  });
  it("names what the page's own code draws", () => {
    expect(
      contractConformance(contract, {
        slots: SLOT_IDS, hosts: HOST_IDS, slotHosts: SLOT_HOSTS as Record<string, readonly string[]>, rulesSlots: RULES_SLOTS, routes: ROUTE_IDS, icons: Object.keys(ICONS),
        words: Object.fromEntries(SLOT_IDS.map((id) => [id, Object.keys(WORDS[id]((key) => key))])), views: VIEWS, free: FREE_VIEWS,
      }),
    ).toEqual([]);
    for (const id of SLOT_IDS) expect(Object.keys(contract.slots[id]!.props).sort(), id).toEqual([...SLOT_PROPS[id]].sort());
    expect(contract.slots["header"]!.requiredHosts).toEqual(REQUIRED_HOSTS);
    expect(contract.looks?.map((l) => l.id)).toEqual(LOOKS);
  });
  it("draws a plain cup for the old name \"wine\", never a wine glass", () => {
    expect(renderToStaticMarkup(createElement(ICONS.wine))).toBe(renderToStaticMarkup(createElement(Coffee)));
  });
  it("leaves the legal pages the page's own, and a screen it was never told of too", () => {
    expect([...contract.screens.rules, ...FREE_VIEWS].sort()).toEqual([...VIEWS].sort());
    for (const view of ["legal", "a-screen-of-next-year"]) expect(screenKindOf(contract, view, FREE_VIEWS), view).toBe("rules");
  });
  it("opens a page of the company's for every route, and none for another", () => {
    for (const route of ROUTE_IDS) expect(hrefOfRoute(route), route).toMatch(/^\//);
    for (const bad of ["toString", "https://elsewhere.example", "legal", ""]) expect(hrefOfRoute(bad), bad).toBeNull();
  });
  it("is released as it is, and only grows within a major", () => {
    expect(read(`skin-contracts/${contract.contract}.json`)).toEqual(contract);
    for (const file of readdirSync(join(root, "skin-contracts"))) expect(() => assertAdditive(read<SkinContract>(join("skin-contracts", file)), contract), file).not.toThrow();
  });
  it("is the one the manifest says the customers' side speaks", () => {
    const sides = (buildManifest() as unknown as { frontends: { side: string; skin?: unknown }[] }).frontends;
    expect(sides.map((s) => [s.side, s.skin])).toEqual([["staff", undefined], ["customer", { contract: "1.0" }]]);
  });
});

describe("the example skin", () => {
  const files = read<{ addOn: { skin: { assets: string[] } } }>("skins/harbour/manifest.json").addOn.skin.assets;
  type Drawing = { slots: Record<string, { c: { c?: unknown[] }[] }> };
  const harbour = () => read<Drawing>("skins/harbour/skin.json");
  it("fits", () => {
    expect(checkSkin(contract, harbour(), files).problems).toEqual([]);
  });
  it("is not worn without a way to one's own language, or with a link the page does not know", () => {
    const mute = harbour();
    mute.slots["header"]!.c[0]!.c = mute.slots["header"]!.c[0]!.c!.filter((x) => (x as { t: string }).t !== "host");
    expect(checkSkin(contract, mute, files).problems).not.toEqual([]);
    const lost = harbour();
    lost.slots["header"]!.c[0]!.c!.push({ t: "link", to: "elsewhere", text: "x" });
    expect(checkSkin(contract, lost, files).problems).not.toEqual([]);
  });
});
