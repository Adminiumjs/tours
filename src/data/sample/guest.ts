/** The guests' rows: who booked an ordinary tour of the five weeks, and the parties the guests' own pages are about. */
import { addDays } from "../../i18n/format.ts";
import { FIRST_DAY, LAST_DAY, PROGRAMS, tour, weekdayOf, type ProgramKey } from "./company.ts";
import { CLOCK, later, type Made, type Sample } from "./maker.ts";
import { guest, party } from "./parties.ts";

const FIRST = ["Anna", "Bernd", "Carla", "Deniz", "Elif", "Felix", "Gesa", "Holger", "Irina", "Jonna", "Kai", "Lotte", "Milan", "Nele", "Omar", "Pia", "Quirin", "Renate", "Tilda"];
const LAST = ["Winter", "Kruse", "Voss", "Polat", "Sahin", "Ahlers", "Thiel", "Dietz", "Wolkow", "Riek"];
/** The tours whose guests a story writes itself; nobody else is on them. */
const TOLD = ["fjord:2027-06-13", "fjord:2027-06-10", "harbour:2027-06-11:10:00"];
/** The fjord trips that fill up first: so many places are taken, by families, two clubs and an office party. */
const NEARLY_FULL: Record<string, number> = { "2027-06-17": 41, "2027-06-19": 40, "2027-06-20": 45 };
const nameAt = (n: number) => `${FIRST[n % FIRST.length]!} ${LAST[(n * 3 + Math.floor(n / FIRST.length)) % LAST.length]!}`;

/** What the tours' own pages say beyond a name and a price. */
function pages(s: Sample): void {
  const both = (en: string, de: string) => ({ "en-US": en, "de-DE": de });
  s.change("settings", {
    ack_text: both("the deck and the old quays can be wet, and some steps are steep. Children stay with their adults.", "Deck und alte Kais können nass sein, und manche Stufen sind steil. Kinder bleiben bei ihren Erwachsenen."),
    ack_version: 2,
    weather_text: both("We go in rain too. When the wind is too strong we call the tour off, and you choose: another day, a voucher or your money.", "Wir fahren auch bei Regen. Ist der Wind zu stark, sagen wir ab, und Sie wählen: anderer Tag, Gutschein oder Ihr Geld."),
  });
  // The confirmation prints what is included from the tour's text in the guest's language.
  const pageOf = (key: string, words: Made & { included: Record<string, string> }) => {
    s.change(`program:${key}`, words);
    for (const [language, included_text] of Object.entries(words.included)) s.change(`text:${key}:${language}`, { included_text });
  };
  pageOf("fjord", {
    age_from: 6,
    included: both("The boat and its skipper\nA guide on board\nOne fish roll for each guest", "Schiff und Schiffsführer\nFührung an Bord\nEin Fischbrötchen je Gast"),
    not_included: both("drinks\nthe way to the pier", "Getränke\nder Weg zur Brücke"),
    bring: both("A warm jacket and shoes with a grip.", "Eine warme Jacke und feste Schuhe."),
    served_text: both("Rolls come with fish. Please ask us before you book.", "Die Brötchen sind mit Fisch. Bitte fragen Sie uns vor dem Buchen."),
  });
  pageOf("harbour", {
    included: both("A guide for the whole way\nA map of the harbour to take home", "Führung auf dem ganzen Weg\nEin Hafenplan zum Mitnehmen"),
    not_included: both("food and drinks", "Essen und Getränke"),
    bring: both("Good shoes. We walk two hours, also over cobbles.", "Gute Schuhe. Wir gehen zwei Stunden, auch über Pflaster."),
  });
  pageOf("cheese", {
    included: both("Six cheeses with bread\nFour ciders, or apple juice", "Sechs Käse mit Brot\nVier Cidres oder Apfelsaft"),
    served_text: both("Everything is made with milk, and some of it with nuts.", "Alles enthält Milch, manches auch Nüsse."),
  });
}
/** The parties the guests' own pages are about: each stands where another guest may stand on the same day. */
function stories(s: Sample): void {
  const fjord = { program: "fjord", starts: "11:00" } as const;
  party(s, { ...fjord, day: "2027-06-19", name: "Maja Lind", prices: { adult: 2, child: 1 }, at: "2027-06-11 09:20", language: "en-US", note: "One of us would like cheese instead of fish." }, "guest:own");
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
  let n = 0;
  for (let day = FIRST_DAY; day <= LAST_DAY; day = addDays(day, 1))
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
