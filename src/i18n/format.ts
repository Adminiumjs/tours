/**
 * Dates, times and money in the page's language, on the company's clock.
 *
 * A moment is an ISO instant and is read in the company's zone, never the device's; a day is `YYYY-MM-DD` and no zone
 * moves it. Every language writes Western digits, so a time on the page is the time on the company's wall.
 */
const latin = (locale: string): string => (locale.toLowerCase().startsWith("ar") ? `${locale}-u-nu-latn-ca-gregory` : locale);
const english = (locale: string): boolean => locale.toLowerCase().startsWith("en");
const arabic = (locale: string): boolean => locale.toLowerCase().startsWith("ar");
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const atNoon = (day: string): Date => new Date(`${day}T12:00:00Z`);

// English is spelled out, so it reads the same on every engine ("Sep", never "Sept").
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const kept = new Map<string, Intl.DateTimeFormat>();
/** `Intl.DateTimeFormat` is slow to make and a list asks for hundreds: each is made once. */
function formatter(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let f = kept.get(key);
  if (f === undefined) kept.set(key, (f = new Intl.DateTimeFormat(locale, options)));
  return f;
}

/** The calendar day of a moment in a zone, `YYYY-MM-DD`; a day is its own. */
export function dayIn(moment: string, zone: string): string {
  if (DAY.test(moment)) return moment;
  return formatter("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: zone }).format(new Date(moment));
}

/** "18:00" on the company's wall. */
export function timeIn(moment: string, zone: string): string {
  return formatter("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: zone }).format(new Date(moment));
}

/** "Thu 15 Oct" · "Do., 15. Okt." · "الخميس 15 أكتوبر". */
export function dayText(locale: string, day: string): string {
  const d = atNoon(day);
  if (english(locale)) return `${DOW[d.getUTCDay()]!} ${String(d.getUTCDate())} ${MON[d.getUTCMonth()]!}`;
  if (arabic(locale)) return `${formatter(latin(locale), { weekday: "long", timeZone: "UTC" }).format(d)} ${formatter(latin(locale), { day: "numeric", month: "long", timeZone: "UTC" }).format(d)}`;
  return formatter(latin(locale), { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(d);
}

/** "14 Oct 2027". */
export function dateText(locale: string, day: string): string {
  const d = atNoon(day);
  if (english(locale)) return `${String(d.getUTCDate())} ${MON[d.getUTCMonth()]!} ${String(d.getUTCFullYear())}`;
  return formatter(latin(locale), { day: "numeric", month: arabic(locale) ? "long" : "short", year: "numeric", timeZone: "UTC" }).format(d);
}

/** "Mon 11 Oct 2027": a day far enough away to need its year. */
export function dayYearText(locale: string, day: string): string {
  const d = atNoon(day);
  if (english(locale)) return `${dayText(locale, day)} ${String(d.getUTCFullYear())}`;
  return formatter(latin(locale), { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(d);
}

/** "Thu": a day's short weekday, for the phone's day picker. */
export function weekdayText(locale: string, day: string, width: "short" | "long" = "short"): string {
  const d = atNoon(day);
  if (english(locale) && width === "short") return DOW[d.getUTCDay()]!;
  return formatter(latin(locale), { weekday: width, timeZone: "UTC" }).format(d);
}

/** Over a column a few digits wide: "Thu", and in Arabic, where even the short name is the whole word, its one letter. */
export const weekdayMark = (locale: string, day: string): string => (arabic(locale) ? formatter(latin(locale), { weekday: "narrow", timeZone: "UTC" }).format(atNoon(day)) : weekdayText(locale, day));

/** "15 Oct": what stands beside a weekday that is set apart. */
export function dayMonthText(locale: string, day: string): string {
  const d = atNoon(day);
  if (english(locale)) return `${String(d.getUTCDate())} ${MON[d.getUTCMonth()]!}`;
  return formatter(latin(locale), { day: "numeric", month: arabic(locale) ? "long" : "short", timeZone: "UTC" }).format(d);
}

/** "October 2026", of any day in it. */
/** "June": the month alone, where the year is plain. Chinese writes it with its number, as in "6月1日". */
export const monthName = (locale: string, day: string): string => formatter(latin(locale), { month: locale.startsWith("zh") ? "short" : "long", timeZone: "UTC" }).format(atNoon(`${day.slice(0, 7)}-15`));
export const monthText = (locale: string, day: string): string => formatter(latin(locale), { month: "long", year: "numeric", timeZone: "UTC" }).format(atNoon(day));

/** How many decimals a currency has: two for the euro, none for the yen. */
export function digitsOf(currency: string): number {
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    return 2;
  }
}
/** To the places a currency has, half of the last one upwards, as Adminium rounds what it works out. */
export function rounded(amount: number, digits: number): number {
  const whole = Math.round(Number((Math.abs(amount) * 10 ** digits).toFixed(4)));
  return (Math.sign(amount) * whole) / 10 ** digits || 0;
}
/** A sum of amounts without the crumbs of a computer's sums; no currency has more than three places. */
export const tidy = (amount: number): number => rounded(amount, 3);
/** An amount as somebody types it, with a point or a comma: `6,50` is 6.5, and `1,900` yen are 1900. Null when it is none. */
export function readAmount(text: string, digits: number): number | null {
  const plain = text.trim().replace(/[\s'’]/g, "").replace(digits === 0 ? /[.,](?=\d{3}(\D|$))/g : /,(?=\d{1,3}$)/, digits === 0 ? "" : ".");
  return (digits === 0 ? /^\d{1,7}$/ : new RegExp(`^\\d{1,7}(\\.\\d{1,${String(digits)}})?$`)).test(plain) ? Number(plain) : null;
}
/** "€119.00" · "119,00 €" · "¥4,901". */
export function moneyText(locale: string, currency: string, amount: number): string {
  const tag = english(locale) ? "en-GB" : latin(locale);
  const digits = digitsOf(currency);
  try {
    return new Intl.NumberFormat(tag, { style: "currency", currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(amount).replace("-", "−");
  } catch {
    return `${amount.toFixed(digits)} ${currency}`;
  }
}

/** "19", "7,5": a number that is not counted, a rate for one. */
export const numberText = (locale: string, n: number): string => new Intl.NumberFormat(latin(locale), { maximumFractionDigits: 3 }).format(n);

/** What a language puts between things that stand in one line. No screen joins with a comma or a full stop of its own. */
/** A name in Latin letters within an Arabic line, set apart: else a number behind it is read as part of the name. */
export const ownText = (locale: string, text: string): string => (arabic(locale) && /\p{Script=Latin}/u.test(text) && !/[\p{Script=Arabic}\u2066-\u2069]/u.test(text) ? `\u2068${text}\u2069` : text);

export interface Marks {
  /** Between two things said in one breath, "Card, 9 Mar", and before what a word tells, "Yes: chain". */
  comma: string;
  colon: string;
  /** A company's own words within a line of text: they keep their own direction, whatever runs beside them. */
  own: (text: string) => string;
  /** Between a day and its hour. */
  dayAndHour: string;
  /** "Harbour walk, Thu 15 Oct": those that are there, one behind the other. */
  said: (...parts: readonly (string | null | undefined | false)[]) => string;
  /** "Call: 040 123". */
  told: (what: string, rest: string) => string;
  /** " (by text)", behind what it adds to. */
  inside: (what: string) => string;
  /** A sentence with its full stop, and with one alone when it ends in "13. Jan." */
  stop: (sentence: string) => string;
  /** What stands between a sentence that ends so and the next: nothing in Chinese, whose own marks are wide enough. */
  gap: (sentence: string) => string;
  /** Two or more sentences. */
  run: (...sentences: readonly (string | null | undefined | false)[]) => string;
}
const there = (x: string | null | undefined | false): x is string => typeof x === "string" && x !== "";
const COMMAS: Record<string, string> = { ar: "، ", zh: "，" };
const COLONS: Record<string, string> = { fr: "\u00a0: ", zh: "：" };
export function marksFor(locale: string): Marks {
  const own = locale.split("-")[0]!.toLowerCase();
  const wide = own === "zh";
  const comma = COMMAS[own] ?? ", ";
  const colon = COLONS[own] ?? ": ";
  const gap = (sentence: string) => (wide && /[。！？：；，、…]$/.test(sentence) ? "" : " ");
  return {
    comma,
    colon,
    own: (text) => ownText(locale, text),
    dayAndHour: wide ? " " : comma,
    said: (...parts) => parts.filter(there).map((p) => ownText(locale, p)).join(comma),
    told: (what, rest) => ownText(locale, what) + colon + ownText(locale, rest),
    inside: (what) => (wide ? `（${what}）` : ` (${what})`),
    stop: (sentence) => (/[.!?…。！？؟]$/.test(sentence) ? sentence : sentence + (wide ? "。" : ".")),
    gap,
    run: (...sentences) => sentences.filter(there).reduce((all, x) => (all === "" ? x : all + gap(all) + x), ""),
  };
}

/** A day moved by whole days. */
export function addDays(day: string, n: number): string {
  const d = atNoon(day);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** The Monday of a day's week. */
export const mondayOf = (day: string): string => addDays(day, -((atNoon(day).getUTCDay() + 6) % 7));
/** The seven days from a Monday. */
export const weekFrom = (monday: string): string[] => [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(monday, i));

/** The instant a wall-clock time on a day has in a zone ("2026-10-15", "18:00", Berlin → 16:00Z). */
export function instantIn(day: string, time: string, zone: string): string {
  const wanted = Date.parse(`${day}T${time.slice(0, 5)}:00Z`);
  const shown = (at: number) => Date.parse(`${dayIn(new Date(at).toISOString(), zone)}T${timeIn(new Date(at).toISOString(), zone)}:00Z`);
  const near = wanted - (shown(wanted) - wanted);
  // In the hours before the clocks change, the first look is taken on the other side of the change.
  const again = wanted - (shown(near) - near);
  return new Date(shown(near) !== wanted && shown(again) === wanted ? again : near).toISOString();
}

/** The formats bound to a language, a zone and a currency: what a screen holds. */
export interface Format extends Marks {
  zone: string;
  /** The calendar day of a moment, `YYYY-MM-DD`. */
  dayOf: (moment: string) => string;
  time: (moment: string) => string;
  /** "Thu 15 Oct", of a moment or a day. */
  day: (at: string) => string;
  /** "Thu", and "15 Oct" beside it. */
  weekday: (at: string) => string;
  dayMonth: (at: string) => string;
  date: (at: string) => string;
  dayYear: (at: string) => string;
  /** "October 2026". */
  month: (at: string) => string;
  /** "Thu 15 Oct, 18:00". */
  when: (moment: string) => string;
  /** "18:00–18:50". */
  span: (from: string, to: string) => string;
  /** "Thu 15 Oct, 18:00–18:50". */
  slot: (from: string, to: string) => string;
  /** The same of a day and an hour as they are written, "18:00". */
  dayAt: (day: string, time: string) => string;
  /** "Mon 11 Oct 2027 – Fri 15 Oct 2027", or the one day. */
  days: (from: string, to: string) => string;
  money: (amount: number) => string;
  number: (n: number) => string;
  /** The places the company's currency has. */
  digits: number;
  /** "12 months": a count of hours, days, weeks, months or years. */
  count: (n: number, unit: "hour" | "day" | "week" | "month" | "year") => string;
}

export function formatFor(locale: string, zone: string, currency: string): Format {
  const dayOf = (at: string) => dayIn(at, zone);
  const time = (at: string) => timeIn(at, zone);
  const day = (at: string) => dayText(locale, dayOf(at));
  const marks = marksFor(locale);
  const dayAt = (on: string, hour: string) => day(on) + marks.dayAndHour + hour;
  const dayYear = (at: string) => dayYearText(locale, dayOf(at));
  return {
    ...marks,
    zone,
    dayOf,
    time,
    day,
    date: (at) => dateText(locale, dayOf(at)),
    weekday: (at) => weekdayText(locale, dayOf(at)),
    dayMonth: (at) => dayMonthText(locale, dayOf(at)),
    dayYear,
    month: (at) => monthText(locale, dayOf(at)),
    when: (at) => dayAt(at, time(at)),
    slot: (from, to) => dayAt(from, `${time(from)}–${time(to)}`),
    dayAt,
    days: (from, to) => (dayOf(from) === dayOf(to) ? dayYear(from) : `${dayYear(from)} – ${dayYear(to)}`),
    span: (from, to) => `${time(from)}–${time(to)}`,
    money: (amount) => moneyText(locale, currency, amount),
    number: (n) => numberText(locale, n),
    digits: digitsOf(currency),
    count: (n, unit) => new Intl.NumberFormat(latin(locale), { style: "unit", unit, unitDisplay: "long" }).format(n),
  };
}

/** An amount as somebody here types it: 64.00, or 64,00. */
export const typed = (amount: number, locale: string, digits = 2): string => new Intl.NumberFormat(locale.toLowerCase().startsWith("en") ? "en-GB" : locale.startsWith("ar") ? "ar-u-nu-latn" : locale, { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: false }).format(amount);
