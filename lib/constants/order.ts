import type { DocumentType, OrderSyncStatus } from "@/lib/services/order/orderSync";

interface OrderConstants {
  dashboardLimit: number;
  statusLabels: Record<OrderSyncStatus, string>;
  documentLabels: Record<DocumentType, string>;
  interruptionReasons: Record<string, string>;
  failureReasons: Record<string, string>;
}

export const ORDER_CONSTANTS: OrderConstants = {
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
