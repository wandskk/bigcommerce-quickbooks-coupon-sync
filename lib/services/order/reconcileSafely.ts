import { DomainError } from "./domainError";
import type { OrderSyncStatus } from "./orderSync";
import { errorDetails } from "@/lib/utils/error.utils";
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
