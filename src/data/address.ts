/** An address in the parts an invoice asks for, also where it was typed in one piece. */
import { str, type Row } from "./rows.ts";

export interface Address { street: string; postcode: string; town: string }
/** "24103 Kiel", "1012 AB Amsterdam", "110 00 Praha": a postcode before its town. Where there is none to be sure of, all of it is the town. */
export function townOf(line: string): { postcode: string; town: string } {
  const m = /^((?:[A-Z]{1,2}-)?(?:\d{4} ?[A-Z]{2}(?=\s)|\d{2}-\d{3}|\d{3} \d{2}(?=\s)|\d{3,6}))\s+(\S.*)$/.exec(line.trim());
  return m === null ? { postcode: "", town: line.trim() } : { postcode: m[1]!, town: m[2]! };
}
/** An address from before, in one piece: "Am Kai 4, 24103 Kiel". Where its end is no postcode with a town, all of it stays in the street. */
function inParts(address: string): Address {
  const pieces = address.split(/\s*[\n,]\s*/).filter((x) => x !== "");
  const { postcode, town } = townOf(pieces.at(-1) ?? "");
  return postcode === "" || pieces.length < 2 ? { street: pieces.join(" "), postcode: "", town: "" } : { street: pieces.slice(0, -1).join(" "), postcode, town };
}
/** Where the guest's invoice goes: its parts, or what was typed before there were any. */
export function addressOf(booking: Row): Address {
  const [street, postcode, town] = (["street", "postcode", "town"] as const).map((c) => str(booking[c])?.trim() ?? "") as [string, string, string];
  return street + postcode + town === "" ? inParts(str(booking["address"])?.trim() ?? "") : { street, postcode, town };
}
