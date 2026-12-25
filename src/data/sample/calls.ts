/** What Adminium answers beyond rows where the made-up company asks it: it takes payments through a service that is no one's. */
import type { SampleCall } from "../../staff/sample.ts";

export const SAMPLE_CALLS: Readonly<Record<string, SampleCall>> = {
  "GET /surface-config.json": () => ({ payments: { on: true, online: true } }),
  "GET /api/v1/payments/setup": () => ({ data: { canManage: false, services: [{ name: "Stripe", status: "on", test: { check: { ok: true } } }] } }),
  "POST /api/v1/payments/apps/switch": () => ({}),
  "GET /api/v1/apps/tours/sample-data": () => ({ loaded: false }),
  "POST /api/v1/apps/tours/sample-data/remove": () => ({}),
};
