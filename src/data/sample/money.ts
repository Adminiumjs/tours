/** The rows of the desk and of the money beside the tours: the resellers. Their statement and an offer that waits for its transfer go here. */
import type { Sample } from "./maker.ts";

export function moneyRows(s: Sample): void {
  s.add("resellers", { name: "Hotel Hafenblick", kind: "hotel", email: "hafenblick@example.com", language: "de-DE", code: "HAFEN", terms: "percent", percent: 12 }, "reseller:hafenblick");
  s.add("resellers", { name: "Tourist office Kiel", kind: "tourist_office", email: "tourist.office@example.com", language: "de-DE", code: "KIEL", terms: "percent", percent: 15 }, "reseller:office");
}
