/** What the plan says before anybody presses: who is away, who is on another tour, who could change places, what a weekly tour makes. */
import { describe, expect, it } from "vitest";

import type { Row } from "../../data/rows.ts";
import type { StaffPort } from "../../staff/port.ts";
import { lastToLead, setLeads, type Plan } from "../../staff/ports/office.ts";
import { picksFor } from "./Away.tsx";
import { costWith, payWith } from "./Costs.tsx";
import { amountTyped, boatClash, isSilent, optionsFor, previewOf, timeTyped, troublesOf } from "./plan.ts";

const dayOf = (at: string) => at.slice(0, 10);
const tour = (id: string, from: number, to: number, more: Row = {}): Row => ({ id, program_id: "1", state: "planned", language: "de-DE", starts_at: `2027-06-19T${String(from).padStart(2, "0")}:00:00Z`, ends_at: `2027-06-19T${String(to).padStart(2, "0")}:00:00Z`, guide_id: null, vehicle_id: null, ...more });
const guide = (id: string, more: Row = {}): Row => ({ id, name: `Guide ${id}`, active: 1, languages: ["de-DE"], ...more });
const planOf = (more: Partial<Plan>): Plan => ({ tours: [], helpers: [], guides: [guide("1"), guide("2"), guide("3")], leads: [], absences: [], vehicles: [], closures: [], refusals: [], refusedSlots: [], programs: [], ...more });
const away = (id: string, from: string, to: string): Row => ({ guide_id: id, from_on: from, to_on: to });
const fits = (t: Row, plan: Plan) => Object.fromEntries(optionsFor(t, plan, dayOf).map((o) => [o.guide["id"], o.fit]));

describe("who may lead a tour", () => {
  it("says why each cannot: away, on another tour, not one of those named, a licence that has ended", () => {
    const t = tour("1", 11, 14, { guide_id: "4" });
    const plan = planOf({
      tours: [t, tour("2", 13, 15, { guide_id: "1" })], guides: ["1", "2", "3", "4", "5", "6"].map((id) => guide(id, id === "5" ? { licence_until: "2027-06-18" } : {})),
      absences: [away("2", "2027-06-19", "2027-06-19T00:00:00.000Z")], leads: ["1", "2", "4", "5", "6"].map((id) => ({ program_id: 1, guide_id: Number(id) })),
    });
    expect(fits(t, plan)).toEqual({ 1: "leads", 2: "away", 3: "may-not", 4: "now", 5: "licence", 6: "free" });
    expect(optionsFor(t, plan, dayOf)[0]!.guide["id"]).toBe("6");
  });
  it("one tour ends as the next begins: the same guide may lead both", () => {
    const t = tour("1", 11, 14);
    expect(fits(t, planOf({ tours: [t, tour("2", 14, 16, { guide_id: "1" }), tour("3", 9, 11, { guide_id: "1" })] }))["1"]).toBe("free");
    expect(fits(t, planOf({ tours: [t, tour("2", 13, 16, { guide_id: "1", state: "called_off" })] }))["1"]).toBe("free");
  });
  it("offers to change places only where both are free for the other's", () => {
    const [a, b] = [tour("1", 11, 14, { guide_id: "1" }), tour("2", 12, 15, { guide_id: "2" })];
    const swap = (plan: Plan) => optionsFor(a, plan, dayOf).find((o) => o.guide["id"] === "2")!.swap;
    expect(swap(planOf({ tours: [a, b] }))).toBe(true);
    expect(swap(planOf({ tours: [a, b, tour("3", 14, 16, { guide_id: "1" })] }))).toBe(false);
    expect(swap(planOf({ tours: [a, b], leads: [{ program_id: "1", guide_id: "2" }] }))).toBe(false);
  });
  it("names what is wrong with a tour, and says nothing of guides to whoever reads none", () => {
    const t = tour("1", 11, 14, { guide_id: "1", state: "to_decide", booked: 2, minimum: 4 });
    const plan = planOf({ tours: [t, tour("2", 13, 15, { guide_id: "1" })], absences: [away("1", "2027-06-18", "2027-06-20")] });
    expect(troublesOf(t, plan, dayOf, true).map((x) => x.kind)).toEqual(["away", "twice", "few"]);
    expect(troublesOf(t, plan, dayOf, false).map((x) => x.kind)).toEqual(["few"]);
    expect(troublesOf({ ...t, state: "done" }, plan, dayOf, true)).toEqual([]);
  });
  it("sees a boat that is out", () => {
    const t = tour("1", 11, 14, { vehicle_id: 7 });
    expect(boatClash(t, { tours: [t, tour("2", 12, 13, { vehicle_id: "7" })] })?.["id"]).toBe("2");
    expect(boatClash(t, { tours: [t, tour("2", 12, 13)] })).toBeNull();
  });
});

