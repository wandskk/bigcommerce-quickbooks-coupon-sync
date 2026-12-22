import { reconcileSafely, type ReconcileOutcome } from "@/lib/services/order/reconcileSafely";
import { getOrderSyncs, getReconcileOrder } from "@/lib/services/container";
import { safeEqual } from "@/lib/utils/crypto.utils";
import { readEnv } from "@/lib/validators/env";

export const maxDuration = 300;

// No order is started after this, which leaves a minute for the last one to finish before maxDuration.
const TIME_BUDGET_MS = 240_000;

export async function GET(request: Request): Promise<Response> {
  if (!safeEqual(request.headers.get("authorization") ?? "", `Bearer ${readEnv("CRON_SECRET")}`)) {
    return new Response(null, { status: 401 });
  }

  const startedAt = Date.now();
  const pending = await getOrderSyncs().listPending(new Date(startedAt));
  const reconcileOrder = getReconcileOrder();
  const outcomes: Partial<Record<ReconcileOutcome, number>> = {};
  let processed = 0;
  for (const sync of pending) {
    if (Date.now() - startedAt >= TIME_BUDGET_MS) break;
    const outcome = await reconcileSafely(reconcileOrder, sync.toProps().orderId);
    outcomes[outcome] = (outcomes[outcome] ?? 0) + 1;
    processed++;
  }
  return Response.json({ pending: pending.length, processed, outcomes });
}
