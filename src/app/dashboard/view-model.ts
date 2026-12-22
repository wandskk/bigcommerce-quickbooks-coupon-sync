import type { DocumentType, OrderSync, OrderSyncProps, OrderSyncStatus } from "../../domain/order-sync.entity";

export const DASHBOARD_LIMIT = 100;

// The order of the keys is the order of the totals on screen.
const STATUS_LABELS: Record<OrderSyncStatus, string> = {
  received: "Received",
  waiting_document: "Waiting for document",
  synced: "Synced",
  no_coupon: "No coupon",
  expired: "Expired",
  failed: "Failed",
};

const DOCUMENT_LABELS: Record<DocumentType, string> = {
  Invoice: "Invoice",
  SalesReceipt: "Sales receipt",
};

const INTERRUPTION_REASONS: Record<string, string> = {
  QBO_NOT_CONNECTED: "QuickBooks is not connected.",
  QBO_RECONNECT_REQUIRED: "QuickBooks must be connected again.",
};

const FAILURE_REASONS: Record<string, string> = {
  ORDER_NOT_FOUND: "The order was not found in the store.",
  MULTIPLE_DOCUMENTS: "More than one sales document matches this order.",
  ACCOUNTING_PERIOD_CLOSED: "The accounting period of the document is closed.",
  DOCUMENT_UPDATE_REJECTED: "QuickBooks refused the change to the document.",
  NOTE_TOO_LONG: "The private note of the document has no room for the coupon.",
  COUPON_CODE_INVALID: "A coupon code has characters that cannot be written to the note.",
};

export interface DashboardRow {
  orderId: number;
  status: OrderSyncStatus;
  statusLabel: string;
  couponCodes: string;
  attempts: number;
  document: string | null;
  updatedAt: string;
  updatedAtIso: string;
  reason: string | null;
  canTry: boolean;
}

export interface Dashboard {
  rows: DashboardRow[];
  totals: { status: OrderSyncStatus; label: string; count: number }[];
}

function reasonFor({ status, failureReason, heldSince }: OrderSyncProps): string | null {
  if (heldSince) return "On hold: incomplete, cancelled or declined in the store.";
  if (status === "expired") return "No sales document appeared within 72 hours.";
  if (!failureReason) return null;
  if (status !== "failed") return INTERRUPTION_REASONS[failureReason] ?? "The last attempt failed. It will be tried again.";
  // Some reasons end with the code of the service, as in "REASON:6000".
  return FAILURE_REASONS[failureReason.split(":")[0]] ?? "The order could not be processed.";
}

function toRow(sync: OrderSync): DashboardRow {
  const props = sync.toProps();
  const updatedAtIso = props.updatedAt.toISOString();
  return {
    orderId: props.orderId,
    status: props.status,
    statusLabel: STATUS_LABELS[props.status],
    couponCodes: props.couponCodes.join(", "),
    attempts: props.attempts,
    document: props.documentType && `${DOCUMENT_LABELS[props.documentType]}, id ${props.documentId}`,
    updatedAt: `${updatedAtIso.slice(0, 10)} ${updatedAtIso.slice(11, 16)} UTC`,
    updatedAtIso,
    reason: reasonFor(props),
    canTry: !sync.isFinished || sync.isRetryable,
  };
}

export function buildDashboard(syncs: OrderSync[]): Dashboard {
  const rows = syncs.map(toRow);
  const totals = (Object.keys(STATUS_LABELS) as OrderSyncStatus[]).map((status) => ({
    status,
    label: STATUS_LABELS[status],
    count: rows.filter((row) => row.status === status).length,
  }));
  return { rows, totals };
}