describe("handing over the tours of somebody who is away", () => {
  const options = (tours: Row[]) => (t: Row) => optionsFor(t, planOf({ tours, guides: [guide("1"), guide("2")] }), dayOf);
  it("never picks one guide for two tours at once, and leaves the second open", () => {
    const tours = [tour("1", 11, 14, { guide_id: "9" }), tour("2", 12, 15, { guide_id: "9" }), tour("3", 13, 16, { guide_id: "9" })];
    expect(picksFor(tours, options(tours), {})).toEqual({ 1: "1", 2: "2", 3: "" });
  });
  it("keeps what was picked by hand", () => {
    const tours = [tour("1", 11, 14, { guide_id: "9" }), tour("2", 12, 15, { guide_id: "9" })];
    expect(picksFor(tours, options(tours), { 2: "1" })).toEqual({ 1: "2", 2: "1" });
    expect(picksFor(tours, options(tours), { 1: "off" })).toEqual({ 1: "off", 2: "1" });
  });
});

describe("what a weekly tour makes", () => {
  const ask = { weekdays: ["sat"], times: [{ starts: "11:00", guide: "1" }], from: "2027-06-12", until: null, minutes: 180, vehicle: null, today: "2027-06-11", weeksAhead: 4, zone: "UTC" };
  it("counts the weeks, the closed day, the guide who is away and the one who leads another then", () => {
    const seen = previewOf(ask, { tours: [tour("9", 12, 13, { guide_id: "1" })], helpers: [], absences: [away("1", "2027-06-26", "2027-06-27")], closures: [{ from_on: "2027-07-03", to_on: "2027-07-03", reason: "Regatta" }] });
    expect(seen).toMatchObject({ aWeek: 1, all: 4, onClosed: 1, closedDays: 1, busy: 1, away: 1, made: 2, last: "2027-07-09" });
  });
  it("makes nothing before today and nothing after the end", () => {
    const seen = previewOf({ ...ask, from: "2027-01-01", until: "2027-06-19" }, { tours: [], helpers: [], absences: [], closures: [] });
    expect([seen.all, seen.last]).toEqual([2, "2027-06-19"]);
  });
});

describe("what somebody types", () => {
  it("takes a time as it is written anywhere", () => {
    expect(["9", "9.30", "930", "14:05", " 7 h 15"].map(timeTyped)).toEqual(["09:00", "09:30", "09:30", "14:05", "07:15"]);
    expect(["25", "9:75", "soon", ""].map(timeTyped)).toEqual([null, null, null, null]);
  });
  it("takes an amount with a point or a comma", () => {
    expect(["6,50", "6.5", "1 200", "0"].map((x) => amountTyped(x, 2))).toEqual(["6.50", "6.50", "1200.00", "0.00"]);
    expect(["-3", "6,505", "free", ""].map((x) => amountTyped(x, 2))).toEqual([null, null, null, null]);
    expect([amountTyped("1,900", 0), amountTyped("1.5", 0), amountTyped("2,605", 3)]).toEqual(["1900", null, "2.605"]);
  });
});

describe("what a tour costs", () => {
  it("by the head, for the tour, by the group", () => {
    expect([costWith({ cost: "4.50", cost_basis: "person" }, 6), costWith({ cost: "90", cost_basis: "tour" }, 6), costWith({ cost: "20", cost_basis: "group", group_of: 4 }, 6)]).toEqual([27, 90, 40]);
  });
  it("leaves the pay out where it may not be read", () => {
    expect(payWith({ pay_tour: "60", pay_hour: "10", pay_guest: "1" }, 90, 8)).toBe(83);
    expect(payWith({ name: "Jule" }, 90, 8)).toBeNull();
  });
});

it("a supplier is silent after three days, counted from the last time they were asked", () => {
  const now = Date.parse("2027-06-11T08:00:00Z");
  const part = { state: "asked", asked_at: "2027-06-07T08:00:00Z" };
  expect([isSilent(part, now), isSilent({ ...part, new_number_at: "2027-06-10T08:00:00Z" }, now), isSilent({ ...part, state: "confirmed" }, now), isSilent({ state: "asked", asked_at: null }, now)]).toEqual([true, false, false, false]);
});

describe("which tours a guide may lead", () => {
  const programs = [{ id: "1" }, { id: "2" }];
  const guides = [guide("1"), guide("2"), guide("3", { active: 0 })];
  const recorded = () => {
    const calls: string[] = [];
    const port = { save: async (t: string, v: Row) => { calls.push(`+ ${t} ${String(v["guide_id"])}/${String(v["program_id"])}`); return v; }, remove: async (t: string, id: string) => void calls.push(`- ${t} ${id}`) } as unknown as StaffPort;
    return { calls, port };
  };
  it("unticked at a tour open to all, the others who work here are named", async () => {
    const { calls, port } = recorded();
    await setLeads(port, "1", ["2"], { programs, guides, leads: [] });
    expect(calls).toEqual(["+ program_guides 2/1"]);
  });
  it("the last one named stays: with nobody named everybody might lead it", async () => {
    const leads = [{ id: "8", program_id: "1", guide_id: "1" }, { id: "9", program_id: "2", guide_id: "1" }, { id: "10", program_id: "2", guide_id: "2" }];
    expect(lastToLead("1", [], { programs, guides, leads }).map((p) => p["id"])).toEqual(["1"]);
    const { calls, port } = recorded();
    await setLeads(port, "1", [], { programs, guides, leads });
    expect(calls).toEqual(["- program_guides 9"]);
  });
});
