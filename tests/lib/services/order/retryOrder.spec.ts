import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DomainError } from "@/lib/services/order/domainError";
import { OrderSync } from "@/lib/services/order/orderSync";
import { retryOrder } from "@/lib/services/order/retryOrder";
import type { OrderSyncStatus } from "@/lib/types/order.types";

const now = new Date("2026-01-10T12:00:00.000Z");

const stored = (status: OrderSyncStatus) =>
  OrderSync.restore({
    ...OrderSync.receive({ orderId: 101, now }).toProps(),
    status,
    failureReason: status === "failed" ? "ORDER_NOT_FOUND" : null,
    version: 3,
  });

function world(sync: OrderSync | null, save: (sync: OrderSync) => Promise<void> = async () => {}) {
  const saved: OrderSync[] = [];
  const executed: number[] = [];
  return {
    saved,
    executed,
    run: () =>
      retryOrder(
        {
          orderSyncs: {
            findByOrderId: async () => sync,
            save: async (written) => {
              await save(written);
              saved.push(written);
            },
          },
          reconcileOrder: {
            execute: async ({ orderId }) => {
              executed.push(orderId);
              return "synced";
            },
          },
          clock: { now: () => now },
        },
        101,
      ),
  };
}

beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("retryOrder", () => {
  it.each<OrderSyncStatus>(["failed", "expired"])("reopens a %s order, then reconciles it", async (status) => {
    const test = world(stored(status));

    await expect(test.run()).resolves.toBe("synced");

    expect(test.saved.map((sync) => sync.toProps())).toMatchObject([{ status: "received", failureReason: null }]);
    expect(test.executed).toEqual([101]);
  });

  it.each<OrderSyncStatus>(["received", "waiting_document"])("reconciles a %s order as it is", async (status) => {
    const test = world(stored(status));

    await test.run();

    expect(test.saved).toEqual([]);
    expect(test.executed).toEqual([101]);
  });

  it("leaves the order alone when another run wrote it first", async () => {
    const test = world(stored("failed"), () => Promise.reject(new DomainError("SAVE_CONFLICT")));

    await expect(test.run()).resolves.toBe("try_later");
    expect(test.executed).toEqual([]);
  });
});
