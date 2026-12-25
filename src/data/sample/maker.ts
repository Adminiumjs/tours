/**
 * What the parts of the sample are made with. A row is written in the company's own terms: a moment as "2027-06-11 09:40"
 * on its wall, another row by its label, a text of the company in all its languages (`words.ts`). `index.ts` turns them into
 * rows in memory, or into the file an operator adds.
 */
import type { Said } from "./words.ts";

/** Friday 11 June 2027, 09:40 in Kiel. */
export const CLOCK = "2027-06-11 09:40";
export const TODAY = CLOCK.slice(0, 10);
export const SAMPLE_ZONE = "Europe/Berlin";

export class Link {
  readonly to: string;
  constructor(to: string) {
    this.to = to;
  }
}
/** Somebody who works there, as Adminium knows them. */
export class Person {
  readonly key: string;
  constructor(key: string) {
    this.key = key;
  }
}
export type Value = string | number | boolean | null | undefined | Said | Link | Person | Record<string, unknown> | readonly Record<string, unknown>[] | readonly string[];
export type Made = Record<string, Value>;

export const link = (label: string): Link => new Link(label);
export const person = (key: string): Person => new Person(key);
export const dayOf = (moment: string): string => moment.slice(0, 10);
export const daysTo = (day: string, from = TODAY): number => Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
/** So many minutes later, on the wall; no tour of the sample runs through a change of the clocks. */
export const later = (moment: string, minutes: number): string => new Date(Date.parse(`${moment.replace(" ", "T")}:00Z`) + minutes * 60_000).toISOString().slice(0, 16).replace("T", " ");

export class Sample {
  readonly tables = new Map<string, { label: string; row: Made }[]>();
  private readonly labels = new Map<string, Made>();
  /** Rows whose days are counted in months, whatever weekday that is: a reseller's statement is for the month before. */
  readonly inMonths = new Set<Made>();
  private months = false;

  /** What `run` adds is counted in months. */
  countedInMonths(run: () => void): void {
    this.months = true;
    run();
    this.months = false;
  }

  add(table: string, row: Made, label?: string): Link {
    const list = this.tables.get(table) ?? [];
    const name = label ?? `${table}:${String(list.length + 1)}`;
    if (this.labels.has(name)) throw new Error(`two rows of the sample are called "${name}"`);
    this.labels.set(name, row);
    list.push({ label: name, row });
    if (this.months) this.inMonths.add(row);
    this.tables.set(table, list);
    return new Link(name);
  }
  /** A row another part made, as this one needs it: a tour called off, a program with one thing more. */
  change(label: string, patch: Made): Link {
    Object.assign(this.of(label), patch);
    return new Link(label);
  }
  of(label: string): Made {
    const row = this.labels.get(label);
    if (row === undefined) throw new Error(`no row of the sample is called "${label}"`);
    return row;
  }
}
