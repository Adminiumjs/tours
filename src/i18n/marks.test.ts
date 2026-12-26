/** Commas, colons, full stops and brackets come from the language (`format.ts`), and a date is never cut: read from the code itself. */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import ts from "typescript";
import { describe, expect, it } from "vitest";

import { formatFor, marksFor } from "./format.ts";

const SRC = join(import.meta.dirname, "..");
/** What is no page: the tests and their tools, the app's description, its sample, and the marks themselves. */
const NOT = ["testing", "contract", "manifest", "manifest-words", "legal", "dev", "demo", "i18n", "sample", "sample.ts"];
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (NOT.includes(name) || name.includes(".test.")) return [];
    return statSync(path).isDirectory() ? files(path) : /\.tsx?$/.test(name) ? [path] : [];
  });

/** Every place in a file where a mark is written by hand. */
function byHand(path: string, code: string): string[] {
  const out: string[] = [];
  const file = ts.createSourceFile(path, code, ts.ScriptTarget.Latest, true, path.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const say = (at: ts.Node, what: string): void => void out.push(`${path.slice(SRC.length + 1)}:${String(file.getLineAndCharacterOfPosition(at.getStart()).line + 1)} ${what}`);
  const look = (n: ts.Node): void => {
    if (ts.isJsxText(n) && /[,.;:!?()،。，、；：（）]/.test(n.text)) say(n, `"${n.text.trim()}" between two things`);
    if (ts.isStringLiteral(n) && (/^\s*[,.;:،。，、]\s+$|^\s*[،。，、；：]$|^ \($/.test(n.text) || (/^[,.;:)]$/.test(n.text) && ts.isJsxExpression(outOf(n))))) say(n, `"${n.text}" as a joint`);
    if (ts.isTemplateExpression(n)) {
      const texts = [n.head.text, ...n.templateSpans.map((x) => x.literal.text)];
      if (texts.some((s, i) => (i > 0 && /^[,.;:،。，、]\s/.test(s)) || (i < texts.length - 1 && /\s\($|[,.;،。，、]\s$/.test(s)))) say(n, n.getText().slice(0, 80));
    }
    // A date is asked for in the pieces that are wanted; what stands between its words differs by language.
    if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && ["split", "slice", "replace"].includes(n.expression.name.text) && /^f\.(day|when|date|dayYear|month|slot)\(/.test(n.expression.expression.getText())) say(n, "a date that is cut");
    ts.forEachChild(n, look);
  };
  look(file);
  return out;
}
/** Through `a ? "." : b` to what it stands in. */
const outOf = (n: ts.Node): ts.Node => (ts.isConditionalExpression(n.parent) || ts.isParenthesizedExpression(n.parent) ? outOf(n.parent) : n.parent);

describe("the marks between words", () => {
  it("are never written by hand in a page", () => {
    // A spot on the map is two numbers and no sentence; the sample's world and the demo card's contract, a copy, speak to whoever builds on them.
    expect(files(SRC).flatMap((path) => (/setup\/spot\.ts$|data\/world\.ts$|src\/demo-types\.ts$/.test(path) ? [] : byHand(path, readFileSync(path, "utf8"))))).toEqual([]);
  });
  it("and one that is, is found", () => {
    const found = (code: string) => byHand(join(SRC, "x.tsx"), code).length;
    expect([
      "const a = <p>{b}, {c}</p>;", "const a = <p>{b}{c === null ? null : \".\"}</p>;", "const a = b.join(\", \");", "const a = `${b}: ${c}`;", "const a = `${b} (${c})`;",
      "const a = f.day(b).split(\" \");", "const a = <p>{b}. {c}</p>;",
    ].map(found)).toEqual([1, 1, 1, 1, 1, 1, 1]);
    expect(["const a = <p>{b}{comma}{c}</p>;", "const a = `role.${b}`;", "const a = `${b}-${c}`;", "const a = b.join(\" · \");"].map(found)).toEqual([0, 0, 0, 0]);
  });
  it("are each language's own", () => {
    const say = (tag: string) => { const m = marksFor(tag); return [m.said("a", null, "", "b"), m.told("a", "b"), `a${m.inside("b")}`, m.stop("a"), m.run("a", "b")]; };
    expect(say("en-US")).toEqual(["a, b", "a: b", "a (b)", "a.", "a b"]);
    expect(say("fr-FR")[1]).toBe("a\u00a0: b");
    expect(marksFor("ar-EG").said("غدًا", "14:00")).toBe("غدًا، 14:00");
    // A name in Latin letters is set apart, or the number behind it is read as part of it.
    expect(marksFor("ar-EG").said("Harbour walk", "24")).toBe("\u2068Harbour walk\u2069، 24");
    expect(say("zh-TW")).toEqual(["a，b", "a：b", "a（b）", "a。", "a b"]);
    expect(marksFor("zh-CN").run("到了。", false, "走吧。")).toBe("到了。走吧。");
    expect([marksFor("da-DK").stop("13. jun."), marksFor("zh-CN").stop("好！")]).toEqual(["13. jun.", "好！"]);
  });
  it("a day falls apart into its weekday and its date in every language", () => {
    const parts = (tag: string) => { const f = formatFor(tag, "Europe/Berlin", "EUR"); return [f.weekday("2027-06-13"), f.dayMonth("2027-06-13"), f.when("2027-06-13T08:00:00Z")]; };
    expect(parts("en-US")).toEqual(["Sun", "13 Jun", "Sun 13 Jun, 10:00"]);
    expect(parts("de-DE")).toEqual(["So", "13. Juni", "So., 13. Juni, 10:00"]);
    expect(parts("zh-CN")).toEqual(["周日", "6月13日", "6月13日周日 10:00"]);
    expect(parts("ar-EG")[1]).toBe("13 يونيو");
  });
});
