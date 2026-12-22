import { describe, expect, it } from "vitest";
import { DomainError } from "@/lib/services/order/domainError";
import { OrderSync, type OrderSyncProps, type OrderSyncStatus } from "@/lib/services/order/orderSync";

const errorWith = (code: string) => expect.objectContaining({ code });
const HOUR = 60 * 60 * 1000;
const start = new Date("2026-01-10T12:00:00.000Z");
const later = (hours: number) => new Date(start.getTime() + hours * HOUR);
const document = { id: "145", type: "Invoice" as const };
const codes = ["SAVE10"];

const stored = (status: OrderSyncStatus): OrderSyncProps => ({
  orderId: 101,
  status,
  couponCodes: ["SAVE10"],
  documentId: null,
  documentType: null,
  attempts: 2,
  failureReason: status === "failed" ? "MULTIPLE_DOCUMENTS" : null,
  receivedAt: new Date(start),
  waitingSince: status === "waiting_document" ? new Date(start) : null,
  heldSince: null,
  updatedAt: new Date(start),
  version: 3,
});
const orderIn = (status: OrderSyncStatus) => OrderSync.restore(stored(status));

const transitions: [string, (order: OrderSync) => void][] = [
  ["markNoCoupon", (order) => order.markNoCoupon(later(100))],
  ["waitForDocument", (order) => order.waitForDocument(codes, later(100))],
  ["markSynced", (order) => order.markSynced(codes, document, later(100))],
  ["fail", (order) => order.fail("ORDER_NOT_FOUND", later(100))],
  ["hold", (order) => order.hold(later(100))],
  ["interrupt", (order) => order.interrupt("TimeoutError", later(100))],
  ["registerAttempt", (order) => order.registerAttempt(later(100))],
];
const finished: OrderSyncStatus[] = ["synced", "no_coupon", "expired", "failed"];
const open: OrderSyncStatus[] = ["received", "waiting_document"];

describe("OrderSync.receive", () => {
  it("creates an order in received with nothing reconciled yet", () => {
    expect(OrderSync.receive({ orderId: 101, now: start }).toProps()).toEqual({
      orderId: 101,
      status: "received",
      couponCodes: [],
      documentId: null,
      documentType: null,
      attempts: 0,
      failureReason: null,
      receivedAt: start,
      waitingSince: null,
      heldSince: null,
      updatedAt: start,
      version: 0,
    });
  });

  it.each([0, -1, 1.5, Number.NaN])("rejects the order id %s", (orderId) => {
    expect(() => OrderSync.receive({ orderId, now: start })).toThrow(errorWith("INVALID_ORDER_ID"));
    expect(() => OrderSync.receive({ orderId, now: start })).toThrow(DomainError);
  });
});

describe("OrderSync.restore and toProps", () => {
  it("recreates the stored state", () => {
    expect(orderIn("failed").toProps()).toEqual(stored("failed"));
  });

  it("does not share mutable state with the caller", () => {
    const props = stored("received");
    const order = OrderSync.restore(props);
    props.couponCodes.push("INPUT");
    props.receivedAt.setTime(0);

    const copy = order.toProps();
    copy.couponCodes.push("OUTPUT");
    copy.updatedAt.setTime(0);

    expect(order.toProps()).toEqual(stored("received"));
  });

  it("compares orders by id", () => {
    expect(orderIn("received").equals(orderIn("synced"))).toBe(true);
    expect(orderIn("received").equals(OrderSync.receive({ orderId: 102, now: start }))).toBe(false);
  });
});

