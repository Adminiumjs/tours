/**
 * The made-up company as an address asks for it: `?as=jule` puts somebody who works there at the screen (their first name),
 * `?now=2027-06-11T17:05` moves the clock, on the company's wall. For looking at a screen; only the sample build carries it.
 */
import { SAMPLE_PEOPLE, SAMPLE_ZONE, sampleWorld } from "../data/sample/index.ts";
import type { World } from "../data/world.ts";
import { instantIn } from "../i18n/format.ts";
import { browserLanguages, keptLanguage, pickLanguage } from "../i18n/locale.ts";
import type { SamplePerson } from "../staff/sample.ts";

export function openWorld(ask: URLSearchParams): World {
  const now = ask.get("now");
  const world = sampleWorld(now === null ? undefined : Date.parse(instantIn(now.slice(0, 10), now.slice(11, 16), SAMPLE_ZONE)), pickLanguage(keptLanguage(), ...browserLanguages()));
  (window as unknown as { world?: World }).world = world;
  return world;
}
export const personAt = (as: string | null): SamplePerson => SAMPLE_PEOPLE.find((p) => p.name.split(" ")[0]!.toLowerCase() === as?.toLowerCase()) ?? SAMPLE_PEOPLE[0]!;
