import { afterEach, describe, expect, it, vi } from "vitest";
import { OrderSync } from "@/lib/services/order/orderSync";
import { loadDashboard } from "@/app/dashboard/load-dashboard";

const listRecent = vi.fn();
vi.mock("@/lib/services/container", () => ({ getOrderSyncs: () => ({ listRecent }) }));

afterEach(() => vi.restoreAllMocks());

describe("loadDashboard", () => {
  it("builds the dashboard from the most recent orders", async () => {
    listRecent.mockResolvedValueOnce([OrderSync.receive({ orderId: 101, now: new Date() })]);

    await expect(loadDashboard()).resolves.toMatchObject({ rows: [{ orderId: 101 }] });
    expect(listRecent).toHaveBeenCalledWith(100);
  });

  it("returns null when the database fails, logging only a code", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    listRecent.mockRejectedValueOnce(Object.assign(new Error("secret detail"), { code: "ECONNREFUSED" }));

    await expect(loadDashboard()).resolves.toBeNull();
    expect(logged.mock.calls).toEqual([[JSON.stringify({ event: "dashboard_failed", code: "ECONNREFUSED" })]]);
  });
});
