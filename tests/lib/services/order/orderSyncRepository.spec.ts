import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { OrderSync } from "@/lib/services/order/orderSync";
import { PostgresOrderSyncRepository } from "@/lib/services/order/orderSyncRepository";
import { ReconcileOrder } from "@/lib/services/order/reconcileOrder";
import type { OrderSyncProps } from "@/lib/types/order.types";
import { createTestDatabase, type TestDatabase } from "@/tests/helpers/testDatabase";

const HOUR = 60 * 60 * 1000;
const now = new Date("2026-01-10T12:00:00.000Z");
const hoursAgo = (hours: number) => new Date(now.getTime() - hours * HOUR);

const props = (changes: Partial<OrderSyncProps> = {}): OrderSyncProps => ({
  orderId: 101,
  status: "received",
  couponCodes: [],
  documentId: null,
  documentType: null,
  attempts: 0,
  failureReason: null,
  receivedAt: now,
  waitingSince: null,
  heldSince: null,
  updatedAt: now,
  version: 0,
  ...changes,
});

let database: TestDatabase;
let repository: PostgresOrderSyncRepository;

beforeAll(async () => {
  database = await createTestDatabase();
  repository = new PostgresOrderSyncRepository(database);
});
beforeEach(() => database.query("TRUNCATE order_syncs, sync_events"));
afterAll(() => database.close());

const insert = (changes: Partial<OrderSyncProps>) => repository.save(OrderSync.restore(props(changes)));
const events = () => database.query("SELECT order_id, at, status, attempts, failure_reason FROM sync_events");

describe("PostgresOrderSyncRepository", () => {
  it("returns null for an unknown order", async () => {
    expect(await repository.findByOrderId(101)).toBeNull();
  });

  it("round trips every property and increments the stored version", async () => {
    const full = props({
      status: "failed",
      couponCodes: ["SAVE10", "O'BRIEN"],
      documentId: "145",
      documentType: "SalesReceipt",
      attempts: 3,
      failureReason: "MULTIPLE_DOCUMENTS",
      receivedAt: hoursAgo(5),
      waitingSince: hoursAgo(4),
      heldSince: hoursAgo(3),
      updatedAt: hoursAgo(1),
    });

    await repository.save(OrderSync.restore(full));

    expect((await repository.findByOrderId(101))?.toProps()).toEqual({ ...full, version: 1 });
  });

  it("updates when the stored version matches", async () => {
    await insert({});

    await repository.save(OrderSync.restore(props({ status: "no_coupon", version: 1 })));

    expect((await repository.findByOrderId(101))?.toProps()).toMatchObject({ status: "no_coupon", version: 2 });
  });

  it("lets only one of two racing first inserts win", async () => {
    const results = await Promise.allSettled([insert({ attempts: 1 }), insert({ attempts: 2 })]);

    expect(results.map((result) => result.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(results.find((result) => result.status === "rejected")?.reason).toMatchObject({ code: "SAVE_CONFLICT" });
    expect(await events()).toHaveLength(1);
  });

  it.each([0, 1])("rejects stale version %i and writes nothing", async (version) => {
    await insert({});
    await repository.save(OrderSync.restore(props({ version: 1 })));

    await expect(insert({ status: "no_coupon", version })).rejects.toMatchObject({ code: "SAVE_CONFLICT" });

    expect((await repository.findByOrderId(101))?.status).toBe("received");
    expect(await events()).toHaveLength(2);
  });

  it("appends one event per save", async () => {
    await insert({ status: "failed", attempts: 1, failureReason: "ORDER_NOT_FOUND", updatedAt: hoursAgo(1) });

    expect(await events()).toEqual([
      { order_id: 101, at: hoursAgo(1), status: "failed", attempts: 1, failure_reason: "ORDER_NOT_FOUND" },
    ]);
  });

  it("recordEvent records a new order once and leaves an existing one alone", async () => {
    await repository.recordEvent(101, hoursAgo(2));
    await repository.recordEvent(101, now);

    expect((await repository.findByOrderId(101))?.toProps()).toEqual(
      props({ receivedAt: hoursAgo(2), updatedAt: hoursAgo(2), version: 1 }),
    );
    expect(await events()).toHaveLength(1);
  });

  it("recordEvent releases a held order, so it is swept again", async () => {
    await insert({ receivedAt: hoursAgo(100), heldSince: hoursAgo(100), updatedAt: hoursAgo(30) });

    await repository.recordEvent(101, now);

    expect((await repository.findByOrderId(101))?.toProps()).toEqual(
      props({ receivedAt: hoursAgo(100), heldSince: null, updatedAt: now, version: 2 }),
    );
    expect(await repository.listPending(now)).toHaveLength(1);
    expect(await events()).toHaveLength(2);
  });

  it("listRecent returns failed and expired orders first, so newer updates cannot push them off the list", async () => {
    await insert({ orderId: 1, status: "waiting_document", updatedAt: now });
    await insert({ orderId: 2, status: "expired", updatedAt: hoursAgo(3) });
    await insert({ orderId: 3, status: "synced", updatedAt: now });
    await insert({ orderId: 4, status: "failed", updatedAt: hoursAgo(2) });

    expect((await repository.listRecent(2)).map((sync) => sync.toProps().orderId)).toEqual([4, 2]);
  });

  it("listRecent returns the latest updates first, up to the limit", async () => {
    await insert({ orderId: 1, updatedAt: hoursAgo(3) });
    await insert({ orderId: 2, updatedAt: hoursAgo(1) });
    await insert({ orderId: 3, updatedAt: hoursAgo(2) });

    expect((await repository.listRecent(2)).map((sync) => sync.toProps().orderId)).toEqual([2, 3]);
  });

  it("listPending returns every open order except the ones held for 72 hours, oldest update first", async () => {
    await insert({ orderId: 1, status: "waiting_document", receivedAt: hoursAgo(500), updatedAt: hoursAgo(1) });
    await insert({ orderId: 2, heldSince: hoursAgo(71.9), updatedAt: hoursAgo(3) });
    await insert({ orderId: 3, heldSince: hoursAgo(72), updatedAt: hoursAgo(4) });
    await insert({ orderId: 8, receivedAt: hoursAgo(500), updatedAt: hoursAgo(2) });
    await insert({ orderId: 4, status: "synced", updatedAt: hoursAgo(5) });
    await insert({ orderId: 5, status: "no_coupon" });
    await insert({ orderId: 6, status: "expired" });
    await insert({ orderId: 7, status: "failed" });

    expect((await repository.listPending(now)).map((sync) => sync.toProps().orderId)).toEqual([2, 8, 1]);
  });

  it("listPending keeps an order through an outage longer than 72 hours", async () => {
    const clock = { now: () => hoursAgo(80) };
    const down = { get: () => Promise.reject(new Error("NETWORK_DOWN")) };
    const documents = { findByOrderId: async () => [], updateNote: async () => {} };
    await repository.recordEvent(101, hoursAgo(80));

    await expect(new ReconcileOrder(repository, down, documents, clock).execute({ orderId: 101 })).rejects.toThrow();

    expect(await repository.listPending(now)).toHaveLength(1);
  });

  it("listPending stops at the limit", async () => {
    await insert({ orderId: 1, updatedAt: hoursAgo(1) });
    await insert({ orderId: 2, updatedAt: hoursAgo(2) });

    expect((await repository.listPending(now, 1)).map((sync) => sync.toProps().orderId)).toEqual([2]);
  });
});
