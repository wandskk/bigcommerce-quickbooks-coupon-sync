import { ORDER_CONSTANTS } from "@/lib/constants/order";
import type { DocumentType, OrderSyncProps, OrderSyncStatus } from "@/lib/types/order.types";
import { DomainError } from "./domainError";

const EXPIRES_AFTER_MS = ORDER_CONSTANTS.waitLimitHours * 60 * 60 * 1000;
const OPEN: OrderSyncStatus[] = ["received", "waiting_document"];
const RETRYABLE: OrderSyncStatus[] = ["expired", "failed"];

function copy(props: OrderSyncProps): OrderSyncProps {
  return {
    ...props,
    couponCodes: [...props.couponCodes],
    receivedAt: new Date(props.receivedAt),
    waitingSince: props.waitingSince && new Date(props.waitingSince),
    heldSince: props.heldSince && new Date(props.heldSince),
    updatedAt: new Date(props.updatedAt),
  };
}

export class OrderSync {
  private constructor(private props: OrderSyncProps) {
    if (!Number.isInteger(props.orderId) || props.orderId <= 0) throw new DomainError("INVALID_ORDER_ID");
  }

  static receive({ orderId, now }: { orderId: number; now: Date }): OrderSync {
    return OrderSync.restore({
      orderId,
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
    });
  }

  static restore(props: OrderSyncProps): OrderSync {
    return new OrderSync(copy(props));
  }

  get status(): OrderSyncStatus {
    return this.props.status;
  }

  get isFinished(): boolean {
    return !OPEN.includes(this.props.status);
  }

  get isRetryable(): boolean {
    return RETRYABLE.includes(this.props.status);
  }

  toProps(): OrderSyncProps {
    return copy(this.props);
  }

  registerAttempt(now: Date): void {
    this.change(OPEN, now, { attempts: this.props.attempts + 1, failureReason: null });
  }

  // The attempt broke before a conclusion: the order stays open, any hold no longer counts, and what stopped it is kept for whoever looks.
  interrupt(reason: string, now: Date): void {
    this.change(OPEN, now, { failureReason: reason, heldSince: null });
  }

  markNoCoupon(now: Date): void {
    this.change(OPEN, now, { status: "no_coupon", couponCodes: [] });
  }

  waitForDocument(codes: string[], now: Date): void {
    this.change(OPEN, now, {
      status: "waiting_document",
      couponCodes: [...codes],
      waitingSince: this.props.waitingSince ?? new Date(now),
    });
  }

  // The order is not a sale right now (unpaid, cancelled), so there is no document to wait for.
  hold(now: Date): void {
    this.change(OPEN, now, {
      status: "received",
      waitingSince: null,
      heldSince: this.props.heldSince ?? new Date(now),
    });
  }

  markSynced(codes: string[], document: { id: string; type: DocumentType }, now: Date): void {
    this.change(OPEN, now, {
      status: "synced",
      couponCodes: [...codes],
      documentId: document.id,
      documentType: document.type,
    });
  }

  fail(reason: string, now: Date): void {
    this.change(OPEN, now, { status: "failed", failureReason: reason });
  }

  isExpired(now: Date): boolean {
    const { status, waitingSince } = this.props;
    return (
      status === "waiting_document" &&
      waitingSince !== null &&
      now.getTime() - waitingSince.getTime() >= EXPIRES_AFTER_MS
    );
  }

  expire(now: Date): void {
    if (!this.isExpired(now)) throw new DomainError("INVALID_TRANSITION");
    this.change(["waiting_document"], now, { status: "expired" });
  }

  retry(now: Date): void {
    this.change(RETRYABLE, now, { status: "received", failureReason: null, waitingSince: null });
  }

  private change(from: OrderSyncStatus[], now: Date, changes: Partial<OrderSyncProps>): void {
    if (!from.includes(this.props.status)) throw new DomainError("INVALID_TRANSITION");
    // Any new status ends the hold, except the one set by hold() itself.
    const heldSince = changes.status ? null : this.props.heldSince;
    this.props = { ...this.props, heldSince, ...changes, updatedAt: new Date(now) };
  }
}
