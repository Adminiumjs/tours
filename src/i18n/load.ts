/** One language's words, fetched when a page first speaks it: a phone loads one language, not eight. */
import { addWords, hasWords } from "./index.tsx";
import type { Language } from "./locale.ts";
import type { Words } from "./word.ts";

const FILES = import.meta.glob<Words>("../../translations/{shared,guest,office,guide,calloff,money,figures}/*.json", { import: "default" });

export async function loadWords(language: Language): Promise<void> {
  if (language === "en-US" || hasWords(language)) return;
  const parts = await Promise.all(Object.entries(FILES).filter(([path]) => path.endsWith(`/${language}.json`)).map(([, read]) => read()));
  addWords(language, Object.assign({}, ...parts) as Words);
}
