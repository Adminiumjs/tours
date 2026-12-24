// @vitest-environment happy-dom
/** A screen that does not come: tried again, said, and loaded anew after an update, with what was typed. */
import { act, Suspense, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { carry, pack, piece, Pieces, startOf } from "./pieces.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const page = (start: string) => `<!doctype html><html><head><script type="module" crossorigin src="${start}"></script></head><body></body></html>`;
/** The start file stands in the page here, and is not fetched. */
(window as unknown as { happyDOM: { settings: { disableJavaScriptFileLoading: boolean; handleDisabledFileLoadingAsSuccess: boolean } } }).happyDOM.settings.disableJavaScriptFileLoading = true;
(window as unknown as { happyDOM: { settings: { handleDisabledFileLoadingAsSuccess: boolean } } }).happyDOM.settings.handleDisabledFileLoadingAsSuccess = true;
let root: Root;
let box: HTMLElement;
let anew: ReturnType<typeof vi.fn<() => void>>;
/** What the server answers when it is asked for the page. */
let server: () => Promise<Response>;
const settle = () => act(async () => void (await vi.advanceTimersByTimeAsync(2_000)));
const Good = () => <p>the screen</p>;
const come = async () => ({ default: Good });
const gone = async (): Promise<never> => { throw new TypeError("Failed to fetch dynamically imported module"); };
const show = async (children: ReactNode, at = "today") => {
  await act(async () => root.render(
    <Pieces at={at} anew={anew} wait={<i>wait</i>} say={(fault, again, busy) => <button disabled={busy} onClick={again}>{fault}</button>}>
      <Suspense fallback={<i>loading</i>}>{children}</Suspense>
    </Pieces>,
  ));
  await settle();
};
const again = async () => {
  await act(async () => box.querySelector("button")!.click());
  await settle();
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  sessionStorage.clear();
  document.head.innerHTML = '<script type="module" src="/assets/index-old.js"></script>';
  box = document.body.appendChild(document.createElement("div"));
  root = createRoot(box);
  anew = vi.fn<() => void>();
  server = async () => new Response(page("/assets/index-old.js"));
  vi.stubGlobal("fetch", () => server());
});
afterEach(async () => {
  await act(async () => root.unmount());
  box.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("a screen that does not come", () => {
  it("is asked for once more, and nobody hears of it", async () => {
    const load = vi.fn(come).mockImplementationOnce(gone);
    const Screen = piece(load);
    await show(<Screen />);
    expect([box.textContent, load.mock.calls.length]).toEqual(["the screen", 2]);
  });
  it("without a line says so, and comes by itself when the line is back", async () => {
    server = gone;
    let load: () => Promise<{ default: typeof Good }> = gone;
    const Screen = piece(() => load());
    await show(<Screen />);
    expect(box.textContent).toBe("offline");
    await again();
    expect([box.textContent, anew.mock.calls.length]).toEqual(["offline", 0]);
    load = come;
    await act(async () => void window.dispatchEvent(new Event("online")));
    await settle();
    expect(box.textContent).toBe("the screen");
  });
  it("is tried on this page first, and then on a new one", async () => {
    const Screen = piece(gone);
    await show(<Screen />);
    expect(box.textContent).toBe("unloaded");
    expect(anew).not.toHaveBeenCalled();
    await again();
    expect(anew).toHaveBeenCalledTimes(1);
  });
  it("comes on this page when the second asking brings it", async () => {
    let load: () => Promise<{ default: typeof Good }> = gone;
    const Screen = piece(() => load());
    await show(<Screen />);
    load = come;
    await again();
    expect([box.textContent, anew.mock.calls.length]).toEqual(["the screen", 0]);
  });
  it("another screen does not stand under its fault", async () => {
    const [Bad, Fine] = [piece(gone), piece(come)];
    await show(<Bad />);
    expect(box.textContent).toBe("unloaded");
    await show(<Fine />, "week");
    expect(box.textContent).toBe("the screen");
  });
  it("a screen that came and failed says that, and is tried again", async () => {
    let bad = true;
    const Screen = () => { if (bad) throw new Error("x"); return <Good />; };
    await show(<Screen />);
    expect(box.textContent).toBe("broken");
    bad = false;
    await again();
    expect(box.textContent).toBe("the screen");
  });
});
describe("an update while the page is open", () => {
  beforeEach(() => {
    server = async () => new Response(page("/assets/index-new.js"));
  });
  it("loads the page anew by itself, once", async () => {
    const [One, Two] = [piece(gone), piece(gone)];
    await show(<One />);
    expect(anew).toHaveBeenCalledTimes(1);
    await show(<Two />, "week");
    expect([box.textContent, anew.mock.calls.length]).toEqual(["unloaded", 1]);
    await again();
    expect(anew).toHaveBeenCalledTimes(2);
  });
  it("does not go round and round when two versions answer in turn", async () => {
    let n = 0;
    server = async () => new Response(page(`/assets/index-${String((n += 1) % 2)}.js`));
    for (let k = 0; k < 4; k += 1) {
      await show(<i>nothing</i>, `at-${String(k)}`);
      const Screen = piece(gone);
      await show(<Screen />, `bad-${String(k)}`);
    }
    expect([box.textContent, anew.mock.calls.length]).toEqual(["unloaded", 1]);
    await act(async () => void (await vi.advanceTimersByTimeAsync(600_000)));
    await show(<i>nothing</i>, "later");
    const Late = piece(gone);
    await show(<Late />, "late");
    expect(anew).toHaveBeenCalledTimes(2);
  });
  it("carries what was typed, and gives it back once", async () => {
    let typed: string | undefined = "half a sentence";
    const back = vi.fn<(v: string) => void>();
    carry("note", () => typed, back);
    expect(back).not.toHaveBeenCalled();
    const Screen = piece(gone);
    await show(<Screen />);
    expect(anew).toHaveBeenCalledTimes(1);
    // The new page: the module is loaded again.
    carry("note", () => typed, back);
    carry("note", () => typed, back);
    expect(back.mock.calls).toEqual([["half a sentence"]]);
    typed = undefined;
  });
  it("does not go by itself with something typed the browser would not keep", async () => {
    let typed: string | undefined = "half a sentence";
    carry("note", () => typed, () => undefined);
    vi.stubGlobal("sessionStorage", { getItem: () => null, setItem: () => { throw new Error("full"); }, removeItem: () => undefined });
    expect(pack()).toBe(false);
    const Screen = piece(gone);
    await show(<Screen />);
    expect([box.textContent, anew.mock.calls.length]).toEqual(["unloaded", 0]);
    typed = undefined;
  });
  it("reads the start file whatever stands around it", () => {
    expect(startOf(page("/a.js"))).toBe("/a.js");
    expect(startOf('<script src="./b-1.js" type="module"></script>')).toBe("./b-1.js");
    expect(startOf('<script src="/plain.js"></script>')).toBeNull();
  });
});
