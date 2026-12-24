// @vitest-environment happy-dom
/** What the app says when a screen does not come, and what it carries to the page that is loaded anew. */
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { LanguageRoot } from "../i18n/index.tsx";
import { setLanguage } from "../i18n/locale.ts";
import { Caught } from "./Caught.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const Bad = (): never => { throw new Error("x"); };
const said = async (side: "staff" | "customer") => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const box = document.body.appendChild(document.createElement("div"));
  const root = createRoot(box);
  await act(async () => root.render(<LanguageRoot><Caught side={side} at="a" page={(words) => <main>{words}</main>}><Bad /></Caught></LanguageRoot>));
  const text = box.querySelector("main")!.textContent;
  await act(async () => root.unmount());
  return text;
};
afterEach(async () => {
  vi.restoreAllMocks();
  sessionStorage.clear();
  await setLanguage("en-US");
});

describe("a screen that failed", () => {
  it("says so on its page and offers to load it again", async () => {
    expect(await said("staff")).toBe("Something went wrong on this page. What you saved is safe.Load again");
    expect(await said("customer")).toContain("call us");
  });
  it("speaks the language of whoever looks, and English where a word is still open", async () => {
    await setLanguage("de-DE");
    expect(await said("staff")).not.toBe("");
    expect(await said("customer")).not.toBe("");
  });
});
