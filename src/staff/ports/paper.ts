/**
 * What stands on a paper: the add-on Invoices prints the name, address and tax number of its own settings, Offers signs a
 * voucher's mail with its own name. The company types them here once, and they are handed over whenever they change. The
 * settings keep what was handed over last, so a page knows whether an invoice would carry today's.
 */
import { str, type Row } from "../../data/rows.ts";
import { isMadeUp } from "../../data/sample/made-up.ts";
import type { StaffPort } from "../port.ts";

/** What an invoice may not go without. */
export const ON_PAPER = ["name", "street", "city", "tax_id"] as const;
export type OnPaper = (typeof ON_PAPER)[number];
const said = (company: Row, column: string): string => str(company[column])?.trim() ?? "";
export const lackingOnPaper = (company: Row): OnPaper[] => ON_PAPER.filter((c) => said(company, c) === "");
const paperText = (company: Row): string => ON_PAPER.map((c) => said(company, c)).join("\n");
/** An invoice made now carries what the settings say now. */
export const paperReady = (company: Row): boolean => lackingOnPaper(company).length === 0 && str(company["paper_as"]) === paperText(company);

/** The made-up company is loaded; null when Adminium does not say so to this person. */
export const readSample = async (port: StaffPort): Promise<boolean | null> =>
  port.source === "sample" ? null : port.call<{ loaded?: boolean }>("GET", "/api/v1/apps/tours/sample-data").then((r) => r.loaded ?? null, () => null);

/**
 * Hands over what differs. An add-on that is not there, or says no, is asked again the next time. Nothing while the made-up
 * company is loaded: its settings would count as changed by their owner, and stay when it is taken away.
 */
export async function handOver(port: StaffPort, company: Row): Promise<Row> {
  if (port.source === "sample" || str(company["id"]) === null || !port.me().can("settings", "update") || isMadeUp(company)) return company;
  const invoices = port.addOns().includes("invoices") && lackingOnPaper(company).length === 0 && !paperReady(company);
  const offers = port.addOns().includes("offers") && said(company, "name") !== "" && str(company["voucher_as"]) !== said(company, "name");
  if ((!invoices && !offers) || (await readSample(port)) === true) return company;
  const patch: Row = {};
  if (invoices)
    await port
      .call("PUT", "/api/v1/add-ons/invoices/settings", { values: { business_name: said(company, "name"), business_lines: [said(company, "street"), said(company, "city")], tax_number: said(company, "tax_id") } })
      .then(() => (patch["paper_as"] = paperText(company)), () => undefined);
  if (offers)
    await port
      .rows("offers/settings", { limit: 1 })
      .then(([row]) => (row === undefined ? null : port.update("offers/settings", String(row["id"]), { from_name: said(company, "name") })))
      .then((row) => (row === null ? undefined : (patch["voucher_as"] = said(company, "name"))), () => undefined);
  return Object.keys(patch).length === 0 ? company : port.update("settings", String(company["id"]), patch);
}
