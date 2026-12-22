import type { DocumentType, OrderSyncStatus } from "@/lib/types/order.types";

type OrderColumn = "order" | "status" | "coupons" | "attempts" | "document" | "lastUpdate" | "reason";

const WAIT_LIMIT_HOURS = 72;

interface OrderConstants {
  waitLimitHours: number;
  dashboardLimit: number;
  statusLabels: Record<OrderSyncStatus, string>;
  documentLabels: Record<DocumentType, string>;
  columns: Record<OrderColumn, string>;
  heldReason: string;
  expiredReason: string;
  defaultInterruptionReason: string;
  defaultFailureReason: string;
  interruptionReasons: Record<string, string>;
  failureReasons: Record<string, string>;
}

export const ORDER_CONSTANTS: OrderConstants = {
  waitLimitHours: WAIT_LIMIT_HOURS,
  dashboardLimit: 100,
  // The order of the keys is the order of the totals on screen.
  statusLabels: {
    received: "Received",
    waiting_document: "Waiting for document",
    synced: "Synced",
    no_coupon: "No coupon",
    expired: "Expired",
    failed: "Failed",
  },
  documentLabels: {
    Invoice: "Invoice",
    SalesReceipt: "Sales receipt",
  },
  columns: {
    order: "Order",
    status: "Status",
    coupons: "Coupons",
    attempts: "Attempts",
    document: "Document",
    lastUpdate: "Last update",
    reason: "Reason",
  },
  heldReason: "On hold: incomplete, cancelled or declined in the store.",
  expiredReason: `No sales document appeared within ${WAIT_LIMIT_HOURS} hours.`,
  defaultInterruptionReason: "The last attempt failed. It will be tried again.",
  defaultFailureReason: "The order could not be processed.",
  interruptionReasons: {
    QBO_NOT_CONNECTED: "QuickBooks is not connected.",
    QBO_RECONNECT_REQUIRED: "QuickBooks must be connected again.",
  },
  failureReasons: {
    ORDER_NOT_FOUND: "The order was not found in the store.",
    MULTIPLE_DOCUMENTS: "More than one sales document matches this order.",
    ACCOUNTING_PERIOD_CLOSED: "The accounting period of the document is closed.",
    DOCUMENT_UPDATE_REJECTED: "QuickBooks refused the change to the document.",
    NOTE_TOO_LONG: "The private note of the document has no room for the coupon.",
    COUPON_CODE_INVALID: "A coupon code has characters that cannot be written to the note.",
  },
};
