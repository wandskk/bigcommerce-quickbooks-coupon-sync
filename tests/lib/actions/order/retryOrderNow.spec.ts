import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { retryOrderNow } from "@/lib/actions/order/retryOrderNow";
import { OrderSync } from "@/lib/services/order/orderSync";

const mocks = vi.hoisted(() => ({
  headers: vi.fn<() => Promise<Headers>>(),
  refresh: vi.fn(),
  execute: vi.fn(async () => "synced"),
  findByOrderId: vi.fn(),
  save: vi.fn(),
}));

vi.mock("next/headers", () => ({ headers: mocks.headers }));
vi.mock("next/cache", () => ({ refresh: mocks.refresh }));
vi.mock("@/lib/services/container", () => ({
  clock: { now: () => new Date() },
  getOrderSyncs: () => ({ findByOrderId: mocks.findByOrderId, save: mocks.save }),
  getReconcileOrder: () => ({ execute: mocks.execute }),
}));

const admin = new Headers({ authorization: `Basic ${Buffer.from("admin:long-test-password").toString("base64")}` });

const form = (orderId: string) => {
  const data = new FormData();
  data.set("orderId", orderId);
  return data;
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("ADMIN_PASSWORD", "long-test-password");
  mocks.findByOrderId.mockResolvedValue(OrderSync.receive({ orderId: 101, now: new Date() }));
});
afterEach(() => vi.unstubAllEnvs());

describe("retryOrderNow", () => {
  it("refuses a request without the admin password and touches nothing", async () => {
    mocks.headers.mockResolvedValue(new Headers());

    await expect(retryOrderNow(form("101"))).rejects.toThrow("UNAUTHORIZED");

    expect(mocks.findByOrderId).not.toHaveBeenCalled();
    expect(mocks.execute).not.toHaveBeenCalled();
  });

  it("reconciles the order and refreshes the page", async () => {
    mocks.headers.mockResolvedValue(admin);

    await retryOrderNow(form("101"));

    expect(mocks.execute).toHaveBeenCalledWith({ orderId: 101 });
    expect(mocks.refresh).toHaveBeenCalled();
  });

  it.each(["", "abc", "-1", "1.5"])("ignores the order id %j", async (orderId) => {
    mocks.headers.mockResolvedValue(admin);

    await retryOrderNow(form(orderId));

    expect(mocks.execute).not.toHaveBeenCalled();
  });
});
