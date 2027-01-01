/**
 * This repo's own manifest and sample on a built Adminium, on every database: the plan, the install from nothing, the sample
 * added with every sum as the sample says it, an update with nothing changed, and the sample taken away again. Installing is
 * the owner's work, so the owner does it; what each role may do is in the other files.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { parseStaffConfig } from "@adminiumjs/app-kit/staff";
import { fileWorld } from "../data/sample/index.ts";
import { KEY, VERSION } from "../manifest/build.ts";
import { TABLES } from "../manifest/tables.ts";
import { doneIn, readFirst, removeSample } from "../screens/setup/first.ts";
import { enter } from "../staff/enter.ts";
import { liveStaff } from "../staff/live.ts";
import type { StaffPort } from "../staff/port.ts";
import { monthSpan, readTours, saveSettings } from "../staff/ports/figures.ts";
import { readToday } from "../staff/ports/office.ts";
import { addOnBundle, appBundle, boot, Caller, ENGINES, ok, serverVersion, until, type Engine, type Server } from "../testing/contract-harness.ts";
import { FILES } from "../testing/files.ts";
import { ADMIN, NOW, PORT_BASE, why, ZONE, type Row } from "../testing/company.ts";

const NEXT = VERSION.replace(/\d+$/, (n) => String(Number(n) + 1));
const PREFIX = `${KEY}_`;

describe.skipIf(why !== null)(`the install${why === null ? ` (${serverVersion()})` : `, skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], i) => {
    describe.skipIf(!available)(engine, () => {
      const said = fileWorld().rows;
      let server: Server;
      let owner: Caller;
      let connectionId = "";
      let ids: Record<string, string> = {};
      const rows = async (ref: string): Promise<Row[]> => {
        const out: Row[] = [];
        for (;;) {
          const page = ok(await owner.get<{ data: Row[] }>(`/api/v1/data/${connectionId}/${encodeURIComponent(ids[ref]!)}?limit=200&offset=${String(out.length)}`)).data;
          out.push(...page);
          if (page.length < 200) return out;
        }
      };
      const counts = async () => {
        const out: Record<string, number> = {};
        for (const ref of Object.keys(ids).sort()) out[ref] = (await rows(ref)).length;
        return out;
      };
      const upload = async (bundle: { buffer: Buffer; integrity: string }) => {
        const reply = await owner.post(`/api/v1/apps/upload?expectedSha512=${encodeURIComponent(bundle.integrity)}`, bundle.buffer);
        expect([200, 201], JSON.stringify(reply.body).slice(0, 800)).toContain(reply.status);
      };

      beforeAll(async () => {
        server = await boot(engine as Engine, PORT_BASE + FILES.indexOf("install") * 12 + i * 4, `trs_install_${engine}${process.env["CONTRACT_DB_SUFFIX"] ?? ""}`, { CONTRACT_NOW: String(NOW) });
        owner = new Caller(server.base, { origin: server.base });
        await owner.signIn(ADMIN.email, ADMIN.password);
        await server.setClock(NOW);
        connectionId = ok(await owner.get<{ connections: { id: string; name: string }[] }>("/api/v1/connections")).connections.find((c) => c.name === "northwind")!.id;
        ok(await owner.patch(`/api/v1/connections/${connectionId}`, { timezone: ZONE, currency: "EUR" }));
      }, 300_000);
      afterAll(async () => {
        await server?.stop();
      });

      it("is planned with no add-on needed, and made from nothing with no rule skipped", async () => {
        const app = appBundle();
        await upload(app);
        const body = { key: app.key, version: app.version, connectionId };
        const { plan } = ok(await owner.post<{ plan: { checksum: string; installable: boolean; addOns: { key: string; need: string }[] } }>("/api/v1/apps/plan", body));
        expect(plan.installable, JSON.stringify(plan).slice(0, 1500)).toBe(true);
        for (const addOn of plan.addOns) expect(addOn.need, addOn.key).not.toBe("requires");
        const installed = ok(await owner.post<{ rules: { skipped: unknown[] } }>("/api/v1/apps/install", { ...body, planChecksum: plan.checksum }));
        expect(JSON.stringify(installed.rules.skipped)).toBe("[]");
        const schema = ok(await owner.get<{ model: { tables: { id: string; name: string }[] } }>(`/api/v1/connections/${connectionId}/schema`));
        ids = Object.fromEntries(schema.model.tables.filter((t) => t.name.startsWith(PREFIX)).map((t) => [t.name.slice(PREFIX.length), t.id]));
        expect(Object.keys(ids).sort()).toEqual(TABLES.map((t) => t.ref).sort());
      }, 300_000);

      it("takes the sample: every table holds its rows", async () => {
        const { jobId } = ok(await owner.post<{ jobId: string }>(`/api/v1/apps/${KEY}/sample-data`));
        const job = await until(async () => {
          const reply = await owner.get<{ data: { status: string; lastError?: string } }>(`/api/v1/jobs/${jobId}`).catch(() => null);
          if (reply === null) return undefined;
          const found = ok(reply).data;
          return found.status === "succeeded" || found.status === "failed" ? found : undefined;
        }, "the sample to be added", 600_000, 1_000);
        expect(job.lastError ?? null, job.lastError).toBeNull();
        for (const [ref, n] of Object.entries(await counts())) expect(n, ref).toBe(said.get(ref)?.length ?? 0);
      }, 700_000);

      it("works out every copy, formula and total as the sample in memory does", async () => {
        const wrong: string[] = [];
        for (const table of TABLES) {
          const worked = table.columns.filter((c) => ["formula", "rollup"].some((rule) => c.rules?.[rule] !== undefined));
          const want = said.get(table.ref) ?? [];
          if (worked.length === 0 || want.length === 0) continue;
          const got = (await rows(table.ref)).sort((a, b) => Number(a["id"]) - Number(b["id"]));
          want.forEach((row, n) => {
            for (const c of worked) {
              // Every booking gets a number of its own when the sample is added: a sentence that names one is compared without it.
              const plain = (v: unknown) => (typeof v === "string" ? v.replace(/TO-[0-9A-Z]{8}/g, "TO-") : (v ?? null));
              const [a, b] = [plain(row[c.ref]), plain(got[n]?.[c.ref])];
              const asNumber = (v: unknown) => (typeof v === "boolean" ? Number(v) : v === "true" ? 1 : v === "false" ? 0 : Number(v));
              const same = a === null || b === null || a === "" || b === "" ? (a ?? "") === (b ?? "") : c.type === "text" ? a === b : c.type === "timestamptz" || c.type === "date" ? Date.parse(String(a)) === Date.parse(String(b)) : Math.abs(asNumber(a) - asNumber(b)) < 0.005;
              if (!same) wrong.push(`${table.ref}[${String(n)}].${c.ref}: sample ${String(a)}, Adminium ${String(b)}`);
            }
          });
        }
        expect(wrong.slice(0, 40), `${String(wrong.length)} differ`).toEqual([]);
      }, 300_000);

      it("updates to the next version with nothing changed: every row as it was", async () => {
        const before = await counts();
        await upload(appBundle({ version: NEXT }));
        const updated = await owner.post<{ from: string; to: string }>(`/api/v1/apps/${KEY}/update`, {});
        expect(updated.status, JSON.stringify(updated.body).slice(0, 800)).toBe(200);
        expect([updated.body.from, updated.body.to]).toEqual([VERSION, NEXT]);
        expect(await counts()).toEqual(before);
      }, 300_000);

      it("gives the sample back: no guest, tour or booking of it is left", async () => {
        ok(await owner.post(`/api/v1/apps/${KEY}/sample-data/remove-plan`));
        ok(await owner.post(`/api/v1/apps/${KEY}/sample-data/remove`, { keepChanged: false }));
        await until(async () => (ok(await owner.get<{ loaded: boolean }>(`/api/v1/apps/${KEY}/sample-data`)).loaded ? undefined : true), "the sample to be removed", 600_000, 2_000);
        const after = await counts();
        for (const ref of ["customers", "programs", "departures", "bookings", "payments"]) expect(after[ref], ref).toBe(0);
      }, 700_000);
    });

    // Somebody tries the sample with the add-ons beside it, looks at every page for an hour, and takes it away as Adminium offers: keep what I changed.
    describe.skipIf(!available)(`${engine}, the sample tried by its owner`, () => {
      let server: Server;
      let owner: Caller;
      let connectionId = "";
      let ids: Record<string, string> = {};
      let port: StaffPort;
      let clock = NOW;
      const rows = async (ref: string): Promise<Row[]> => ok(await owner.get<{ data: Row[] }>(`/api/v1/data/${connectionId}/${encodeURIComponent(ids[ref]!)}?limit=200`)).data;
      const loaded = async () => ok(await owner.get<{ loaded: boolean }>(`/api/v1/apps/${KEY}/sample-data`)).loaded;
      const add = async () => {
        ok(await owner.post(`/api/v1/apps/${KEY}/sample-data`));
        await until(async () => ((await loaded()) ? true : undefined), "the sample to be added", 600_000, 1_000);
      };
      const remove = async () => {
        ok(await owner.post(`/api/v1/apps/${KEY}/sample-data/remove-plan`));
        await removeSample(port);
        await until(async () => ((await loaded()) ? undefined : true), "the sample to be removed", 600_000, 2_000);
      };
      beforeAll(async () => {
        server = await boot(engine as Engine, PORT_BASE + FILES.indexOf("install") * 12 + i * 4, `trs_tried_${engine}${process.env["CONTRACT_DB_SUFFIX"] ?? ""}`, { CONTRACT_NOW: String(NOW) });
        owner = new Caller(server.base, { origin: server.base });
        await owner.signIn(ADMIN.email, ADMIN.password);
        await server.setClock(NOW);
        connectionId = ok(await owner.get<{ connections: { id: string; name: string }[] }>("/api/v1/connections")).connections.find((c) => c.name === "northwind")!.id;
        ok(await owner.patch(`/api/v1/connections/${connectionId}`, { timezone: ZONE, currency: "EUR" }));
        const beside = ["invoices", "offers", "earnings"].map(addOnBundle);
        const app = appBundle();
        for (const [kind, b] of [...beside.map((b) => ["add-ons", b] as const), ["apps", app] as const]) expect([200, 201]).toContain((await owner.post(`/api/v1/${kind}/upload?expectedSha512=${encodeURIComponent(b.integrity)}`, b.buffer)).status);
        const body = { key: app.key, version: app.version, connectionId };
        const { plan } = ok(await owner.post<{ plan: { checksum: string } }>("/api/v1/apps/plan", body));
        ok(await owner.post("/api/v1/apps/install", { ...body, planChecksum: plan.checksum, addOns: beside.map(({ key, version }) => ({ key, version })) }));
        const schema = ok(await owner.get<{ model: { tables: { id: string; name: string }[] } }>(`/api/v1/connections/${connectionId}/schema`));
        ids = Object.fromEntries(schema.model.tables.filter((t) => t.name.startsWith(PREFIX)).map((t) => [t.name.slice(PREFIX.length), t.id]));
        // The pages ask where they stand.
        vi.stubGlobal("window", { location: new URL(`${server.base}/apps/${KEY}/staff/`) });
        const load = async () => parseStaffConfig(ok(await owner.get(`/apps/${KEY}/staff/surface-config.json`)));
        port = { ...liveStaff((await load())!, async () => (await load())?.csrfToken ?? null, owner.fetcher()), now: () => clock };
      }, 400_000);
      afterAll(async () => {
        vi.unstubAllGlobals();
        await server?.stop();
      });

      it("leaves nothing of the made-up company behind after an hour on the staff side", async () => {
        await add();
        expect(port.addOns()).toEqual(expect.arrayContaining(["invoices", "offers"]));
        for (let n = 0; n <= 10; n += 1) {
          await enter(port);
          await Promise.all([readFirst(port), readToday(port), readTours(port, monthSpan("2027-06"))]);
          await server.setClock((clock = NOW + n * 6 * 60_000));
          await new Promise((r) => setTimeout(r, 6_000));
        }
        expect((await rows("settings"))[0]).toMatchObject({ paper_as: null, voucher_as: null });
        // The first steps still ask who the company is.
        expect(doneIn(await readFirst(port)).company).toBe(false);
        await remove();
        const left = await Promise.all(Object.keys(ids).sort().map(async (ref) => [ref, (await rows(ref)).length] as const));
        expect(left.filter(([, n]) => n > 0)).toEqual([]);
      }, 1_500_000);

      it("leaves a company typed over it, without the invented account, and hands that one to the add-ons", async () => {
        await add();
        await enter(port);
        const own = { name: "Kai & Co", street: "Quay 1", city: "20457 Hamburg", country: "DE", tax_id: "DE 123", email: "kai@example.com" };
        await saveSettings(port, own);
        expect((await rows("settings"))[0]).toMatchObject({ ...own, transfer_iban: null, phone: null, ack_text: null, weather_text: null, weeks_ahead: 12, refund_limit: null, paper_as: null, voucher_as: null });
        await remove();
        const kept = await rows("settings");
        expect(kept).toHaveLength(1);
        expect(kept[0]).toMatchObject(own);
        expect(Number(kept[0]!["transfer_ready"])).toBe(0);
        expect((await rows("bookings")).length + (await rows("programs")).length).toBe(0);
        await enter(port);
        expect((await rows("settings"))[0]).toMatchObject({ paper_as: "Kai & Co\nQuay 1\n20457 Hamburg\nDE 123\nDE\n", voucher_as: "Kai & Co\n+" });
        // The foot of a voucher's mail is suggested once: what the owner writes there afterwards stays theirs.
        const foot = async () => (await port.rows("offers/settings", { limit: 1 }))[0]!;
        expect(await foot()).toMatchObject({ from_name: "Kai & Co", address_lines: "Quay 1\n20457 Hamburg", tax_name: "USt-IdNr.", tax_number: "DE 123", foot_from: "tours" });
        await port.update("offers/settings", String((await foot())["id"]), { address_lines: "The old boathouse" });
        await saveSettings(port, { ...own, name: "Kai & Sons", street: "Quay 2" });
        await enter(port);
        expect(await foot()).toMatchObject({ from_name: "Kai & Sons", address_lines: "The old boathouse", tax_number: "DE 123" });
      }, 1_500_000);
    });
  });
});
