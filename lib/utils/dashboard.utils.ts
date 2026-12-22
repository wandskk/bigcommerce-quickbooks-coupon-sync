import { ORDER_CONSTANTS } from "@/lib/constants/order";
import type { OrderSync, OrderSyncProps, OrderSyncStatus } from "@/lib/services/order/orderSync";
import type { Dashboard, DashboardRow } from "@/lib/types/dashboard.types";

const { statusLabels, documentLabels, interruptionReasons, failureReasons } = ORDER_CONSTANTS;

function reasonFor({ status, failureReason, heldSince }: OrderSyncProps): string | null {
  if (heldSince) return "On hold: incomplete, cancelled or declined in the store.";
  if (status === "expired") return "No sales document appeared within 72 hours.";
  if (!failureReason) return null;
  if (status !== "failed") return interruptionReasons[failureReason] ?? "The last attempt failed. It will be tried again.";
  // Some reasons end with the code of the service, as in "REASON:6000".
  return failureReasons[failureReason.split(":")[0]] ?? "The order could not be processed.";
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
    canTry: !sync.isFinished || sync.isRetryable,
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
