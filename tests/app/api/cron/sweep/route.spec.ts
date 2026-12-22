import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OrderSync } from "@/lib/services/order/orderSync";
import { GET } from "@/app/api/cron/sweep/route";

const app = vi.hoisted(() => ({
  pending: [] as number[],
  reconciled: [] as number[],
  secondsPerOrder: 0,
}));

vi.mock("@/lib/services/container", () => ({
  getOrderSyncs: () => ({
    listPending: async (now: Date) => app.pending.map((orderId) => OrderSync.receive({ orderId, now })),
  }),
  getReconcileOrder: () => ({
    execute: async ({ orderId }: { orderId: number }) => {
      app.reconciled.push(orderId);
      vi.advanceTimersByTime(app.secondsPerOrder * 1000);
      if (orderId === 102) throw new Error("NETWORK_DOWN");
      return "synced";
    },
  }),
}));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.stubEnv("CRON_SECRET", "long-test-cron-secret");
  vi.spyOn(console, "error").mockImplementation(() => {});
  app.pending = [101, 102, 103];
  app.reconciled = [];
  app.secondsPerOrder = 0;
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

const sweep = (authorization?: string) =>
  GET(new Request("https://app.test/api/cron/sweep", { headers: authorization ? { authorization } : {} }));

describe("sweep", () => {
  it.each([undefined, "Bearer guess", "long-test-cron-secret"])("refuses the authorization %s", async (authorization) => {
    const response = await sweep(authorization);

    expect(response.status).toBe(401);
    expect(app.reconciled).toEqual([]);
  });

  it("reconciles every pending order, one failure not stopping the others", async () => {
    const response = await sweep("Bearer long-test-cron-secret");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ pending: 3, processed: 3, outcomes: { synced: 2, error: 1 } });
    expect(app.reconciled).toEqual([101, 102, 103]);
  });

  it("leaves the rest for the next run when the time budget is spent", async () => {
    app.secondsPerOrder = 150;

    const response = await sweep("Bearer long-test-cron-secret");

    expect(await response.json()).toEqual({ pending: 3, processed: 2, outcomes: { synced: 1, error: 1 } });
    expect(app.reconciled).toEqual([101, 102]);
  });
});
