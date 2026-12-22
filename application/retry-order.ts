import type { Clock, OrderSyncRepository } from "@/lib/types/order.types";
import type { ReconcileOrder } from "./reconcile-order.use-case";
import { reconcileSafely, type ReconcileOutcome } from "./reconcile-safely";

interface RetryOrderDependencies {
  orderSyncs: OrderSyncRepository;
  reconcileOrder: Pick<ReconcileOrder, "execute">;
  clock: Clock;
}

// A manual retry: an expired or failed order is reopened first, because reconciliation skips finished orders.
export function retryOrder(
  { orderSyncs, reconcileOrder, clock }: RetryOrderDependencies,
  orderId: number,
): Promise<ReconcileOutcome> {
  return reconcileSafely(
    {
      execute: async (input) => {
        const sync = await orderSyncs.findByOrderId(input.orderId);
        if (sync?.isRetryable) {
          sync.retry(clock.now());
          await orderSyncs.save(sync);
        }
        return reconcileOrder.execute(input);
      },
    },
    orderId,
  );
}
