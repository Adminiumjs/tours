/**
 * The made-up company as an address asks for it: `?as=jule` puts somebody who works there at the screen (their first name),
 * `?now=2027-06-11T17:05` moves the clock, on the company's wall; `?look=soft` or `poster` gives the guests' page another of its
 * looks; `?with=nothing` is a company on its first evening, `?with=a-draft` one that stopped half way. For looking at a screen;
 * only the sample build carries it.
 */
import { SAMPLE_PEOPLE, SAMPLE_ZONE, sampleWorld } from "../data/sample/index.ts";
import type { World } from "../data/world.ts";
import { instantIn } from "../i18n/format.ts";
import { browserLanguages, keptLanguage, pickLanguage } from "../i18n/locale.ts";
import type { SamplePerson } from "../staff/sample.ts";

export function openWorld(ask: URLSearchParams): World {
  const now = ask.get("now");
  const world = sampleWorld(now === null ? undefined : Date.parse(instantIn(now.slice(0, 10), now.slice(11, 16), SAMPLE_ZONE)), pickLanguage(keptLanguage(), ...browserLanguages()));
  const [look, only] = [ask.get("look"), ask.get("with")];
  if (look !== null) world.rows.get("settings")![0]!["page_look"] = look;
  for (const [ref, rows] of world.rows) if (only === "nothing" || (only === "a-draft" && ["departure_slots", "departures"].includes(ref))) rows.length = 0;
  if (only === "a-draft") for (const program of world.rows.get("programs")!) program["state"] = "draft";
  (window as unknown as { world?: World }).world = world;
  return world;
}
export const personAt = (as: string | null): SamplePerson => SAMPLE_PEOPLE.find((p) => p.name.split(" ")[0]!.toLowerCase() === as?.toLowerCase()) ?? SAMPLE_PEOPLE[0]!;
