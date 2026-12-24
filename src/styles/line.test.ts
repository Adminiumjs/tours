/** Every pair of colours that may meet in Line, light and dark: 4.5 for words, 3 for the edge of a control. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(import.meta.dirname, "line.css"), "utf8");
const tokensOf = (selector: string) => {
  const from = css.indexOf(`${selector} {\n  --bg:`);
  expect(from, selector).toBeGreaterThan(-1);
  return Object.fromEntries([...css.slice(from, css.indexOf("}", from)).matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/g)].map((m) => [m[1]!, m[2]!]));
};
type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const light = (c: Rgb) => c.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i]!, 0);
const contrast = (a: Rgb, b: Rgb) => {
  const [x, y] = [light(a), light(b)].sort((m, n) => n - m) as [number, number];
  return (x + 0.05) / (y + 0.05);
};

for (const [name, selector] of [["light", ".ln"], ["dark", '.ln[data-theme="dark"]']] as const)
  describe(name, () => {
    const c = tokensOf(selector);
    const of = (token: string) => rgb(c[token]!);
    const GROUNDS = ["bg", "surface", "surface-2", "surface-3"];
    it("words can be read on every ground", () => {
      for (const ink of ["fg", "fg-muted", "fg-subtle", "accent", "pos", "warn", "danger", "info"]) for (const ground of GROUNDS) expect(contrast(of(ink), of(ground)), `${ink} on ${ground}`).toBeGreaterThanOrEqual(4.5);
      for (const [ink, ground] of [["accent-fg", "accent"], ["accent-2-fg", "accent-2"]] as const) expect(contrast(of(ink), of(ground)), `${ink} on ${ground}`).toBeGreaterThanOrEqual(4.5);
    });
    it("a chip's word can be read on its tint, and any word on a coloured note", () => {
      const tint = (token: string): Rgb => of(token).map((v, i) => v * 0.12 + of("surface")[i]! * 0.88) as Rgb;
      for (const tone of ["accent", "pos", "warn", "danger", "info"]) for (const ink of [tone, "fg"]) expect(contrast(of(ink), tint(tone)), `${ink} on ${tone}`).toBeGreaterThanOrEqual(4.5);
    });
    it("a control's edge can be seen", () => {
      for (const ground of GROUNDS) expect(contrast(of("border-control"), of(ground)), ground).toBeGreaterThanOrEqual(3);
    });
  });
