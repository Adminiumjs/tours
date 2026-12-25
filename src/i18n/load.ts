/** One language's words, fetched when a page first speaks it: a phone loads one language, not eight. */
import { SURFACE_SIDE } from "../surface.ts";
import { addWords, hasWords } from "./index.tsx";
import type { Language } from "./locale.ts";
import type { Words } from "./word.ts";

// Folds to one of the three when the app is built.
const FILES =
  SURFACE_SIDE === "customer" ? import.meta.glob<Words>("../../translations/{shared,guest,supplier,choose}/*.json", { import: "default" })
  : SURFACE_SIDE === "staff" ? import.meta.glob<Words>("../../translations/{shared,office,guide,calloff,money,figures}/*.json", { import: "default" })
  : import.meta.glob<Words>("../../translations/{shared,guest,supplier,choose,office,guide,calloff,money,figures}/*.json", { import: "default" });

export async function loadWords(language: Language): Promise<void> {
  if (language === "en-US" || hasWords(language)) return;
  const parts = await Promise.all(Object.entries(FILES).filter(([path]) => path.endsWith(`/${language}.json`)).map(([, read]) => read()));
  addWords(language, Object.assign({}, ...parts) as Words);
}
