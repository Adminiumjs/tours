/** Too few guests, a storm, another time: what is decided about a tour, and what the guests of one called off chose. */
import { num, type Row } from "../../data/rows.ts";
import type { StaffPort } from "../port.ts";

export type Cause = "too_few" | "weather" | "guide" | "supplier" | "other";
/** Tours that wait for a decision, the next one first. */
export const toDecide = (port: StaffPort): Promise<Row[]> => port.rows("departures", { where: [{ column: "state", op: "eq", value: "to_decide" }], order: "starts_at.asc" });
/** It goes ahead, however few there are. */
export const goAhead = (port: StaffPort, departure: string): Promise<Row> => port.update("departures", departure, { state: "going" });
/** Called off: every guest is asked for their choice by Adminium itself, within minutes. */
export const callOff = (port: StaffPort, departure: string, cause: Cause, text: string | null): Promise<Row> =>
  port.update("departures", departure, { state: "called_off", off_cause: cause, off_text: text, called_off_at: new Date(port.now()).toISOString() });
/** A wrong one taken back, while nobody is on the tour. */
export const takeBackCallOff = (port: StaffPort, departure: string): Promise<Row> => port.update("departures", departure, { state: "planned" }, { state: "called_off" });

export interface Answers {
  /** How many parties wait to be asked, still have to choose, took another day, a voucher, or their money back. */
  asked: number;
  toChoose: number;
  moved: number;
  voucher: number;
  moneyBack: number;
  /** What still goes back to them. */
  owed: number;
}
export async function answersOf(port: StaffPort, departure: string): Promise<Answers> {
  const [here, moved] = await Promise.all([port.rows("bookings", { where: [{ column: "departure_id", op: "eq", value: departure }] }), port.rows("bookings", { where: [{ column: "moving_from_id", op: "eq", value: departure }] })]);
  const count = (...states: string[]) => here.filter((b) => states.includes(String(b["state"]))).length;
  return {
    asked: count("booked"),
    toChoose: count("to_choose", "moving"),
    moved: moved.filter((b) => String(b["departure_id"]) !== departure && b["state"] === "booked").length,
    voucher: count("voucher_wanted", "voucher"),
    moneyBack: count("money_back"),
    owed: here.reduce((sum, b) => sum + (num(b["give_back"]) ?? 0), 0),
  };
}
