/**
 * `manifest.json`, assembled from the modules beside this file: the tables and their rules, the pages, the roles and the
 * public doors. The file is checked in; `drift.test.ts` fails when it and the modules disagree.
 */
import { SAMPLE_FILE } from "../data/sample/file.ts";
import { TEAM } from "../data/sample/team.ts";
import { emailTemplates } from "../manifest-words/emails.ts";
import { textTemplates } from "../manifest-words/texts.ts";
import { ADD_ONS, MODULES } from "./add-ons.ts";
import { AUTOMATIONS } from "./automations.ts";
import { BOOKS, DOCUMENTS } from "./documents.ts";
import { ISSUES } from "./issues.ts";
import { l, unwritten } from "./labels.ts";
import { OUTBOX } from "./outbox.ts";
import { NAV_GROUPS, pages } from "./pages.ts";
import { PAYMENTS } from "./payments.ts";
import { PEOPLE } from "./people.ts";
import { POINTS } from "./points.ts";
import { PUBLIC_ACCESS, PUBLIC_KEYS } from "./public.ts";
import { RECORD_CLASSES } from "./record-classes.ts";
import { ROLES } from "./roles.ts";
import { TABLES } from "./tables.ts";

export const KEY = "tours";
export const VERSION = "0.1.6";
/** The Adminium release that first reads everything below; the validator's pin moves with it. */
export const MIN_ADMINIUM = "0.4.33";
/** What a company's own skin package is written for: `public/skin-contract.json`, served beside the guest page. */
export const SKIN_CONTRACT = "1.0";

const LEGAL = {
  kinds: ["legal_notice", "privacy", "terms", "accessibility"],
  identity: { table: "settings", name: "name", address: ["street", "city"], email: "email", phone: "phone" },
};
const ENV = {
  VITE_ADMINIUM_API_BASE_URL: { required: false, example: "https://admin.example.com" },
  VITE_ADMINIUM_PUBLISHABLE_KEY: { required: false, example: "adm_pub_..." },
};

export function buildManifest(): Record<string, unknown> {
  return {
    kind: "app",
    manifestVersion: 1,
    key: KEY,
    name: "Tours",
    version: VERSION,
    publisher: { id: "adminium", name: "Adminium", url: "https://adminium.dev" },
    license: "MIT",
    description: {
      key: "mft.tours.desc",
      fallback: "For companies that lead people on day tours: departures from a weekly plan, booking and payment online, guides, boats and suppliers, a guest list on the phone, call-offs with a fair choice for every guest, and what each tour leaves over, on your own database.",
    },
    categories: ["commerce", "operations"],
    compatibility: { minAdminiumVersion: MIN_ADMINIUM, engines: ["sqlite", "postgres", "mysql"] },
    capabilities: ["email-delivery"],
    frontends: [
      { side: "staff", kind: "spa", entry: "index.html", env: ENV, placement: "internal", instances: true, routes: { today: "/today" }, records: { departures: "/departures/{id}", bookings: "/booking/{id}", programs: "/tour/{id}", requests: "/requests/{id}", suppliers: "/suppliers/{id}", guides: "/guides/{id}" } },
      { side: "customer", kind: "spa", entry: "index.html", env: ENV, instances: true, routes: { list: "/", tour: "/tour", book: "/book", request: "/request", booking: "/b", supplier: "/part", waiting: "/waiting", mine: "/mine" }, embed: { paths: ["/", "/tour", "/book"], modes: ["inline"] }, skin: { contract: SKIN_CONTRACT } },
    ],
    navGroups: NAV_GROUPS,
    addOns: ADD_ONS,
    modules: MODULES,
    requiredSchema: { prefixed: true, tables: TABLES },
    pages: pages(),
    roles: ROLES,
    people: PEOPLE,
    recordClasses: RECORD_CLASSES,
    publicKeys: PUBLIC_KEYS,
    publicAccess: PUBLIC_ACCESS,
    payments: PAYMENTS,
    documents: DOCUMENTS,
    books: BOOKS,
    issues: ISSUES,
    legal: LEGAL,
    points: POINTS,
    outbox: OUTBOX,
    emailTemplates: emailTemplates(l),
    textTemplates: textTemplates(l),
    textReplies: "on",
    automations: AUTOMATIONS,
    sampleData: { file: SAMPLE_FILE, people: TEAM },
  };
}

/** The manifest as it is checked in: every label in the languages that are written; one still open is left out, and Adminium shows English. */
export function manifestText(): string {
  const text = `${JSON.stringify(buildManifest(), null, 2)}\n`;
  const missing = unwritten();
  if (missing.length > 0) throw new Error(`these labels are not in translations/manifest:\n  ${missing.join("\n  ")}`);
  return text;
}
/** The manifest while some words are missing: to try a change, and never checked in. */
export const draftText = (): string => `${JSON.stringify(buildManifest(), null, 2)}\n`;
