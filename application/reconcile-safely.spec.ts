import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DomainError } from "@/lib/services/order/domainError";
import { reconcileSafely } from "@/lib/services/order/reconcileSafely";

const failingWith = (error: unknown) => ({ execute: () => Promise.reject(error) });

let logged: string[];
beforeEach(() => {
  logged = [];
  for (const level of ["log", "error"] as const) {
    vi.spyOn(console, level).mockImplementation((line: string) => void logged.push(line));
  }
});
afterEach(() => vi.restoreAllMocks());

describe("reconcileSafely", () => {
  it("returns the status of the order and logs nothing", async () => {
    await expect(reconcileSafely({ execute: async () => "synced" }, 101)).resolves.toBe("synced");
    expect(logged).toEqual([]);
  });

  it("leaves a save conflict for a later run", async () => {
    await expect(reconcileSafely(failingWith(new DomainError("SAVE_CONFLICT")), 101)).resolves.toBe("try_later");
    expect(logged.map((line) => JSON.parse(line))).toEqual([
      { event: "reconcile_postponed", orderId: 101, code: "SAVE_CONFLICT" },
    ]);
  });

  it("logs one line with the order id and the details of the error, without the message", async () => {
    const error = Object.assign(new Error("secret detail"), { code: "HTTP_500", service: "quickbooks", status: 500 });

    await expect(reconcileSafely(failingWith(error), 101)).resolves.toBe("error");
    expect(logged.map((line) => JSON.parse(line))).toEqual([
      { event: "reconcile_failed", orderId: 101, code: "HTTP_500", service: "quickbooks", status: 500 },
    ]);
  });
});
