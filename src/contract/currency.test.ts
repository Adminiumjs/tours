/**
 * What a guest is asked to pay stands in the currency their page shows. A payment is asked in the currency of the company's
 * settings, everything is shown in Adminium's own: a new company takes that one, and where the two differ nothing is paid
 * until the owner has said which is right. A company that began before 0.1.5 may still have two: here it is made so, on the last
 * release as published, and updated in place.
 */
import { parseStaffConfig } from "@adminiumjs/app-kit/staff";
import { beforeAll, describe, expect, it } from "vitest";

import { hold, readBooking } from "../data/public/booking.ts";
import { refOf } from "../data/public/doors.ts";
import type { PublicPort } from "../data/public/port.ts";
import { readShelf } from "../data/public/tours.ts";
import { VERSION } from "../manifest/build.ts";
import { liveStaff } from "../staff/live.ts";
import { newKey, type StaffPort } from "../staff/port.ts";
import { saveSettings } from "../staff/ports/figures.ts";
import { buyerOf, readPapers, writeInvoice } from "../staff/ports/invoices.ts";
import { chooseCurrency } from "../staff/TwoCurrencies.tsx";
import { companyOn, ok, why, type Company, type Row, type StaffKey } from "../testing/company.ts";
import { appBundle, ENGINES, lastRelease, type Caller } from "../testing/contract-harness.ts";

