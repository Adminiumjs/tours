/** What the app says about the law, and what it hands the owner to start from. */
import { describe, expect, it } from "vitest";

import { LANGUAGES } from "../i18n/languages.ts";
import { draftFor, DRAFTS, type DraftKind } from "./drafts.ts";
import { noWithdrawal } from "./withdrawal.ts";

describe("no right of withdrawal", () => {
  it("is said where the rule is known, and of no other country", () => {
    expect(["DE", "de", "FR", "NO", "GB"].map(noWithdrawal)).toEqual([true, true, true, true, true]);
    expect(["US", "EG", "CN", "TW", "CH", "", null].map(noWithdrawal)).toEqual([false, false, false, false, false, false, false]);
  });
});

const KINDS: DraftKind[] = ["legal_notice", "privacy", "terms", "accessibility"];
const holes = (body: string) => [...new Set(body.match(/\{\w+\}/g))].sort();
const heads = (body: string) => body.match(/^## /gm)?.length ?? 0;
describe("the drafts", () => {
  it.each(LANGUAGES)("%s: all four, with every section of the outline, and each says first that nobody has checked it", (language) => {
    for (const kind of KINDS) {
      const [own, english] = [language, "en-US"].map((l) => DRAFTS.filter((d) => d.kind === kind && d.language === l));
      expect(own!.length, kind).toBe(1);
      expect(own![0]!.body.startsWith("["), kind).toBe(true);
      expect(holes(own![0]!.body).filter((h) => !["{address}", "{company}", "{email}", "{phone}"].includes(h)), kind).toEqual([]);
      // The legal notice asks for what each country asks for, and some terms name where to complain.
      if (kind !== "legal_notice") expect(heads(own![0]!.body), kind).toBeGreaterThanOrEqual(heads(english![0]!.body));
    }
  });
  it("carry the company's own details, and a bracket where there are none", () => {
    const company = { name: "Lotsenweg Touren", street: "Seegartenweg 4", city: "24103 Kiel", email: "hallo@lotsenweg.example.com", phone: null };
    expect(draftFor("legal_notice", "de-DE", company)).toContain("Lotsenweg Touren\nSeegartenweg 4\n24103 Kiel\n\n## Kontakt\nTelefon: […]\nE-Mail: hallo@lotsenweg.example.com");
    expect(draftFor("terms", "en-US", company)).toContain("Your contract is with Lotsenweg Touren, Seegartenweg 4, 24103 Kiel. It begins");
    expect(draftFor("terms", "zh-CN", company)).toContain("Lotsenweg Touren，Seegartenweg 4，24103 Kiel。");
  });
});