describe("OrderSync transitions", () => {
  it.each(open)("marks an order without coupon from %s", (status) => {
    const order = orderIn(status);
    order.markNoCoupon(later(1));

    expect(order.toProps()).toMatchObject({ status: "no_coupon", couponCodes: [], updatedAt: later(1) });
  });

  it.each(open)("waits for the document from %s", (status) => {
    const order = orderIn(status);
    order.waitForDocument(["SAVE20"], later(1));

    expect(order.toProps()).toMatchObject({ status: "waiting_document", couponCodes: ["SAVE20"], updatedAt: later(1) });
  });

  it.each(open)("syncs the order from %s", (status) => {
    const order = orderIn(status);
    order.markSynced(["SAVE20"], document, later(1));

    expect(order.toProps()).toMatchObject({
      status: "synced",
      couponCodes: ["SAVE20"],
      documentId: "145",
      documentType: "Invoice",
      updatedAt: later(1),
    });
  });

  it.each(open)("fails with a reason from %s", (status) => {
    const order = orderIn(status);
    order.fail("ORDER_NOT_FOUND", later(1));

    expect(order.toProps()).toMatchObject({ status: "failed", failureReason: "ORDER_NOT_FOUND", updatedAt: later(1) });
  });

  it("counts each attempt", () => {
    const order = orderIn("waiting_document");
    order.registerAttempt(later(1));
    order.registerAttempt(later(2));

    expect(order.toProps()).toMatchObject({ status: "waiting_document", attempts: 4, updatedAt: later(2) });
  });

  describe.each(finished)("from the finished status %s", (status) => {
    it.each(transitions)("refuses %s and keeps the state", (_name, run) => {
      const order = orderIn(status);

      expect(() => run(order)).toThrow(errorWith("INVALID_TRANSITION"));
      expect(order.toProps()).toEqual(stored(status));
    });
  });

  it("knows which statuses are finished", () => {
    expect(finished.map((status) => orderIn(status).isFinished)).toEqual([true, true, true, true]);
    expect(open.map((status) => orderIn(status).isFinished)).toEqual([false, false]);
  });
});

describe("OrderSync expiration", () => {
  it("expires only after waiting 72 hours for the document", () => {
    const order = orderIn("waiting_document");

    expect(order.isExpired(later(72 - 1 / 3600))).toBe(false);
    expect(order.isExpired(later(72))).toBe(true);
  });

  it("is not expired unless it is waiting for the document", () => {
    expect(orderIn("received").isExpired(later(100))).toBe(false);
    expect(orderIn("synced").isExpired(later(100))).toBe(false);
  });

  it("expires a waiting order", () => {
    const order = orderIn("waiting_document");
    order.expire(later(72));

    expect(order.toProps()).toMatchObject({ status: "expired", updatedAt: later(72) });
  });

  it("counts the 72 hours from the first wait, not from the first event", () => {
    const order = OrderSync.receive({ orderId: 101, now: start });
    order.waitForDocument(codes, later(80));
    order.waitForDocument(codes, later(100));

    expect(order.isExpired(later(151))).toBe(false);
    expect(order.isExpired(later(152))).toBe(true);
  });

  it("stops waiting when the order is put on hold", () => {
    const order = orderIn("waiting_document");
    order.hold(later(10));
    expect(order.toProps()).toMatchObject({ status: "received", waitingSince: null });

    order.waitForDocument(codes, later(90));
    expect(order.isExpired(later(100))).toBe(false);
  });

  it("refuses to expire before 72 hours", () => {
    expect(() => orderIn("waiting_document").expire(later(71))).toThrow(errorWith("INVALID_TRANSITION"));
  });

  it.each<OrderSyncStatus>(["received", ...finished])("refuses to expire from %s", (status) => {
    expect(() => orderIn(status).expire(later(100))).toThrow(errorWith("INVALID_TRANSITION"));
  });
});

describe("OrderSync hold", () => {
  it("keeps the start of the hold while it is held again", () => {
    const order = orderIn("received");
    order.hold(later(1));
    order.registerAttempt(later(5));
    order.hold(later(5));

    expect(order.toProps()).toMatchObject({ status: "received", heldSince: later(1), updatedAt: later(5) });
  });

  it("starts a new hold after a release", () => {
    const order = orderIn("received");
    order.hold(later(1));
    order.interrupt("TimeoutError", later(80));
    expect(order.toProps()).toMatchObject({ status: "received", heldSince: null });

    order.hold(later(81));
    expect(order.toProps().heldSince).toEqual(later(81));
  });

  it("ends the hold when the order moves on", () => {
    const order = orderIn("received");
    order.hold(later(1));
    order.waitForDocument(codes, later(2));

    expect(order.toProps().heldSince).toBeNull();
  });
});

describe("OrderSync.retry", () => {
  it.each<OrderSyncStatus>(["expired", "failed"])("reopens a %s order and restarts the 72 hours", (status) => {
    const order = orderIn(status);
    order.retry(later(100));

    expect(order.toProps()).toMatchObject({
      status: "received",
      failureReason: null,
      attempts: 2,
      receivedAt: start,
      waitingSince: null,
      updatedAt: later(100),
    });

    order.waitForDocument(codes, later(101));
    expect(order.isExpired(later(172))).toBe(false);
    expect(order.isExpired(later(173))).toBe(true);
  });

  it.each<OrderSyncStatus>(["synced", "no_coupon", ...open])("refuses to retry from %s", (status) => {
    expect(() => orderIn(status).retry(later(1))).toThrow(errorWith("INVALID_TRANSITION"));
  });
});
