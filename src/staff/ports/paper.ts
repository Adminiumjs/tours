/**
 * What stands on a paper: the add-on Invoices prints the name, address and tax number of its own settings, Offers signs a
 * voucher's mail with its own name and has the address and the tax number at its foot. The company types them here once, and they are handed over whenever they change. The
 * settings keep what was handed over last, so a page knows whether an invoice would carry today's.
 */
import { townOf } from "../../data/address.ts";
import { str, yes, type Row } from "../../data/rows.ts";
import { isMadeUp } from "../../data/sample/made-up.ts";
import { KEY } from "../../manifest/build.ts";
import { refusalOf, type StaffPort } from "../port.ts";

/** What an invoice may not go without. */
export const ON_PAPER = ["name", "street", "city", "tax_id"] as const;
export type OnPaper = (typeof ON_PAPER)[number];
const said = (company: Row, column: string): string => str(company[column])?.trim() ?? "";
export const lackingOnPaper = (company: Row): OnPaper[] => ON_PAPER.filter((c) => said(company, c) === "");
const paperText = (company: Row): string => ON_PAPER.map((c) => said(company, c)).join("\n");
/** The add-on names the German law for a company that charges no VAT, so it is told so of a German one only. */
const smallInGermany = (company: Row): boolean => yes(company["small_trader"]) && said(company, "country").toUpperCase() === "DE";
/** All that was handed over: since 0.1.6 the country too, and whether the company charges no VAT. */
const wholeText = (company: Row): string => [paperText(company), said(company, "country").toUpperCase(), smallInGermany(company) ? "0" : ""].join("\n");
/** What an e-invoice asks for in fields of their own, from what was typed once. */
const seller = (street: string, city: string, country: string, small: boolean): Row => ({ seller_street: street, seller_postcode: townOf(city).postcode, seller_city: townOf(city).town, seller_country: country, small_business: small });
/**
 * Those fields are the add-on's own, and other apps may use it: one is written only while it is empty, or still says what
 * was handed over last.
 */
async function handSeller(port: StaffPort, company: Row, there: Row): Promise<void> {
  const [, street = "", city = "", , country = "", small = ""] = (str(company["paper_as"]) ?? "").split("\n");
  const last = seller(street, city, country, small !== "");
  const next = seller(said(company, "street"), said(company, "city"), said(company, "country").toUpperCase(), smallInGermany(company));
  const free = (c: string) => (typeof next[c] === "boolean" ? yes(there[c]) === last[c] : (str(there[c]) ?? "") === "" || there[c] === last[c]);
  const values = Object.fromEntries(Object.entries(next).filter(([c, v]) => free(c) && v !== (typeof v === "boolean" ? yes(there[c]) : (str(there[c]) ?? ""))));
  if (Object.keys(values).length > 0) await port.call("PUT", "/api/v1/add-ons/invoices/settings", { values });
}
/** What Offers was handed last: its name, and once what stands at the foot of its vouchers. */
const VAT_WORDS: Record<string, string> = { DE: "USt-IdNr.", AT: "UID-Nr.", CH: "MWST-Nr.", FR: "N° TVA", BE: "N° TVA", DK: "CVR-nr.", CZ: "DIČ" };
/** The word before the number, up to 40 characters: a German tax number is no VAT number. */
export const taxWord = (country: string, number: string): string =>
  country === "DE" && !/^DE\s?\d/i.test(number) ? "Steuernummer" : (VAT_WORDS[country] ?? (/^[A-Z]{2}\s?[0-9A-Z]/i.test(number) ? "VAT no." : "Tax no."));
const FOOT = ["address_lines", "tax_name", "tax_number", "foot_from"] as const;
const voucherText = (company: Row): string => said(company, "name") + (lackingOnPaper(company).length === 0 ? "\n+" : "");
/**
 * The company's name goes with every change. The foot is a suggestion, made once and only over one nobody has touched: what
 * the owner writes there is theirs. Somebody faster is told by the refusal, and keeps what they wrote.
 */
async function nameVouchers(port: StaffPort, company: Row): Promise<boolean> {
  const [row] = await port.rows("offers/settings", { limit: 1 });
  if (row === undefined) return false;
  const id = String(row["id"]);
  if (str(row["from_name"]) !== said(company, "name")) await port.update("offers/settings", id, { from_name: said(company, "name") });
  if (lackingOnPaper(company).length > 0 || FOOT.some((c) => str(row[c]) !== null)) return true;
  const foot: Row = { address_lines: `${said(company, "street")}\n${said(company, "city")}`, tax_name: taxWord(said(company, "country"), said(company, "tax_id")), tax_number: said(company, "tax_id"), foot_from: KEY };
  await port.update("offers/settings", id, foot, undefined, Object.fromEntries(FOOT.map((c) => [c, null]))).catch((error: unknown) => {
    if (refusalOf(error)?.status !== 409) throw error;
  });
  return true;
}
/** An invoice made now carries what the settings say now. */
export const paperReady = (company: Row): boolean => lackingOnPaper(company).length === 0 && (str(company["paper_as"]) ?? "").split("\n").slice(0, ON_PAPER.length).join("\n") === paperText(company);

/** The made-up company is loaded; null when Adminium does not say so to this person. */
export const readSample = async (port: StaffPort): Promise<boolean | null> =>
  port.source === "sample" ? null : port.call<{ loaded?: boolean }>("GET", "/api/v1/apps/tours/sample-data").then((r) => r.loaded ?? null, () => null);

/**
 * Hands over what differs. An add-on that is not there, or says no, is asked again the next time. Nothing while the made-up
 * company is loaded: its settings would count as changed by their owner, and stay when it is taken away.
 */
export async function handOver(port: StaffPort, company: Row): Promise<Row> {
  if (port.source === "sample" || str(company["id"]) === null || !port.me().can("settings", "update") || isMadeUp(company)) return company;
  const invoices = port.addOns().includes("invoices") && lackingOnPaper(company).length === 0 && str(company["paper_as"]) !== wholeText(company);
  const offers = port.addOns().includes("offers") && said(company, "name") !== "" && str(company["voucher_as"]) !== voucherText(company);
  if ((!invoices && !offers) || (await readSample(port)) === true) return company;
  const patch: Row = {};
  if (invoices)
    await port
      .call("PUT", "/api/v1/add-ons/invoices/settings", { values: { business_name: said(company, "name"), business_lines: [said(company, "street"), said(company, "city")], tax_number: said(company, "tax_id") } })
      .then((now) => handSeller(port, company, (now as { values?: Row }).values ?? {}))
      .then(() => (patch["paper_as"] = wholeText(company)), () => undefined);
  if (offers)
    await nameVouchers(port, company).then((there) => (there ? (patch["voucher_as"] = voucherText(company)) : undefined), () => undefined);
  return Object.keys(patch).length === 0 ? company : port.update("settings", String(company["id"]), patch);
}
