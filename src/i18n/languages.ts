/** The app's eight languages, by their tags. Read by the build too, so nothing here may touch the page. */
export const LANGUAGES = ["en-US", "de-DE", "fr-FR", "da-DK", "cs-CZ", "ar-EG", "zh-CN", "zh-TW"] as const;
export type Language = (typeof LANGUAGES)[number];
/** The languages whose words are complete, and held to it by the tests. The others fall back to English, word by word, until they are. */
export const WRITTEN: readonly Language[] = ["en-US"];
