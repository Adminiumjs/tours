/** A booking at the desk and the money of it: held, paid at the till or by transfer, booked. */
import { num, type Row } from "../../data/rows.ts";
import type { StaffPort } from "../port.ts";

export interface DeskParty {
  tour: Row;
  name: string;
  email?: string | null;
  phone?: string | null;
  language: string;
  /** How many at each price. */
  prices: readonly { price: Row; qty: number }[];
  note?: string | null;
  reseller?: { code: string; ref?: string };
}
/** The places are held for as long as the settings say; what it costs is Adminium's to work out. */
export function holdAtDesk(port: StaffPort, { tour, name, email = null, phone = null, language, prices, note = null, reseller }: DeskParty): Promise<Row> {
  const taken = prices.filter((p) => p.qty > 0);
  return port.save(
    "bookings",
    {
      program_id: tour["program_id"], departure_id: tour["id"], buyer_name: name, email, phone, language, note, acknowledged: true, way: reseller === undefined ? "desk" : "reseller",
      seats: taken.reduce((sum, { price, qty }) => sum + qty * (num(price["seats"]) ?? 1), 0),
      ...(reseller === undefined ? {} : { reseller_code: reseller.code, reseller_ref: reseller.ref ?? null }),
    },
    { children: { booking_lines: taken.map(({ price, qty }) => ({ price_id: price["id"], qty })) } },
  );
}
/** What the company's own till took; the app keeps the receipt's number and prints none. */
export const takeAtTill = (port: StaffPort, booking: Row, receipt: string, clientKey: string, amount = num(booking["due"]) ?? 0): Promise<Row> =>
  port.save("payments", { booking_id: booking["id"], amount: amount.toFixed(2), method: "till", till_receipt: receipt }, { clientKey });
/** The booking stands: refused while anything is still to be paid. */
export const confirm = (port: StaffPort, booking: string): Promise<Row> => port.update("bookings", booking, { state: "booked" });
/** Money sent back by transfer; what came online goes back the way it came. */
export const noteRefund = (port: StaffPort, payment: string, amount: string, reason: string): Promise<Row> => port.save("refunds", { payment_id: payment, amount, method: "bank", reason });
