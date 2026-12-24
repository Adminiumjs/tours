/** The public doors by the names this app gives them, and what Adminium calls each: the entries of `src/manifest/public.ts`. */
import DOORS from "./doors.json" with { type: "json" };

export type Door = keyof typeof DOORS;
export type KeyName = "customer" | "link" | "supplier" | "waiting";
export const refOf = (door: Door): string => DOORS[door][1]!;
export const keyOf = (door: Door): KeyName => DOORS[door][0] as KeyName;
export const ALL_DOORS = Object.keys(DOORS) as Door[];
