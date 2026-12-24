/** Where this page is served, read from the address on show: everything before the first word of a screen's own. */
import { CUSTOMER_NAV } from "../../app/address.ts";

const WORDS = [...new Set([...CUSTOMER_NAV.map((e) => e.path.split("/")[0]!), "legal"])].filter((w) => w !== "");
export function baseOf(pathname: string): string {
  const at = pathname.replace(new RegExp(`(^|/)(${WORDS.join("|")})(/.*)?$`), "$1").replace(/index\.html$/, "");
  return at.endsWith("/") ? at : `${at}/`;
}
