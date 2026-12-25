/**
 * Countries whose consumer law makes the known exception: no right of withdrawal from a leisure service on a fixed date. The EU's
 * (Directive 2011/83, Article 16 l), which Iceland, Liechtenstein and Norway follow, and the United Kingdom's own (2013 Regulations,
 * regulation 28). Of any other country the page says nothing, as nobody here knows its rule.
 */
export const KNOWN: readonly string[] = "AT BE BG CY CZ DE DK EE ES FI FR GB GR HR HU IE IS IT LI LT LU LV MT NL NO PL PT RO SE SI SK".split(" ");
export const noWithdrawal = (country: string | null): boolean => country !== null && KNOWN.includes(country.trim().toUpperCase());
