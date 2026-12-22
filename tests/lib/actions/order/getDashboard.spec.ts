import { afterEach, describe, expect, it, vi } from "vitest";
import { getDashboard } from "@/lib/actions/order/getDashboard";
import { OrderSync } from "@/lib/services/order/orderSync";

const listRecent = vi.fn();
vi.mock("@/lib/services/container", () => ({ getOrderSyncs: () => ({ listRecent }) }));

afterEach(() => vi.restoreAllMocks());

describe("getDashboard", () => {
  it("builds the dashboard from the most recent orders", async () => {
    listRecent.mockResolvedValueOnce([OrderSync.receive({ orderId: 101, now: new Date() })]);

    await expect(getDashboard()).resolves.toMatchObject({ rows: [{ orderId: 101 }] });
    expect(listRecent).toHaveBeenCalledWith(100);
  });

  it("returns null when the database fails, logging only a code", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    listRecent.mockRejectedValueOnce(Object.assign(new Error("secret detail"), { code: "ECONNREFUSED" }));

    await expect(getDashboard()).resolves.toBeNull();
    expect(logged.mock.calls).toEqual([[JSON.stringify({ event: "dashboard_failed", code: "ECONNREFUSED" })]]);
  });
});
