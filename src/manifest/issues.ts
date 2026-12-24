/** Rows Adminium makes from rows: places kept back for booking sites are a booking of their own, made with their departure. */
const from = (column: string) => ({ from: column });

const GUEST = { name: from("buyer_name"), phone: from("phone"), language: from("language") };

export const ISSUES = [
  {
    key: "kept-places",
    when: { table: "departures", column: "keeps", to: [1] },
    make: "bookings",
    link: "departure_id",
    values: { program_id: from("program_id"), seats: from("kept_back"), state: from("kept_as"), way: from("kept_as") },
  },
  // Whoever wrote the booking, its guest is on file: a message to a whole tour, "my data" and "forget me" go by the file.
  { key: "guest-by-mail", when: { table: "bookings", column: "unfiled", to: [1] }, make: "customers", per: ["email"], values: { email: from("email"), ...GUEST } },
  { key: "guest-by-phone", when: { table: "bookings", column: "unfiled", to: [2] }, make: "customers", per: ["booked_ref"], values: { booked_ref: from("ref"), ...GUEST } },
];
