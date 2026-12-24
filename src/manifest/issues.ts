/** Rows Adminium makes from rows: places kept back for booking sites are a booking of their own, made with their departure. */
const from = (column: string) => ({ from: column });

export const ISSUES = [
  {
    key: "kept-places",
    when: { table: "departures", column: "keeps", to: [1] },
    make: "bookings",
    link: "departure_id",
    values: { program_id: from("program_id"), seats: from("kept_back"), state: from("kept_as"), way: from("kept_as") },
  },
];
