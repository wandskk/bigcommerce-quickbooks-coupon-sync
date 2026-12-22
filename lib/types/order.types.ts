import type { OrderSync } from "@/lib/services/order/orderSync";

export type OrderSyncStatus = "received" | "no_coupon" | "waiting_document" | "synced" | "expired" | "failed";
export type DocumentType = "Invoice" | "SalesReceipt";

export interface OrderSyncProps {
  orderId: number;
  status: OrderSyncStatus;
  couponCodes: string[];
  documentId: string | null;
  documentType: DocumentType | null;
  attempts: number;
  failureReason: string | null;
  receivedAt: Date;
  // Start of the current wait for a document, which can be days after the first event.
  waitingSince: Date | null;
  // Start of the current hold: set only while the last look at the order found that it is not a sale.
  heldSince: Date | null;
  updatedAt: Date;
  // Version that was read from the repository; 0 until the first save.
  version: number;
}

export interface OrderSyncRepository {
  findByOrderId(orderId: number): Promise<OrderSync | null>;
  // Triggers run concurrently: writes only if the stored version (0 when absent) still equals the one in `sync`,
  // then increments it. Otherwise throws DomainError("SAVE_CONFLICT") and writes nothing.
  save(sync: OrderSync): Promise<void>;
}

export interface StoreOrder {
  id: number;
  statusId: number;
  couponCodes: string[];
}

export interface StoreOrders {
  get(orderId: number): Promise<StoreOrder | null>;
}

export interface SalesDocument {
  id: string;
  type: DocumentType;
  syncToken: string;
  note: string | null;
}

export interface SalesDocuments {
  findByOrderId(orderId: number): Promise<SalesDocument[]>;
  // A stale syncToken must be thrown, never retried here: the note was computed from the version that was read,
  // so writing it again could erase an edit made by the merchant.
  updateNote(document: SalesDocument, note: string): Promise<void>;
}

export interface Clock {
  now(): Date;
}
