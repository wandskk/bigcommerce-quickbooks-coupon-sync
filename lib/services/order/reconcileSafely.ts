import type { OrderSyncStatus } from "@/lib/types/order.types";
import { errorDetails } from "@/lib/utils/error.utils";
import { DomainError } from "./domainError";
import type { ReconcileOrder } from "./reconcileOrder";

export type ReconcileOutcome = OrderSyncStatus | "try_later" | "error";

// For triggers with nobody to answer to: what did not finish now is picked up by the next run.
export async function reconcileSafely(
  reconcileOrder: Pick<ReconcileOrder, "execute">,
  orderId: number,
): Promise<ReconcileOutcome> {
  try {
    return await reconcileOrder.execute({ orderId });
  } catch (error) {
    // Another run wrote the order first; what it stored stands.
    if (error instanceof DomainError && error.code === "SAVE_CONFLICT") {
      console.log(JSON.stringify({ event: "reconcile_postponed", orderId, code: error.code }));
      return "try_later";
    }
    console.error(JSON.stringify({ event: "reconcile_failed", orderId, ...errorDetails(error) }));
    return "error";
  }
}
