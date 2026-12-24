/** The guests' rows: who booked an ordinary tour of the five weeks, and the parties the guests' own pages are about. */
import { addDays } from "../../i18n/format.ts";
import { FIRST_DAY, LAST_DAY, PROGRAMS, weekdayOf, type ProgramKey } from "./company.ts";
import { CLOCK, later, type Sample } from "./maker.ts";
import { party } from "./parties.ts";

const FIRST = ["Anna", "Bernd", "Carla", "Deniz", "Elif", "Felix", "Gesa", "Holger", "Irina", "Jonna", "Kai", "Lotte", "Milan", "Nele", "Omar", "Pia", "Quirin", "Renate", "Tilda"];
const LAST = ["Winter", "Kruse", "Voss", "Polat", "Sahin", "Ahlers", "Thiel", "Dietz", "Wolkow", "Riek"];
/** The tours whose guests a story writes itself; nobody else is on them. */
const TOLD = ["fjord:2027-06-13", "fjord:2027-06-10", "harbour:2027-06-11:10:00"];
const nameAt = (n: number) => `${FIRST[n % FIRST.length]!} ${LAST[(n * 3 + Math.floor(n / FIRST.length)) % LAST.length]!}`;

export function guestRows(s: Sample): void {
  let n = 0;
  for (let day = FIRST_DAY; day <= LAST_DAY; day = addDays(day, 1))
    for (const [program, p] of Object.entries(PROGRAMS) as [ProgramKey, (typeof PROGRAMS)[ProgramKey]][])
      for (const starts of p.week[weekdayOf(day)] ?? []) {
        if (TOLD.some((t) => `${program}:${day}:${starts}`.startsWith(t))) continue;
        const over = later(`${day} ${starts}`, p.minutes) <= CLOCK;
        // The nearer a day, the more have booked; what lies weeks ahead is still thin.
        const weeks = Math.max(0, (Date.parse(day) - Date.parse(CLOCK.slice(0, 10))) / (7 * 86_400_000));
        const parties = Math.max(1, (program === "harbour" ? 3 : 6) - Math.round(weeks * 1.6));
        for (let i = 0; i < parties; i += 1) {
          n += 1;
          const adults = 1 + (n % 3 === 0 ? 0 : 1) + (n % 7 === 0 ? 1 : 0);
          const child = program === "cheese" ? 0 : n % 4 === 0 ? 1 : 0;
          const booked = later(`${day} ${starts}`, -(2 + (n % 9)) * 1440 - (n % 11) * 7);
          party(s, { program, day, starts, name: nameAt(n), prices: { adult: adults, child }, at: booked < CLOCK ? booked : later(CLOCK, -(n % 13) * 60 - 25), ...(over ? { came: adults + child - (n % 17 === 0 ? 1 : 0) } : {}), language: n % 5 === 0 ? "en-US" : "de-DE", ...(n % 6 === 0 ? { way: "desk", method: "till" as const } : {}) });
        }
      }
}
