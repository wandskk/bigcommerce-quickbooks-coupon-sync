import { ORDER_CONSTANTS } from "@/lib/constants/order";
import type { OrderSync } from "@/lib/services/order/orderSync";
import type { Dashboard, DashboardRow } from "@/lib/types/dashboard.types";
import type { OrderSyncProps, OrderSyncStatus } from "@/lib/types/order.types";

const { statusLabels, documentLabels } = ORDER_CONSTANTS;

function reasonFor({ status, failureReason, heldSince }: OrderSyncProps): string | null {
  if (heldSince) return ORDER_CONSTANTS.heldReason;
  if (status === "expired") return ORDER_CONSTANTS.expiredReason;
  if (!failureReason) return null;
  if (status !== "failed") {
    return ORDER_CONSTANTS.interruptionReasons[failureReason] ?? ORDER_CONSTANTS.defaultInterruptionReason;
  }
  // Some reasons end with the code of the service, as in "REASON:6000".
  return ORDER_CONSTANTS.failureReasons[failureReason.split(":")[0]] ?? ORDER_CONSTANTS.defaultFailureReason;
}

function toRow(sync: OrderSync): DashboardRow {
  const props = sync.toProps();
  const updatedAtIso = props.updatedAt.toISOString();
  return {
    orderId: props.orderId,
    status: props.status,
    statusLabel: statusLabels[props.status],
    couponCodes: props.couponCodes.join(", "),
    attempts: props.attempts,
    document: props.documentType && `${documentLabels[props.documentType]}, id ${props.documentId}`,
    updatedAt: `${updatedAtIso.slice(0, 10)} ${updatedAtIso.slice(11, 16)} UTC`,
    updatedAtIso,
    reason: reasonFor(props),
    canRetry: !sync.isFinished || sync.isRetryable,
  };
}

export function buildDashboard(syncs: OrderSync[]): Dashboard {
  const rows = syncs.map(toRow);
  const totals = (Object.keys(statusLabels) as OrderSyncStatus[]).map((status) => ({
    status,
    label: statusLabels[status],
    count: rows.filter((row) => row.status === status).length,
  }));
  return { rows, totals };
}
