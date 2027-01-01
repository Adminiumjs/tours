/** The countries somebody picks from, by their names in the page's language. */
const COUNTRIES = ["DE", "AT", "CH", "LI", "LU", "BE", "NL", "FR", "MC", "IT", "ES", "PT", "IE", "GB", "DK", "SE", "NO", "FI", "IS", "EE", "LV", "LT", "PL", "CZ", "SK", "HU", "SI", "HR", "RO", "BG", "GR", "CY", "MT", "TR", "US", "CA", "MX", "BR", "AR", "CL", "PE", "CO", "CR", "AU", "NZ", "JP", "KR", "CN", "TW", "HK", "SG", "TH", "VN", "ID", "MY", "PH", "IN", "NP", "LK", "AE", "SA", "QA", "JO", "EG", "MA", "TN", "KE", "TZ", "ZA", "NA"] as const;
export function countryName(locale: string, code: string): string {
  try { return new Intl.DisplayNames([locale], { type: "region" }).of(code) ?? code; } catch { return code; }
}
/** As the choices of a field: what stands there now is always among them, and where nothing does, `pick` comes first. */
export function countries(locale: string, value: string, pick: string): { value: string; label: string }[] {
  const named = (code: string) => countryName(locale, code);
  const codes = [...new Set([value, ...COUNTRIES])].filter((c) => c !== "").sort((a, b) => named(a).localeCompare(named(b), locale));
  return [...(value === "" ? [{ value: "", label: pick }] : []), ...codes.map((c) => ({ value: c, label: named(c) }))];
}
