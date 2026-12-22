import type { OrderSyncStatus } from "@/lib/types/order.types";
import type { Clock, OrderSyncRepository, SalesDocuments, StoreOrders } from "@/lib/types/order.types";
import { errorDetails } from "@/lib/utils/error.utils";
import { CouponMarker } from "./couponMarker";
import { DomainError } from "./domainError";
import { OrderSync } from "./orderSync";

// Incomplete, Cancelled and Declined: not a sale, at least not yet.
const INELIGIBLE_STATUS_IDS = [0, 5, 6];

export class ReconcileOrder {
  constructor(
    private readonly orderSyncs: OrderSyncRepository,
    private readonly storeOrders: StoreOrders,
    private readonly salesDocuments: SalesDocuments,
    private readonly clock: Clock,
  ) {}

  async execute({ orderId }: { orderId: number }): Promise<OrderSyncStatus> {
    const now = this.clock.now();
    const sync = (await this.orderSyncs.findByOrderId(orderId)) ?? OrderSync.receive({ orderId, now });
    if (sync.isFinished) return sync.status;

    sync.registerAttempt(now);
    try {
      await this.reconcile(sync, orderId, now);
    } catch (error) {
      // A broken business rule will not fix itself; anything else is left for the caller to retry.
      if (!(error instanceof DomainError)) {
        sync.interrupt(errorDetails(error).code, now);
        // Best effort: a failure to record the attempt must not hide the error that explains it.
        await this.orderSyncs.save(sync).catch(() => {});
        throw error;
      }
      sync.fail(error.code, now);
    }
    await this.orderSyncs.save(sync);
    return sync.status;
  }

  private async reconcile(sync: OrderSync, orderId: number, now: Date): Promise<void> {
    const order = await this.storeOrders.get(orderId);
    if (!order) return sync.fail("ORDER_NOT_FOUND", now);
    if (INELIGIBLE_STATUS_IDS.includes(order.statusId)) return sync.hold(now);

    const codes = order.couponCodes.filter((code) => code.trim());
    if (codes.length === 0) return sync.markNoCoupon(now);

    const marker = CouponMarker.create(codes);
    const [document, ...others] = await this.salesDocuments.findByOrderId(orderId);
    if (!document) {
      sync.waitForDocument(codes, now);
      if (sync.isExpired(now)) sync.expire(now);
      return;
    }
    if (others.length > 0) return sync.fail("MULTIPLE_DOCUMENTS", now);

    if (!marker.isIn(document.note)) {
      await this.salesDocuments.updateNote(document, marker.appendTo(document.note));
    }
    sync.markSynced(codes, document, now);
  }
}
