/** The app's eight languages, by their tags. Read by the build too, so nothing here may touch the page. */
export const LANGUAGES = ["en-US", "de-DE", "fr-FR", "da-DK", "cs-CZ", "ar-EG", "zh-CN", "zh-TW"] as const;
export type Language = (typeof LANGUAGES)[number];
/** The languages whose words are complete, and held to it by the tests: one put here later falls back to English, word by word, until it is. */
export const WRITTEN: readonly Language[] = LANGUAGES;
