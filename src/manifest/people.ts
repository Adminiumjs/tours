/** The company's guests, as Adminium is told of them: one table, and every copy of a name or an address kept elsewhere. */
const copy = (table: string, column: string, holds: "name" | "email" | "phone" | "details", more: { evenIfKept?: true } = {}) => ({ table, column, holds, via: "customer_id", ...more });

export const PEOPLE = [
  {
    table: "customers",
    kind: "people",
    email: "email",
    name: "name",
    phone: "phone",
    firstName: "firstWordOfName",
    language: "language",
    consent: { column: "news_ok", purpose: "newsletter" },
    copies: [
      copy("bookings", "buyer_name", "name"),
      copy("bookings", "email", "email"),
      copy("bookings", "phone", "phone"),
      copy("bookings", "company", "details"),
      copy("bookings", "address", "details"),
      copy("bookings", "tax_id", "details"),
      ...["street", "postcode", "town", "country", "their_ref"].map((column) => copy("bookings", column, "details")),
      copy("invoices", "buyer_name", "name"),
      copy("invoices", "buyer_email", "email"),
      // A wish typed with a booking is no part of the books.
      copy("bookings", "note", "details", { evenIfKept: true }),
      copy("bookings", "cancelled_text", "details", { evenIfKept: true }),
      copy("bookings", "leave_reason", "details", { evenIfKept: true }),
      copy("bookings", "mail_shown", "details", { evenIfKept: true }),
      copy("bookings", "phone_shown", "details", { evenIfKept: true }),
      // Why money went back or was written down wrongly is typed freely; the sum, the day and the reference stay.
      copy("refunds", "reason", "details", { evenIfKept: true }),
      copy("payments", "void_reason", "details", { evenIfKept: true }),
      copy("booking_people", "name", "name"),
      copy("waitlist", "email", "email"),
      copy("waitlist", "name", "name"),
      copy("requests", "buyer_name", "name"),
      copy("requests", "email", "email"),
      copy("requests", "phone", "phone"),
      copy("requests", "note", "details"),
      copy("messages", "to_address", "email"),
      // What the mail service answered often names the address, and words typed for one guest name the guest.
      copy("messages", "error", "details"),
      copy("messages", "subject_override", "details"),
      copy("messages", "body_override", "details"),
      copy("requests", "answer_text", "details"),
    ],
  },
];
