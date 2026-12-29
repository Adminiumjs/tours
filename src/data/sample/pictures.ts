/** The made-up company has drawings where a real one has photographs, by a tour's address and a meeting point's name. */
import fjord from "../public/pics/fjord.svg";
import pier from "../public/pics/pier.svg";
import quay from "../public/pics/quay.svg";
import tabletop from "../public/pics/table.svg";
import type { Row } from "../rows.ts";
import { PLACES } from "./words.ts";

const DRAWN: Record<string, string> = {
  "harbour-walk": quay, "fjord-trip": fjord, "cheese-and-juice": tabletop,
  ...Object.fromEntries(([[PLACES.clock, quay], [PLACES.pier, pier], [PLACES.cellar, tabletop]] as const).flatMap(([place, picture]) => Object.values(place.name.texts).map((name) => [name, picture]))),
};
/** Puts them where nobody has put a picture. */
export function drawInto(rows: ReadonlyMap<string, Row[]>): void {
  for (const table of ["programs", "meeting_points"]) for (const row of rows.get(table) ?? []) row["photo"] ??= DRAWN[String(row["slug"] ?? row["name"])] ?? null;
}
/** A drawing has its whole address already; what somebody put in is one of the page's own files. */
export const fileOf = (ref: string): string => (/^(\/|data:|blob:|https?:)/.test(ref) ? ref : `${import.meta.env.BASE_URL}${ref}`);
