/** The guests' rows: who booked an ordinary tour of the five weeks, and the parties the guests' own pages are about. */
import { addDays } from "../../i18n/format.ts";
import { FIRST_DAY, LAST_DAY, PROGRAMS, tour, weekdayOf, type ProgramKey } from "./company.ts";
import { LANGUAGES } from "../../i18n/languages.ts";
import { CLOCK, later, type Sample } from "./maker.ts";
import { guest, party } from "./parties.ts";
import { LINES, PAGES } from "./words.ts";

const FIRST = ["Anna", "Bernd", "Carla", "Deniz", "Elif", "Felix", "Gesa", "Holger", "Irina", "Jonna", "Kai", "Lotte", "Milan", "Nele", "Omar", "Pia", "Quirin", "Renate", "Tilda"];
const LAST = ["Winter", "Kruse", "Voss", "Polat", "Sahin", "Ahlers", "Thiel", "Dietz", "Wolkow", "Riek"];
/** The tours whose guests a story writes itself; nobody else is on them. */
const TOLD = ["fjord:2027-06-13", "fjord:2027-06-10", "harbour:2027-06-11:10:00"];
/** The fjord trips that fill up first: so many places are taken, by families, two clubs and an office party. */
const NEARLY_FULL: Record<string, number> = { "2027-06-17": 41, "2027-06-19": 40, "2027-06-20": 45 };
const nameAt = (n: number) => `${FIRST[n % FIRST.length]!} ${LAST[(n * 3 + Math.floor(n / FIRST.length)) % LAST.length]!}`;

/** What the tours' own pages say beyond a name and a price. */
function pages(s: Sample): void {
  s.change("settings", { ack_text: PAGES.acknowledge, ack_version: 2, weather_text: PAGES.weather });
  s.change("program:fjord", { age_from: 6, included: PAGES.fjordIn, not_included: PAGES.fjordOut, bring: PAGES.fjordBring, served_text: PAGES.fjordServed });
  s.change("program:harbour", { included: PAGES.harbourIn, not_included: PAGES.harbourOut, bring: PAGES.harbourBring });
  s.change("program:cheese", { included: PAGES.cheeseIn, served_text: PAGES.cheeseServed });
  // The confirmation prints what is included from the tour's text in the guest's language.
  for (const [key, included] of [["fjord", PAGES.fjordIn], ["harbour", PAGES.harbourIn], ["cheese", PAGES.cheeseIn]] as const)
    for (const language of LANGUAGES) s.change(`text:${key}:${language}`, { included_text: included.in(language) });
}
/** The parties the guests' own pages are about: each stands where another guest may stand on the same day. */
function stories(s: Sample): void {
  const fjord = { program: "fjord", starts: "11:00" } as const;
  party(s, { ...fjord, day: "2027-06-19", name: "Maja Lind", prices: { adult: 2, child: 1 }, at: "2027-06-11 09:20", language: "en-US", note: LINES.noFish }, "guest:own");
  party(s, { ...fjord, day: "2027-06-26", name: "Maja Lind", prices: { adult: 2 }, at: "2027-06-11 09:25", language: "en-US" }, "guest:own-later");
  party(s, { ...fjord, day: "2027-06-24", name: "Ole Quandt", prices: { adult: 2 }, at: "2027-06-10 17:12", paid: null, state: "awaiting_transfer", way: "desk", more: { transfer_ok: true, pay_by: "2027-06-17 17:12", acknowledged: false, acknowledged_at: null } }, "guest:transfer");
  party(s, { ...fjord, day: "2027-06-27", name: "Rike Sommer", prices: { adult: 4, child: 2 }, at: "2027-06-11 09:05", paid: null, state: "offered", way: "desk", more: { offer_until: "2027-06-12 09:05", acknowledged: false, acknowledged_at: null } }, "guest:offer");
  const full = tour("fjord", "2027-06-20", "11:00");
  for (const [name, seats, at] of [["Olga Petersen", 2, "2027-06-08 18:20"], ["Jan Mertens", 1, "2027-06-09 12:02"]] as const)
    s.add("waitlist", { departure_id: full, customer_id: guest(s, name), email: String(s.of(`guest:${name}`)["email"]), name, language: "de-DE", seats, state: "waiting", tour: PROGRAMS.fjord.name, created_at: at }, `waiting:${name}`);
}

export function guestRows(s: Sample): void {
  pages(s);
  stories(s);
  ordinary(s, FIRST_DAY, LAST_DAY);
}
/** Whoever booked the tours between two days that no story is about. */
export function ordinary(s: Sample, from: string, until: string): void {
  let n = 0;
  for (let day = from; day <= until; day = addDays(day, 1))
    for (const [program, p] of Object.entries(PROGRAMS) as [ProgramKey, (typeof PROGRAMS)[ProgramKey]][])
      for (const starts of p.week[weekdayOf(day)] ?? []) {
        if (TOLD.some((t) => `${program}:${day}:${starts}`.startsWith(t))) continue;
        const over = later(`${day} ${starts}`, p.minutes) <= CLOCK;
        // The nearer a day, the more have booked; what lies weeks ahead is still thin.
        const weeks = Math.max(0, (Date.parse(day) - Date.parse(CLOCK.slice(0, 10))) / (7 * 86_400_000));
        const parties = Math.max(1, (program === "harbour" ? 3 : 6) - Math.round(weeks * 1.6));
        let room = program === "fjord" ? (NEARLY_FULL[day] ?? 0) - (day === "2027-06-19" ? 3 : 0) : 0;
        for (let i = 0; i < parties || room > 0; i += 1) {
          n += 1;
          const child = program === "cheese" ? 0 : n % 4 === 0 ? 1 : 0;
          const adults = room > 0 ? Math.min(5 + (n % 4), room - (child < room ? child : 0)) : 1 + (n % 3 === 0 ? 0 : 1) + (n % 7 === 0 ? 1 : 0);
          room -= adults + child;
          const booked = later(`${day} ${starts}`, -(2 + (n % 9)) * 1440 - (n % 11) * 7);
          party(s, { program, day, starts, name: nameAt(n), prices: { adult: adults, child }, at: booked < CLOCK ? booked : later(CLOCK, -(n % 13) * 60 - 25), ...(over ? { came: adults + child - (n % 17 === 0 ? 1 : 0) } : {}), language: n % 5 === 0 ? "en-US" : "de-DE", ...(n % 6 === 0 ? { way: "desk", method: "till" as const } : {}) });
        }
      }
}
