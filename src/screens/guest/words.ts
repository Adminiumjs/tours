/** Words the company writes itself, and lines that several of the guest's screens put together. */
import type { PublicPort } from "../../data/public/port.ts";
import { wordsIn } from "../../data/rows.ts";

/** What a guest must have read before they book; "" when the company asks for nothing. */
export const ackText = (port: PublicPort, locale: string): string => wordsIn(port.company()["ack_text"] ?? {}, locale).trim();
