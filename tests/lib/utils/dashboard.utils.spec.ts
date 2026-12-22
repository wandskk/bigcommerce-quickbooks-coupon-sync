import { describe, expect, it } from "vitest";
import { OrderSync } from "@/lib/services/order/orderSync";
import type { OrderSyncProps, OrderSyncStatus } from "@/lib/types/order.types";
import { buildDashboard } from "@/lib/utils/dashboard.utils";

const now = new Date("2026-01-10T12:34:56.000Z");

const sync = (changes: Partial<OrderSyncProps> = {}) =>
  OrderSync.restore({ ...OrderSync.receive({ orderId: 101, now }).toProps(), ...changes });

const rowOf = (changes: Partial<OrderSyncProps>) => buildDashboard([sync(changes)]).rows[0];

describe("buildDashboard", () => {
  it("describes a synced order", () => {
    const row = rowOf({
      status: "synced",
      couponCodes: ["SAVE10", "VIP"],
      documentId: "145",
      documentType: "SalesReceipt",
      attempts: 2,
    });

    expect(row).toEqual({
      orderId: 101,
      status: "synced",
      statusLabel: "Synced",
      couponCodes: "SAVE10, VIP",
      attempts: 2,
      document: "Sales receipt, id 145",
      updatedAt: "2026-01-10 12:34 UTC",
      updatedAtIso: "2026-01-10T12:34:56.000Z",
      reason: null,
      canRetry: false,
    });
  });

  it.each<[OrderSyncStatus, string, boolean]>([
    ["received", "Received", true],
    ["waiting_document", "Waiting for document", true],
    ["synced", "Synced", false],
    ["no_coupon", "No coupon", false],
    ["expired", "Expired", true],
    ["failed", "Failed", true],
  ])("labels %s as %s", (status, label, canRetry) => {
    expect(rowOf({ status })).toMatchObject({ statusLabel: label, canRetry });
  });

  it.each([
    ["ORDER_NOT_FOUND", "The order was not found in the store."],
    ["MULTIPLE_DOCUMENTS", "More than one sales document matches this order."],
    ["ACCOUNTING_PERIOD_CLOSED", "The accounting period of the document is closed."],
    ["NOTE_TOO_LONG", "The private note of the document has no room for the coupon."],
    ["COUPON_CODE_INVALID", "A coupon code has characters that cannot be written to the note."],
    ["DOCUMENT_UPDATE_REJECTED:6000", "QuickBooks refused the change to the document."],
    ["SOMETHING_NEW", "The order could not be processed."],
  ])("says %s in plain words", (failureReason, words) => {
    expect(rowOf({ status: "failed", failureReason }).reason).toBe(words);
  });

  it("says why a received order is on hold", () => {
    expect(rowOf({ heldSince: now }).reason).toBe("On hold: incomplete, cancelled or declined in the store.");
    expect(rowOf({}).reason).toBeNull();
  });

  it.each([
    ["QBO_NOT_CONNECTED", "QuickBooks is not connected."],
    ["QBO_RECONNECT_REQUIRED", "QuickBooks must be connected again."],
    ["TimeoutError", "The last attempt failed. It will be tried again."],
  ])("says %s on an order that is still open", (failureReason, words) => {
    expect(rowOf({ status: "received", failureReason }).reason).toBe(words);
    expect(rowOf({ status: "waiting_document", failureReason }).reason).toBe(words);
  });

  it("says why an order expired", () => {
    expect(rowOf({ status: "expired" }).reason).toBe("No sales document appeared within 72 hours.");
  });

  it("totals every status, including the ones with no order", () => {
    const { totals } = buildDashboard([sync({ status: "synced" }), sync({ status: "synced" }), sync({ status: "failed" })]);

    expect(totals.map(({ label, count }) => [label, count])).toEqual([
      ["Received", 0],
      ["Waiting for document", 0],
      ["Synced", 2],
      ["No coupon", 0],
      ["Expired", 0],
      ["Failed", 1],
    ]);
  });
});
