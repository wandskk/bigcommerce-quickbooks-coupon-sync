import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/webhooks/bigcommerce/route";
import { PostgresOrderSyncRepository } from "@/lib/services/order/orderSyncRepository";
import { createTestDatabase, type TestDatabase } from "@/tests/helpers/testDatabase";

const app = vi.hoisted(() => ({
  orderSyncs: null as unknown,
  reconciled: [] as number[],
  afterResponse: [] as (() => unknown)[],
}));

vi.mock("next/server", () => ({ after: (task: () => unknown) => void app.afterResponse.push(task) }));
vi.mock("@/lib/services/container", () => ({
  getOrderSyncs: () => app.orderSyncs,
  getReconcileOrder: () => ({
    execute: async ({ orderId }: { orderId: number }) => {
      app.reconciled.push(orderId);
      return "synced";
    },
  }),
}));

let database: TestDatabase;
let repository: PostgresOrderSyncRepository;
beforeAll(async () => {
  database = await createTestDatabase();
  repository = new PostgresOrderSyncRepository(database);
});
afterAll(() => database.close());

beforeEach(async () => {
  await database.query("DELETE FROM sync_events");
  await database.query("DELETE FROM order_syncs");
  app.orderSyncs = repository;
  app.reconciled = [];
  app.afterResponse = [];
  vi.stubEnv("BIGCOMMERCE_WEBHOOK_SECRET", "long-test-hook-secret");
  vi.stubEnv("BIGCOMMERCE_CLIENT_SECRET", "client-secret");
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

const delivery = (body: string, secret = "long-test-hook-secret") =>
  new Request("https://app.test/api/webhooks/bigcommerce", {
    method: "POST",
    headers: { "x-webhook-secret": secret },
    body,
  });
const orderEvent = JSON.stringify({ scope: "store/order/created", data: { type: "order", id: 101 } });

describe("BigCommerce webhook", () => {
  it("records the order as received and reconciles only after answering", async () => {
    const response = await POST(delivery(orderEvent));

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("");
    expect((await repository.findByOrderId(101))?.status).toBe("received");
    expect(app.reconciled).toEqual([]);

    await Promise.all(app.afterResponse.map((task) => task()));
    expect(app.reconciled).toEqual([101]);
  });

  it("refuses a delivery with the wrong secret", async () => {
    const response = await POST(delivery(orderEvent, "guess"));

    expect(response.status).toBe(401);
    expect(await repository.findByOrderId(101)).toBeNull();
    expect(app.afterResponse).toEqual([]);
  });

  it.each(["not json", JSON.stringify({ scope: "store/product/created" })])(
    "accepts and logs a payload a retry would not fix: %s",
    async (body) => {
      const response = await POST(delivery(body));

      expect(response.status).toBe(200);
      expect(console.warn).toHaveBeenCalledOnce();
      expect(app.afterResponse).toEqual([]);
    },
  );

  it("answers 500 when the database is down, so the delivery is retried", async () => {
    app.orderSyncs = { recordEvent: () => Promise.reject(new Error("connection refused")) };

    const response = await POST(delivery(orderEvent));

    expect(response.status).toBe(500);
    expect(app.afterResponse).toEqual([]);
  });
});