const OWN = refOf("own_booking");
const LAST = why === null ? lastRelease() : null;
if (LAST === null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error("CONTRACT_LAST_TARBALL names no package of the last release");

async function portOf(caller: Caller): Promise<StaffPort> {
  const load = async () => parseStaffConfig(ok(await caller.get("/apps/tours/staff/surface-config.json")));
  return liveStaff((await load())!, async () => (await load())?.csrfToken ?? null, caller.fetcher());
}
/** What the payment service was asked for, the newest first. */
const asked = async (co: Company) => ok(await co.root.get<{ data: { rows: { asked: { amount: string; currency: string } }[] } }>("/api/v1/payments/activity")).data.rows.map((r) => r.asked);
const RENDER = "/api/v1/apps/tours/documents/render";
const asBefore = (booking: unknown) => ({ ref: "bookings", kind: "invoice", pk: { id: booking }, locale: "en-US" });
let n = 0;
/** Two adults at 38.00, held on the guests' page. */
async function holds(co: Company, page: PublicPort, day: Row): Promise<string> {
  n += 1;
  const tour = (await readShelf(page, "en-US")).tours.find((x) => x.slug === "harbour-by-boat")!;
  await hold(page, { departure: { id: String(day["id"]), tour: tour.id }, prices: tour.prices, party: { [String(co.at.adult["id"])]: 2 }, codes: [], language: "en-US" }, { name: "Lee Tan", email: `lee.${String(n)}@day-guests.dev`, phone: "", acknowledged: true, news: false }, { expect: "76.00", key: newKey(), terms: null });
  return (await readBooking(page, null))!.id;
}
/** Booked and paid on the guests' page: the currency it showed. */
async function paysOnline(co: Company, day: Row): Promise<string> {
  let shown = "";
  await co.rehearsed(async (page) => {
    shown = page.currency();
    expect(await page.canPay()).toBe(true);
    const id = await holds(co, page, day);
    expect(await page.pay("own_booking", id)).toContain("/pay/");
    ok(await (await co.checkout("link", OWN, id, String((await co.row("bookings", id))["link_token"]))).finish());
  });
  return shown;
}

for (const [engine, there] of ENGINES) {
  describe.skipIf(why !== null || !there)(`${engine}, a new company`, () => {
    const co = companyOn(engine, "currency", { bare: true, currency: "GBP" });
    it("takes Adminium's own currency, whoever's page the first row is saved on", async () => {
      const saved = await saveSettings(await portOf(co.staff.owner.caller), { name: "Quay Tours", city: "Whitby", country: "GB", email: "hello@day-guests.dev" });
      expect(saved["currency"]).toBe("GBP");
      // A currency somebody names stands.
      expect((await saveSettings(await portOf(co.root), { currency: "CHF" }))["currency"]).toBe("CHF");
      expect((await saveSettings(await portOf(co.root), { phone: "01947 000042" }))["currency"]).toBe("CHF");
    });
  });
  describe.skipIf(why !== null || !there || LAST === null)(`${engine}, a company with two`, () => {
    const co = companyOn(engine, "currency", { online: true, currency: "GBP", addOns: ["invoices"], ...(LAST === null ? {} : { app: LAST }) });
    const ports = {} as Record<StaffKey | "admin", StaffPort>;
    let day: Row;
    let paper: string;
    let before: string;
    let old = "";
    let paid: unknown;
    const words = async () => (await co.root.fetcher()(new URL(paper, co.base).href)).text();
    beforeAll(async () => {
      for (const who of ["owner", "desk", "office", "money"] as const) ports[who] = await portOf(co.staff[who].caller);
      ports.admin = await portOf(co.root);
      day = await co.departure(200);
      await saveSettings(ports.admin, { currency: "EUR" });
    }, 200_000);

    it("was asked for euros under prices in pounds, before anything looked", async () => {
      expect([(await co.rows("settings"))[0]!["currency"], ports.owner.currency()]).toEqual(["EUR", "GBP"]);
      const sold = await co.booked(day, { adults: 2 });
      paid = sold["id"];
      // As the last release's page drew it: from the booking itself.
      paper = (await ports.owner.call<{ printUrl: string }>("POST", RENDER, asBefore(paid))).printUrl;
      before = await words();
      // As the page did before 0.1.5: it asked without looking.
      await co.rehearsed(async (page) => {
        old = await holds(co, page, day);
      });
      ok(await (await co.checkout("link", OWN, old, String((await co.row("bookings", old))["link_token"]))).finish());
      expect(await asked(co)).toEqual([{ amount: "76.00", currency: "EUR" }]);
      await co.until(async () => ((await co.row("bookings", old))["state"] === "booked" ? true : undefined), "the payment to be written down", 60_000, 250);
    });
    it("is updated in place, and every row stays", async () => {
      const all = async () => Object.fromEntries(await Promise.all(["settings", "bookings", "booking_lines", "payments", "program_prices"].map(async (t) => [t, await co.rows(t)] as const)));
      // The rule that files a booking under its customer runs a moment later.
      await co.until(async () => ((await co.rows("bookings")).every((b) => b["customer_id"] !== null) ? true : undefined), "the bookings to be filed", 60_000, 250);
      const rows = await all();
      const app = appBundle(VERSION === LAST!.version ? { version: VERSION.replace(/\d+$/, (x) => String(Number(x) + 1)) } : {});
      expect([200, 201]).toContain((await co.root.post(`/api/v1/apps/upload?expectedSha512=${encodeURIComponent(app.integrity)}`, app.buffer)).status);
      // Guests may write more of their booking than before: the owner says yes to that.
      const wider = await co.root.post("/api/v1/apps/tours/update", {});
      expect([wider.status, wider.code], JSON.stringify(wider)).toEqual([422, "PUBLIC_WIDER"]);
      expect(ok(await co.root.post<{ from: string; to: string }>("/api/v1/apps/tours/update", { publicWider: true }))).toMatchObject({ from: LAST!.version, to: app.version });
      // With columns it did not have, and every value it had.
      expect(await all()).toMatchObject(rows);
    });
    it("asks nobody for money until one is chosen, and holds the places all the same", async () => {
      await co.rehearsed(async (page) => {
        expect([page.currency(), await page.canPay()]).toEqual(["GBP", false]);
        const id = await holds(co, page, day);
        await expect(page.pay("own_booking", id)).rejects.toMatchObject({ code: "OTHER_CURRENCY" });
      });
      expect(await asked(co)).toHaveLength(1);
    });
    it("is asked for what the page shows once the owner has chosen", async () => {
      await expect(chooseCurrency(ports.desk, "GBP")).rejects.toThrow();
      expect((await ports.owner.money()).currency).toBe("GBP");
      await chooseCurrency(ports.owner, "GBP");
      expect(await paysOnline(co, day)).toBe("GBP");
      expect((await asked(co))[0]).toEqual({ amount: "76.00", currency: "GBP" });
    });
    it("stops a page that was open while the settings changed", async () => {
      await co.rehearsed(async (page) => {
        const id = await holds(co, page, day);
        await saveSettings(ports.admin, { currency: "EUR" });
        await expect(page.pay("own_booking", id)).rejects.toMatchObject({ code: "OTHER_CURRENCY" });
      });
      expect(await asked(co)).toHaveLength(2);
    });
    it("may choose the other one too, where they look after Adminium: both say it then", async () => {
      expect((await ports.admin.money()).mayChange).toBe(true);
      await chooseCurrency(ports.admin, "EUR");
      expect(await paysOnline(co, day)).toBe("EUR");
      expect((await asked(co))[0]).toEqual({ amount: "76.00", currency: "EUR" });
    });
    it("leaves the invoice that was issued, and what was paid, as they were", async () => {
      expect(await words()).toBe(before);
      const came = (await co.rows("payments")).filter((p) => String(p["booking_id"]) === old);
      expect(came.map((p) => p["currency"])).toEqual(["EUR"]);
    });
    it("shows that paper to whoever could open it, draws none that way any more, and writes an invoice with a number", async () => {
      for (const who of ["office", "money", "owner"] as const) {
        ports[who] = await portOf(co.staff[who].caller);
        const { before } = await readPapers(ports[who], String(paid));
        expect(before, who).toHaveLength(1);
        expect((await co.staff[who].caller.fetcher()(new URL(before[0]!.url, co.base).href)).status, who).toBe(200);
      }
      await expect(ports.owner.call("POST", RENDER, asBefore(old))).rejects.toMatchObject({ code: "DOCUMENT_NOT_FOR_ROW" });
      const booking = await co.row("bookings", paid);
      const made = await writeInvoice(ports.office, booking, buyerOf(booking), newKey());
      expect(made).toMatchObject({ number: "T-0001", state: "sent" });
      expect(Number(made["total"])).toBe(Number(booking["total"]));
    });
  });
}
