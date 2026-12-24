// @vitest-environment happy-dom
/** A photo is made smaller before it goes. The browser's own drawing is stood in for here. */
import { afterEach, describe, expect, it, vi } from "vitest";

import { smaller } from "./smaller.ts";

const photo = (name: string, type: string, size = 100) => {
  const f = new File(["x"], name, { type });
  Object.defineProperty(f, "size", { value: size });
  return f;
};
/** A browser that sees a picture of this size, and draws `bytes` of whatever kind it is asked for. */
function draws(width: number, height: number, { bytes = 10, as }: { bytes?: number; as?: string } = {}) {
  const seen = { asked: [] as unknown[], drawn: [] as number[][], closed: 0 };
  vi.stubGlobal("createImageBitmap", async (_: File, how: unknown) => {
    seen.asked.push(how);
    return { width, height, close: () => { seen.closed += 1; } };
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage: (_: unknown, x: number, y: number, w: number, h: number) => seen.drawn.push([x, y, w, h]) } as never);
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((done, type) => done(new Blob(["y".repeat(bytes)], { type: as ?? type ?? "" })));
  return seen;
}
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("a photo, before it goes", () => {
  it.each([[5712, 4284, [0, 0, 2048, 1536]], [4284, 5712, [0, 0, 1536, 2048]], [9000, 3, [0, 0, 2048, 1]]])("of %i by %i is drawn upright, its longest side 2048", async (w, h, drawn) => {
    const seen = draws(w, h);
    const made = await smaller(photo("IMG_1.JPG", "image/jpeg"));
    expect(seen).toEqual({ asked: [{ imageOrientation: "from-image" }], drawn: [drawn], closed: 1 });
    expect([made.name, made.type, made.size]).toEqual(["IMG_1.JPG", "image/jpeg", 10]);
  });
  it("stays a PNG when it was one", async () => {
    draws(3000, 2000);
    expect((await smaller(photo("a.png", "image/png"))).type).toBe("image/png");
  });
  it("goes untouched when it is small already", async () => {
    const seen = draws(2048, 1536);
    const file = photo("a.jpg", "image/jpeg");
    expect(await smaller(file)).toBe(file);
    expect([seen.drawn, seen.closed]).toEqual([[], 1]);
  });
  it("goes as it came when the browser can't unpack it, or draws another kind", async () => {
    const file = photo("a.jpg", "image/jpeg");
    expect(await smaller(file)).toBe(file);
    vi.stubGlobal("createImageBitmap", async () => { throw new DOMException("no", "InvalidStateError"); });
    expect(await smaller(file)).toBe(file);
    draws(5712, 4284, { as: "image/png" });
    expect(await smaller(file)).toBe(file);
  });
});
